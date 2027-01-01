# JDS Keyhold — mobile-ready website build

This package adds Progressive Web App (PWA) installation support to the existing website. It keeps the Supabase configuration file exactly as supplied in the uploaded ZIP (the public URL/key are placeholders here because you removed the key for safety).

## Deploy the updated website to Cloudflare Pages

1. Keep a private backup of your currently working `supabase-config.js` before replacing any files. Do not share it in public chats or commit secrets.
2. Extract this ZIP. Upload/deploy the contents of the `JDS-Keyhold` folder to the same Cloudflare Pages project as your current website. The published root must contain `index.html`, `auth.html`, `manifest.webmanifest`, `sw.js`, `pwa.js`, and `offline.html`.
3. In the deployed copy, retain your working `supabase-config.js` with the Supabase project URL and the **public publishable/anon key only**. Never use the `service_role` key or Resend API key in browser files.
4. After deployment, open `https://jdskeyhold.pages.dev/manifest.webmanifest` and confirm the manifest loads as JSON. Then open `https://jdskeyhold.pages.dev/auth.html`, sign in, and check that the landlord dashboard still loads live Supabase data.
5. If an old version appears, hard-refresh the browser or clear the site's cached data. The service worker caches only static assets and deliberately does not cache Supabase/API calls or authenticated navigation pages.

## Install on Android

- Open the deployed HTTPS site in Chrome.
- Sign in if desired; tap **Install app** if the app prompt appears. Alternatively, Chrome menu (⋮) → **Install app** or **Add to Home screen**.
- The installed app still needs internet for sign-in and live Supabase records.

## Install on Windows

- Open the deployed HTTPS site in Microsoft Edge.
- Menu (⋯) → **Apps** → **Install this site as an app** (menu wording can vary).

## Important limits

- This is an installable web app, not an Android APK yet. It is the quickest low-risk route to an app icon on phones and computers while reusing the working website.
- The Flutter folder in this ZIP is still a sample-data scaffold; it does not yet implement authentication or the live property/billing workflows. Do not treat it as a completed mobile app.
- This build does not add offline data editing, push notifications, native Bluetooth printing, or app-store publishing. Never cache confidential tenant or payment data in the service worker.
- The broader landlord/tenant, payment, utilities, and documents flows still need backend integration and security testing before production use.

## Flutter / FlutterFlow

Flutter is a development framework, not an account website by itself. If your URL is FlutterFlow, open that exact URL and choose **Sign up** / **Get started**, then create an account with your email or Google account and verify it if prompted. To give exact click-by-click guidance, use the same Flutter/FlutterFlow URL you already have and tell me whether it opens a sign-in page, a project dashboard, or a code editor. Never send passwords or API secrets.
