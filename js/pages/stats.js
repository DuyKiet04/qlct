/* =========================================================
   05. Stats — Analytics, Forecasts, Heatmaps & Motion
   ========================================================= */
(function (FM) {
  let selectedSliceIdx = -1;
  let selectedDow = null;
  let showAllOutliers = false;

  const PERIOD_TABS = [
    ['7d', '7N', '7 ngày qua'],
    ['month', 'Tháng', 'Tháng này'],
    ['prev', 'T.trc', 'Tháng trước'],
    ['3m', '3T', '3 tháng gần đây'],
    ['year', 'Năm', 'Năm nay'],
    ['work', 'Làm', 'Công việc tháng này'],
    ['custom', 'Chọn', 'Khoảng ngày tùy chọn']
  ];

  function curPeriod() { return FM.state.prefs?.statsPeriod || 'month'; }
  function curChartTab() { return FM.state.prefs?.statsChartTab || 'line'; }
  function curCatMode() { return FM.state.prefs?.statsCatMode === 'income' ? 'income' : 'expense'; }
  function setPeriod(p) { FM.store?.savePrefs?.({ statsPeriod: p }); }

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function parseLocalDate(iso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
    const d = new Date(`${iso}T00:00:00`);
    return isNaN(d.getTime()) ? null : d;
  }

  function toISO(dateObj) {
    const y = dateObj.getFullYear();
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const d = String(dateObj.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }

  function getMonthEndISO(y, mZero) {
    const lastDay = new Date(y, mZero + 1, 0).getDate();
    return `${y}-${String(mZero + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
  }

  function getPeriodMeta(period = curPeriod()) {
    const today = FM.util.todayISO();
    const now = parseLocalDate(today) || new Date();
    const y = now.getFullYear();
    const m = now.getMonth();

    const makeRange = (fromISO, toISOVal, cmpFromISO, cmpToISO, cmpLabel, workFlag = false) => ({
      period,
      fromISO,
      toISO: toISOVal,
      cmpLabel,
      workOnly: workFlag,
      filter: (list) => list.filter((t) => {
        if (!t.date || t.date < fromISO || t.date > toISOVal) return false;
        return workFlag ? (FM.util.isWorkTx ? FM.util.isWorkTx(t) : !!t.isWork) : true;
      }),
      prevFilter: (list) => list.filter((t) => {
        if (!t.date || t.date < cmpFromISO || t.date > cmpToISO) return false;
        return workFlag ? (FM.util.isWorkTx ? FM.util.isWorkTx(t) : !!t.isWork) : true;
      })
    });

    if (period === '7d') {
      const from = new Date(now); from.setDate(now.getDate() - 6);
      const cmpTo = new Date(from); cmpTo.setDate(from.getDate() - 1);
      const cmpFrom = new Date(cmpTo); cmpFrom.setDate(cmpTo.getDate() - 6);
      return makeRange(toISO(from), today, toISO(cmpFrom), toISO(cmpTo), '7N trước');
    }
    if (period === 'prev') {
      const pm = new Date(y, m - 1, 1);
      const pm2 = new Date(y, m - 2, 1);
      return makeRange(
        toISO(pm),
        getMonthEndISO(pm.getFullYear(), pm.getMonth()),
        toISO(pm2),
        getMonthEndISO(pm2.getFullYear(), pm2.getMonth()),
        `T${pm2.getMonth() + 1}`
      );
    }
    if (period === '3m') {
      const start = new Date(y, m - 2, 1);
      const cmpEnd = new Date(y, m - 2, 0);
      const cmpStart = new Date(y, m - 5, 1);
      return makeRange(toISO(start), getMonthEndISO(y, m), toISO(cmpStart), toISO(cmpEnd), '3T trước');
    }
    if (period === 'year') {
      return makeRange(`${y}-01-01`, `${y}-12-31`, `${y - 1}-01-01`, `${y - 1}-12-31`, `năm ${y - 1}`);
    }
    if (period === 'work') {
      const pm = new Date(y, m - 1, 1);
      return makeRange(
        `${today.slice(0, 7)}-01`,
        getMonthEndISO(y, m),
        toISO(pm),
        getMonthEndISO(pm.getFullYear(), pm.getMonth()),
        'T.trước',
        true
      );
    }
    if (period === 'custom') {
      const f = FM.state.prefs?.statsCustomFrom || `${today.slice(0, 8)}01`;
      const to = FM.state.prefs?.statsCustomTo || today;
      const fromISO = f <= to ? f : to;
      const toISOVal = f <= to ? to : f;
      const fd = parseLocalDate(fromISO) || now;
      const td = parseLocalDate(toISOVal) || now;
      const spanDays = Math.max(1, Math.round((td.getTime() - fd.getTime()) / 86400000) + 1);
      const cmpTo = new Date(fd); cmpTo.setDate(fd.getDate() - 1);
      const cmpFrom = new Date(cmpTo); cmpFrom.setDate(cmpTo.getDate() - (spanDays - 1));
      return makeRange(fromISO, toISOVal, toISO(cmpFrom), toISO(cmpTo), 'kỳ trước');
    }

    // Default: 'month'
    const pm = new Date(y, m - 1, 1);
    return makeRange(
      `${today.slice(0, 7)}-01`,
      getMonthEndISO(y, m),
      toISO(pm),
      getMonthEndISO(pm.getFullYear(), pm.getMonth()),
      'T.trước'
    );
  }

  function getPeriodTxs() {
    const all = FM.store.filteredTransactionsByWallet(FM.state.transactions);
    return getPeriodMeta(curPeriod()).filter(all);
  }

  function computeHealthDetails(saveRate) {
    let score = 50;
    const factors = [];
    if (saveRate >= 30) {
      score += 30;
      factors.push({ label: `Tỷ lệ dư ${saveRate}% (>= 30%)`, pts: '+30', cls: 'c-inc' });
    } else if (saveRate >= 15) {
      score += 20;
      factors.push({ label: `Tỷ lệ dư ${saveRate}% (15–29%)`, pts: '+20', cls: 'c-inc' });
    } else if (saveRate > 0) {
      score += 10;
      factors.push({ label: `Tỷ lệ dư ${saveRate}% (> 0%)`, pts: '+10', cls: 'c-brand' });
    } else if (saveRate < 0) {
      score -= 20;
      factors.push({ label: `Chi vượt thu (${saveRate}%)`, pts: '-20', cls: 'c-exp' });
    } else {
      factors.push({ label: 'Chưa ghi nhận thu nhập / dư ròng', pts: '0', cls: 'c-3' });
    }

    const alerts = FM.store.getAlerts();
    if (alerts.length > 0) {
      const pen = Math.min(25, alerts.length * 8);
      score -= pen;
      factors.push({ label: `${alerts.length} cảnh báo ngân sách / nợ / kỳ`, pts: `-${pen}`, cls: 'c-exp' });
    } else {
      factors.push({ label: 'Không có cảnh báo quá hạn/vượt mức', pts: '0', cls: 'c-inc' });
    }

    if (FM.state.goals.length > 0) {
      score += 12;
      factors.push({ label: `Đang theo dõi ${FM.state.goals.length} mục tiêu tiết kiệm`, pts: '+12', cls: 'c-inc' });
    }
    if (FM.store.totalAssets() > 0) {
      score += 8;
      factors.push({ label: 'Tổng tài sản dương', pts: '+8', cls: 'c-inc' });
    }
    return { score: Math.max(15, Math.min(100, score)), factors };
  }

  function computeCategoryBreakdown(txs, prevTxs, txType = 'expense') {
    const curMap = {};
    const prevMap = {};
    let total = 0;

    txs.filter((t) => t.type === txType).forEach((t) => {
      const amt = Number(t.amount) || 0;
      total += amt;
      curMap[t.categoryId] = (curMap[t.categoryId] || 0) + amt;
    });
    prevTxs.filter((t) => t.type === txType).forEach((t) => {
      prevMap[t.categoryId] = (prevMap[t.categoryId] || 0) + (Number(t.amount) || 0);
    });

    const sorted = Object.entries(curMap)
      .map(([cid, amt]) => ({
        cid: Number(cid),
        cat: FM.util.getCategory(cid),
        amt,
        pct: total > 0 ? Math.round((amt / total) * 100) : 0,
        prevAmt: prevMap[cid] || 0
      }))
      .sort((a, b) => b.amt - a.amt);

    const top = sorted.slice(0, 5);
    const rest = sorted.slice(5);
    const otherAmt = rest.reduce((s, r) => s + r.amt, 0);
    const chartItems = [...top];
    if (otherAmt > 0) {
      const topPctSum = top.reduce((s, r) => s + r.pct, 0);
      chartItems.push({
        cid: -1,
        cat: { id: -1, name: `Khác (${rest.length})`, emoji: 'fa-ellipsis', iconColor: '#64748B' },
        amt: otherAmt,
        pct: Math.max(1, 100 - topPctSum),
        prevAmt: rest.reduce((s, r) => s + r.prevAmt, 0),
        isOther: true
      });
    }
    return { total, count: sorted.length, items: chartItems, allSorted: sorted };
  }

  function computeTimeSlots(expenses) {
    const slots = [
      { id: 'morning', label: 'Sáng', range: '6–11h', amt: 0, count: 0 },
      { id: 'noon', label: 'Trưa', range: '11–14h', amt: 0, count: 0 },
      { id: 'afternoon', label: 'Chiều', range: '14–18h', amt: 0, count: 0 },
      { id: 'evening', label: 'Tối', range: '18–22h', amt: 0, count: 0 },
      { id: 'night', label: 'Đêm', range: '22–6h', amt: 0, count: 0 }
    ];
    let timedCount = 0;
    expenses.forEach((t) => {
      if (!t.time || !/^\d{1,2}:\d{2}/.test(t.time)) return;
      const hr = Number(t.time.split(':')[0]);
      if (!Number.isFinite(hr)) return;
      timedCount += 1;
      const idx = hr >= 6 && hr < 11 ? 0 : hr >= 11 && hr < 14 ? 1 : hr >= 14 && hr < 18 ? 2 : hr >= 18 && hr < 22 ? 3 : 4;
      slots[idx].amt += Number(t.amount) || 0;
      slots[idx].count += 1;
    });
    const maxAmt = Math.max(...slots.map((s) => s.amt), 0);
    const peakIdx = maxAmt > 0 ? slots.findIndex((s) => s.amt === maxAmt) : -1;
    return { slots, timedCount, maxAmt, peakIdx };
  }

  function computeMonthForecast(expenses, totalInc, today) {
    const td = parseLocalDate(today) || new Date();
    const y = td.getFullYear();
    const m = td.getMonth();
    const elapsedDays = Math.max(1, td.getDate());
    const daysInMonth = new Date(y, m + 1, 0).getDate();
    const remainDays = Math.max(0, daysInMonth - elapsedDays);
    const totalExp = expenses.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    if (totalExp <= 0) return null;

    const dailyAvg = Math.round(totalExp / elapsedDays);
    const ob = FM.store.getMonthObligations?.(today.slice(0, 7)) || { totalObligations: 0, items: [] };
    const pendingObl = Number(ob.totalObligations) || 0;
    const projectedSpend = totalExp + dailyAvg * remainDays + pendingObl;

    const curYM = today.slice(0, 7);
    const activeBuds = (FM.state.budgets || []).filter((b) => !(b.autoRenew === false && b.month && b.month !== curYM));
    const umb = activeBuds.filter((b) => b.scope === 'monthly' && !b.categoryId && !(Array.isArray(b.categoryIds) && b.categoryIds.length));
    const calcBuds = umb.length ? umb : activeBuds;
    const totalBudgetLimit = calcBuds.reduce((s, b) => {
      const limRes = FM.store.getEffectiveBudgetLimit ? FM.store.getEffectiveBudgetLimit(b) : b.amount;
      const val = typeof limRes === 'object' ? limRes?.effectiveLimit : limRes;
      return s + (Number(val ?? b.amount ?? b.limit) || 0);
    }, 0);
    const ceiling = totalBudgetLimit > 0 ? totalBudgetLimit : totalInc;
    const refLabel = totalBudgetLimit > 0 ? 'ngân sách tháng' : 'thu nhập tháng';

    return {
      totalExp,
      dailyAvg,
      pendingObl,
      pendingCount: ob.items?.length || 0,
      projectedSpend,
      ceiling,
      refLabel,
      remainDays
    };
  }

  function renderDeltaPill(curVal, prevVal, cmpLabel) {
    if (!(prevVal > 0)) return '';
    const pct = Math.round(((curVal - prevVal) / prevVal) * 100);
    const up = pct > 0;
    return `<span class="badge ${up ? 'badge-exp' : 'badge-inc'}">${up ? '↑' : '↓'} ${Math.abs(pct)}% so ${cmpLabel}</span>`;
  }

  function buildBodyCache() {
    const period = curPeriod();
    const meta = getPeriodMeta(period);
    const all = FM.store.filteredTransactionsByWallet(FM.state.transactions);
    const txs = meta.filter(all);
    const prevTxs = meta.prevFilter(all);
    return { period, meta, all, txs, prevTxs };
  }

  function renderBodyHTML() {
    const chartTab = curChartTab();
    const catMode = curCatMode();
    const today = FM.util.todayISO();
    const customFrom = FM.state.prefs?.statsCustomFrom || `${today.slice(0, 8)}01`;
    const customTo = FM.state.prefs?.statsCustomTo || today;
    const { period, meta, txs, prevTxs } = buildBodyCache();

    const expenses = txs.filter((t) => t.type === 'expense');
    const incomes = txs.filter((t) => t.type === 'income');
    const prevExpenses = prevTxs.filter((t) => t.type === 'expense');

    const totalExp = expenses.reduce((s, t) => s + t.amount, 0);
    const totalInc = incomes.reduce((s, t) => s + t.amount, 0);
    const prevExpTotal = prevExpenses.reduce((s, t) => s + t.amount, 0);

    const workExp = expenses.filter((t) => FM.util.isWorkTx ? FM.util.isWorkTx(t) : !!t.isWork).reduce((s, t) => s + t.amount, 0);
    const workInc = incomes.filter((t) => FM.util.isWorkTx ? FM.util.isWorkTx(t) : !!t.isWork).reduce((s, t) => s + t.amount, 0);
    const workNet = workInc - workExp;
    const netCash = totalInc - totalExp;
    const workPct = totalExp > 0 ? Math.round((workExp / totalExp) * 100) : 0;
    const saveRate = totalInc > 0 ? Math.round(((totalInc - totalExp) / totalInc) * 100) : 0;

    const healthInfo = computeHealthDetails(saveRate);
    const health = healthInfo.score;
    const circ = 2 * Math.PI * 18;
    const dashOff = circ - (circ * health) / 100;

    // Peak day
    const byDay = {};
    expenses.forEach((t) => { byDay[t.date] = (byDay[t.date] || 0) + t.amount; });
    const peakDay = Object.entries(byDay).sort((a, b) => b[1] - a[1])[0];

    // Weekday analytics (local timezone safe)
    const dowNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const byDow = Array.from({ length: 7 }, () => ({ amt: 0, count: 0, cats: {} }));
    expenses.forEach((t) => {
      const d = parseLocalDate(t.date);
      if (!d) return;
      const dow = d.getDay();
      byDow[dow].amt += t.amount;
      byDow[dow].count += 1;
      byDow[dow].cats[t.categoryId] = (byDow[dow].cats[t.categoryId] || 0) + t.amount;
    });
    const maxDowVal = Math.max(...byDow.map((x) => x.amt), 0);
    const maxDowIdx = byDow.findIndex((x) => x.amt === maxDowVal);
    const activeDow = selectedDow !== null ? selectedDow : (maxDowVal > 0 ? maxDowIdx : 1);
    const activeDowData = byDow[activeDow] || byDow[1];
    const activeDowTopCid = Object.entries(activeDowData.cats).sort((a, b) => b[1] - a[1])[0]?.[0];
    const activeDowTopCat = activeDowTopCid ? FM.util.getCategory(activeDowTopCid) : null;

    // Category Breakdown (Chi / Thu)
    const catStats = computeCategoryBreakdown(txs, prevTxs, catMode);
    const topExpStats = catMode === 'expense' ? catStats : computeCategoryBreakdown(txs, prevTxs, 'expense');
    const topCatObj = topExpStats.allSorted[0]?.cat || null;

    // Wallet Breakdown
    const walletMap = {};
    const modeTxs = txs.filter((t) => t.type === catMode);
    const modeTotal = modeTxs.reduce((s, t) => s + t.amount, 0);
    modeTxs.forEach((t) => {
      const wid = Number(t.walletId) || 1;
      if (!walletMap[wid]) walletMap[wid] = { wallet: FM.util.getWallet(wid), amt: 0, count: 0 };
      walletMap[wid].amt += t.amount;
      walletMap[wid].count += 1;
    });
    const walletList = Object.values(walletMap).sort((a, b) => b.amt - a.amt);

    // Top Outliers
    const outliers = [...expenses].sort((a, b) => b.amount - a.amount).slice(0, showAllOutliers ? 5 : 3);

    // Time slots
    const timeSlotStats = computeTimeSlots(expenses);

    // Forecast for 'month'
    const forecast = period === 'month' ? computeMonthForecast(expenses, totalInc, today) : null;

    // Copilot Insights
    const copilotAlerts = (FM.store.getOfflineCopilotInsights?.() || []).slice(0, 2);
    const topExpPct = topExpStats.total > 0 && topExpStats.allSorted[0]
      ? Math.round((topExpStats.allSorted[0].amt / topExpStats.total) * 100)
      : 0;
    const rhythmInsight = topCatObj
      ? `${topCatObj.name} chiếm ${topExpPct}% · Đỉnh chi ${dowNames[maxDowIdx]}${timeSlotStats.peakIdx >= 0 ? ` · Hay chi buổi ${timeSlotStats.slots[timeSlotStats.peakIdx].label}` : ''}`
      : 'Chưa có chi tiêu trong kỳ để phân tích';

    const heroMainAmt = period === 'work' ? workExp : totalExp;
    const heroDelta = renderDeltaPill(heroMainAmt, prevExpTotal, meta.cmpLabel);
    const chartRangeText = chartTab === 'bar'
      ? (period === 'year' ? '12 tháng' : period === '3m' ? '3 tháng' : '4 tháng')
      : (period === 'year' ? 'Dòng tiền (12T)' : period === '3m' ? 'Dòng tiền (Tuần)' : 'Dòng tiền (Ngày)');

    return `
      ${period === 'custom' ? `
        <div class="card grid-2 g-6" style="padding:8px 10px;">
          <div><label class="field-lbl">Từ ngày</label><input type="date" class="input" id="st-from" value="${customFrom}"></div>
          <div><label class="field-lbl">Đến ngày</label><input type="date" class="input" id="st-to" value="${customTo}"></div>
        </div>
      ` : ''}

      <!-- Unified Interactive Hero + Health Score -->
      <div class="card-titanium">
        <div class="flex items-c just-b g-10">
          <div class="f1" style="min-width:0;">
            <div class="flex items-c g-10">
              <div style="min-width:0;">
                <div class="t-2xs c-2 flex items-c g-5">
                  <span>${period === 'work' ? 'Chi đi làm' : 'Chi tiêu'}</span>
                  ${heroDelta}
                </div>
                <div class="t-xl fw-8 num c-exp mt-2" id="st-hero-exp" data-count-amt="${heroMainAmt}">-${FM.util.fmt(heroMainAmt, true)}</div>
              </div>
              <div style="width:1px;height:28px;background:var(--border);flex-shrink:0;"></div>
              <div style="min-width:0;">
                <div class="t-2xs c-2">${period === 'work' ? 'Ròng việc' : 'Thu nhập'}</div>
                <div class="t-md fw-8 num mt-2 ${period === 'work' ? (workNet >= 0 ? 'c-inc' : 'c-exp') : 'c-inc'}">
                  ${period === 'work' ? `${workNet >= 0 ? '+' : ''}${FM.util.fmtShort(workNet, true)}` : `+${FM.util.fmtShort(totalInc, true)}`}
                </div>
              </div>
            </div>
          </div>

          <button type="button" class="st-health-btn" id="st-health-btn" title="Xem chi tiết điểm sức khỏe tài chính">
            <svg viewBox="0 0 44 44">
              <circle cx="22" cy="22" r="18" fill="none" stroke="var(--surf-2)" stroke-width="3.6"/>
              <circle cx="22" cy="22" r="18" fill="none" class="st-health-arc" id="st-health-arc"
                stroke="${health >= 75 ? '#34D399' : health >= 50 ? '#FBBF24' : '#FB7185'}" stroke-width="3.6"
                stroke-linecap="round" stroke-dasharray="${circ.toFixed(2)}" stroke-dashoffset="${circ.toFixed(2)}"
                data-target-off="${dashOff.toFixed(2)}"/>
            </svg>
            <div class="goal-ring-ico t-xs fw-8 num c-1">${health}</div>
            <span class="st-health-info-dot"><i class="fa-solid fa-info"></i></span>
          </button>
        </div>

        <div class="st-hero-foot">
          <div class="t-2xs fw-7">
            <span class="c-3">Ròng: </span>
            <span class="num ${netCash >= 0 ? 'c-inc' : 'c-exp'}">${netCash >= 0 ? '+' : ''}${FM.util.fmtShort(netCash, true)}</span>
          </div>
          <div class="t-2xs c-3 num">${txs.length} giao dịch · TB ${expenses.length ? FM.util.fmtShort(Math.round(totalExp / expenses.length), true) : '0'}/GD</div>
        </div>
      </div>

      <!-- 3 Micro Metric Pills -->
      <div class="grid-3">
        <div class="card" style="padding:7px 9px;">
          <div class="t-2xs c-3"><i class="fa-solid fa-bolt c-exp"></i> Đỉnh ngày</div>
          <div class="t-xs fw-8 num mt-2 ellipsis">${peakDay ? FM.util.fmtShort(peakDay[1], true) : '0'}</div>
          ${peakDay ? `<div class="t-2xs c-3 num">${FM.util.fmtDateShort(peakDay[0])}</div>` : ''}
        </div>
        <div class="card" style="padding:7px 9px;">
          <div class="t-2xs c-3"><i class="fa-solid fa-crown c-warn"></i> Top chi</div>
          <div class="t-xs fw-8 mt-2 ellipsis">${topCatObj ? esc(topCatObj.name) : '—'}</div>
          ${topCatObj ? `<div class="t-2xs c-3 num">${topExpPct}% tổng chi</div>` : ''}
        </div>
        <div class="card" style="padding:7px 9px;">
          <div class="t-2xs c-3"><i class="fa-solid fa-piggy-bank c-inc"></i> Dư ròng</div>
          <div class="t-xs fw-8 num ${saveRate >= 0 ? 'c-inc' : 'c-exp'} mt-2">${saveRate}%</div>
          <div class="t-2xs c-3 num">Làm ${workPct}%</div>
        </div>
      </div>

      ${forecast ? `
        <!-- Month-End Burn Rate & Forecast -->
        <div class="card" style="padding:9px 11px;">
          <div class="flex items-c just-b mb-4">
            <div class="sec-title"><i class="fa-solid fa-gauge-high c-brand"></i> Dự báo cuối tháng</div>
            <span class="t-2xs c-3 num">${FM.util.fmtShort(forecast.dailyAvg, true)}/ngày · còn ${forecast.remainDays}N</span>
          </div>
          <div class="flex items-b just-b g-8 mb-6">
            <div>
              <div class="t-md fw-8 num ${forecast.ceiling > 0 && forecast.projectedSpend > forecast.ceiling ? 'c-exp' : 'c-1'}">~${FM.util.fmt(forecast.projectedSpend, true)}</div>
              <div class="t-2xs c-3">${forecast.pendingObl > 0 ? `Đã gồm ${FM.util.fmtShort(forecast.pendingObl, true)} nghĩa vụ sắp tới` : 'Theo tốc độ chi tiêu hiện tại'}</div>
            </div>
            ${forecast.ceiling > 0 ? `
              <span class="badge ${forecast.projectedSpend > forecast.ceiling ? 'badge-exp' : 'badge-inc'}">
                ${forecast.projectedSpend > forecast.ceiling
                  ? `Vượt ${FM.util.fmtShort(forecast.projectedSpend - forecast.ceiling, true)}`
                  : `Còn dư ${FM.util.fmtShort(forecast.ceiling - forecast.projectedSpend, true)}`}
              </span>
            ` : ''}
          </div>
          ${forecast.ceiling > 0 ? `
            <div class="st-forecast-track">
              <div class="st-forecast-fill" style="width:${Math.min(100, Math.round((forecast.totalExp / forecast.ceiling) * 100))}%;background:${forecast.totalExp > forecast.ceiling ? 'var(--exp)' : 'var(--brand)'};"></div>
              ${forecast.pendingObl > 0 ? `<div class="st-forecast-obl" style="width:${Math.min(40, Math.round((forecast.pendingObl / forecast.ceiling) * 100))}%;"></div>` : ''}
            </div>
            <div class="flex just-b t-2xs c-3 mt-4 num">
              <span>Đã chi ${Math.round((forecast.totalExp / forecast.ceiling) * 100)}%</span>
              <span>Mốc ${forecast.refLabel}: ${FM.util.fmtShort(forecast.ceiling, true)}</span>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <!-- Switchable Period-Aware Chart Card -->
      <div class="card">
        <div class="flex items-c just-b mb-6">
          <div class="sec-title" id="st-chart-title"><i class="fa-solid fa-chart-area"></i> ${chartRangeText}</div>
          <div class="tx-seg-ctrl tx-seg-sm" data-segkey="stats-chart" style="grid-template-columns:repeat(2,minmax(0,1fr));width:124px;max-width:100%;">
            <button type="button" class="tx-seg-btn ${chartTab === 'line' ? 'active' : ''}" data-ctab="line">Xu hướng</button>
            <button type="button" class="tx-seg-btn ${chartTab === 'bar' ? 'active' : ''}" data-ctab="bar">Cột tháng</button>
          </div>
        </div>
        <div class="chart-box chart-box-sm" id="st-chart-box"><canvas id="st-main-chart"></canvas></div>
      </div>

      <!-- Category Doughnut + Center Callout + Expense/Income Switch -->
      <div class="card">
        <div class="flex items-c just-b mb-6 g-6">
          <div class="sec-title"><i class="fa-solid fa-chart-pie"></i> Danh mục (so ${meta.cmpLabel})</div>
          <div class="flex items-c g-6">
            <div class="tx-seg-ctrl tx-seg-sm" data-segkey="stats-catmode" style="grid-template-columns:repeat(2,minmax(0,1fr));width:90px;">
              <button type="button" class="tx-seg-btn ${catMode === 'expense' ? 'active' : ''}" data-scatmode="expense">Chi</button>
              <button type="button" class="tx-seg-btn ${catMode === 'income' ? 'active' : ''}" data-scatmode="income">Thu</button>
            </div>
            <button type="button" class="sec-link" id="st-trip-btn"><i class="fa-solid fa-images"></i> Album</button>
          </div>
        </div>

        ${catStats.items.length ? `
          <div class="flex items-c g-10">
            <div class="st-doughnut-wrap">
              <canvas id="st-doughnut-chart"></canvas>
              <div class="st-doughnut-center" id="st-doughnut-center">
                <span class="t-2xs c-3" id="st-center-lbl">${catStats.count} mục</span>
                <span class="t-xs fw-8 num ${catMode === 'income' ? 'c-inc' : 'c-exp'}" id="st-center-val">${FM.util.fmtShort(catStats.total, true)}</span>
              </div>
            </div>
            <div class="f1 flex col g-3" style="min-width:0;">
              ${catStats.items.map((item, idx) => {
                const c = item.cat;
                const delta = item.prevAmt > 0 ? Math.round(((item.amt - item.prevAmt) / item.prevAmt) * 100) : null;
                const deltaChip = delta !== null
                  ? `<span class="t-2xs fw-7 ${delta > 0 ? (catMode === 'income' ? 'c-inc' : 'c-exp') : (catMode === 'income' ? 'c-exp' : 'c-inc')}">${delta > 0 ? '+' : ''}${delta}%</span>`
                  : '';
                const selCls = selectedSliceIdx === idx ? 'is-sel' : '';
                if (item.isOther) {
                  return `
                    <div class="st-cat-row ${selCls}" data-stidx="${idx}">
                      <div class="st-cat-bar" style="width:${item.pct}%;background:${c.iconColor};"></div>
                      <span class="ellipsis t-xs" style="position:relative;z-index:1;">${FM.util.renderIcon(c.emoji, c.iconColor)} ${esc(c.name)}</span>
                      <span class="fw-7 num t-xs" style="position:relative;z-index:1;flex-shrink:0;">${FM.util.fmtShort(item.amt, true)} · ${item.pct}%</span>
                    </div>
                  `;
                }
                return `
                  <button type="button" class="st-cat-row ${selCls}" data-stcat="${c.id}" data-stidx="${idx}">
                    <div class="st-cat-bar" style="width:${item.pct}%;background:${c.iconColor || 'var(--brand)'};"></div>
                    <span class="ellipsis t-xs" style="position:relative;z-index:1;">${FM.util.renderIcon(c.emoji, c.iconColor)} ${esc(c.name)}</span>
                    <span class="fw-7 num t-xs" style="position:relative;z-index:1;flex-shrink:0;">${FM.util.fmtShort(item.amt, true)} · ${item.pct}% ${deltaChip}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>
        ` : `<div class="empty-box" style="padding:12px;"><div class="t-xs">Không có dữ liệu ${catMode === 'income' ? 'thu nhập' : 'chi tiêu'}</div></div>`}
      </div>

      <!-- Interactive Weekly Rhythm + Selected Day Details -->
      <div class="card" style="padding:9px 11px;">
        <div class="flex items-c just-b mb-4">
          <div class="sec-title"><i class="fa-solid fa-fire-flame-curved"></i> Nhịp tuần</div>
          <span class="t-2xs c-3 num">Chạm cột để xem chi tiết</span>
        </div>
        <div class="wk-bars mb-8">
          ${[1, 2, 3, 4, 5, 6, 0].map((dIdx, colOrder) => {
            const v = byDow[dIdx].amt || 0;
            const hPct = maxDowVal > 0 ? Math.max(8, Math.round((v / maxDowVal) * 100)) : 8;
            const isPeak = v > 0 && dIdx === maxDowIdx;
            const isActive = dIdx === activeDow;
            return `
              <button type="button" class="wk-col ${isActive ? 'active' : ''}" data-dow="${dIdx}">
                <div class="wk-track">
                  <div class="wk-fill ${isPeak ? 'peak' : ''}" style="height:${hPct}%;--d:${colOrder * 32}ms;"></div>
                </div>
                <span class="t-2xs ${isPeak ? 'c-exp fw-8' : isActive ? 'c-brand fw-8' : 'c-3 fw-6'}">${dowNames[dIdx]}</span>
              </button>
            `;
          }).join('')}
        </div>
        <div class="insight-pill" id="st-dow-detail">
          <i class="fa-solid fa-calendar-day c-brand"></i>
          <span class="ellipsis" id="st-dow-detail-txt">
            <b>${dowNames[activeDow]}</b>: ${FM.util.fmt(activeDowData.amt, true)} (${activeDowData.count} GD)${activeDowTopCat ? ` · Hay tiêu ${esc(activeDowTopCat.name)}` : ''}
          </span>
        </div>
      </div>

      ${timeSlotStats.timedCount > 0 ? `
        <!-- Time-of-Day Spending Window -->
        <div class="card" style="padding:9px 11px;">
          <div class="flex items-c just-b mb-6">
            <div class="sec-title"><i class="fa-regular fa-clock"></i> Khung giờ hay chi</div>
            <span class="t-2xs c-3 num">${timeSlotStats.timedCount} GD có giờ</span>
          </div>
          <div class="st-slot-grid">
            ${timeSlotStats.slots.map((sl, i) => {
              const pct = timeSlotStats.maxAmt > 0 ? Math.max(6, Math.round((sl.amt / timeSlotStats.maxAmt) * 100)) : 6;
              const isPeak = i === timeSlotStats.peakIdx;
              return `
                <div class="st-slot-card ${isPeak ? 'is-peak' : ''}">
                  <span class="t-2xs fw-8 ${isPeak ? 'c-brand' : 'c-1'}">${sl.label}</span>
                  <span class="t-2xs c-3" style="font-size:8px;">${sl.range}</span>
                  <span class="t-2xs fw-8 num mt-2">${sl.amt > 0 ? FM.util.fmtShort(sl.amt, true) : '0'}</span>
                  <div class="st-slot-track"><div class="st-slot-fill" style="width:${sl.amt > 0 ? pct : 0}%"></div></div>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      ${walletList.length ? `
        <!-- Wallet Breakdown -->
        <div class="card" style="padding:9px 11px;">
          <div class="sec-title mb-6"><i class="fa-solid fa-wallet"></i> Nguồn tiền (${catMode === 'income' ? 'Thu' : 'Chi'})</div>
          <div class="flex col g-5">
            ${walletList.slice(0, 4).map((w) => {
              const pct = modeTotal > 0 ? Math.round((w.amt / modeTotal) * 100) : 0;
              return `
                <div class="st-wallet-row">
                  <div class="flex items-c g-6" style="min-width:0;flex:1;">
                    ${FM.util.renderIcon(w.wallet.icon, w.wallet.color)}
                    <div style="min-width:0;flex:1;">
                      <div class="t-xs fw-7 ellipsis">${esc(w.wallet.name)}</div>
                      <div class="t-2xs c-3">${w.count} giao dịch · ${pct}%</div>
                    </div>
                  </div>
                  <span class="t-xs fw-8 num ${catMode === 'income' ? 'c-inc' : 'c-exp'}">${FM.util.fmtShort(w.amt, true)}</span>
                </div>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      ${outliers.length ? `
        <!-- Top Largest Expenses -->
        <div class="card" style="padding:9px 11px;">
          <div class="flex items-c just-b mb-6">
            <div class="sec-title"><i class="fa-solid fa-ranking-star c-exp"></i> Khoản chi lớn nhất</div>
            ${expenses.length > 3 ? `
              <button type="button" class="sec-link" id="st-outlier-toggle">${showAllOutliers ? 'Thu gọn' : 'Xem Top 5'}</button>
            ` : ''}
          </div>
          <div class="flex col g-5">
            ${outliers.map((t, i) => {
              const c = FM.util.getCategory(t.categoryId);
              const w = FM.util.getWallet(t.walletId);
              return `
                <button type="button" class="st-outlier-row" data-sttx="${t.id}">
                  <div class="flex items-c g-6" style="min-width:0;flex:1;">
                    <span class="badge ${i === 0 ? 'badge-exp' : 'badge-warn'}">#${i + 1}</span>
                    ${FM.util.renderIcon(c.emoji, c.iconColor)}
                    <div style="min-width:0;flex:1;">
                      <div class="t-xs fw-7 ellipsis">${esc(t.note || c.name)}</div>
                      <div class="t-2xs c-3 ellipsis">${FM.util.fmtDateShort(t.date)} · ${esc(w.name)}${t.location ? ` · ${esc(String(t.location).split(',')[0])}` : ''}</div>
                    </div>
                  </div>
                  <span class="t-xs fw-8 num c-exp">-${FM.util.fmt(t.amount, true)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      ` : ''}

      <!-- Copilot Dynamic Insights -->
      <div class="card" style="padding:9px 11px;">
        <div class="sec-title mb-6"><i class="fa-solid fa-wand-magic-sparkles c-brand"></i> Copilot Nhận xét</div>
        <div class="flex col g-5">
          <div class="st-insight-item is-brand">
            <div class="t-2xs fw-7"><i class="fa-solid fa-sparkles c-brand"></i> ${esc(rhythmInsight)}</div>
          </div>
          ${copilotAlerts.map((ins) => `
            <button type="button" class="st-insight-item ${ins.level === 'danger' ? 'is-danger' : 'is-warn'}" data-inspage="${ins.page || ''}">
              <div style="min-width:0;flex:1;">
                <div class="t-2xs fw-8">${esc(ins.title)}</div>
                <div class="t-2xs c-2">${esc(ins.detail)}</div>
              </div>
              ${ins.page ? '<i class="fa-solid fa-chevron-right t-2xs c-3"></i>' : ''}
            </button>
          `).join('')}
        </div>
      </div>

      ${period === 'work' && txs.length ? `
        <div id="st-work-list">${txs.map((t) => FM.pages.transactions.renderRow(t)).join('')}</div>
      ` : ''}
    `;
  }

  function render() {
    const period = curPeriod();
    return `
      <div class="flex col g-8">
        <!-- Period Tabs (7 periods including Prev Month) -->
        <div class="tx-seg-ctrl" data-segkey="stats-period" style="grid-template-columns:repeat(7,minmax(0,1fr));">
          ${PERIOD_TABS.map(([k, lbl, tip]) => `<button class="tx-seg-btn ${period === k ? 'active' : ''}" data-sper="${k}" title="${tip}">${lbl}</button>`).join('')}
        </div>

        <div id="stats-body-wrap" class="flex col g-8">${renderBodyHTML()}</div>
      </div>
    `;
  }

  function renderMainChart(chartTab, txs) {
    const period = curPeriod();
    const meta = getPeriodMeta(period);
    const all = FM.store.filteredTransactionsByWallet(FM.state.transactions);

    if (chartTab === 'line') {
      if (period === 'year') {
        const y = parseLocalDate(FM.util.todayISO())?.getFullYear() || new Date().getFullYear();
        const mLabels = [], mInc = [], mExp = [];
        for (let m = 0; m < 12; m++) {
          const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
          mLabels.push(`T${m + 1}`);
          mInc.push(txs.filter((t) => t.date?.startsWith(ym) && t.type === 'income').reduce((s, x) => s + x.amount, 0));
          mExp.push(txs.filter((t) => t.date?.startsWith(ym) && t.type === 'expense').reduce((s, x) => s + x.amount, 0));
        }
        FM.charts.renderCashflowLine('st-main-chart', mLabels, mInc, mExp);
        return;
      }

      if (period === '3m') {
        const startD = parseLocalDate(meta.fromISO);
        const endD = parseLocalDate(meta.toISO);
        if (startD && endD) {
          const buckets = [];
          let cur = new Date(startD);
          while (cur <= endD) {
            const bStart = toISO(cur);
            const next = new Date(cur); next.setDate(cur.getDate() + 6);
            const bEnd = next <= endD ? toISO(next) : meta.toISO;
            const inB = txs.filter((t) => t.date >= bStart && t.date <= bEnd);
            buckets.push({
              lbl: `${bStart.slice(8)}/${bStart.slice(5, 7)}`,
              inc: inB.filter((t) => t.type === 'income').reduce((s, x) => s + x.amount, 0),
              exp: inB.filter((t) => t.type === 'expense').reduce((s, x) => s + x.amount, 0)
            });
            cur.setDate(cur.getDate() + 7);
          }
          FM.charts.renderCashflowLine('st-main-chart', buckets.map((b) => b.lbl), buckets.map((b) => b.inc), buckets.map((b) => b.exp));
          return;
        }
      }

      // Fill continuous days with 0 for zero-spend days
      const today = FM.util.todayISO();
      const startD = parseLocalDate(meta.fromISO);
      const endISO = (period === 'month' || period === 'work') ? (today < meta.toISO ? today : meta.toISO) : meta.toISO;
      const endD = parseLocalDate(endISO);
      if (startD && endD) {
        const spanDays = Math.round((endD - startD) / 86400000) + 1;
        if (spanDays <= 45) {
          const dayMap = {};
          txs.forEach((t) => {
            if (!t.date) return;
            if (!dayMap[t.date]) dayMap[t.date] = { inc: 0, exp: 0 };
            if (t.type === 'income') dayMap[t.date].inc += t.amount;
            if (t.type === 'expense') dayMap[t.date].exp += t.amount;
          });
          const labels = [], incSeries = [], expSeries = [];
          const cur = new Date(startD);
          while (cur <= endD) {
            const iso = toISO(cur);
            labels.push(spanDays <= 14 ? `${iso.slice(8)}/${iso.slice(5, 7)}` : iso.slice(8));
            incSeries.push(dayMap[iso]?.inc || 0);
            expSeries.push(dayMap[iso]?.exp || 0);
            cur.setDate(cur.getDate() + 1);
          }
          FM.charts.renderCashflowLine('st-main-chart', labels, incSeries, expSeries);
          return;
        }
      }

      // Long custom fallback: aggregate non-empty months/days
      const dayMap = {};
      txs.forEach((t) => {
        if (!t.date) return;
        if (!dayMap[t.date]) dayMap[t.date] = { inc: 0, exp: 0 };
        if (t.type === 'income') dayMap[t.date].inc += t.amount;
        if (t.type === 'expense') dayMap[t.date].exp += t.amount;
      });
      const sortedDays = Object.keys(dayMap).sort();
      FM.charts.renderCashflowLine(
        'st-main-chart',
        sortedDays.map((d) => d.slice(5).split('-').reverse().join('/')),
        sortedDays.map((d) => dayMap[d].inc),
        sortedDays.map((d) => dayMap[d].exp)
      );
      return;
    }

    // Bar comparison chart adapts to period
    const now = parseLocalDate(FM.util.todayISO()) || new Date();
    const anchorOffset = period === 'prev' ? 1 : 0;
    const count = period === 'year' ? 12 : period === '3m' ? 3 : 4;
    const mLabels = [], mInc = [], mExp = [];

    if (period === 'year') {
      const y = now.getFullYear();
      for (let m = 0; m < 12; m++) {
        const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
        mLabels.push(`T${m + 1}`);
        mInc.push(all.filter((t) => t.date?.startsWith(ym) && t.type === 'income').reduce((s, x) => s + x.amount, 0));
        mExp.push(all.filter((t) => t.date?.startsWith(ym) && t.type === 'expense').reduce((s, x) => s + x.amount, 0));
      }
    } else {
      const workMatch = (t) => period !== 'work' || (FM.util.isWorkTx ? FM.util.isWorkTx(t) : !!t.isWork);
      for (let i = count - 1 + anchorOffset; i >= anchorOffset; i--) {
        const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        mLabels.push(`T${d.getMonth() + 1}`);
        mInc.push(all.filter((t) => t.date?.startsWith(ym) && t.type === 'income' && workMatch(t)).reduce((s, x) => s + x.amount, 0));
        mExp.push(all.filter((t) => t.date?.startsWith(ym) && t.type === 'expense' && workMatch(t)).reduce((s, x) => s + x.amount, 0));
      }
    }
    FM.charts.renderBarComparison('st-main-chart', mLabels, mInc, mExp);
  }

  function openHealthSheet(saveRate) {
    const info = computeHealthDetails(saveRate);
    const html = `
      <div class="card-titanium text-c mb-10">
        <div class="t-2xs c-2">Điểm Sức khỏe Tài chính</div>
        <div class="t-2xl fw-8 num mt-2" style="color:${info.score >= 75 ? 'var(--inc)' : info.score >= 50 ? 'var(--warn)' : 'var(--exp)'}">${info.score} / 100</div>
        <div class="t-2xs c-3 mt-4">${info.score >= 75 ? 'Tài chính vững — tiếp tục duy trì nhịp tiết kiệm!' : info.score >= 50 ? 'Mức ổn — giảm cảnh báo hoặc tăng tỷ lệ dư để vượt 75.' : 'Cần siết chi tiêu hoặc thanh toán bớt nghĩa vụ quá hạn.'}</div>
      </div>
      <div class="flex col g-6">
        ${info.factors.map((f) => `
          <div class="card flex items-c just-b g-8" style="padding:9px 11px;">
            <span class="t-xs fw-6">${esc(f.label)}</span>
            <span class="t-xs fw-8 num ${f.cls}">${f.pts} điểm</span>
          </div>
        `).join('')}
      </div>
    `;
    FM.sheet.open({ title: 'Giải thích Điểm Sức khỏe', mode: 'medium', html });
  }

  function mountBody() {
    const { period, txs, prevTxs } = buildBodyCache();
    const chartTab = curChartTab();
    const catMode = curCatMode();
    const wrap = document.getElementById('stats-body-wrap');
    FM.micro?.bindLiquidSegs?.(wrap);
    FM.micro?.bindTitaniumTilt?.(wrap);

    // Animate SVG health ring + Hero countUp
    const arc = document.getElementById('st-health-arc');
    if (arc && arc.dataset.targetOff) {
      requestAnimationFrame(() => {
        arc.style.strokeDashoffset = arc.dataset.targetOff;
      });
    }
    const heroExpEl = document.getElementById('st-hero-exp');
    const heroRaw = Number(heroExpEl?.dataset?.countAmt || 0);
    if (heroExpEl && heroRaw > 0 && window.anime && !FM.state.settings?.hideBalance) {
      const obj = { val: 0 };
      window.anime({
        targets: obj,
        val: heroRaw,
        round: 1,
        duration: 520,
        easing: 'easeOutExpo',
        update: () => { heroExpEl.textContent = `-${FM.util.fmt(Math.round(obj.val), true)}`; }
      });
    }

    document.getElementById('st-from')?.addEventListener('change', (e) => {
      FM.store?.savePrefs?.({ statsCustomFrom: e.target.value });
      if (wrap) { wrap.innerHTML = renderBodyHTML(); mountBody(); }
    });
    document.getElementById('st-to')?.addEventListener('change', (e) => {
      FM.store?.savePrefs?.({ statsCustomTo: e.target.value });
      if (wrap) { wrap.innerHTML = renderBodyHTML(); mountBody(); }
    });
    document.getElementById('st-trip-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      FM.pages.journal?.openTripSummarySheet?.();
    });

    document.getElementById('st-health-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      const exp = txs.filter((t) => t.type === 'expense').reduce((s, x) => s + x.amount, 0);
      const inc = txs.filter((t) => t.type === 'income').reduce((s, x) => s + x.amount, 0);
      const sr = inc > 0 ? Math.round(((inc - exp) / inc) * 100) : 0;
      openHealthSheet(sr);
    });

    document.querySelectorAll('[data-ctab]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        const nextTab = b.dataset.ctab;
        document.querySelectorAll('[data-ctab]').forEach((x) => x.classList.toggle('active', x === b));
        FM.store?.savePrefs?.({ statsChartTab: nextTab });
        const titleEl = document.getElementById('st-chart-title');
        if (titleEl) {
          const lbl = nextTab === 'bar'
            ? (period === 'year' ? '12 tháng' : period === '3m' ? '3 tháng' : '4 tháng')
            : (period === 'year' ? 'Dòng tiền (12T)' : period === '3m' ? 'Dòng tiền (Tuần)' : 'Dòng tiền (Ngày)');
          titleEl.innerHTML = `<i class="fa-solid fa-chart-area"></i> ${lbl}`;
        }
        const draw = (box) => {
          box.innerHTML = '<canvas id="st-main-chart"></canvas>';
          renderMainChart(nextTab, getPeriodTxs());
        };
        if (FM.skeleton?.swap) FM.skeleton.swap('st-chart-box', FM.skeleton.chartCardHTML(nextTab === 'bar' ? 4 : 7), draw);
        else draw(document.getElementById('st-chart-box'));
      });
    });

    document.querySelectorAll('[data-scatmode]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        selectedSliceIdx = -1;
        FM.store?.savePrefs?.({ statsCatMode: b.dataset.scatmode });
        if (wrap) { wrap.innerHTML = renderBodyHTML(); mountBody(); }
      });
    });

    document.querySelectorAll('[data-stcat]').forEach((b) => {
      b.addEventListener('click', () => { FM.sound.tap(); FM.pages.transactions.openCategoryDetail(Number(b.dataset.stcat)); });
    });

    document.querySelectorAll('[data-sttx]').forEach((b) => {
      b.addEventListener('click', () => { FM.sound.tap(); FM.pages.transactions.openDetail(Number(b.dataset.sttx)); });
    });

    document.getElementById('st-outlier-toggle')?.addEventListener('click', () => {
      FM.sound.tap();
      showAllOutliers = !showAllOutliers;
      if (wrap) { wrap.innerHTML = renderBodyHTML(); mountBody(); }
    });

    document.querySelectorAll('[data-inspage]').forEach((b) => {
      if (!b.dataset.inspage) return;
      b.addEventListener('click', () => { FM.sound.tap(); FM.router.go(b.dataset.inspage); });
    });

    // Interactive Weekday Rhythm selection
    const dowNames = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const expenses = txs.filter((t) => t.type === 'expense');
    const byDow = Array.from({ length: 7 }, () => ({ amt: 0, count: 0, cats: {} }));
    expenses.forEach((t) => {
      const d = parseLocalDate(t.date);
      if (!d) return;
      const dow = d.getDay();
      byDow[dow].amt += t.amount;
      byDow[dow].count += 1;
      byDow[dow].cats[t.categoryId] = (byDow[dow].cats[t.categoryId] || 0) + t.amount;
    });

    wrap?.querySelectorAll('[data-dow]').forEach((col) => {
      col.addEventListener('click', () => {
        FM.sound.tap();
        const dow = Number(col.dataset.dow);
        selectedDow = dow;
        wrap.querySelectorAll('[data-dow]').forEach((c) => c.classList.toggle('active', Number(c.dataset.dow) === dow));
        const info = byDow[dow] || { amt: 0, count: 0, cats: {} };
        const topCid = Object.entries(info.cats).sort((a, b) => b[1] - a[1])[0]?.[0];
        const topCat = topCid ? FM.util.getCategory(topCid) : null;
        const txtEl = document.getElementById('st-dow-detail-txt');
        if (txtEl) {
          txtEl.innerHTML = `<b>${dowNames[dow]}</b>: ${FM.util.fmt(info.amt, true)} (${info.count} GD)${topCat ? ` · Hay tiêu ${esc(topCat.name)}` : ''}`;
        }
      });
    });

    renderMainChart(chartTab, txs);

    const catStats = computeCategoryBreakdown(txs, prevTxs, catMode);
    if (catStats.items.length) {
      const pal = ['#FF6B00', '#007AFF', '#34C759', '#5856D6', '#FF3B30', '#64748B'];
      const updateCenterAndRows = (idx) => {
        const lblEl = document.getElementById('st-center-lbl');
        const valEl = document.getElementById('st-center-val');
        wrap?.querySelectorAll('[data-stidx]').forEach((row) => {
          row.classList.toggle('is-sel', Number(row.dataset.stidx) === idx);
        });
        if (idx >= 0 && catStats.items[idx]) {
          const item = catStats.items[idx];
          if (lblEl) lblEl.textContent = `${item.cat.name} (${item.pct}%)`;
          if (valEl) valEl.textContent = FM.util.fmtShort(item.amt, true);
        } else {
          if (lblEl) lblEl.textContent = `${catStats.count} mục`;
          if (valEl) valEl.textContent = FM.util.fmtShort(catStats.total, true);
        }
      };

      FM.charts.renderDoughnut(
        'st-doughnut-chart',
        catStats.items.map((x) => x.cat.name),
        catStats.items.map((x) => x.amt),
        catStats.items.map((x, i) => x.cat.iconColor || pal[i % pal.length]),
        {
          onSelectIndex: (idx) => {
            FM.sound.tap();
            if (idx >= 0 && selectedSliceIdx === idx && catStats.items[idx] && !catStats.items[idx].isOther) {
              FM.pages.transactions.openCategoryDetail(catStats.items[idx].cid);
              return;
            }
            selectedSliceIdx = idx === selectedSliceIdx ? -1 : idx;
            updateCenterAndRows(selectedSliceIdx);
          }
        }
      );
    } else {
      FM.charts.destroy('st-doughnut-chart');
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
        selectedSliceIdx = -1;
        selectedDow = null;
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
