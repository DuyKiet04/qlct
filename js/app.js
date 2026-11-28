/* =========================================================
   FinMaster Bootstrap — App Init, PIN Gate & PWA SW
   ========================================================= */
(function (FM) {
  async function boot() {
    try {
      await FM.db.open();
      const seeded = await FM.db.getSetting('seeded', false);
      if (!seeded) {
        await FM.db.seedDemoData();
      } else {
        await FM.db.seedBaseOnly();
      }

      await FM.store.reloadAll();
      await FM.store.applyDueRecurring();

      FM.nav.mountShell();

      const launchApp = () => {
        FM.router.go('dashboard', { silent: true });
        FM.nav.updateHeader();
      };

      if (FM.state.settings.pin) {
        FM.lock.renderLock('unlock', launchApp);
      } else {
        launchApp();
      }

      setInterval(() => FM.nav.updateHeader(), 30000);

      // Register Service Worker for Offline-first PWA when served over HTTP/HTTPS
      if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      }
    } catch (err) {
      console.error('FinMaster boot error:', err);
      const main = document.getElementById('main-content');
      if (main) {
        main.innerHTML = `<div class="card empty-box"><div class="empty-ico">⚠️</div><div class="fw-7">Lỗi khởi tạo dữ liệu</div><div class="t-xs c-3 mt-4">${err.message}</div></div>`;
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.FM = window.FM || {});
