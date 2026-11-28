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
        const savedPage = FM.state.prefs?.lastPage;
        const startPage = savedPage && FM.router.PAGES[savedPage] ? savedPage : 'dashboard';
        FM.router.go(startPage, { silent: true, skipSave: true });
        FM.nav.updateHeader();
      };

      const mountInitialUI = () => {
        if (FM.state.settings.pin) {
          FM.lock.renderLock('unlock', launchApp);
        } else {
          launchApp();
        }
      };

      if (FM.splash && typeof FM.splash.finish === 'function') {
        await FM.splash.finish({ minMs: FM.splash.DURATION_MS, onBeforeHide: mountInitialUI });
      } else {
        mountInitialUI();
      }

      setInterval(() => FM.nav.updateHeader(), 30000);

      // Keep iPhone Safari / Standalone PWA pinned full height & prevent bottom gap drift
      const resetSafariScroll = () => {
        try {
          window.__fmSyncViewportHeight?.();
          if (window.scrollY || window.scrollX) window.scrollTo(0, 0);
          document.documentElement.scrollTop = 0;
          document.body.scrollTop = 0;
        } catch (_) {}
      };
      resetSafariScroll();
      window.addEventListener('resize', resetSafariScroll);
      window.addEventListener('blur', () => setTimeout(resetSafariScroll, 60), true);
      window.addEventListener('focusout', () => setTimeout(resetSafariScroll, 80), true);
      window.addEventListener('pageshow', resetSafariScroll);
      window.addEventListener('orientationchange', () => setTimeout(resetSafariScroll, 120));
      window.visualViewport?.addEventListener('resize', resetSafariScroll);
      window.visualViewport?.addEventListener('scroll', resetSafariScroll);
      window.addEventListener('pagehide', () => FM.store?.savePrefs?.({}));

      // Initialize PWA Auto-Updater & Service Worker update listener
      if (FM.updater?.init) {
        FM.updater.init();
      } else if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
      }
    } catch (err) {
      console.error('FinMaster boot error:', err);
      FM.splash?.dismissNow?.();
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
