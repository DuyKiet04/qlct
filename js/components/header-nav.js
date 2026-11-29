/* =========================================================
   FinMaster Component — Header, Clean App Sidebar & Spotlight
   ========================================================= */
(function (FM) {
  const TAB_ORDER = ['dashboard', 'transactions', 'stats', 'settings'];
  let springState = { pos: 0, target: 0, vel: 0, raf: 0, isDragging: false };

  function renderDropletAt(pos, vel = 0) {
    const drop = document.getElementById('bnav-droplet');
    if (!drop) return;
    const speed = Math.min(1.6, Math.abs(vel));
    const stretchX = springState.isDragging ? (1 + speed * 0.14) : (1 + speed * 0.18);
    const squashY = springState.isDragging ? (1 - speed * 0.06) : (1 - speed * 0.08);
    const prismDeg = Math.round(125 + pos * 42 + vel * 12);
    drop.style.setProperty('--prism-angle', `${prismDeg}deg`);
    drop.style.transform = `translate3d(${(pos * 100).toFixed(2)}%, 0, 0) scaleX(${stretchX.toFixed(3)}) scaleY(${squashY.toFixed(3)})`;

    document.querySelectorAll('.bnav-item[data-tab]').forEach((el, idx) => {
      const dist = Math.abs(idx - pos);
      const lens = Math.max(0, 1 - dist * 1.45);
      el.style.setProperty('--lens', lens.toFixed(3));
      el.classList.toggle('is-lens', dist < 0.45);
    });
  }

  function animateDropletSpring(targetIdx) {
    springState.target = Math.max(0, Math.min(TAB_ORDER.length - 1, targetIdx));
    if (springState.raf) return;
    let lastTime = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();

    const tick = (now) => {
      const dt = Math.min(0.032, Math.max(0.008, ((now || Date.now()) - lastTime) / 1000));
      lastTime = now || Date.now();

      // Underdamped liquid spring (bounce settles softly like water)
      const k = 300;
      const c = 19;
      const force = -k * (springState.pos - springState.target) - c * springState.vel;
      springState.vel += force * dt;
      springState.pos += springState.vel * dt;

      renderDropletAt(springState.pos, springState.vel * 0.12);

      if (Math.abs(springState.pos - springState.target) < 0.002 && Math.abs(springState.vel) < 0.01) {
        springState.pos = springState.target;
        springState.vel = 0;
        springState.raf = 0;
        renderDropletAt(springState.pos, 0);
        return;
      }
      springState.raf = requestAnimationFrame(tick);
    };
    springState.raf = requestAnimationFrame(tick);
  }

  function bindLiquidDockPhysics(nav) {
    const track = nav.querySelector('#bnav-track');
    if (!track) return;
    const tabs = [...track.querySelectorAll('.bnav-item[data-tab]')];
    if (!tabs.length) return;

    let pointerActive = false;
    let dragged = false;
    let startX = 0;
    let lastX = 0;
    let lastTick = 0;

    const getPosFromClientX = (cx) => {
      const rect = track.getBoundingClientRect();
      const w = rect.width || 300;
      const slotW = w / tabs.length;
      const rel = (cx - rect.left - slotW / 2) / slotW;
      if (rel < 0) return rel * 0.25;
      if (rel > tabs.length - 1) return (tabs.length - 1) + (rel - (tabs.length - 1)) * 0.25;
      return rel;
    };

    const onMove = (e) => {
      if (!pointerActive) return;
      const cx = e.clientX ?? e.touches?.[0]?.clientX ?? lastX;
      if (Math.abs(cx - startX) > 6) {
        dragged = true;
        springState.isDragging = true;
        if (springState.raf) { window.cancelAnimationFrame?.(springState.raf); springState.raf = 0; }
      }
      if (!dragged) return;
      const dx = cx - lastX;
      lastX = cx;
      const nextPos = getPosFromClientX(cx);
      const clampedIdx = Math.max(0, Math.min(tabs.length - 1, Math.round(nextPos)));
      if (clampedIdx !== lastTick) {
        lastTick = clampedIdx;
        FM.sound.tap();
      }
      springState.vel = Math.max(-4, Math.min(4, dx * 0.14));
      springState.pos = nextPos;
      renderDropletAt(springState.pos, Math.max(-2.5, Math.min(2.5, dx * 0.08)));
    };

    const onEnd = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onEnd);
      window.removeEventListener('pointercancel', onEnd);
      if (!pointerActive) return;
      pointerActive = false;
      const wasDrag = dragged;
      dragged = false;
      springState.isDragging = false;
      if (wasDrag) {
        const inertia = Math.max(-0.45, Math.min(0.45, springState.vel * 0.18));
        const projected = springState.pos + inertia;
        const targetIdx = Math.max(0, Math.min(tabs.length - 1, Math.round(projected)));
        const targetTab = tabs[targetIdx];
        animateDropletSpring(targetIdx);
        if (targetTab) {
          targetTab._suppressNextClick = true;
          FM.router.go(targetTab.dataset.page);
        }
      }
    };

    track.addEventListener('pointerdown', (e) => {
      pointerActive = true;
      dragged = false;
      startX = e.clientX ?? 0;
      lastX = startX;
      lastTick = Math.round(springState.pos);
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onEnd);
      window.addEventListener('pointercancel', onEnd);
    });

    tabs.forEach((btn, idx) => {
      btn.addEventListener('click', () => {
        if (btn._suppressNextClick) { btn._suppressNextClick = false; return; }
        animateDropletSpring(idx);
        FM.router.go(btn.dataset.page);
      });
    });
  }

  const PAGE_ADD_ACTIONS = {
    budget:       { label: 'Hạn mức',  title: 'Tạo ngân sách',            open: () => FM.pages.budget?.openBudgetSheet?.() },
    wallets:      { label: 'Ví',       title: 'Thêm ví mới',              open: () => FM.pages.wallets?.openWalletSheet?.() },
    savings:      { label: 'Mục tiêu', title: 'Thêm mục tiêu tiết kiệm',  open: () => FM.pages.savings?.openGoalSheet?.() },
    debts:        { label: 'Nợ',       title: 'Thêm khoản nợ',            open: () => FM.pages.debts?.openDebtSheet?.() },
    installments: { label: 'Trả góp',  title: 'Thêm khoản trả góp',       open: () => FM.pages.installments?.openInstallmentSheet?.() },
    journal:      { label: 'Nhật ký',  title: 'Viết nhật ký mới',         open: () => FM.pages.journal?.openJournalSheet?.() },
    calendar:     { label: 'Ngày',     title: 'Thêm giao dịch theo ngày', open: () => FM.pages.calendar?.openAddSheet?.() },
    transactions: { label: '',         title: 'Thêm giao dịch',           open: () => FM.pages.transactions?.openAddSheet?.() },
    map:          { label: 'Vị trí',   title: 'Ghi chi tiêu tại bản đồ',  open: () => FM.pages.map?.openAddAtCenter?.() }
  };

  function syncAddButton(pageId) {
    const btn = document.getElementById('bnav-add-btn');
    const ctxEl = document.getElementById('bnav-add-ctx');
    if (!btn) return;
    const cfg = PAGE_ADD_ACTIONS[pageId];
    const label = cfg?.label || '';
    const title = cfg?.title || 'Thêm giao dịch';
    btn.setAttribute('aria-label', title);
    btn.setAttribute('title', title);
    btn.classList.toggle('has-ctx', Boolean(label));
    if (ctxEl) ctxEl.textContent = label;
  }

  function openContextualAdd() {
    const cfg = PAGE_ADD_ACTIONS[FM.state.currentPage];
    if (cfg && typeof cfg.open === 'function') {
      const res = cfg.open();
      if (res !== false) return;
    }
    FM.pages.addTransaction?.open?.();
  }

  function mountShell() {
    const header = document.getElementById('app-header');
    const navWrap = document.getElementById('bottom-nav-wrap');
    const drawerBackdrop = document.getElementById('drawer-backdrop');
    FM.micro?.ensureLiquidGlassSVG?.();

    header.innerHTML = `
      <div class="hdr-user">
        <button class="hdr-icon-btn" id="hdr-menu-btn" aria-label="Menu">
          <i class="fa-solid fa-bars"></i>
        </button>
        <button class="hdr-avatar" id="hdr-ava-btn" title="Cá nhân"></button>
        <div class="hdr-meta">
          <div class="hdr-greet ellipsis" id="hdr-greet"></div>
          <div class="hdr-date" id="hdr-date"></div>
        </div>
      </div>
      <div class="hdr-actions">
        <button class="hdr-wallet-pill ellipsis" id="hdr-wallet-btn">
          <i class="fa-solid fa-wallet"></i>
          <span id="hdr-wallet-lbl" class="ellipsis">Tất cả</span>
        </button>
        <button class="hdr-icon-btn" id="hdr-search-btn" aria-label="Tìm">
          <i class="fa-solid fa-magnifying-glass"></i>
        </button>
        <button class="hdr-icon-btn" id="hdr-notif-btn" aria-label="Thông báo">
          <i class="fa-regular fa-bell"></i>
          <span class="hdr-badge-dot" id="hdr-alert-dot"></span>
        </button>
      </div>
    `;

    navWrap.innerHTML = `
      <nav id="bottom-nav" class="bnav-pill-dock" aria-label="Điều hướng">
        <div class="bnav-track" id="bnav-track">
          <div class="bnav-droplet" id="bnav-droplet" aria-hidden="true">
            <div class="bnav-droplet-refract"></div>
          </div>
          <button class="bnav-item active" data-tab="dashboard" data-page="dashboard">
            <div class="bnav-content"><i class="fa-solid fa-house"></i><span>Tổng quan</span></div>
          </button>
          <button class="bnav-item" data-tab="transactions" data-page="transactions">
            <div class="bnav-content"><i class="fa-solid fa-receipt"></i><span>Giao dịch</span></div>
          </button>
          <button class="bnav-item" data-tab="stats" data-page="stats">
            <div class="bnav-content"><i class="fa-solid fa-chart-pie"></i><span>Thống kê</span></div>
          </button>
          <button class="bnav-item" data-tab="settings" data-page="settings">
            <div class="bnav-content"><i class="fa-solid fa-sliders"></i><span>Cài đặt</span></div>
          </button>
        </div>
      </nav>
      <button class="bnav-fab" id="bnav-add-btn" aria-label="Thêm giao dịch" title="Thêm giao dịch">
        <i class="fa-solid fa-plus"></i>
        <span class="bnav-fab-ctx" id="bnav-add-ctx"></span>
      </button>
    `;

    document.getElementById('hdr-ava-btn').addEventListener('click', () => FM.router.go('settings'));
    document.getElementById('hdr-search-btn').addEventListener('click', () => { FM.sound.tap(); openSpotlightSheet(); });
    document.getElementById('hdr-menu-btn').addEventListener('click', () => { FM.sound.tap(); openDrawer(); });
    document.getElementById('hdr-notif-btn').addEventListener('click', () => { FM.sound.tap(); openNotificationsSheet(); });
    document.getElementById('hdr-wallet-btn').addEventListener('click', () => { FM.sound.tap(); openWalletSwitcherSheet(); });
    document.getElementById('bnav-add-btn').addEventListener('click', () => {
      FM.sound.tap();
      openContextualAdd();
    });

    bindLiquidDockPhysics(document.getElementById('bottom-nav'));
    renderDropletAt(0, 0);
    syncAddButton(FM.state.currentPage || 'dashboard');

    drawerBackdrop.addEventListener('click', closeDrawer);
    renderDrawerContent();
    updateHeader();
  }

  function openSpotlightSheet() {
    const shortcuts = [
      { id: 'wallets',      ico: 'fa-wallet',           lbl: 'Ví tiền' },
      { id: 'budget',       ico: 'fa-bullseye',         lbl: 'Ngân sách' },
      { id: 'savings',      ico: 'fa-piggy-bank',       lbl: 'Tiết kiệm' },
      { id: 'debts',        ico: 'fa-handshake',        lbl: 'Khoản nợ' },
      { id: 'installments', ico: 'fa-credit-card',      lbl: 'Trả góp' },
      { id: 'calendar',     ico: 'fa-calendar-days',    lbl: 'Lịch' },
      { id: 'map',          ico: 'fa-map-location-dot', lbl: 'Bản đồ' },
      { id: 'journal',      ico: 'fa-book-open',        lbl: 'Nhật ký' },
      { id: 'settings',     ico: 'fa-gear',             lbl: 'Cài đặt' }
    ];

    const renderResults = (q) => {
      const term = q.trim().toLowerCase();
      if (!term) {
        return `
          <div class="grid-3 mb-8">
            ${(() => {
              const badges = FM.store.getPageBadges ? FM.store.getPageBadges() : {};
              return shortcuts.map((s) => {
                const badgeHtml = FM.util.renderCountBadge ? FM.util.renderCountBadge(badges[s.id], 'dock') : '';
                return `
                  <button class="quick-pill-btn" data-spgo="${s.id}">
                    <span class="qd-ico-wrap" style="width:24px;height:20px;">
                      <i class="fa-solid ${s.ico} c-brand" style="font-size:13px;"></i>
                      ${badgeHtml}
                    </span>
                    <span>${s.lbl}</span>
                  </button>
                `;
              }).join('');
            })()}
          </div>
          <div class="flex col g-4">
            ${FM.state.transactions.slice(0, 4).map((t) => {
              const c = FM.util.getCategory(t.categoryId);
              return `
                <button class="card flex items-c just-b card-tap" data-sptx="${t.id}" style="padding:7px 10px;">
                  <div class="flex items-c g-8">
                    <div class="ico-box ico-box-sm" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
                    <div style="text-align:left"><div class="t-xs fw-7">${t.note || c.name}</div><div class="t-2xs c-3">${FM.util.fmtDateShort(t.date)}</div></div>
                  </div>
                  <span class="t-xs fw-8 num ${t.type === 'income' ? 'c-inc' : 'c-exp'}">${t.type === 'income' ? '+' : '-'}${FM.util.fmtShort(t.amount)}</span>
                </button>
              `;
            }).join('')}
          </div>
        `;
      }

      const matchedPages = shortcuts.filter((s) => s.lbl.toLowerCase().includes(term));
      const matchedTxs = FM.state.transactions.filter((t) => {
        const c = FM.util.getCategory(t.categoryId).name.toLowerCase();
        return (t.note || '').toLowerCase().includes(term) || (t.location || '').toLowerCase().includes(term) || c.includes(term);
      }).slice(0, 6);

      if (!matchedPages.length && !matchedTxs.length) {
        return `<div class="empty-box"><div class="t-xs">Không có kết quả</div></div>`;
      }

      return `
        <div class="flex col g-5">
          ${matchedPages.map((s) => `
            <button class="card flex items-c g-8 card-tap" data-spgo="${s.id}" style="padding:7px 10px;">
              <div class="ico-box ico-box-sm" style="background:var(--brand-tint);color:var(--brand)"><i class="fa-solid ${s.ico}"></i></div>
              <span class="t-xs fw-7">${s.lbl}</span>
            </button>
          `).join('')}
          ${matchedTxs.map((t) => {
            const c = FM.util.getCategory(t.categoryId);
            return `
              <button class="card flex items-c just-b card-tap" data-sptx="${t.id}" style="padding:7px 10px;">
                <div class="flex items-c g-8">
                  <div class="ico-box ico-box-sm" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
                  <div style="text-align:left"><div class="t-xs fw-7">${t.note || c.name}</div><div class="t-2xs c-3">${t.location || FM.util.fmtDateShort(t.date)}</div></div>
                </div>
                <span class="t-xs fw-8 num ${t.type === 'income' ? 'c-inc' : 'c-exp'}">${t.type === 'income' ? '+' : '-'}${FM.util.fmt(t.amount)}</span>
              </button>
            `;
          }).join('')}
        </div>
      `;
    };

    const html = `
      <div class="search-bar mb-8">
        <i class="fa-solid fa-magnifying-glass"></i>
        <input type="search" id="sp-inp" placeholder="Tìm..." autofocus>
      </div>
      <div id="sp-res">${renderResults('')}</div>
    `;

    FM.sheet.open({
      title: 'Tìm kiếm',
      mode: 'medium',
      html,
      onMount: (body) => {
        const resBox = body.querySelector('#sp-res');
        const inp = body.querySelector('#sp-inp');
        const bindClicks = () => {
          resBox.querySelectorAll('[data-spgo]').forEach((b) => b.addEventListener('click', () => { FM.sheet.close(); FM.router.go(b.dataset.spgo); }));
          resBox.querySelectorAll('[data-sptx]').forEach((b) => b.addEventListener('click', () => { FM.sheet.close(); FM.pages.transactions.openDetail(Number(b.dataset.sptx)); }));
        };
        bindClicks();
        inp.addEventListener('input', (e) => { resBox.innerHTML = renderResults(e.target.value); bindClicks(); });
        setTimeout(() => inp?.focus?.(), 180);
      }
    });
  }

  function renderDrawerContent() {
    const panel = document.getElementById('drawer-panel');
    if (!panel) return;
    const s = FM.state.settings;
    const initial = (s.username || 'F').charAt(0).toUpperCase();
    const avaHTML = s.avatarData ? `<img src="${s.avatarData}" alt="avatar">` : initial;
    const total = FM.state.wallets.reduce((a, w) => a + (Number(w.balance) || 0), 0);

    const groups = [
      {
        label: 'Chính',
        items: [
          { id: 'dashboard',    ico: 'fa-house',         title: 'Tổng quan' },
          { id: 'transactions', ico: 'fa-receipt',       title: 'Giao dịch' },
          { id: 'calendar',     ico: 'fa-calendar-days', title: 'Lịch' },
          { id: 'stats',        ico: 'fa-chart-pie',     title: 'Thống kê' }
        ]
      },
      {
        label: 'Tài chính',
        items: [
          { id: 'budget',       ico: 'fa-bullseye',    title: 'Ngân sách' },
          { id: 'wallets',      ico: 'fa-wallet',      title: 'Ví tiền' },
          { id: 'savings',      ico: 'fa-piggy-bank',  title: 'Tiết kiệm' },
          { id: 'debts',        ico: 'fa-handshake',   title: 'Khoản nợ' },
          { id: 'installments', ico: 'fa-credit-card', title: 'Trả góp' }
        ]
      },
      {
        label: 'Mở rộng',
        items: [
          { id: 'map',      ico: 'fa-map-location-dot', title: 'Bản đồ' },
          { id: 'journal',  ico: 'fa-book-open',        title: 'Nhật ký' },
          { id: 'settings', ico: 'fa-gear',             title: 'Cài đặt' }
        ]
      }
    ];

    panel.innerHTML = `
      <div class="drw-top">
        <div class="flex items-c just-b">
          <div class="flex items-c g-8">
            <div class="hdr-avatar">${avaHTML}</div>
            <div>
              <div class="t-sm fw-7">${s.username}</div>
              <div class="t-2xs num c-brand fw-7">${FM.util.fmt(total, true)}</div>
            </div>
          </div>
          <button type="button" class="hdr-icon-btn" id="drw-dark-btn" title="Giao diện tối">
            <i class="fa-solid ${s.darkMode ? 'fa-sun' : 'fa-moon'}"></i>
          </button>
        </div>
      </div>

      <div class="drw-scroll">
        ${groups.map((g) => `
          <div class="drw-group-lbl">${g.label}</div>
          <div class="drw-list">
            ${(() => {
              const badges = FM.store.getPageBadges ? FM.store.getPageBadges() : {};
              return g.items.map((it) => {
                const badgeHtml = FM.util.renderCountBadge ? FM.util.renderCountBadge(badges[it.id], 'drawer') : '';
                return `
                  <button type="button" class="drw-row ${FM.state.currentPage === it.id ? 'active' : ''}" data-go="${it.id}">
                    <i class="fa-solid ${it.ico}"></i>
                    <span class="f1">${it.title}</span>
                    ${badgeHtml}
                    ${FM.state.currentPage === it.id ? '<i class="fa-solid fa-circle" style="font-size:5px;"></i>' : ''}
                  </button>
                `;
              }).join('');
            })()}
          </div>
        `).join('')}
      </div>

      <div class="drw-foot">
        <span><i class="fa-solid fa-shield-halved"></i> PIN: ${s.pin ? 'Bật' : 'Tắt'}</span>
        <span><i class="fa-solid fa-image"></i> &lt;${s.compressKB}KB</span>
      </div>
    `;

    panel.querySelector('#drw-dark-btn')?.addEventListener('click', async () => {
      FM.sound.tap();
      await FM.store.setSetting('darkMode', !FM.state.settings.darkMode);
      renderDrawerContent();
      FM.router.refresh();
    });

    panel.querySelectorAll('.drw-row[data-go]').forEach((btn) => {
      btn.addEventListener('click', () => FM.router.go(btn.dataset.go));
    });
  }

  function openDrawer() {
    renderDrawerContent();
    document.getElementById('drawer-backdrop').classList.add('open');
    document.getElementById('drawer-panel').classList.add('open');
  }

  function closeDrawer() {
    document.getElementById('drawer-backdrop').classList.remove('open');
    document.getElementById('drawer-panel').classList.remove('open');
  }

  function updateHeader() {
    const s = FM.state.settings;
    const avaBtn = document.getElementById('hdr-ava-btn');
    const greetEl = document.getElementById('hdr-greet');
    const dateEl = document.getElementById('hdr-date');
    const walletLbl = document.getElementById('hdr-wallet-lbl');
    const alertDot = document.getElementById('hdr-alert-dot');
    if (!avaBtn) return;

    const initial = (s.username || 'F').charAt(0).toUpperCase();
    avaBtn.innerHTML = s.avatarData ? `<img src="${s.avatarData}" alt="avatar">` : initial;
    greetEl.textContent = s.username;
    dateEl.textContent = FM.util.fmtFullViDate();

    walletLbl.textContent = s.activeWalletId === 'all' ? 'Tất cả' : FM.util.getWallet(s.activeWalletId).name;
    const alertCount = FM.store.getAlerts().length;
    alertDot.textContent = alertCount > 9 ? '9+' : (alertCount > 0 ? String(alertCount) : '');
    alertDot.classList.toggle('show', alertCount > 0);
    alertDot.classList.toggle('has-num', alertCount > 0);
  }

  function syncActive(pageId, tabId) {
    document.querySelectorAll('.bnav-item[data-tab]').forEach((el) => el.classList.toggle('active', el.dataset.tab === tabId));
    document.querySelectorAll('.drw-row[data-go]').forEach((el) => el.classList.toggle('active', el.dataset.go === pageId));
    syncAddButton(pageId);
    const idx = TAB_ORDER.indexOf(tabId);
    if (idx >= 0 && !springState.isDragging) animateDropletSpring(idx);
  }

  function openWalletSwitcherSheet() {
    const cur = FM.state.settings.activeWalletId;
    const totalAll = FM.state.wallets.reduce((a, w) => a + (Number(w.balance) || 0), 0);
    const html = `
      <div class="flex col g-6">
        <button class="card flex items-c just-b card-tap" style="${cur === 'all' ? 'border-color:var(--brand);background:var(--brand-tint)' : ''}" data-wid="all">
          <div class="flex items-c g-8">
            <div class="ico-box ico-box-sm" style="background:var(--brand-soft);color:var(--brand)"><i class="fa-solid fa-layer-group"></i></div>
            <span class="t-sm fw-7">Tất cả ví</span>
          </div>
          <div class="num fw-8 t-sm">${FM.util.fmt(totalAll, true)}</div>
        </button>
        ${FM.state.wallets.map((w) => `
          <button class="card flex items-c just-b card-tap" style="${String(cur) === String(w.id) ? 'border-color:var(--brand);background:var(--brand-tint)' : ''}" data-wid="${w.id}">
            <div class="flex items-c g-8">
              <div class="ico-box ico-box-sm" style="background:${w.color || '#D1FAE5'}">${FM.util.renderIcon(w.icon, w.iconColor)}</div>
              <span class="t-sm fw-7">${w.name}</span>
            </div>
            <div class="num fw-8 t-sm">${FM.util.fmt(w.balance, true)}</div>
          </button>
        `).join('')}
        <button class="btn btn-soft btn-sm mt-2" id="ws-manage-btn"><i class="fa-solid fa-sliders"></i> Quản lý ví</button>
      </div>
    `;
    FM.sheet.open({
      title: 'Chọn ví',
      mode: 'compact',
      html,
      onMount: (body) => {
        body.querySelectorAll('[data-wid]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            FM.sound.tap();
            const val = btn.dataset.wid === 'all' ? 'all' : Number(btn.dataset.wid);
            await FM.store.setSetting('activeWalletId', val);
            FM.sheet.close();
            FM.router.refresh();
          });
        });
        body.querySelector('#ws-manage-btn').addEventListener('click', () => { FM.sheet.close(); FM.router.go('wallets'); });
      }
    });
  }

  function openNotificationsSheet() {
    const alerts = FM.store.getAlerts();
    const html = alerts.length
      ? `<div class="flex col g-6">${alerts.map((a, idx) => `
          <div class="card flex items-c g-8 card-tap" data-alertidx="${idx}">
            <div class="ico-box ico-box-sm" style="background:${a.level === 'danger' ? 'var(--exp-bg)' : 'var(--warn-bg)'};color:${a.level === 'danger' ? 'var(--exp)' : 'var(--warn)'}">
              <i class="fa-solid ${a.level === 'danger' ? 'fa-triangle-exclamation' : 'fa-bell'}"></i>
            </div>
            <div class="f1" style="min-width:0">
              <div class="t-xs fw-7 ellipsis">${a.title}</div>
              <div class="t-2xs c-2 num ellipsis">${a.detail}</div>
            </div>
            ${a.kind === 'installment'
              ? `<button type="button" class="btn btn-primary btn-xs" data-alertpay="${a.installmentId}">Đóng</button>`
              : a.page ? '<i class="fa-solid fa-chevron-right t-2xs c-3"></i>' : ''}
          </div>`).join('')}
        </div>`
      : `<div class="empty-box"><div class="empty-ico"><i class="fa-regular fa-circle-check c-inc"></i></div><div class="t-xs">Không có thông báo</div></div>`;
    FM.sheet.open({
      title: 'Thông báo',
      mode: 'compact',
      html,
      onMount: (body) => {
        body.querySelectorAll('[data-alertpay]').forEach((b) => {
          b.addEventListener('click', (e) => {
            e.stopPropagation();
            FM.sound.tap();
            const it = FM.state.installments.find((x) => Number(x.id) === Number(b.dataset.alertpay));
            FM.sheet.close();
            if (it) FM.pages.installments?.openPaySheet?.(it);
          });
        });
        body.querySelectorAll('[data-alertidx]').forEach((row) => {
          const item = alerts[Number(row.dataset.alertidx)];
          if (!item?.page) return;
          row.addEventListener('click', () => {
            FM.sound.tap();
            FM.sheet.close();
            FM.router.go(item.page);
          });
        });
      }
    });
  }

  FM.nav = { mountShell, updateHeader, syncActive, openDrawer, closeDrawer, openSpotlightSheet };
})(window.FM = window.FM || {});
