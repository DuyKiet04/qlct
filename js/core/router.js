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
    map:          { title: 'Bản đồ',     tab: 'map', full: true },
    journal:      { title: 'Nhật ký',    tab: 'settings' },
    settings:     { title: 'Cá nhân',    tab: 'settings' }
  };

  function go(pageId, opts = {}) {
    if (pageId === 'add-transaction') {
      FM.pages.addTransaction.open(opts);
      return;
    }
    const meta = PAGES[pageId] || PAGES.dashboard;
    if (!opts.silent) FM.sound.nav();

    FM.state.currentPage = pageId;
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
    renderCurrent(opts);
    FM.nav?.syncActive(pageId, meta.tab);
    FM.nav?.closeDrawer();
  }

  function renderCurrent(opts = {}) {
    const pageId = FM.state.currentPage;
    const main = document.getElementById('main-content');
    const renderer = FM.pages[pageId];
    if (renderer && typeof renderer.render === 'function') {
      main.innerHTML = `<div class="page-view">${renderer.render(opts)}</div>`;
      if (typeof renderer.mount === 'function') renderer.mount(opts);
      if (pageId !== 'map') {
        FM.micro?.bindTitaniumTilt?.(main);
        FM.micro?.staggerEntrance?.(main);
      }
    }
  }

  function refresh() {
    FM.nav?.updateHeader();
    renderCurrent();
  }

  FM.pages = FM.pages || {};
  FM.router = { PAGES, go, refresh };
})(window.FM = window.FM || {});
