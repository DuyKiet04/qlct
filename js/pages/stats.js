/* =========================================================
   05. Stats — Ultra-Compact Pro Analytics (Minimal Text)
   ========================================================= */
(function (FM) {
  function curPeriod() { return FM.state.prefs?.statsPeriod || 'month'; }
  function curChartTab() { return FM.state.prefs?.statsChartTab || 'line'; }

  function setPeriod(p) { FM.store?.savePrefs?.({ statsPeriod: p }); }

  function getPeriodTxs() {
    const period = curPeriod();
    const all = FM.store.filteredTransactionsByWallet(FM.state.transactions);
    const now = new Date();
    const today = FM.util.todayISO();
    if (period === '7d') {
      const start = new Date(now - 6 * 86400000).toISOString().slice(0, 10);
      return all.filter((t) => t.date >= start && t.date <= today);
    }
    if (period === 'month') return all.filter((t) => t.date && t.date.startsWith(today.slice(0, 7)));
    if (period === '3m') {
      const d = new Date(now.getFullYear(), now.getMonth() - 2, 1).toISOString().slice(0, 10);
      return all.filter((t) => t.date >= d);
    }
    if (period === 'work') return all.filter((t) => t.date && t.date.startsWith(today.slice(0, 7)) && t.isWork);
    return all.filter((t) => t.date && t.date.startsWith(String(now.getFullYear())));
  }

  function computeHealthScore(saveRate) {
    let score = 50;
    if (saveRate >= 30) score += 30;
    else if (saveRate >= 15) score += 20;
    else if (saveRate > 0) score += 10;
    else if (saveRate < 0) score -= 20;
    score -= Math.min(25, FM.store.getAlerts().length * 8);
    if (FM.state.goals.length > 0) score += 12;
    if (FM.store.totalAssets() > 0) score += 8;
    return Math.max(15, Math.min(100, score));
  }

  function renderBodyHTML() {
    const period = curPeriod();
    const chartTab = curChartTab();
    const txs = getPeriodTxs();
    const expenses = txs.filter((t) => t.type === 'expense');
    const incomes = txs.filter((t) => t.type === 'income');
    const totalExp = expenses.reduce((a, b) => a + b.amount, 0);
    const totalInc = incomes.reduce((a, b) => a + b.amount, 0);

    const byDay = {};
    expenses.forEach((t) => { byDay[t.date] = (byDay[t.date] || 0) + t.amount; });
    const peakDay = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];

    const byCat = {};
    expenses.forEach((t) => { byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount; });
    const sortedCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]);
    const topCat = sortedCats[0];
    const topCatObj = topCat ? FM.util.getCategory(topCat[0]) : null;

    const dowNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const byDow = Array(7).fill(0);
    expenses.forEach((t) => {
      const dow = new Date(t.date).getDay();
      if (!isNaN(dow)) byDow[dow] += t.amount;
    });
    const maxDowVal = Math.max(...byDow, 0);
    const maxDowIdx = byDow.indexOf(maxDowVal);
    const workExp = expenses.filter((t) => t.isWork).reduce((a, b) => a + b.amount, 0);
    const workPct = totalExp > 0 ? Math.round((workExp / totalExp) * 100) : 0;
    const saveRate = totalInc > 0 ? Math.round(((totalInc - totalExp) / totalInc) * 100) : 0;
    const health = computeHealthScore(saveRate);
    const circ = 2 * Math.PI * 16;
    const dashOff = circ - (circ * health) / 100;

    const topPct = topCat && totalExp > 0 ? Math.round((topCat[1] / totalExp) * 100) : 0;
    const insightTxt = topCatObj
      ? `${topCatObj.name} chiếm ${topPct}% · Đỉnh ${dowNames[maxDowIdx]}`
      : 'Chưa có chi tiêu trong kỳ';

    const workBudget = FM.state.budgets.find((b) => b.scope === 'work');
    const workBudgetLeft = workBudget ? workBudget.amount - workExp : null;

    return `
        <!-- Unified Compact Hero -->
        <div class="card-titanium flex items-c just-b g-10">
          <div class="f1">
            <div class="flex items-c g-10">
              <div>
                <div class="t-2xs c-2">${period === 'work' ? 'Chi đi làm' : 'Chi tiêu'}</div>
                <div class="t-xl fw-8 num c-exp">-${FM.util.fmt(period === 'work' ? workExp : totalExp, true)}</div>
              </div>
              <div style="width:1px;height:26px;background:var(--border);"></div>
              <div>
                <div class="t-2xs c-2">${period === 'work' ? 'Còn lại' : 'Thu nhập'}</div>
                <div class="t-md fw-8 num c-inc">
                  ${period === 'work' ? (workBudgetLeft !== null ? FM.util.fmtShort(workBudgetLeft, true) : '—') : `+${FM.util.fmtShort(totalInc, true)}`}
                </div>
              </div>
            </div>
          </div>
          <div class="goal-ring" style="width:38px;height:38px;">
            <svg viewBox="0 0 38 38" style="width:38px;height:38px;">
              <circle cx="19" cy="19" r="16" fill="none" stroke="var(--surf-2)" stroke-width="3.5"/>
              <circle cx="19" cy="19" r="16" fill="none" stroke="${health >= 75 ? '#34D399' : health >= 50 ? '#FBBF24' : '#FB7185'}" stroke-width="3.5"
                stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${dashOff}"/>
            </svg>
            <div class="goal-ring-ico t-2xs fw-8 num c-1">${health}</div>
          </div>
        </div>

        <!-- 3 Micro Metric Pills -->
        <div class="grid-3">
          <div class="card" style="padding:7px 9px;">
            <div class="t-2xs c-3"><i class="fa-solid fa-bolt c-exp"></i> Đỉnh</div>
            <div class="t-xs fw-8 num mt-2 ellipsis">${peakDay ? FM.util.fmtShort(peakDay[1], true) : '0'}</div>
          </div>
          <div class="card" style="padding:7px 9px;">
            <div class="t-2xs c-3"><i class="fa-solid fa-crown c-warn"></i> Top</div>
            <div class="t-xs fw-8 mt-2 ellipsis">${topCatObj ? topCatObj.name : '—'}</div>
          </div>
          <div class="card" style="padding:7px 9px;">
            <div class="t-2xs c-3"><i class="fa-solid fa-piggy-bank c-inc"></i> Dư</div>
            <div class="t-xs fw-8 num c-inc mt-2">${saveRate}%</div>
          </div>
        </div>

        <!-- Switchable Chart Card (Line vs 4M Bar) -->
        <div class="card">
          <div class="flex items-c just-b mb-6">
            <div class="sec-title" id="st-chart-title"><i class="fa-solid fa-chart-area"></i> ${chartTab === 'line' ? 'Dòng tiền' : '4 tháng'}</div>
            <div class="tx-seg-ctrl tx-seg-sm" data-segkey="stats-chart" style="grid-template-columns:repeat(2,minmax(0,1fr));width:124px;max-width:100%;">
              <button type="button" class="tx-seg-btn ${chartTab === 'line' ? 'active' : ''}" data-ctab="line">Ngày</button>
              <button type="button" class="tx-seg-btn ${chartTab === 'bar' ? 'active' : ''}" data-ctab="bar">Tháng</button>
            </div>
          </div>
          <div class="chart-box chart-box-sm" id="st-chart-box"><canvas id="st-main-chart"></canvas></div>
        </div>

        <!-- Category Doughnut -->
        <div class="card">
          <div class="sec-hd"><div class="sec-title"><i class="fa-solid fa-chart-pie"></i> Danh mục</div></div>
          ${sortedCats.length ? `
            <div class="flex items-c g-10">
              <div style="width:96px;height:96px;flex-shrink:0;"><canvas id="st-doughnut-chart"></canvas></div>
              <div class="f1 flex col g-4">
                ${sortedCats.slice(0, 5).map(([cid, amt]) => {
                  const c = FM.util.getCategory(cid);
                  const pct = totalExp > 0 ? Math.round((amt / totalExp) * 100) : 0;
                  return `<button type="button" class="flex items-c just-b t-xs w-full" data-stcat="${c.id}">
                    <span class="ellipsis">${FM.util.renderIcon(c.emoji, c.iconColor)} ${c.name}</span>
                    <span class="fw-7 num">${FM.util.fmtShort(amt, true)} · ${pct}%</span>
                  </button>`;
                }).join('')}
              </div>
            </div>
          ` : `<div class="empty-box" style="padding:12px;"><div class="t-xs">Trống</div></div>`}
        </div>

        <!-- Copilot Weekly Rhythm Bars + Smart Insight -->
        <div class="card" style="padding:9px 11px;">
          <div class="flex items-c just-b mb-4">
            <div class="sec-title"><i class="fa-solid fa-fire-flame-curved"></i> Nhịp tuần</div>
            <span class="t-2xs c-3 num">TB ${expenses.length ? FM.util.fmtShort(totalExp / expenses.length, true) : '0'}/GD · Làm ${workPct}%</span>
          </div>
          <div class="wk-bars mb-8">
            ${[1, 2, 3, 4, 5, 6, 0].map((dIdx) => {
              const v = byDow[dIdx] || 0;
              const hPct = maxDowVal > 0 ? Math.max(8, Math.round((v / maxDowVal) * 100)) : 8;
              const isPeak = v > 0 && dIdx === maxDowIdx;
              return `
                <div class="wk-col">
                  <div class="wk-track">
                    <div class="wk-fill ${isPeak ? 'peak' : ''}" style="height:${hPct}%"></div>
                  </div>
                  <span class="t-2xs ${isPeak ? 'c-exp fw-8' : 'c-3 fw-6'}">${dowNames[dIdx]}</span>
                </div>
              `;
            }).join('')}
          </div>
          <div class="insight-pill">
            <i class="fa-solid fa-wand-magic-sparkles c-brand"></i>
            <span class="ellipsis">${insightTxt}</span>
          </div>
        </div>

        ${period === 'work' && expenses.length ? `
          <div id="st-work-list">${expenses.map((t) => FM.pages.transactions.renderRow(t)).join('')}</div>
        ` : ''}
    `;
  }

  function render() {
    const period = curPeriod();
    return `
      <div class="flex col g-8">
        <!-- Period Tabs -->
        <div class="tx-seg-ctrl" data-segkey="stats-period" style="grid-template-columns:repeat(5,minmax(0,1fr));">
          ${[
            ['7d', '7N'],
            ['month', 'Tháng'],
            ['3m', '3T'],
            ['year', 'Năm'],
            ['work', 'Làm']
          ].map(([k, lbl]) => `<button class="tx-seg-btn ${period === k ? 'active' : ''}" data-sper="${k}">${lbl}</button>`).join('')}
        </div>

        <div id="stats-body-wrap" class="flex col g-8">${renderBodyHTML()}</div>
      </div>
    `;
  }

  function renderMainChart(chartTab, txs) {
    if (chartTab === 'line') {
      const dayMap = {};
      txs.forEach((t) => {
        if (!t.date) return;
        if (!dayMap[t.date]) dayMap[t.date] = { inc: 0, exp: 0 };
        if (t.type === 'income') dayMap[t.date].inc += t.amount;
        if (t.type === 'expense') dayMap[t.date].exp += t.amount;
      });
      const sortedDays = Object.keys(dayMap).sort().slice(-14);
      FM.charts.renderCashflowLine(
        'st-main-chart',
        sortedDays.map((d) => d.slice(5).split('-').reverse().join('/')),
        sortedDays.map((d) => dayMap[d].inc),
        sortedDays.map((d) => dayMap[d].exp)
      );
    } else {
      const all = FM.store.filteredTransactionsByWallet(FM.state.transactions);
      const mLabels = [], mInc = [], mExp = [];
      for (let i = 3; i >= 0; i--) {
        const d = new Date();
        d.setMonth(d.getMonth() - i);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        mLabels.push(`T${d.getMonth() + 1}`);
        mInc.push(all.filter((t) => t.date && t.date.startsWith(ym) && t.type === 'income').reduce((a, b) => a + b.amount, 0));
        mExp.push(all.filter((t) => t.date && t.date.startsWith(ym) && t.type === 'expense').reduce((a, b) => a + b.amount, 0));
      }
      FM.charts.renderBarComparison('st-main-chart', mLabels, mInc, mExp);
    }
  }

  function mountBody() {
    const txs = getPeriodTxs();
    const chartTab = curChartTab();
    FM.micro?.bindLiquidSegs?.(document.getElementById('stats-body-wrap'));
    FM.micro?.bindTitaniumTilt?.(document.getElementById('stats-body-wrap'));

    document.querySelectorAll('[data-ctab]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        const nextTab = b.dataset.ctab;
        document.querySelectorAll('[data-ctab]').forEach((x) => x.classList.toggle('active', x === b));
        FM.store?.savePrefs?.({ statsChartTab: nextTab });
        const titleEl = document.getElementById('st-chart-title');
        if (titleEl) titleEl.innerHTML = `<i class="fa-solid fa-chart-area"></i> ${nextTab === 'line' ? 'Dòng tiền' : '4 tháng'}`;
        const draw = (box) => {
          box.innerHTML = '<canvas id="st-main-chart"></canvas>';
          renderMainChart(nextTab, getPeriodTxs());
        };
        if (FM.skeleton?.swap) FM.skeleton.swap('st-chart-box', FM.skeleton.chartCardHTML(nextTab === 'bar' ? 4 : 7), draw);
        else draw(document.getElementById('st-chart-box'));
      });
    });

    document.querySelectorAll('[data-stcat]').forEach((b) => {
      b.addEventListener('click', () => { FM.sound.tap(); FM.pages.transactions.openCategoryDetail(Number(b.dataset.stcat)); });
    });

    renderMainChart(chartTab, txs);

    const byCat = {};
    txs.filter((t) => t.type === 'expense').forEach((t) => { byCat[t.categoryId] = (byCat[t.categoryId] || 0) + t.amount; });
    const topCats = Object.entries(byCat).sort((a, b) => b[1] - a[1]).slice(0, 6);
    if (topCats.length) {
      const pal = ['#FF6B00', '#007AFF', '#34C759', '#5856D6', '#FF3B30', '#FF9500'];
      FM.charts.renderDoughnut(
        'st-doughnut-chart',
        topCats.map(([cid]) => FM.util.getCategory(cid).name),
        topCats.map(([, v]) => v),
        topCats.map(([cid], i) => FM.util.getCategory(cid).iconColor || pal[i % pal.length])
      );
    }

    FM.swipeRow.bindAll(document.getElementById('st-work-list'), {
      onTap: (id) => FM.pages.transactions.openDetail(id),
      onEdit: (id) => FM.pages.addTransaction.open({ editId: id }),
      onEditCategory: (id) => FM.pages.transactions.openCategoryForTx(id),
      onDelete: async (id) => { await FM.store.deleteTransaction(id); FM.micro.toast('Đã xóa'); FM.router.refresh(); }
    });
  }

  function mount() {
    document.querySelectorAll('[data-sper]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        const per = b.dataset.sper;
        document.querySelectorAll('[data-sper]').forEach((x) => x.classList.toggle('active', x === b));
        FM.store?.savePrefs?.({ statsPeriod: per });
        const applyLive = (wrap) => {
          wrap.innerHTML = renderBodyHTML();
          mountBody();
        };
        if (FM.skeleton?.swap) FM.skeleton.swap('stats-body-wrap', FM.skeleton.statsBodyHTML(per, curChartTab()), applyLive);
        else applyLive(document.getElementById('stats-body-wrap'));
      });
    });
    mountBody();
  }

  FM.pages.stats = { render, mount, setPeriod };
})(window.FM = window.FM || {});
