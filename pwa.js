(() => {
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js').catch((err) => console.warn('PWA offline shell registration failed:', err)));
  }
  let installPrompt = null;
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    installPrompt = event;
    showInstallButton();
  });
  function showInstallButton() {
    if (document.getElementById('keyholdInstallBtn') || window.matchMedia('(display-mode: standalone)').matches) return;
    const button = document.createElement('button');
    button.id = 'keyholdInstallBtn';
    button.type = 'button';
    button.textContent = 'Install app';
    button.setAttribute('aria-label', 'Install JDS Keyhold app');
    button.style.cssText = 'position:fixed;right:16px;bottom:16px;z-index:9999;border:0;border-radius:999px;padding:12px 18px;background:#087fbb;color:#fff;font:600 14px system-ui,sans-serif;box-shadow:0 8px 28px #001a3380;cursor:pointer';
    button.addEventListener('click', async () => {
      if (installPrompt) {
        installPrompt.prompt();
        await installPrompt.userChoice;
        installPrompt = null;
        button.remove();
      } else {
        alert('To install JDS Keyhold, open your browser menu and choose “Install app” or “Add to Home Screen”.');
      }
    });
    document.body.appendChild(button);
  }
  window.addEventListener('appinstalled', () => document.getElementById('keyholdInstallBtn')?.remove());
})();

// iPhone/iPad never show an automatic install prompt
if (/iphone|ipad/i.test(navigator.userAgent) && !navigator.standalone) {
  const tip = document.createElement('div');
  tip.textContent = 'To install: tap Share, then "Add to Home Screen". (tap to close)';
  tip.style.cssText = 'position:fixed;left:12px;right:12px;bottom:90px;padding:14px;border-radius:20px;background:#0381fe;color:#fff;z-index:99';
  tip.onclick = () => tip.remove();
  document.body.append(tip);
}
