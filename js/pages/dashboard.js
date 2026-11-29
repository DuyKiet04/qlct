/* =========================================================
   01. Dashboard — 3-Face Hero Deck, Skins, Templates + Undo, Copilot & Customizer
   ========================================================= */
(function (FM) {
  const WIDGET_META = {
    templates:  { label: 'Mẫu ghi nhanh 1 chạm', ico: 'fa-bolt' },
    copilot:    { label: 'Cảnh báo Smart Copilot', ico: 'fa-wand-magic-sparkles' },
    pace:       { label: 'Nhịp chi tháng & Nghĩa vụ', ico: 'fa-gauge-high' },
    categories: { label: 'Phân bổ chi tháng', ico: 'fa-chart-bar' },
    cashflow:   { label: 'Biểu đồ dòng tiền 7 ngày', ico: 'fa-wave-square' },
    recent:     { label: 'Giao dịch gần đây', ico: 'fa-clock-rotate-left' }
  };
  const DEFAULT_ORDER = ['templates', 'copilot', 'pace', 'categories', 'cashflow', 'recent'];

  function openDashCustomizerSheet() {
    const s = FM.state.settings;
    const widgets = { templates: true, copilot: true, pace: true, categories: true, cashflow: true, recent: true, ...(FM.state.prefs?.dashWidgets || {}) };
    let order = Array.isArray(FM.state.prefs?.dashOrder) && FM.state.prefs.dashOrder.length === DEFAULT_ORDER.length
      ? [...FM.state.prefs.dashOrder]
      : [...DEFAULT_ORDER];

    const renderBody = () => `
      <div class="field">
        <label class="field-lbl">Chất liệu Thẻ Hero</label>
        <div class="scroll-x g-6">
          ${Object.values(FM.CARD_SKINS || {}).map((sk) => `
            <button type="button" class="skin-chip ${(s.cardSkin || 'default') === sk.id ? 'active' : ''}" data-dcskin="${sk.id}">
              <span class="skin-swatch" style="background:${sk.bg}"></span>
              <span>${sk.name}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="card flex items-c just-b mb-8" style="padding:8px 10px;">
        <div>
          <div class="t-xs fw-7">Mật độ hiển thị</div>
          <div class="t-2xs c-3">Siêu gọn (nhiều thông tin) hoặc Thoáng (chữ to hơn)</div>
        </div>
        <div class="tx-seg-ctrl tx-seg-sm" data-segkey="dc-density" style="grid-template-columns:repeat(2,minmax(0,1fr));width:132px;">
          <button type="button" class="tx-seg-btn ${s.density !== 'cozy' ? 'active' : ''}" data-dcden="compact">Gọn</button>
          <button type="button" class="tx-seg-btn ${s.density === 'cozy' ? 'active' : ''}" data-dcden="cozy">Thoáng</button>
        </div>
      </div>

      <div class="field" style="margin-bottom:0">
        <label class="field-lbl">Ẩn / Hiện &amp; Thứ tự mục Trang chủ</label>
        <div class="flex col g-6">
          ${order.map((k, idx) => {
            const meta = WIDGET_META[k] || { label: k, ico: 'fa-cube' };
            const on = widgets[k] !== false;
            return `
              <div class="card flex items-c just-b g-6" style="padding:7px 9px;">
                <div class="flex items-c g-6 f1" style="min-width:0">
                  <i class="fa-solid ${meta.ico} c-brand t-xs"></i>
                  <span class="t-xs fw-7 ellipsis">${meta.label}</span>
                </div>
                <div class="flex items-c g-4">
                  <button type="button" class="btn btn-soft btn-xs" data-wmove="${idx}:-1" ${idx === 0 ? 'disabled' : ''} style="padding:2px 6px;"><i class="fa-solid fa-arrow-up"></i></button>
                  <button type="button" class="btn btn-soft btn-xs" data-wmove="${idx}:1" ${idx === order.length - 1 ? 'disabled' : ''} style="padding:2px 6px;"><i class="fa-solid fa-arrow-down"></i></button>
                  <button type="button" class="switch ${on ? 'on' : ''}" data-wtog="${k}"></button>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      </div>
    `;

    FM.sheet.open({
      title: 'Tùy chỉnh Trang chủ',
      mode: 'medium',
      html: renderBody(),
      onMount: (body) => {
        const bind = () => {
          FM.micro?.bindLiquidSegs?.(body);
          body.querySelectorAll('[data-dcskin]').forEach((b) => {
            b.addEventListener('click', async () => {
              FM.sound.tap();
              await FM.store.setSetting('cardSkin', b.dataset.dcskin);
              body.innerHTML = renderBody();
              bind();
              FM.router.refresh();
            });
          });
          body.querySelectorAll('[data-dcden]').forEach((b) => {
            b.addEventListener('click', async () => {
              FM.sound.tap();
              await FM.store.setSetting('density', b.dataset.dcden);
              body.innerHTML = renderBody();
              bind();
              FM.router.refresh();
            });
          });
          body.querySelectorAll('[data-wtog]').forEach((b) => {
            b.addEventListener('click', () => {
              FM.sound.tap();
              const k = b.dataset.wtog;
              widgets[k] = widgets[k] === false;
              FM.store.savePrefs({ dashWidgets: { ...widgets } });
              body.innerHTML = renderBody();
              bind();
              FM.router.refresh();
            });
          });
          body.querySelectorAll('[data-wmove]').forEach((b) => {
            b.addEventListener('click', () => {
              const [i, dir] = b.dataset.wmove.split(':').map(Number);
              const target = i + dir;
              if (target < 0 || target >= order.length) return;
              FM.sound.tap();
              [order[i], order[target]] = [order[target], order[i]];
              FM.store.savePrefs({ dashOrder: [...order] });
              body.innerHTML = renderBody();
              bind();
              FM.router.refresh();
            });
          });
        };
        bind();
      }
    });
  }

  function openCreateTemplateSheet() {
    const expCats = FM.state.categories.filter((c) => c.type === 'expense');
    let autoGPS = true;
    let tplCoords = { lat: null, lng: null };
    const cachedGps = FM.util.getCachedGpsFix ? FM.util.getCachedGpsFix() : null;
    if (cachedGps) tplCoords = { lat: cachedGps.lat, lng: cachedGps.lng };

    const html = `
      <div class="field"><label class="field-lbl">Tên mẫu (VD: Cà phê sáng)</label><input type="text" class="input" id="qt-note" placeholder="Cà phê sáng..."></div>
      <div class="grid-2 field">
        <div><label class="field-lbl">Số tiền (₫)</label><input type="number" class="input" id="qt-amt" placeholder="35000"></div>
        <div>
          <label class="field-lbl">Danh mục</label>
          <select class="input" id="qt-cat">${expCats.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
        </div>
      </div>
      <div class="field">
        <label class="field-lbl">Ví mặc định</label>
        <select class="input" id="qt-wal">${FM.state.wallets.map((w) => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
      </div>
      <div class="field">
        <label class="field-lbl">Địa điểm dự phòng</label>
        <div class="flex g-4">
          <input type="text" class="input f1" id="qt-loc" value="${cachedGps?.location || ''}" placeholder="Tự lấy GPS hiện tại...">
          <button type="button" class="btn btn-soft btn-xs" id="qt-gps-btn" title="Lấy GPS"><i class="fa-solid fa-location-crosshairs"></i></button>
        </div>
      </div>
      <div class="card flex items-c just-b" style="padding:8px 10px;margin-bottom:0">
        <div>
          <div class="t-xs fw-7"><i class="fa-solid fa-location-dot c-brand"></i> Tự động lấy GPS khi bấm mẫu</div>
          <div class="t-2xs c-3">Tự gắn vị trí nơi bạn đang đứng mỗi lần chạm 1 giây</div>
        </div>
        <button type="button" class="switch on" id="qt-autogps-sw"></button>
      </div>
    `;
    FM.sheet.open({
      title: 'Tạo mẫu ghi nhanh',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: 'Lưu mẫu' }),
      onMount: (body, footer) => {
        const locInp = body.querySelector('#qt-loc');
        const gpsBtn = body.querySelector('#qt-gps-btn');
        let locDirty = false;
        locInp?.addEventListener('input', () => { locDirty = true; });

        const fetchLoc = async (force = false) => {
          if (gpsBtn) gpsBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin c-brand"></i>';
          const gps = await FM.util.captureCurrentLocation?.({ force, timeout: 6000 });
          if (gps && (!locDirty || force)) {
            tplCoords = { lat: gps.lat, lng: gps.lng };
            if (locInp) locInp.value = gps.location;
            if (gpsBtn) gpsBtn.innerHTML = '<i class="fa-solid fa-location-crosshairs c-inc"></i>';
          } else if (gpsBtn) {
            gpsBtn.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i>';
          }
        };
        if (!cachedGps) fetchLoc(false);

        gpsBtn?.addEventListener('click', () => { FM.sound.tap(); fetchLoc(true); });
        body.querySelector('#qt-autogps-sw')?.addEventListener('click', (e) => {
          FM.sound.tap();
          autoGPS = !autoGPS;
          e.currentTarget.classList.toggle('on', autoGPS);
        });

        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const note = body.querySelector('#qt-note').value.trim();
            const amount = Number(body.querySelector('#qt-amt').value);
            const categoryId = Number(body.querySelector('#qt-cat').value);
            const walletId = Number(body.querySelector('#qt-wal').value);
            if (!amount || amount <= 0) {
              FM.sound.error();
              FM.micro.toast('Nhập số tiền > 0');
              return false;
            }
            FM.store.saveQuickTemplate({
              note,
              amount,
              type: 'expense',
              categoryId,
              walletId,
              isWork: !!FM.util.getCategory(categoryId).isWork,
              autoGPS,
              location: (locInp?.value || '').trim(),
              lat: tplCoords.lat,
              lng: tplCoords.lng
            });
            FM.sound.success();
            FM.sheet.close();
            FM.micro.toast('Đã lưu mẫu ghi nhanh');
            FM.router.refresh();
          }
        });
      }
    });
  }

  function render() {
    const s = FM.state;
    const allTxs = FM.store.filteredTransactionsByWallet(s.transactions);
    const today = FM.util.todayISO();
    const curYM = today.slice(0, 7);

    const prevDate = new Date();
    prevDate.setMonth(prevDate.getMonth() - 1);
    const prevYM = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`;

    const monthTxs = allTxs.filter((t) => t.date && t.date.startsWith(curYM));
    const prevMonthTxs = allTxs.filter((t) => t.date && t.date.startsWith(prevYM));

    const monthIncome = monthTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const monthExpense = monthTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const prevExpense = prevMonthTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const todayExpense = allTxs.filter((t) => t.date === today && t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const workExpense = monthTxs.filter((t) => t.type === 'expense' && FM.util.isWorkTx(t)).reduce((a, b) => a + b.amount, 0);

    const assets = FM.store.totalAssets();
    const obligations = FM.store.getMonthObligations ? FM.store.getMonthObligations(curYM) : {
      totalObligations: 0, trueSafeAssets: assets, trueSafeDaily: 0, items: []
    };

    const monthBudgets = s.budgets.filter((b) => b.scope === 'category' || b.scope === 'monthly' || b.scope === 'work');
    const totalBudLim = monthBudgets.reduce((a, b) => a + (FM.store.getEffectiveBudgetLimit ? FM.store.getEffectiveBudgetLimit(b).effectiveLimit : Number(b.amount || 0)), 0);
    const totalBudSpent = monthBudgets.reduce((a, b) => a + FM.store.computeBudgetSpent(b, { useWalletFilter: true }), 0);
    const budLeft = Math.max(0, totalBudLim - totalBudSpent);

    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const dayOfMonth = now.getDate();
    const daysLeft = Math.max(1, daysInMonth - dayOfMonth + 1);
    const timePct = Math.round((dayOfMonth / daysInMonth) * 100);
    const paceBase = totalBudLim > 0 ? totalBudLim : (monthIncome > 0 ? monthIncome : monthExpense);
    const spendPct = paceBase > 0 ? Math.min(100, Math.round((monthExpense / paceBase) * 100)) : 0;
    const safeDaily = totalBudLim > 0 ? Math.max(0, Math.round(budLeft / daysLeft)) : obligations.trueSafeDaily;
    const paceStatus = spendPct > timePct + 12 ? { cls: 'danger', badge: 'badge-exp', lbl: 'Nhanh' }
                     : spendPct > timePct ? { cls: 'warn', badge: 'badge-warn', lbl: 'Cần chú ý' }
                     : { cls: '', badge: 'badge-inc', lbl: 'Ổn định' };

    let momChip = '<span class="badge" style="background:var(--surf-2);color:var(--text-2);">Mới</span>';
    if (prevExpense > 0) {
      const pct = Math.round(((monthExpense - prevExpense) / prevExpense) * 100);
      const isUp = pct > 0;
      momChip = `<span class="badge ${isUp ? 'badge-exp' : 'badge-inc'}">
        <i class="fa-solid ${isUp ? 'fa-arrow-trend-up' : 'fa-arrow-trend-down'}"></i> ${Math.abs(pct)}% vs T.trước
      </span>`;
    }

    const catTotals = {};
    monthTxs.filter((t) => t.type === 'expense').forEach((t) => {
      catTotals[t.categoryId] = (catTotals[t.categoryId] || 0) + t.amount;
    });
    const topCats = Object.entries(catTotals).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const segColors = ['#FF6B00', '#007AFF', '#34C759', '#5856D6'];
    const recentTxs = allTxs.slice(0, 5);
    const templates = FM.store.getQuickTemplates ? FM.store.getQuickTemplates() : [];
    const insights = FM.store.getOfflineCopilotInsights ? FM.store.getOfflineCopilotInsights() : [];
    const topInsight = insights[0] || null;

    // Hero Face 2 Metrics: Installments + Credit
    let instRemTotal = 0;
    let instActiveCount = 0;
    (s.installments || []).forEach((it) => {
      const d = FM.util.calcInstallmentDue ? FM.util.calcInstallmentDue(it) : { done: false, remMonths: 0 };
      if (!d.done) {
        instActiveCount += 1;
        instRemTotal += d.remMonths * (Number(it.monthlyAmount) || 0);
      }
    });
    const dueList = FM.pages.installments?.getDueList?.() || [];
    const creditWals = s.wallets.filter((w) => w.type === 'credit' && w.creditLimit > 0);
    const creditLimitSum = creditWals.reduce((a, w) => a + Number(w.creditLimit || 0), 0);

    // Hero Face 3 Metrics: Savings & Performance
    const saveRate = monthIncome > 0 ? Math.round(((monthIncome - monthExpense) / monthIncome) * 100) : 0;
    const goalSaved = s.goals.reduce((a, g) => a + Number(g.currentAmount || 0), 0);
    const goalTarget = s.goals.reduce((a, g) => a + Number(g.targetAmount || 0), 0);
    const goalPct = goalTarget > 0 ? Math.round((goalSaved / goalTarget) * 100) : 0;

    const mask = (txt, cls = '', id = '') => (FM.micro.maskableHTML ? FM.micro.maskableHTML(txt, cls, id) : `<span ${id ? `id="${id}"` : ''} class="${cls}">${txt}</span>`);
    const skin = s.settings.cardSkin || 'default';
    const hidden = s.settings.hideBalance;

    const quickNav = [
      { id: 'wallets',      ico: 'fa-wallet',           bg: 'rgba(52,199,89,0.14)',   ic: '#248A3D', lbl: 'Ví tiền' },
      { id: 'budget',       ico: 'fa-bullseye',         bg: 'rgba(255,107,0,0.14)',   ic: '#FF6B00', lbl: 'Ngân sách' },
      { id: 'savings',      ico: 'fa-piggy-bank',       bg: 'rgba(88,86,214,0.14)',   ic: '#5856D6', lbl: 'Tiết kiệm' },
      { id: 'debts',        ico: 'fa-handshake',        bg: 'rgba(255,59,48,0.14)',   ic: '#FF3B30', lbl: 'Khoản nợ' },
      { id: 'installments', ico: 'fa-credit-card',      bg: 'rgba(255,107,0,0.14)',   ic: '#FF6B00', lbl: 'Trả góp' },
      { id: 'calendar',     ico: 'fa-calendar-days',    bg: 'rgba(255,149,0,0.15)',   ic: '#FF9500', lbl: 'Lịch' },
      { id: 'map',          ico: 'fa-map-location-dot', bg: 'rgba(0,122,255,0.14)',   ic: '#007AFF', lbl: 'Google Map' },
      { id: 'journal',      ico: 'fa-book-open',        bg: 'rgba(255,149,0,0.15)',   ic: '#D97706', lbl: 'Nhật ký' },
      { id: 'stats',        ico: 'fa-briefcase',        bg: 'rgba(120,120,128,0.14)', ic: '#48484E', lbl: 'Đi làm' }
    ];

    const widgetsCfg = { templates: true, copilot: true, pace: true, categories: true, cashflow: true, recent: true, ...(s.prefs?.dashWidgets || {}) };
    const order = Array.isArray(s.prefs?.dashOrder) && s.prefs.dashOrder.length === DEFAULT_ORDER.length ? s.prefs.dashOrder : DEFAULT_ORDER;

    const widgetBlocks = {
      templates: `
        <div class="scroll-x g-6">
          <button type="button" class="q-tpl-chip" id="dash-add-tpl-btn" style="background:var(--brand-tint);border-color:transparent;color:var(--brand);">
            <i class="fa-solid fa-bolt"></i>
            <span>+ Mẫu nhanh</span>
          </button>
          ${templates.map((t, idx) => {
            const cat = FM.util.getCategory(t.categoryId);
            return `
              <button type="button" class="q-tpl-chip" data-runtpl="${idx}" title="Chạm để ghi ngay">
                <span class="ico-box ico-box-sm" style="width:20px;height:20px;border-radius:99px;font-size:9px;background:${cat.color};color:${cat.iconColor};">
                  ${FM.util.renderIcon(cat.emoji, cat.iconColor)}
                </span>
                <span>${t.note || cat.name}</span>
                <span class="q-tpl-amt">-${FM.util.fmtShort(t.amount)}</span>
              </button>
            `;
          }).join('')}
        </div>
      `,
      copilot: topInsight ? `
        <button type="button" class="copilot-strip is-${topInsight.level}" data-go="${topInsight.page}">
          <div class="ico-box ico-box-sm" style="background:${topInsight.level === 'danger' ? 'var(--exp)' : topInsight.level === 'warn' ? 'var(--warn)' : 'var(--inc)'};color:#fff;">
            <i class="fa-solid ${topInsight.icon}"></i>
          </div>
          <div class="f1" style="min-width:0">
            <div class="t-xs fw-8 ellipsis">${topInsight.title}</div>
            <div class="t-2xs c-2 ellipsis">${topInsight.detail}</div>
          </div>
          <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
        </button>
      ` : '',
      pace: (paceBase > 0 || obligations.totalObligations > 0) ? `
        <div class="card" style="padding:10px 12px;">
          <div class="flex items-c just-b mb-6">
            <div class="sec-title"><i class="fa-solid fa-gauge-high"></i> Nhịp chi tháng</div>
            <span class="badge ${paceStatus.badge}">${paceStatus.lbl} · ${spendPct}%</span>
          </div>
          ${paceBase > 0 ? `
            <div class="pace-bar">
              <div class="pace-fill ${paceStatus.cls}" style="width:${spendPct}%"></div>
              <div class="pace-marker" style="left:${timePct}%"></div>
            </div>
          ` : ''}
          <div class="flex just-b t-2xs c-3 mt-6">
            <span>Ngày ${dayOfMonth}/${daysInMonth}</span>
            <span class="num">${FM.util.fmtShort(safeDaily, true)}/ngày (${daysLeft}N)</span>
          </div>
          ${obligations.totalObligations > 0 ? `
            <div class="flex just-b items-c t-2xs mt-6" style="padding-top:6px;border-top:1px solid var(--border);">
              <span class="c-2"><i class="fa-regular fa-calendar-check c-brand"></i> Nghĩa vụ tháng còn (${obligations.items.length})</span>
              <span class="fw-8 num c-exp">-${FM.util.fmtShort(obligations.totalObligations, true)}</span>
            </div>
          ` : ''}
        </div>
      ` : '',
      categories: topCats.length ? `
        <div class="card">
          <div class="sec-hd">
            <div class="sec-title"><i class="fa-solid fa-chart-bar"></i> Chi tháng</div>
            <button class="sec-link" data-go="stats">Thống kê</button>
          </div>
          <div class="seg-bar mb-8">
            ${topCats.map(([cid, amt], i) => {
              const w = monthExpense > 0 ? Math.max(4, Math.round((amt / monthExpense) * 100)) : 25;
              return `<div class="seg-slice" style="width:${w}%;background:${segColors[i % segColors.length]}"></div>`;
            }).join('')}
          </div>
          <div class="grid-2 g-6">
            ${topCats.map(([cid, amt], i) => {
              const c = FM.util.getCategory(cid);
              const pct = monthExpense > 0 ? Math.round((amt / monthExpense) * 100) : 0;
              return `
                <div class="flex items-c just-b t-xs">
                  <span class="flex items-c g-4 ellipsis">
                    <span style="width:7px;height:7px;border-radius:50%;background:${segColors[i % segColors.length]};flex-shrink:0;"></span>
                    <span class="ellipsis">${c.name}</span>
                  </span>
                  <span class="fw-7 num">${pct}%</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : '',
      cashflow: `
        <div class="card">
          <div class="sec-hd">
            <div class="sec-title"><i class="fa-solid fa-wave-square"></i> Dòng tiền 7 ngày</div>
            <button class="sec-link" data-go="map">Google Maps</button>
          </div>
          <div class="chart-box chart-box-sm"><canvas id="dash-cashflow-chart"></canvas></div>
        </div>
      `,
      recent: `
        <div>
          <div class="sec-hd">
            <div class="sec-title"><i class="fa-solid fa-clock-rotate-left"></i> Gần đây</div>
            <button class="sec-link" data-go="transactions">Tất cả</button>
          </div>
          ${recentTxs.length ? `
            <div id="dash-recent-list">
              ${recentTxs.map((t) => FM.pages.transactions.renderRow(t)).join('')}
            </div>
          ` : `<div class="card empty-box"><div class="empty-ico"><i class="fa-solid fa-receipt"></i></div><div class="t-xs">Chưa có giao dịch</div></div>`}
        </div>
      `
    };

    return `
      <div class="flex col g-10">
        <!-- 3-Face Titanium Swipeable Hero Card -->
        <div class="card-titanium" data-card-skin="${skin}">
          <div class="hero-deck-track" id="dash-hero-track">
            <!-- Face 1: Tổng tài sản -->
            <div class="hero-deck-slide">
              <div class="flex items-c just-b">
                <span class="t-2xs fw-6" style="opacity:0.75;letter-spacing:0.04em;text-transform:uppercase;">
                  <i class="fa-solid fa-vault"></i> Tổng tài sản
                </span>
                <div class="flex items-c g-6">
                  ${momChip}
                  <button type="button" id="dash-eye-btn" class="t-xs" style="opacity:0.85;padding:2px 5px;" title="Ẩn/hiện (Chạm giữ số để xem lướt)">
                    <i class="fa-regular ${hidden ? 'fa-eye-slash' : 'fa-eye'}"></i>
                  </button>
                </div>
              </div>
              <div class="mt-4">${mask(FM.util.fmt(assets, false), 't-3xl fw-8 num', 'dash-assets-val')}</div>
              <div class="flex items-c just-b t-2xs mt-2 c-2">
                <span>Khả dụng ròng: ${mask(FM.util.fmtShort(obligations.trueSafeAssets, false), `fw-8 num ${obligations.trueSafeAssets >= 0 ? 'c-1' : 'c-exp'}`)}</span>
                <span>An toàn: <strong class="num c-inc">${FM.util.fmtShort(safeDaily, true)}/N</strong></span>
              </div>
              <div class="grid-2 mt-8">
                <div class="dash-stat-box">
                  <div class="t-2xs c-2"><i class="fa-solid fa-circle-arrow-down c-inc"></i> Thu tháng</div>
                  <div class="mt-2">${mask(`+${FM.util.fmt(monthIncome, false)}`, 't-sm fw-8 num c-inc')}</div>
                </div>
                <div class="dash-stat-box">
                  <div class="t-2xs c-2"><i class="fa-solid fa-circle-arrow-up c-exp"></i> Chi tháng</div>
                  <div class="mt-2">${mask(`-${FM.util.fmt(monthExpense, false)}`, 't-sm fw-8 num c-exp')}</div>
                </div>
              </div>
            </div>

            <!-- Face 2: Trả góp & Tín dụng -->
            <div class="hero-deck-slide">
              <div class="flex items-c just-b">
                <span class="t-2xs fw-6" style="opacity:0.75;letter-spacing:0.04em;text-transform:uppercase;">
                  <i class="fa-solid fa-credit-card"></i> Trả góp &amp; Tín dụng
                </span>
                <button type="button" class="sec-link" data-go="installments">Chi tiết</button>
              </div>
              <div class="mt-4">${mask(FM.util.fmt(instRemTotal, false), 't-3xl fw-8 num c-exp')}</div>
              <div class="flex items-c just-b t-2xs mt-2 c-2">
                <span>${instActiveCount} hợp đồng đang góp</span>
                <span>${creditLimitSum ? `Hạn mức thẻ: ${FM.util.fmtShort(creditLimitSum, true)}` : `Sắp hạn: ${dueList.length} kỳ`}</span>
              </div>
              <div class="grid-2 mt-8">
                <div class="dash-stat-box">
                  <div class="t-2xs c-2"><i class="fa-solid fa-bell c-warn"></i> Kỳ tháng này</div>
                  <div class="t-sm fw-8 num mt-2 c-exp">-${FM.util.fmt(obligations.instTotal, true)}</div>
                </div>
                <div class="dash-stat-box">
                  <div class="t-2xs c-2"><i class="fa-solid fa-calendar-check c-info"></i> Nợ &amp; Định kỳ</div>
                  <div class="t-sm fw-8 num mt-2">${FM.util.fmtShort(obligations.debtTotal + obligations.recTotal, true)}</div>
                </div>
              </div>
            </div>

            <!-- Face 3: Tích lũy & Hiệu suất -->
            <div class="hero-deck-slide">
              <div class="flex items-c just-b">
                <span class="t-2xs fw-6" style="opacity:0.75;letter-spacing:0.04em;text-transform:uppercase;">
                  <i class="fa-solid fa-seedling"></i> Hiệu suất tích lũy
                </span>
                <button type="button" class="sec-link" data-go="savings">Quỹ tiết kiệm</button>
              </div>
              <div class="t-3xl fw-8 num mt-4 ${saveRate >= 20 ? 'c-inc' : saveRate > 0 ? 'c-warn' : 'c-exp'}">${saveRate}% dư/thu</div>
              <div class="flex items-c just-b t-2xs mt-2 c-2">
                <span>Tiến độ ${s.goals.length} quỹ: <strong class="c-1">${goalPct}%</strong></span>
                <span>Chi đi làm: <strong class="num">${FM.util.fmtShort(workExpense, true)}</strong></span>
              </div>
              <div class="grid-2 mt-8">
                <div class="dash-stat-box">
                  <div class="t-2xs c-2"><i class="fa-solid fa-piggy-bank c-brand"></i> Đã tích lũy</div>
                  <div class="mt-2">${mask(FM.util.fmt(goalSaved, false), 't-sm fw-8 num c-inc')}</div>
                </div>
                <div class="dash-stat-box">
                  <div class="t-2xs c-2"><i class="fa-solid fa-bullseye c-info"></i> Mục tiêu</div>
                  <div class="mt-2">${mask(FM.util.fmt(goalTarget, false), 't-sm fw-8 num')}</div>
                </div>
              </div>
            </div>
          </div>

          <div class="hero-dots" id="dash-hero-dots">
            <button type="button" class="hero-dot active" aria-label="Tài sản"></button>
            <button type="button" class="hero-dot" aria-label="Trả góp"></button>
            <button type="button" class="hero-dot" aria-label="Tích lũy"></button>
          </div>
        </div>

        <!-- Bento 2x2 Smart Pulse -->
        <div class="grid-2">
          <button class="bento-tile" data-go="transactions">
            <div class="ico-box ico-box-sm" style="background:var(--exp-bg);color:var(--exp)"><i class="fa-solid fa-fire"></i></div>
            <div class="f1" style="min-width:0">
              <div class="t-2xs c-3">Hôm nay</div>
              <div class="t-sm fw-8 num c-exp ellipsis">-${FM.util.fmtShort(todayExpense, true)}</div>
            </div>
          </button>
          <button class="bento-tile" data-go="budget">
            <div class="ico-box ico-box-sm" style="background:var(--inc-bg);color:var(--inc)"><i class="fa-solid fa-bullseye"></i></div>
            <div class="f1" style="min-width:0">
              <div class="t-2xs c-3">Ngân sách còn</div>
              <div class="t-sm fw-8 num ellipsis">${totalBudLim ? FM.util.fmtShort(budLeft, true) : 'Chưa đặt'}</div>
            </div>
          </button>
          <button class="bento-tile" data-go="stats" data-qstats="work">
            <div class="ico-box ico-box-sm" style="background:var(--info-bg);color:var(--info)"><i class="fa-solid fa-briefcase"></i></div>
            <div class="f1" style="min-width:0">
              <div class="t-2xs c-3">Đi làm tháng</div>
              <div class="t-sm fw-8 num ellipsis">-${FM.util.fmtShort(workExpense, true)}</div>
            </div>
          </button>
          <button class="bento-tile" data-go="savings">
            <div class="ico-box ico-box-sm" style="background:var(--violet-bg);color:var(--violet)"><i class="fa-solid fa-piggy-bank"></i></div>
            <div class="f1" style="min-width:0">
              <div class="t-2xs c-3">Mục tiêu</div>
              <div class="t-sm fw-8 num ellipsis">${s.goals.length} quỹ</div>
            </div>
          </button>
        </div>

        <!-- Quick Dock -->
        <div class="scroll-x g-6">
          ${(() => {
            const badges = FM.store.getPageBadges ? FM.store.getPageBadges() : {};
            return quickNav.map((q) => {
              const badgeKey = q.lbl === 'Đi làm' ? 'work' : q.id;
              const badgeHtml = FM.util.renderCountBadge ? FM.util.renderCountBadge(badges[badgeKey], 'dock') : '';
              return `
                <button class="quick-pill-btn" data-go="${q.id}" data-qstats="${q.lbl === 'Đi làm' ? 'work' : ''}">
                  <div class="qd-ico-wrap">
                    <div class="ico-box ico-box-sm" style="background:${q.bg};color:${q.ic}"><i class="fa-solid ${q.ico}"></i></div>
                    ${badgeHtml}
                  </div>
                  <span>${q.lbl}</span>
                </button>
              `;
            }).join('');
          })()}
        </div>

        ${(() => {
          if (!dueList.length) return '';
          const top = dueList[0];
          const isLate = top.m.status.daysDiff <= 0;
          return `
            <div class="card flex items-c just-b g-8" data-go="installments" style="padding:9px 11px;border-color:${isLate ? 'var(--exp)' : 'var(--warn)'};background:${isLate ? 'var(--exp-bg)' : 'var(--warn-bg)'};">
              <div class="ico-box ico-box-sm" style="background:${isLate ? 'var(--exp)' : 'var(--warn)'};color:#fff;">
                <i class="fa-solid ${isLate ? 'fa-triangle-exclamation' : 'fa-bell'}"></i>
              </div>
              <div class="f1" style="min-width:0">
                <div class="t-xs fw-8 ellipsis">${top.m.status.lbl}: ${top.item.title}</div>
                <div class="t-2xs c-2 num ellipsis">Kỳ ${top.m.paidMonths + 1}/${top.m.totalMonths} · ${FM.util.fmtShort(top.m.monthlyAmount, true)}${dueList.length > 1 ? ` · +${dueList.length - 1} khoản` : ''}</div>
              </div>
              <button type="button" class="btn btn-primary btn-xs" data-dashpayinst="${top.item.id}" style="flex-shrink:0">Đóng</button>
            </div>
          `;
        })()}

        <!-- Modular User-Ordered Dashboard Widgets -->
        ${order.map((k) => (widgetsCfg[k] !== false ? (widgetBlocks[k] || '') : '')).join('')}

        <!-- Customize Dashboard Bar -->
        <div class="flex just-c mt-2">
          <button type="button" class="pill" id="dash-customize-btn" style="font-size:10px;padding:4px 12px;">
            <i class="fa-solid fa-sliders c-brand"></i> Tùy chỉnh Trang chủ &amp; Giao diện Thẻ
          </button>
        </div>
      </div>
    `;
  }

  function mount() {
    if (!FM.state.settings.hideBalance) {
      const valEl = document.getElementById('dash-assets-val');
      if (valEl) FM.micro.countUp(valEl, FM.store.totalAssets(), ' ₫');
    }

    FM.micro.bindHeroDeck?.(document.getElementById('dash-hero-track'), document.getElementById('dash-hero-dots'));

    document.getElementById('dash-eye-btn')?.addEventListener('click', async () => {
      FM.sound.tap();
      await FM.store.setSetting('hideBalance', !FM.state.settings.hideBalance);
      FM.router.refresh();
    });

    document.getElementById('dash-customize-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      openDashCustomizerSheet();
    });

    document.getElementById('dash-add-tpl-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      openCreateTemplateSheet();
    });

    document.querySelectorAll('[data-runtpl]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const list = FM.store.getQuickTemplates ? FM.store.getQuickTemplates() : [];
        const tpl = list[Number(btn.dataset.runtpl)];
        if (!tpl) return;
        FM.sound.coin();

        const useAutoGps = tpl.autoGPS !== false;
        const cachedGps = useAutoGps ? FM.util.getCachedGpsFix?.() : null;
        const initLat = cachedGps?.lat ?? tpl.lat ?? null;
        const initLng = cachedGps?.lng ?? tpl.lng ?? null;
        const initLoc = cachedGps?.location || tpl.location || '';

        const savedId = await FM.store.saveTransaction({
          type: tpl.type || 'expense',
          amount: Number(tpl.amount),
          categoryId: Number(tpl.categoryId),
          walletId: Number(tpl.walletId) || (FM.state.wallets[0]?.id || 1),
          date: FM.util.todayISO(),
          time: FM.util.nowTime(),
          note: tpl.note || FM.util.getCategory(tpl.categoryId).name,
          location: initLoc,
          lat: initLat,
          lng: initLng,
          isWork: !!tpl.isWork
        });
        const label = tpl.note || FM.util.getCategory(tpl.categoryId).name;
        const undoOpts = {
          duration: 4200,
          actionLabel: 'Hoàn tác',
          onAction: async () => {
            if (savedId) {
              await FM.store.deleteTransaction(savedId);
              FM.sound.del();
              FM.micro.toast('Đã hoàn tác');
              FM.router.refresh();
            }
          }
        };
        FM.micro.toast(`⚡ Đã ghi ${label} (-${FM.util.fmtShort(tpl.amount)})${initLoc ? ` · 📍 ${initLoc.split(',')[0]}` : ''}`, undoOpts);
        FM.router.refresh();

        if (useAutoGps && !cachedGps && savedId && FM.util.captureCurrentLocation) {
          FM.util.captureCurrentLocation({ timeout: 6500 }).then(async (gps) => {
            if (!gps) return;
            const attached = await FM.store.attachLocationToTransaction?.(savedId, gps);
            if (attached) {
              FM.micro.toast(`📍 ${label} · ${gps.location.split(',')[0]}`, undoOpts);
              if (FM.state.currentPage === 'dashboard') FM.router.refresh();
              else FM.nav?.updateHeader?.();
            }
          });
        }
      });
    });

    document.querySelectorAll('[data-dashpayinst]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        FM.sound.tap();
        const it = FM.state.installments.find((x) => Number(x.id) === Number(btn.dataset.dashpayinst));
        if (it) FM.pages.installments?.openPaySheet?.(it);
      });
    });

    document.querySelectorAll('[data-go]').forEach((el) => {
      el.addEventListener('click', () => {
        if (el.dataset.qstats === 'work') FM.pages.stats.setPeriod('work');
        FM.router.go(el.dataset.go);
      });
    });

    FM.swipeRow.bindAll(document.getElementById('dash-recent-list'), {
      onTap: (id) => { FM.sound.tap(); FM.pages.transactions.openDetail(id); },
      onEdit: (id) => FM.pages.addTransaction.open({ editId: id }),
      onEditCategory: (id) => FM.pages.transactions.openCategoryForTx(id),
      onDelete: async (id) => {
        const snapshot = FM.state.transactions.find((t) => Number(t.id) === Number(id));
        await FM.store.deleteTransaction(id);
        FM.router.refresh();
        FM.micro.toast('Đã xóa giao dịch', snapshot ? {
          duration: 4200,
          actionLabel: 'Hoàn tác',
          onAction: async () => {
            const { id: _oldId, createdAt: _c, ...rest } = snapshot;
            await FM.store.saveTransaction(rest);
            FM.sound.coin();
            FM.micro.toast('Đã khôi phục giao dịch');
            FM.router.refresh();
          }
        } : 2200);
      }
    });

    if (document.getElementById('dash-cashflow-chart')) {
      const labels = [], incSeries = [], expSeries = [];
      const allTxs = FM.store.filteredTransactionsByWallet(FM.state.transactions);
      for (let i = 6; i >= 0; i--) {
        const d = new Date();
        d.setDate(d.getDate() - i);
        const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        labels.push(`${d.getDate()}/${d.getMonth() + 1}`);
        incSeries.push(allTxs.filter((t) => t.date === iso && t.type === 'income').reduce((a, b) => a + b.amount, 0));
        expSeries.push(allTxs.filter((t) => t.date === iso && t.type === 'expense').reduce((a, b) => a + b.amount, 0));
      }
      FM.charts.renderCashflowLine('dash-cashflow-chart', labels, incSeries, expSeries);
    }
  }

  FM.pages.dashboard = { render, mount, openCreateTemplateSheet, openDashCustomizerSheet };
})(window.FM = window.FM || {});
