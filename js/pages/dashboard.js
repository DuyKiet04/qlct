/* =========================================================
   01. Dashboard — Titanium Hero + Segmented Bar + Editorial Bento
   ========================================================= */
(function (FM) {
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
    const workExpense = monthTxs.filter((t) => t.type === 'expense' && t.isWork).reduce((a, b) => a + b.amount, 0);

    const assets = FM.store.totalAssets();
    const netMonth = monthIncome - monthExpense;

    const monthBudgets = s.budgets.filter((b) => b.scope === 'category' || b.scope === 'monthly' || b.scope === 'work');
    const totalBudLim = monthBudgets.reduce((a, b) => a + Number(b.amount || 0), 0);
    const totalBudSpent = monthBudgets.reduce((a, b) => a + FM.store.computeBudgetSpent(b), 0);
    const budLeft = Math.max(0, totalBudLim - totalBudSpent);

    // Smart Pace & Safe-to-Spend / day (Copilot / Revolut style)
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const dayOfMonth = now.getDate();
    const daysLeft = Math.max(1, daysInMonth - dayOfMonth + 1);
    const timePct = Math.round((dayOfMonth / daysInMonth) * 100);
    const paceBase = totalBudLim > 0 ? totalBudLim : (monthIncome > 0 ? monthIncome : monthExpense);
    const spendPct = paceBase > 0 ? Math.min(100, Math.round((monthExpense / paceBase) * 100)) : 0;
    const safeDaily = totalBudLim > 0
      ? Math.max(0, Math.round(budLeft / daysLeft))
      : Math.max(0, Math.round((monthIncome - monthExpense) / daysLeft));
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

    const quickNav = [
      { id: 'wallets',  ico: 'fa-wallet',           bg: 'rgba(52,199,89,0.14)',  ic: '#248A3D', lbl: 'Ví tiền' },
      { id: 'budget',   ico: 'fa-bullseye',         bg: 'rgba(255,107,0,0.14)',  ic: '#FF6B00', lbl: 'Ngân sách' },
      { id: 'savings',  ico: 'fa-piggy-bank',       bg: 'rgba(88,86,214,0.14)',  ic: '#5856D6', lbl: 'Tiết kiệm' },
      { id: 'debts',    ico: 'fa-handshake',        bg: 'rgba(255,59,48,0.14)',  ic: '#FF3B30', lbl: 'Khoản nợ' },
      { id: 'calendar', ico: 'fa-calendar-days',    bg: 'rgba(255,149,0,0.15)',  ic: '#FF9500', lbl: 'Lịch' },
      { id: 'map',      ico: 'fa-map-location-dot', bg: 'rgba(0,122,255,0.14)',  ic: '#007AFF', lbl: 'Google Map' },
      { id: 'journal',  ico: 'fa-book-open',        bg: 'rgba(255,149,0,0.15)',  ic: '#D97706', lbl: 'Nhật ký' },
      { id: 'stats',    ico: 'fa-briefcase',        bg: 'rgba(120,120,128,0.14)',ic: '#48484E', lbl: 'Đi làm' }
    ];

    const hidden = s.settings.hideBalance;

    return `
      <div class="flex col g-10">
        <!-- Titanium Monolith Hero Card -->
        <div class="card-titanium">
          <div class="flex items-c just-b">
            <span class="t-2xs fw-6" style="opacity:0.75;letter-spacing:0.04em;text-transform:uppercase;">
              <i class="fa-solid fa-vault"></i> Tổng tài sản
            </span>
            <div class="flex items-c g-6">
              ${momChip}
              <button type="button" id="dash-eye-btn" class="t-xs" style="opacity:0.85;padding:2px 5px;" title="Ẩn/hiện số dư">
                <i class="fa-regular ${hidden ? 'fa-eye-slash' : 'fa-eye'}"></i>
              </button>
            </div>
          </div>

          <div class="t-3xl fw-8 num mt-4" id="dash-assets-val">
            ${FM.util.fmt(assets, true)}
          </div>
          <div class="flex items-c just-b t-2xs mt-2 c-2">
            <span>Ròng: <strong class="num c-1">${netMonth >= 0 ? '+' : ''}${FM.util.fmt(netMonth, true)}</strong></span>
            <span>An toàn: <strong class="num c-inc">${FM.util.fmtShort(safeDaily, true)}/N</strong></span>
          </div>

          <div class="grid-2 mt-8">
            <div class="dash-stat-box">
              <div class="t-2xs c-2"><i class="fa-solid fa-circle-arrow-down c-inc"></i> Thu tháng</div>
              <div class="t-sm fw-8 num mt-2 c-inc">+${FM.util.fmt(monthIncome, true)}</div>
            </div>
            <div class="dash-stat-box">
              <div class="t-2xs c-2"><i class="fa-solid fa-circle-arrow-up c-exp"></i> Chi tháng</div>
              <div class="t-sm fw-8 num mt-2 c-exp">-${FM.util.fmt(monthExpense, true)}</div>
            </div>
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
          ${quickNav.map((q) => `
            <button class="quick-pill-btn" data-go="${q.id}" data-qstats="${q.lbl === 'Đi làm' ? 'work' : ''}">
              <div class="ico-box ico-box-sm" style="background:${q.bg};color:${q.ic}"><i class="fa-solid ${q.ico}"></i></div>
              <span>${q.lbl}</span>
            </button>
          `).join('')}
        </div>

        <!-- Copilot-style Monthly Burn-Rate Pace Card -->
        ${paceBase > 0 ? `
          <div class="card" style="padding:10px 12px;">
            <div class="flex items-c just-b mb-6">
              <div class="sec-title"><i class="fa-solid fa-gauge-high"></i> Nhịp chi tháng</div>
              <span class="badge ${paceStatus.badge}">${paceStatus.lbl} · ${spendPct}%</span>
            </div>
            <div class="pace-bar">
              <div class="pace-fill ${paceStatus.cls}" style="width:${spendPct}%"></div>
              <div class="pace-marker" style="left:${timePct}%"></div>
            </div>
            <div class="flex just-b t-2xs c-3 mt-6">
              <span>Ngày ${dayOfMonth}/${daysInMonth}</span>
              <span class="num">${FM.util.fmtShort(safeDaily, true)}/ngày (${daysLeft}N)</span>
            </div>
          </div>
        ` : ''}

        <!-- Segmented Category Distribution Bar (Apple Storage style) -->
        ${topCats.length ? `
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
        ` : ''}

        <!-- 7-Day Cashflow Chart -->
        <div class="card">
          <div class="sec-hd">
            <div class="sec-title"><i class="fa-solid fa-wave-square"></i> Dòng tiền 7 ngày</div>
            <button class="sec-link" data-go="map">Google Maps</button>
          </div>
          <div class="chart-box chart-box-sm"><canvas id="dash-cashflow-chart"></canvas></div>
        </div>

        <!-- Recent Transactions with Gmail-style Swipe -->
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
      </div>
    `;
  }

  function mount() {
    if (!FM.state.settings.hideBalance) {
      const valEl = document.getElementById('dash-assets-val');
      if (valEl) FM.micro.countUp(valEl, FM.store.totalAssets(), ' ₫');
    }

    document.getElementById('dash-eye-btn')?.addEventListener('click', async () => {
      FM.sound.tap();
      FM.state.settings.hideBalance = !FM.state.settings.hideBalance;
      await FM.db.setSetting('hideBalance', FM.state.settings.hideBalance);
      FM.router.refresh();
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
        await FM.store.deleteTransaction(id);
        FM.micro.toast('Đã xóa giao dịch');
        FM.router.refresh();
      }
    });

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

  FM.pages.dashboard = { render, mount };
})(window.FM = window.FM || {});
