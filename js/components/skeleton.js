/* =========================================================
   FinMaster Component — System-Wide Facebook Shimmer Skeletons
   + ~2s Liquid Glass Startup Splash Controller
   ========================================================= */
(function (FM) {
  const SPLASH_MS = 2000;
  const PAGE_DELAY = 230;
  const HEAVY_PAGE_DELAY = 280;
  const FILTER_DELAY = 175;
  const HEAVY_PAGES = new Set(['stats', 'map', 'transactions']);

  function reducedMotion() {
    try {
      return Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches);
    } catch (_) {
      return false;
    }
  }

  function pageDelay(pageId, opts = {}) {
    if (opts.immediate || opts.skipSkeleton || reducedMotion()) return 0;
    return opts.delay ?? (HEAVY_PAGES.has(pageId) ? HEAVY_PAGE_DELAY : PAGE_DELAY);
  }

  /* ── Primitive Shimmer Bones ── */
  const line = (w = '70%', cls = 'sk-line', extra = '') =>
    `<div class="sk ${cls}" style="width:${w};${extra}"></div>`;

  const pill = (w = '56px', h = 18, extra = '') =>
    `<div class="sk sk-pill" style="width:${w};height:${h}px;flex-shrink:0;${extra}"></div>`;

  function seg(cols = 4, extra = '') {
    const items = Array.from({ length: cols }, (_, i) =>
      `<div class="sk sk-seg-tab ${i === 0 ? 'sk-strong' : ''}"></div>`
    ).join('');
    return `<div class="sk-seg" style="grid-template-columns:repeat(${cols},minmax(0,1fr));${extra}">${items}</div>`;
  }

  function bars(count = 7) {
    const heights = [44, 68, 52, 88, 62, 96, 70, 56];
    return `
      <div class="sk-chart-bars">
        ${Array.from({ length: count }, (_, i) => {
          const pct = heights[i % heights.length];
          return `<div class="sk sk-chart-bar ${i % 2 ? 'sk-strong' : ''}" style="height:${pct}%;"></div>`;
        }).join('')}
      </div>
    `;
  }

  function rowCard({
    thumb = 'ico',
    w1 = '56%',
    w2 = '38%',
    rightW1 = '54px',
    rightW2 = '34px',
    progress = false,
    badge = false,
    actionBtn = false
  } = {}) {
    const leftVisual = thumb === 'thumb'
      ? '<div class="sk sk-thumb sk-strong"></div>'
      : thumb === 'ring'
        ? '<div class="sk sk-circle" style="width:38px;height:38px;"></div>'
        : thumb === 'ico-sm'
          ? '<div class="sk sk-ico-sm"></div>'
          : '<div class="sk sk-ico"></div>';

    return `
      <div class="sk-row">
        ${leftVisual}
        <div class="f1" style="min-width:0">
          <div class="flex items-c just-b g-6">
            ${line(w1, 'sk-line sk-strong')}
            ${badge ? pill('34px', 14) : ''}
          </div>
          ${progress
            ? `<div class="sk sk-pill mt-6" style="width:100%;height:5px;"></div>
               <div class="flex items-c just-b mt-6">${line('40%', 'sk-line-xs')}${line('26%', 'sk-line-xs')}</div>`
            : w2
              ? `<div class="mt-4">${line(w2, 'sk-line-xs')}</div>`
              : ''}
        </div>
        ${actionBtn
          ? pill('40px', 24)
          : rightW1
            ? `<div class="flex col items-c g-4" style="align-items:flex-end;flex-shrink:0;">
                 ${line(rightW1, 'sk-line sk-strong')}
                 ${rightW2 ? line(rightW2, 'sk-line-xs') : ''}
               </div>`
            : ''}
      </div>
    `;
  }

  const ROW_WIDTHS = ['54%', '66%', '46%', '60%', '50%'];
  const SUB_WIDTHS = ['38%', '44%', '32%', '42%', '36%'];

  function rows(count = 4, preset = 'tx') {
    return Array.from({ length: count }, (_, i) => {
      const w1 = ROW_WIDTHS[i % ROW_WIDTHS.length];
      const w2 = SUB_WIDTHS[i % SUB_WIDTHS.length];
      if (preset === 'journal') {
        return rowCard({
          thumb: i === 0 ? 'thumb' : 'ico',
          w1,
          w2,
          rightW1: i % 2 === 0 ? '42px' : '',
          rightW2: '28px'
        });
      }
      if (preset === 'budget' || preset === 'debt') {
        return rowCard({ w1, progress: true, badge: true, rightW1: '' });
      }
      if (preset === 'goal') {
        return rowCard({ thumb: 'ring', w1, w2: '52%', actionBtn: true });
      }
      if (preset === 'wallet') {
        return rowCard({ w1, w2: '30%', rightW1: '68px', rightW2: '' });
      }
      if (preset === 'cat') {
        return rowCard({ thumb: 'ico-sm', w1, w2: '34%', rightW1: '18px', rightW2: '' });
      }
      if (preset === 'mapLoc') {
        return rowCard({ thumb: 'ico-sm', w1, progress: true, rightW1: '52px', rightW2: '' });
      }
      return rowCard({ w1, w2, rightW1: '62px', rightW2: '28px' });
    }).join('');
  }

  /* ── 11 Content-Aware Page Wireframes ── */
  function pageDashboard() {
    return `
      <div class="flex col g-10 sk-page">
        <div class="card-titanium">
          <div class="flex items-c just-b">
            ${pill('86px', 12)}
            <div class="flex items-c g-6">${pill('58px', 16)}${pill('24px', 16)}</div>
          </div>
          <div class="mt-6">${line('62%', 'sk-line-xl sk-strong')}</div>
          <div class="flex items-c just-b mt-6">${line('40%', 'sk-line-xs')}${line('30%', 'sk-line-xs')}</div>
          <div class="grid-2 mt-8">
            <div class="dash-stat-box">${line('46%', 'sk-line-xs')}<div class="mt-4">${line('74%', 'sk-line-md sk-strong')}</div></div>
            <div class="dash-stat-box">${line('46%', 'sk-line-xs')}<div class="mt-4">${line('74%', 'sk-line-md sk-strong')}</div></div>
          </div>
        </div>

        <div class="grid-2">
          ${Array.from({ length: 4 }, (_, i) => `
            <div class="bento-tile">
              <div class="sk sk-ico-sm"></div>
              <div class="f1">${line('48%', 'sk-line-xs')}<div class="mt-4">${line(i % 2 ? '68%' : '56%', 'sk-line-sm sk-strong')}</div></div>
            </div>
          `).join('')}
        </div>

        <div class="scroll-x g-6">
          ${Array.from({ length: 6 }, () => `
            <div class="quick-pill-btn">
              <div class="sk sk-ico-sm"></div>
              ${line('38px', 'sk-line-xs')}
            </div>
          `).join('')}
        </div>

        <div class="card" style="padding:10px 12px;">
          <div class="flex items-c just-b mb-6">${line('34%', 'sk-line')}${pill('72px', 16)}</div>
          <div class="sk sk-pill" style="width:100%;height:7px;"></div>
          <div class="flex just-b mt-6">${line('24%', 'sk-line-xs')}${line('32%', 'sk-line-xs')}</div>
        </div>

        <div class="card">
          <div class="flex items-c just-b mb-6">${line('38%', 'sk-line')}${pill('66px', 18)}</div>
          ${bars(7)}
        </div>

        <div>
          <div class="flex items-c just-b mb-6">${line('26%', 'sk-line')}${pill('44px', 16)}</div>
          ${rows(3, 'tx')}
        </div>
      </div>
    `;
  }

  function pageTransactions() {
    return `
      <div class="flex col g-8 sk-page">
        <div class="tx-ledger-card flex col g-8">
          <div class="flex items-c g-6">
            <div class="sk sk-pill f1" style="height:32px;"></div>
            ${pill('46px', 26)}
            ${pill('32px', 26)}
          </div>
          ${seg(3)}
          <div class="grid-3 items-c g-8">
            <div>${line('40%', 'sk-line-xs')}<div class="mt-4">${line('76%', 'sk-line-md sk-strong')}</div></div>
            <div class="flex col items-c">${line('40%', 'sk-line-xs')}<div class="mt-4">${line('76%', 'sk-line-md sk-strong')}</div></div>
            <div class="flex col" style="align-items:flex-end;">${line('50%', 'sk-line-xs')}<div class="mt-4">${line('76%', 'sk-line-md sk-strong')}</div></div>
          </div>
          <div class="sk sk-pill" style="width:100%;height:5px;"></div>
        </div>
        ${seg(5)}
        <div class="flex just-b mt-2">${line('24%', 'sk-line-xs')}${line('20%', 'sk-line-xs')}</div>
        ${rows(5, 'tx')}
      </div>
    `;
  }

  function pageCalendar() {
    return `
      <div class="flex col g-10 sk-page">
        <div class="card">
          <div class="flex items-c just-b mb-6">
            ${pill('28px', 24)}
            <div class="flex col items-c g-4">${line('92px', 'sk-line-md sk-strong')}${line('68px', 'sk-line-xs')}</div>
            ${pill('28px', 24)}
          </div>
          <div class="sk sk-pill mb-8" style="width:100%;height:34px;border-radius:12px;"></div>
          <div class="grid-3 mb-8">
            ${Array.from({ length: 3 }, () => `<div class="sk" style="height:36px;border-radius:9px;"></div>`).join('')}
          </div>
          <div class="cal-grid">
            ${Array.from({ length: 7 }, () => `<div class="sk sk-line-xs" style="width:60%;margin:4px auto;"></div>`).join('')}
            ${Array.from({ length: 35 }, (_, i) => `<div class="sk sk-cal-cell ${i === 14 ? 'sk-strong' : ''}"></div>`).join('')}
          </div>
        </div>
        <div class="flex just-b">${line('34%', 'sk-line')}${line('24%', 'sk-line-xs')}</div>
        ${rows(2, 'tx')}
      </div>
    `;
  }

  function pageStats() {
    return `
      <div class="flex col g-8 sk-page">
        ${seg(5)}
        <div class="card-titanium flex items-c just-b g-10">
          <div class="f1 flex items-c g-10">
            <div class="f1">${line('52%', 'sk-line-xs')}<div class="mt-4">${line('84%', 'sk-line-lg sk-strong')}</div></div>
            <div style="width:1px;height:26px;background:var(--border);"></div>
            <div class="f1">${line('52%', 'sk-line-xs')}<div class="mt-4">${line('74%', 'sk-line-md sk-strong')}</div></div>
          </div>
          <div class="sk sk-circle sk-strong" style="width:38px;height:38px;"></div>
        </div>
        <div class="grid-3">
          ${Array.from({ length: 3 }, () => `<div class="card" style="padding:8px 9px;">${line('44%', 'sk-line-xs')}<div class="mt-4">${line('68%', 'sk-line-sm sk-strong')}</div></div>`).join('')}
        </div>
        <div class="card">
          <div class="flex items-c just-b mb-6">${line('30%', 'sk-line')}${seg(2, 'width:116px;')}</div>
          ${bars(7)}
        </div>
        <div class="card">
          <div class="mb-8">${line('28%', 'sk-line')}</div>
          <div class="flex items-c g-10">
            <div class="sk sk-circle" style="width:94px;height:94px;"></div>
            <div class="f1 flex col g-6">
              ${line('90%', 'sk-line-sm')}${line('76%', 'sk-line-sm')}${line('82%', 'sk-line-sm')}${line('68%', 'sk-line-sm')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function pageBudget() {
    return `
      <div class="flex col g-10 sk-page">
        <div class="card-titanium">
          <div class="flex just-b items-c">
            <div class="f1">${line('40%', 'sk-line-xs')}<div class="mt-4">${line('54%', 'sk-line-xl sk-strong')}</div></div>
            ${pill('40px', 18)}
          </div>
          <div class="sk sk-pill mt-8" style="width:100%;height:6px;"></div>
          <div class="flex just-b mt-6">${line('36%', 'sk-line-xs')}${line('16%', 'sk-line-xs')}</div>
        </div>
        ${seg(5)}
        ${rows(4, 'budget')}
      </div>
    `;
  }

  function pageWallets() {
    return `
      <div class="flex col g-10 sk-page">
        <div class="card-titanium flex just-b items-c">
          <div class="f1">${line('32%', 'sk-line-xs')}<div class="mt-4">${line('56%', 'sk-line-xl sk-strong')}</div></div>
          ${pill('62px', 24)}
        </div>
        <div class="wal-deck">
          ${Array.from({ length: 3 }, () => `
            <div class="sk-wal-card">
              <div class="flex just-b items-c">${line('62%', 'sk-line-xs')}${pill('14px', 14)}</div>
              <div>${line('76%', 'sk-line-md sk-strong')}<div class="mt-4">${line('50%', 'sk-line-xs')}</div></div>
            </div>
          `).join('')}
        </div>
        ${rows(3, 'wallet')}
      </div>
    `;
  }

  function pageSavings() {
    return `
      <div class="flex col g-10 sk-page">
        <div class="card-titanium flex just-b items-c">
          <div class="f1">${line('34%', 'sk-line-xs')}<div class="mt-4">${line('56%', 'sk-line-xl sk-strong')}</div><div class="mt-4">${line('42%', 'sk-line-xs')}</div></div>
          ${pill('64px', 18)}
        </div>
        ${rows(3, 'goal')}
      </div>
    `;
  }

  function pageDebts() {
    return `
      <div class="flex col g-10 sk-page">
        <div class="grid-2">
          ${Array.from({ length: 2 }, () => `
            <div class="bento-tile">
              <div class="sk sk-ico-sm"></div>
              <div class="f1">${line('44%', 'sk-line-xs')}<div class="mt-4">${line('74%', 'sk-line-sm sk-strong')}</div></div>
            </div>
          `).join('')}
        </div>
        ${seg(3)}
        ${rows(3, 'debt')}
      </div>
    `;
  }

  function pageMap() {
    return `
      <div class="map-fullscreen sk-page">
        <div class="sk-map-overlay" style="z-index:2;">
          <div class="sk-map-grid"></div>
          <div class="sk sk-map-shimmer"></div>
          <div class="sk sk-map-pin sk-strong" style="left:22%;top:28%;"></div>
          <div class="sk sk-map-pin" style="left:58%;top:24%;"></div>
          <div class="sk sk-map-pin sk-strong" style="left:40%;top:42%;"></div>
        </div>
        <div class="map-top-overlay">
          <div class="map-glass-bar">
            ${pill('28px', 28)}
            <div class="sk sk-pill f1" style="height:22px;"></div>
            ${pill('28px', 28)}
            ${pill('28px', 28)}
          </div>
          <div class="scroll-x g-4">
            ${pill('68px', 22)}${pill('48px', 22)}${pill('72px', 22)}${pill('64px', 22)}
          </div>
        </div>
        <div class="map-bottom-dock" style="height:46%;">
          <div class="map-dock-handle">
            <div class="ubs-pill" style="margin-bottom:5px;"></div>
            <div class="flex items-c just-b">${line('42%', 'sk-line-sm')}${line('24%', 'sk-line-sm sk-strong')}</div>
          </div>
          <div class="map-dock-list" style="padding-top:8px;">
            <div class="grid-3 mb-8">
              ${Array.from({ length: 3 }, () => `<div class="kpi-tile">${line('54%', 'sk-line-xs')}<div class="mt-4">${line('72%', 'sk-line-sm sk-strong')}</div></div>`).join('')}
            </div>
            ${rows(2, 'mapLoc')}
          </div>
        </div>
      </div>
    `;
  }

  function pageJournal() {
    return `
      <div class="flex col g-8 sk-page">
        <div class="card-titanium flex items-c just-b" style="padding:11px 13px;">
          ${line('74px', 'sk-line-md sk-strong')}
          <div class="flex items-c g-4">${pill('40px', 16)}${pill('40px', 16)}${pill('32px', 16)}</div>
        </div>
        <div class="sk sk-pill" style="width:100%;height:28px;"></div>
        ${seg(4)}
        ${seg(8)}
        ${rows(4, 'journal')}
      </div>
    `;
  }

  function pageSettings() {
    return `
      <div class="flex col g-10 sk-page">
        <div class="card flex items-c g-10" style="padding:10px 12px;">
          <div class="sk sk-circle sk-strong" style="width:40px;height:40px;"></div>
          <div class="f1">${line('44%', 'sk-line-md sk-strong')}<div class="mt-4">${line('58%', 'sk-line-xs')}</div></div>
          ${pill('46px', 24)}
        </div>
        <div>
          <div class="mb-4">${line('58px', 'sk-line-xs')}</div>
          <div class="card" style="padding:4px 10px;">
            ${Array.from({ length: 5 }, (_, i) => `
              <div class="flex items-c g-8" style="padding:8px 2px;${i > 0 ? 'border-top:1px solid var(--border);' : ''}">
                <div class="sk sk-ico-sm"></div>
                <div class="f1">${line(['36%', '32%', '28%', '40%', '34%'][i], 'sk-line-sm')}</div>
                ${pill('24px', 12)}
              </div>
            `).join('')}
          </div>
        </div>
        <div class="card">
          <div class="flex just-b items-c mb-8">${line('40%', 'sk-line')}${seg(2, 'width:110px;')}</div>
          <div class="theme-grid">
            ${Array.from({ length: 6 }, () => `<div class="sk" style="height:44px;border-radius:12px;"></div>`).join('')}
          </div>
        </div>
      </div>
    `;
  }

  function pageInstallments() {
    return `
      <div class="flex col g-8 sk-page">
        <div class="card-titanium">
          <div class="flex just-b items-c">${pill('94px', 14)}<div class="flex g-4">${pill('54px', 16)}${pill('54px', 18)}</div></div>
          <div class="flex just-b items-c mt-6">
            ${line('52%', 'sk-line-xl sk-strong')}
            ${line('62px', 'sk-line-sm')}
          </div>
          <div class="flex just-b mt-6">${line('36%', 'sk-line-xs')}${line('28%', 'sk-line-xs')}</div>
        </div>
        <div class="card" style="padding:9px 11px;">
          <div class="flex just-b mb-6">${line('44%', 'sk-line')}${line('24%', 'sk-line-xs')}</div>
          <div class="inst-fc-grid">
            ${[82, 82, 60, 40, 20].map((h) => `<div class="inst-fc-col">${line('26px', 'sk-line-xs')}<div class="sk" style="width:100%;height:${Math.round(h * 0.36)}px;border-radius:6px;"></div>${line('18px', 'sk-line-xs')}</div>`).join('')}
          </div>
        </div>
        ${seg(4)}
        ${rows(3, 'budget')}
      </div>
    `;
  }

  const PAGE_BUILDERS = {
    dashboard: pageDashboard,
    transactions: pageTransactions,
    calendar: pageCalendar,
    stats: pageStats,
    budget: pageBudget,
    wallets: pageWallets,
    savings: pageSavings,
    debts: pageDebts,
    installments: pageInstallments,
    map: pageMap,
    journal: pageJournal,
    settings: pageSettings
  };

  function renderFor(pageId) {
    const fn = PAGE_BUILDERS[pageId] || PAGE_BUILDERS.dashboard;
    return fn();
  }

  /* ── Async Widget Wireframes ── */
  function ocrPillHTML(msg = 'Đang quét hóa đơn...') {
    return `
      <div class="wiz-ocr-badge sk-ocr-box" id="wiz-ocr-pill">
        <div class="sk sk-circle sk-strong" style="width:14px;height:14px;"></div>
        <span class="t-2xs fw-7">${msg}</span>
        <div class="sk sk-pill" style="width:42px;height:8px;"></div>
      </div>
    `;
  }

  function mapTileOverlayHTML() {
    return `
      <div class="sk-map-overlay" id="map-tile-skeleton">
        <div class="sk-map-grid"></div>
        <div class="sk sk-map-shimmer"></div>
      </div>
    `;
  }

  function statsBodyHTML(period = 'month', chartTab = 'line') {
    return `
      <div class="card-titanium flex items-c just-b g-10">
        <div class="f1 flex items-c g-10">
          <div class="f1">${line('48%', 'sk-line-xs')}<div class="mt-4">${line('84%', 'sk-line-lg sk-strong')}</div></div>
          <div style="width:1px;height:26px;background:var(--border);"></div>
          <div class="f1">${line('48%', 'sk-line-xs')}<div class="mt-4">${line('74%', 'sk-line-md sk-strong')}</div></div>
        </div>
        <div class="sk sk-circle sk-strong" style="width:38px;height:38px;"></div>
      </div>
      <div class="grid-3">
        ${Array.from({ length: 3 }, () => `<div class="card" style="padding:8px 9px;">${line('44%', 'sk-line-xs')}<div class="mt-4">${line('68%', 'sk-line-sm sk-strong')}</div></div>`).join('')}
      </div>
      <div class="card">
        <div class="flex items-c just-b mb-6">${line('28%', 'sk-line')}${pill('90px', 20)}</div>
        ${bars(chartTab === 'bar' ? 4 : 7)}
      </div>
      <div class="card">
        <div class="mb-8">${line('28%', 'sk-line')}</div>
        <div class="flex items-c g-10">
          <div class="sk sk-circle" style="width:94px;height:94px;"></div>
          <div class="f1 flex col g-6">${line('88%', 'sk-line-sm')}${line('72%', 'sk-line-sm')}${line('80%', 'sk-line-sm')}</div>
        </div>
      </div>
      ${period === 'work' ? rows(3, 'tx') : ''}
    `;
  }

  function chartCardHTML(barCount = 7) {
    return `<div class="sk-page">${bars(barCount)}</div>`;
  }

  /* ── Scoped Container Swapper (Facebook Feed Shimmer -> Reveal) ── */
  function swap(targetOrId, skelHtml, applyLiveFn, opts = {}) {
    const el = typeof targetOrId === 'string' ? document.getElementById(targetOrId) : targetOrId;
    if (!el || typeof applyLiveFn !== 'function') return Promise.resolve(false);

    const seq = (el._skSeq || 0) + 1;
    el._skSeq = seq;
    if (el._skTimer) {
      clearTimeout(el._skTimer);
      el._skTimer = null;
    }
    if (el._skResolve) {
      const donePrev = el._skResolve;
      el._skResolve = null;
      donePrev(false);
    }

    const delay = opts.immediate || reducedMotion() ? 0 : (opts.delay ?? FILTER_DELAY);
    if (delay <= 0) {
      applyLiveFn(el);
      el.classList?.remove('sk-reveal');
      el.classList?.add('sk-reveal');
      return Promise.resolve(true);
    }

    el.innerHTML = skelHtml;
    return new Promise((resolve) => {
      el._skResolve = resolve;
      el._skTimer = setTimeout(() => {
        el._skTimer = null;
        if (el._skResolve === resolve) el._skResolve = null;
        if (el._skSeq !== seq || el.isConnected === false) {
          resolve(false);
          return;
        }
        el.innerHTML = '';
        applyLiveFn(el);
        el.classList?.remove('sk-reveal');
        void el.offsetWidth;
        el.classList?.add('sk-reveal');
        resolve(true);
      }, delay);
    });
  }

  /* ── ~2s Startup Splash Screen Controller ── */
  let splashDone = false;

  function setSplashMessage(msg) {
    const el = document.getElementById('fm-splash-msg');
    if (el && msg) el.textContent = msg;
  }

  function dismissNow() {
    const el = document.getElementById('fm-splash');
    splashDone = true;
    if (!el) return;
    el.classList.add('is-leaving');
    setTimeout(() => { el.remove?.(); }, 380);
  }

  function finish({ minMs = SPLASH_MS, onBeforeHide } = {}) {
    const el = document.getElementById('fm-splash');
    if (!el || splashDone) {
      onBeforeHide?.();
      return Promise.resolve();
    }

    const t0 = typeof window.__FM_SPLASH_T0 === 'number' ? window.__FM_SPLASH_T0 : Date.now();
    const effectiveMin = reducedMotion() ? Math.min(minMs, 650) : minMs;
    const elapsed = Date.now() - t0;
    const remain = Math.max(0, effectiveMin - elapsed);

    if (remain > 450) {
      setTimeout(() => setSplashMessage('Đồng bộ ví & giao dịch...'), Math.min(450, Math.round(remain * 0.45)));
    }

    return new Promise((resolve) => {
      setTimeout(() => {
        setSplashMessage('Sẵn sàng');
        onBeforeHide?.();
        requestAnimationFrame(() => {
          dismissNow();
          resolve();
        });
      }, remain);
    });
  }

  FM.skeleton = {
    SPLASH_MS,
    PAGE_DELAY,
    FILTER_DELAY,
    pageDelay,
    reducedMotion,
    line,
    pill,
    seg,
    bars,
    rowCard,
    rows,
    renderFor,
    ocrPillHTML,
    mapTileOverlayHTML,
    statsBodyHTML,
    chartCardHTML,
    swap
  };

  FM.splash = {
    DURATION_MS: SPLASH_MS,
    setMessage: setSplashMessage,
    finish,
    dismissNow
  };
})(window.FM = window.FM || {});
