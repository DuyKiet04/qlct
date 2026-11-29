/* =========================================================
   FinMaster Core — 12-Page SPA Router
   ========================================================= */
(function (FM) {
  const PAGES = {
    dashboard:    { title: 'Tổng quan',  tab: 'dashboard' },
    transactions: { title: 'Giao dịch',  tab: 'transactions' },
    calendar:     { title: 'Lịch',       tab: 'transactions' },
    stats:        { title: 'Thống kê',   tab: 'stats' },
    budget:       { title: 'Ngân sách',  tab: 'dashboard' },
    wallets:      { title: 'Ví tiền',    tab: 'dashboard' },
    savings:      { title: 'Tiết kiệm',  tab: 'dashboard' },
    debts:        { title: 'Khoản nợ',   tab: 'dashboard' },
    installments: { title: 'Trả góp',    tab: 'dashboard' },
    map:          { title: 'Bản đồ',     tab: 'map', full: true },
    journal:      { title: 'Nhật ký',    tab: 'settings' },
    settings:     { title: 'Cá nhân',    tab: 'settings' }
  };

  const TAB_ORDER = {
    dashboard: 0, wallets: 0, budget: 0, savings: 0, debts: 0, installments: 0,
    transactions: 1, calendar: 1,
    stats: 2, map: 2,
    settings: 3, journal: 3
  };

  let navToken = 0;
  let navTimer = null;
  let navResolve = null;
  let lastTabIdx = 0;

  function cancelPendingNav() {
    if (navTimer) {
      clearTimeout(navTimer);
      navTimer = null;
    }
    if (navResolve) {
      const done = navResolve;
      navResolve = null;
      done(false);
    }
  }

  function go(pageId, opts = {}) {
    if (pageId === 'add-transaction') {
      FM.pages.addTransaction.open(opts);
      return Promise.resolve(true);
    }
    const meta = PAGES[pageId] || PAGES.dashboard;
    if (!opts.silent) FM.sound.nav();

    FM.state.currentPage = pageId;
    if (!opts.skipSave) FM.store?.savePrefs?.({ lastPage: pageId });
    const main = document.getElementById('main-content');
    const header = document.getElementById('app-header');
    const navWrap = document.getElementById('bottom-nav-wrap');
    if (meta.full) {
      main.classList.add('is-map');
      header.classList.add('hidden');
      navWrap?.classList.add('hidden');
    } else {
      main.classList.remove('is-map');
      header.classList.remove('hidden');
      navWrap?.classList.remove('hidden');
    }

    main.scrollTop = 0;
    FM.nav?.syncActive(pageId, meta.tab);
    FM.nav?.closeDrawer();

    const prevIdx = lastTabIdx;
    const nextIdx = TAB_ORDER[pageId] ?? 0;
    const dirCls = nextIdx > prevIdx ? 'dir-next' : nextIdx < prevIdx ? 'dir-prev' : '';
    lastTabIdx = nextIdx;

    cancelPendingNav();
    const token = ++navToken;
    const delay = FM.skeleton ? FM.skeleton.pageDelay(pageId, opts) : 0;

    if (delay <= 0 || !FM.skeleton) {
      renderCurrent(opts, { reveal: Boolean(opts.reveal), dirCls });
      return Promise.resolve(true);
    }

    main.innerHTML = FM.skeleton.renderFor(pageId);
    return new Promise((resolve) => {
      navResolve = resolve;
      navTimer = setTimeout(() => {
        navTimer = null;
        if (navResolve === resolve) navResolve = null;
        if (token !== navToken) {
          resolve(false);
          return;
        }
        renderCurrent(opts, { reveal: true, dirCls });
        resolve(true);
      }, delay);
    });
  }

  function renderCurrent(opts = {}, metaOpts = {}) {
    const pageId = FM.state.currentPage;
    const main = document.getElementById('main-content');
    const renderer = FM.pages[pageId];
    if (renderer && typeof renderer.render === 'function') {
      const animCls = `${metaOpts.reveal ? ' sk-reveal' : ''}${metaOpts.dirCls ? ` ${metaOpts.dirCls}` : ''}`;
      main.innerHTML = `<div class="page-view${animCls}">${renderer.render(opts)}</div>`;
      if (typeof renderer.mount === 'function') renderer.mount(opts);
      FM.micro?.bindLiquidSegs?.(main);
      FM.micro?.bindPrivacyPeek?.(main);
      if (pageId !== 'map') {
        FM.micro?.bindTitaniumTilt?.(main);
        FM.micro?.staggerEntrance?.(main);
      }
    }
  }

  function refresh(opts = {}) {
    if (opts.skeleton) {
      return go(FM.state.currentPage, { ...opts, silent: true, skipSave: true });
    }
    cancelPendingNav();
    navToken++;
    FM.nav?.updateHeader();
    renderCurrent(opts, { reveal: Boolean(opts.reveal) });
    return Promise.resolve(true);
  }

  FM.pages = FM.pages || {};
  FM.router = { PAGES, go, refresh };
})(window.FM = window.FM || {});
