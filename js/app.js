/* =========================================================
   FinMaster Bootstrap — App Init, PIN Gate & PWA SW
   ========================================================= */
(function (FM) {
  async function boot() {
    // Always register auto-updater upfront so stale Service Worker caches can self-recover even if boot fails
    try {
      if (FM.updater?.init) {
        FM.updater.init();
      } else if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
        navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
      }
    } catch (_) {}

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
      FM.micro?.bindScrollAndPTR?.(document.getElementById('main-content'));
      window.matchMedia?.('(prefers-color-scheme: dark)')?.addEventListener?.('change', () => {
        if (FM.state.settings.darkModeMode === 'auto') {
          FM.store.applyVisualSettings();
          FM.router.refresh();
        }
      });

      const launchApp = () => {
        let queryPage = null;
        try { queryPage = new URLSearchParams(location.search).get('page'); } catch (_) {}
        const savedPage = FM.state.prefs?.lastPage;
        const startPage = (queryPage && FM.router.PAGES[queryPage])
          ? queryPage
          : (savedPage && FM.router.PAGES[savedPage] ? savedPage : 'dashboard');
        FM.router.go(startPage, { silent: true, skipSave: true });
        FM.nav.updateHeader();
        setTimeout(() => FM.pages.installments?.syncReminders?.({ allowBanner: true, allowOS: true }), 420);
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

      // Theme listener & service worker deep links (auto-updater already started before DB open)
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          FM.pages.installments?.syncReminders?.({ allowBanner: true, allowOS: true });
        }
      });

      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.addEventListener?.('message', (e) => {
          if (e.data?.type === 'OPEN_PAGE' && e.data?.page && FM.router.PAGES[e.data.page]) {
            FM.router.go(e.data.page);
          }
        });
      }
    } catch (err) {
      console.error('FinMaster boot error:', err);
      FM.splash?.dismissNow?.();
      const main = document.getElementById('main-content');
      if (main) {
        main.innerHTML = `
          <div class="card empty-box" style="margin:14px;">
            <div class="empty-ico">⚠️</div>
            <div class="fw-7">Lỗi khởi tạo dữ liệu</div>
            <div class="t-xs c-3 mt-4">${err?.message || err}</div>
            <button type="button" class="btn btn-primary btn-sm mt-8" id="app-boot-recover">
              <i class="fa-solid fa-rotate"></i> Làm mới cache &amp; thử lại
            </button>
          </div>
        `;
        document.getElementById('app-boot-recover')?.addEventListener('click', async () => {
          try {
            if ('caches' in window) {
              const keys = await caches.keys();
              await Promise.all(keys.map((k) => caches.delete(k)));
            }
            if ('serviceWorker' in navigator) {
              const regs = await navigator.serviceWorker.getRegistrations?.();
              if (regs) await Promise.all(regs.map((r) => r.update?.()));
            }
          } catch (_) {}
          location.reload();
        });
      }
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})(window.FM = window.FM || {});
