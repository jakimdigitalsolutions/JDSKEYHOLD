-- ALREADY APPLIED to the live project on 1 Jan 2027. Do not run again there.
drop policy if exists "members manage members" on organization_members;
create policy "owners manage members" on organization_members for all
  using (has_org_role(organization_id, array['owner']::member_role[])) with check (has_org_role(organization_id, array['owner']::member_role[]));

create table unit_invites (code text primary key, unit_id uuid not null references units on delete cascade,
  expires_at timestamptz not null default now() + interval '7 days', used_by uuid);
create table threads (id uuid primary key default gen_random_uuid(), organization_id uuid not null references organizations on delete cascade,
  name text, created_at timestamptz not null default now());
create table thread_members (thread_id uuid references threads on delete cascade, user_id uuid references auth.users on delete cascade, primary key (thread_id, user_id));
create table messages (id uuid primary key default gen_random_uuid(), thread_id uuid not null references threads on delete cascade,
  sender_id uuid not null references auth.users, body text check (length(body) <= 4000),
  media_path text, media_type text, created_at timestamptz not null default now(),
  check (media_path is null or starts_with(media_path, thread_id::text || '/')));
alter table unit_invites enable row level security;
alter table threads enable row level security;
alter table thread_members enable row level security;
alter table messages enable row level security;

create function in_thread(t uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from thread_members where thread_id = t and user_id = auth.uid()) $$;
create policy "read own threads" on threads for select using (in_thread(id));
create policy "read own thread members" on thread_members for select using (in_thread(thread_id));
create policy "read messages" on messages for select using (in_thread(thread_id));
create policy "send messages" on messages for insert with check (in_thread(thread_id) and sender_id = auth.uid());

-- Who can I message? Staff reach everyone in their workspace; tenants reach staff and same-house neighbours.
create function chat_people() returns table (organization_id uuid, user_id uuid, full_name text, role text)
language sql stable security definer set search_path = public as $$
with t as (select t.organization_id org, t.auth_user_id uid, u.property_id prop from tenants t
  join leases l on l.tenant_id = t.id and l.status = 'active' join units u on u.id = l.unit_id where t.auth_user_id is not null),
p as (select m.organization_id org, m.user_id uid, 'landlord team' r from organization_members m
  union select org, uid, 'tenant' from t)
select distinct p.org, p.uid, coalesce(nullif(pr.full_name, ''), 'User'), p.r
from p left join profiles pr on pr.id = p.uid
where p.uid <> auth.uid() and (
  exists (select 1 from organization_members m where m.organization_id = p.org and m.user_id = auth.uid())
  or exists (select 1 from t me where me.uid = auth.uid() and me.org = p.org
    and (p.r = 'landlord team' or exists (select 1 from t n where n.uid = p.uid and n.prop = me.prop)))) $$;

create function start_thread(p_org uuid, p_users uuid[], p_name text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare tid uuid;
begin
  if coalesce(cardinality(p_users), 0) = 0 or exists (select 1 from unnest(p_users) x where not exists
    (select 1 from chat_people() c where c.organization_id = p_org and c.user_id = x))
  then raise exception 'You cannot message one of those people'; end if;
  if p_name is null then
    if cardinality(p_users) <> 1 then raise exception 'A group needs a name'; end if;
    select t.id into tid from threads t where t.organization_id = p_org and t.name is null
      and exists (select 1 from thread_members where thread_id = t.id and user_id = auth.uid())
      and exists (select 1 from thread_members where thread_id = t.id and user_id = p_users[1]) limit 1;
    if tid is not null then return tid; end if;
  end if;
  insert into threads (organization_id, name) values (p_org, p_name) returning id into tid;
  insert into thread_members select tid, x from unnest(p_users || auth.uid()) x on conflict do nothing;
  return tid;
end $$;

create function add_property(p_org uuid, p_name text, p_address text, p_units int, p_rent bigint) returns void
language plpgsql security definer set search_path = public as $$
declare pid uuid;
begin
  if not has_org_role(p_org, array['owner','admin','property_manager']::member_role[]) then raise exception 'Not allowed'; end if;
  if trim(p_name) = '' or p_units not between 1 and 200 or p_rent < 0 then raise exception 'Enter a name, 1-200 units and a rent'; end if;
  insert into properties (organization_id, name, address_line) values (p_org, p_name, p_address) returning id into pid;
  insert into units (organization_id, property_id, unit_code, market_rent_ugx) select p_org, pid, 'Unit ' || n, p_rent from generate_series(1, p_units) n;
end $$;

create function create_invite(p_unit uuid) returns text language plpgsql security definer set search_path = public as $$
declare c text := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  if not exists (select 1 from units where id = p_unit and has_org_role(organization_id, array['owner','admin','property_manager']::member_role[])) then raise exception 'Not allowed'; end if;
  if exists (select 1 from leases where unit_id = p_unit and status = 'active') then raise exception 'This unit already has a tenant'; end if;
  insert into unit_invites (code, unit_id) values (c, p_unit);
  return c;
end $$;

create function join_with_code(p_code text) returns void language plpgsql security definer set search_path = public as $$
declare u units; tid uuid; v_unit uuid;
begin
  if auth.uid() is null then raise exception 'Sign in first'; end if;
  update unit_invites set used_by = auth.uid() where code = upper(trim(p_code)) and used_by is null and expires_at > now()
    returning unit_id into v_unit;
  if v_unit is null then raise exception 'Invalid or expired code'; end if;
  select * into u from units where id = v_unit for update;
  if exists (select 1 from leases where unit_id = u.id and status = 'active') then raise exception 'Unit is taken'; end if;
  insert into tenants (organization_id, auth_user_id, full_name)
    values (u.organization_id, auth.uid(), coalesce((select nullif(full_name, '') from profiles where id = auth.uid()), 'Tenant')) returning id into tid;
  insert into leases (organization_id, tenant_id, unit_id, start_date, rent_amount_ugx, status)
    values (u.organization_id, tid, u.id, current_date, u.market_rent_ugx, 'active');
end $$;

create function my_homes() returns table (property text, unit text, rent bigint)
language sql stable security definer set search_path = public as $$
select p.name, u.unit_code, l.rent_amount_ugx from tenants t join leases l on l.tenant_id = t.id and l.status = 'active'
join units u on u.id = l.unit_id join properties p on p.id = u.property_id where t.auth_user_id = auth.uid() $$;

revoke execute on function chat_people(), start_thread(uuid,uuid[],text), add_property(uuid,text,text,int,bigint), create_invite(uuid), join_with_code(text), my_homes() from public, anon;
grant execute on function chat_people(), start_thread(uuid,uuid[],text), add_property(uuid,text,text,int,bigint), create_invite(uuid), join_with_code(text), my_homes() to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 26214400, array['image/jpeg','image/png','image/webp','image/gif','video/mp4','video/webm','video/quicktime']);
create policy "chat files read" on storage.objects for select to authenticated
  using (bucket_id = 'chat' and exists (select 1 from thread_members m where m.user_id = auth.uid() and m.thread_id::text = split_part(name, '/', 1)));
create policy "chat files upload" on storage.objects for insert to authenticated
  with check (bucket_id = 'chat' and exists (select 1 from thread_members m where m.user_id = auth.uid() and m.thread_id::text = split_part(name, '/', 1)));
alter publication supabase_realtime add table messages;
