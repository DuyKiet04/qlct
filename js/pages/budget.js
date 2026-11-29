/* =========================================================
   06. Budget — Time Pace, Multi-Cat, Drill-Down & Auto-Suggest
   ========================================================= */
(function (FM) {
  const SCOPE_META = {
    monthly:  { label: 'Tháng',     ico: 'fa-calendar' },
    category: { label: 'Danh mục',  ico: 'fa-tag' },
    weekly:   { label: 'Tuần',      ico: 'fa-bolt' },
    work:     { label: 'Đi làm',    ico: 'fa-briefcase' },
    trip:     { label: 'Chuyến đi', ico: 'fa-plane' }
  };

  let statusFilter = 'all'; // 'all' | 'alert' | 'safe'

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getActiveYM() {
    return FM.state.prefs?.budgetViewYM || FM.util.todayISO().slice(0, 7);
  }

  function stepMonthYM(ym, delta) {
    const [y, m] = ym.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }

  function formatYMLabel(ym) {
    const [y, m] = ym.split('-');
    return `T.${Number(m)}/${y}`;
  }

  function isBudgetActiveInYM(b, viewYM) {
    if (b.autoRenew === false && b.month) return b.month === viewYM;
    return true;
  }

  function getSelectedCatIds(b) {
    if (Array.isArray(b?.categoryIds) && b.categoryIds.length) return b.categoryIds.map(Number);
    if (b?.categoryId) return [Number(b.categoryId)];
    return [];
  }

  function getMonthPaceInfo(viewYM) {
    const today = FM.util.todayISO();
    const curYM = today.slice(0, 7);
    if (viewYM !== curYM) return null;
    const [y, m] = viewYM.split('-').map(Number);
    const daysInMonth = new Date(y, m, 0).getDate();
    const elapsedDays = Math.max(1, Number(today.slice(8)) || 1);
    const remainDays = Math.max(1, daysInMonth - elapsedDays);
    return {
      elapsedDays,
      daysInMonth,
      remainDays,
      pacePct: Math.min(100, Math.round((elapsedDays / daysInMonth) * 100))
    };
  }

  function getMatchingTxs(b, viewYM) {
    if (FM.store.getMatchingTransactionsForBudget) {
      return FM.store.getMatchingTransactionsForBudget(b, { ym: viewYM, useWalletFilter: true });
    }
    const txs = FM.store.filteredTransactionsByWallet(FM.state.transactions);
    const cats = getSelectedCatIds(b);
    return txs.filter((t) => {
      if (t.type !== 'expense' || !t.date || !t.date.startsWith(viewYM)) return false;
      if (b.scope === 'work' && !(FM.util.isWorkTx ? FM.util.isWorkTx(t) : !!t.isWork)) return false;
      if (cats.length) return cats.includes(Number(t.categoryId));
      return true;
    });
  }

  function computeHeroStats(budgets, viewYM, scopeFilter) {
    const getLim = (b) => (FM.store.getEffectiveBudgetLimit
      ? FM.store.getEffectiveBudgetLimit(b, { ym: viewYM, useWalletFilter: true }).effectiveLimit
      : Number(b.amount || 0));

    const umbrellas = scopeFilter === 'all'
      ? budgets.filter((b) => b.scope === 'monthly' && getSelectedCatIds(b).length === 0)
      : [];
    const components = budgets.filter((b) => !umbrellas.includes(b));
    const deduped = umbrellas.length > 0 && components.length > 0;

    const totalLim = deduped
      ? umbrellas.reduce((s, b) => s + getLim(b), 0)
      : budgets.reduce((s, b) => s + getLim(b), 0);

    // Deduplicate overlapping transactions across budgets
    const seenIds = new Set();
    let totalSpent = 0;
    let warnCount = 0;
    let overCount = 0;

    budgets.forEach((b) => {
      const lim = getLim(b);
      const txs = getMatchingTxs(b, viewYM);
      let bSpent = 0;
      txs.forEach((t) => {
        bSpent += Number(t.amount) || 0;
        const tid = t.id ?? `${t.date}|${t.amount}|${t.note}`;
        if (!seenIds.has(tid)) {
          seenIds.add(tid);
          totalSpent += Number(t.amount) || 0;
        }
      });
      const warnThresh = Math.max(50, Math.min(95, Number(b.warnAt) || 80));
      const pct = lim > 0 ? Math.round((bSpent / lim) * 100) : 0;
      if (pct >= 100) overCount += 1;
      else if (pct >= warnThresh) warnCount += 1;
    });

    const totalPct = totalLim > 0 ? Math.min(100, Math.round((totalSpent / totalLim) * 100)) : 0;
    const rawPct = totalLim > 0 ? Math.round((totalSpent / totalLim) * 100) : 0;
    return { totalLim, totalSpent, totalPct, rawPct, warnCount, overCount, deduped };
  }

  function renderListHTML(budgets, viewYM = getActiveYM()) {
    const pace = getMonthPaceInfo(viewYM);
    const filtered = budgets.filter((b) => {
      if (statusFilter === 'all') return true;
      const spent = FM.store.computeBudgetSpent(b, { ym: viewYM, useWalletFilter: true });
      const limInfo = FM.store.getEffectiveBudgetLimit
        ? FM.store.getEffectiveBudgetLimit(b, { ym: viewYM, useWalletFilter: true })
        : { effectiveLimit: Number(b.amount) || 0 };
      const lim = limInfo.effectiveLimit;
      const pct = lim > 0 ? Math.round((spent / lim) * 100) : 0;
      const warnThresh = Math.max(50, Math.min(95, Number(b.warnAt) || 80));
      return statusFilter === 'alert' ? pct >= warnThresh : pct < warnThresh;
    });

    if (filtered.length === 0) {
      return `
        <div class="card empty-box">
          <div class="empty-ico"><i class="fa-solid fa-bullseye"></i></div>
          <div class="t-xs fw-7">${budgets.length ? 'Không có ngân sách ở mục lọc này' : 'Chưa có ngân sách trong kỳ này'}</div>
          ${!budgets.length ? '<button type="button" class="btn btn-soft btn-xs mt-8" id="bud-empty-auto"><i class="fa-solid fa-wand-magic-sparkles c-brand"></i> Gợi ý tự động</button>' : ''}
        </div>
      `;
    }

    return filtered.map((b) => {
      const spent = FM.store.computeBudgetSpent(b, { ym: viewYM, useWalletFilter: true });
      const limInfo = FM.store.getEffectiveBudgetLimit
        ? FM.store.getEffectiveBudgetLimit(b, { ym: viewYM, useWalletFilter: true })
        : { baseLimit: Number(b.amount) || 0, rolloverBonus: 0, effectiveLimit: Number(b.amount) || 0 };
      const lim = limInfo.effectiveLimit;
      const pct = lim > 0 ? Math.round((spent / lim) * 100) : 0;
      const barW = Math.min(100, pct);
      const rem = lim - spent;
      const warnThresh = Math.max(50, Math.min(95, Number(b.warnAt) || 80));

      const catIds = getSelectedCatIds(b);
      const cat = catIds[0] ? FM.util.getCategory(catIds[0]) : null;
      const meta = SCOPE_META[b.scope] || SCOPE_META.monthly;
      const isFastPace = !!(pace && b.scope !== 'weekly' && spent > 0 && pct < warnThresh && pct > pace.pacePct * 1.35);

      const badge = pct >= 100 ? `<span class="badge badge-exp">Vượt ${pct}%</span>`
                  : pct >= warnThresh ? `<span class="badge badge-warn">Đạt ${pct}%</span>`
                  : `<span class="badge badge-inc">${pct}%</span>`;

      const dailySafe = (pace && b.scope !== 'weekly' && rem > 0) ? Math.round(rem / pace.remainDays) : null;
      const iconBg = cat?.iconBg || 'var(--brand-tint)';
      const iconCol = cat?.iconColor || 'var(--brand)';

      const contentHtml = `
        <div class="ico-box" style="background:${iconBg};color:${iconCol}">
          ${cat ? FM.util.renderIcon(cat.emoji, cat.iconColor) : `<i class="fa-solid ${meta.ico}"></i>`}
        </div>
        <div class="f1" style="min-width:0">
          <div class="flex just-b items-c mb-4 g-4">
            <span class="t-sm fw-7 ellipsis">${esc(b.name)}${catIds.length > 1 ? ` <span class="badge badge-info" style="font-size:8px;">+${catIds.length - 1}</span>` : ''}${b.autoRenew === false ? ' <span class="c-3 t-2xs">(1 kỳ)</span>' : ''}</span>
            <div class="flex items-c g-4" style="flex-shrink:0;">
              ${b.scope === 'weekly' ? '<span class="badge badge-violet" style="font-size:8px;">Tuần này</span>' : ''}
              ${isFastPace ? '<span class="badge badge-warn" style="font-size:8px;">Nhanh</span>' : ''}
              ${limInfo.rolloverBonus > 0 ? `<span class="badge badge-info" style="font-size:8px;">+${FM.util.fmtShort(limInfo.rolloverBonus)}</span>` : ''}
              ${badge}
            </div>
          </div>
          <div class="progress-track ${warnThresh === 80 ? 'has-milestone' : ''}">
            <div class="progress-fill bud-bar-anim ${pct >= 100 ? 'danger' : pct >= warnThresh ? 'warn' : ''}" style="width:${barW}%"></div>
            ${pace && b.scope !== 'weekly' ? `<span class="bud-pace-pin" style="left:${pace.pacePct}%" title="Tiến độ tháng ${pace.pacePct}%"></span>` : ''}
          </div>
          <div class="flex just-b t-2xs mt-4 g-4">
            <span class="c-3 num">${FM.util.fmtShort(spent, true)} / ${FM.util.fmtShort(lim, true)}</span>
            <span class="fw-7 num ${rem < 0 ? 'c-exp' : 'c-inc'}">
              ${rem >= 0
                ? (dailySafe ? `Còn ${FM.util.fmtShort(rem, true)} (~${FM.util.fmtShort(dailySafe, true)}/N)` : `Còn ${FM.util.fmtShort(rem, true)}`)
                : `Vượt ${FM.util.fmtShort(Math.abs(rem), true)}`}
            </span>
          </div>
        </div>
      `;
      return FM.swipeRow.render({ id: b.id, type: 'budget', contentHtml });
    }).join('');
  }

  function render() {
    const scopeFilter = FM.state.prefs?.budgetScope || 'all';
    const viewYM = getActiveYM();
    const curYM = FM.util.todayISO().slice(0, 7);
    const budgets = FM.state.budgets
      .filter((b) => isBudgetActiveInYM(b, viewYM))
      .filter((b) => scopeFilter === 'all' || b.scope === scopeFilter);

    const hero = computeHeroStats(budgets, viewYM, scopeFilter);
    const pace = getMonthPaceInfo(viewYM);
    const heroRem = hero.totalLim - hero.totalSpent;
    const dailySafe = (pace && heroRem > 0) ? Math.round(heroRem / pace.remainDays) : 0;
    const alertTotal = hero.warnCount + hero.overCount;

    return `
      <div class="flex col g-10">
        <div class="card-titanium">
          <div class="flex just-b items-c g-6">
            <div>
              <button type="button" class="t-2xs c-2 inline-flex items-c g-4" id="bud-month-btn" title="Chọn tháng">
                <i class="fa-solid fa-bullseye c-brand"></i> Hạn mức ${formatYMLabel(viewYM)}
                <i class="fa-solid fa-caret-down t-2xs c-3"></i>
              </button>
              <div class="t-xl fw-8 num mt-2" id="bud-hero-lim" data-count-amt="${hero.totalLim}">${FM.util.fmt(hero.totalLim, true)}</div>
            </div>
            <div class="flex items-c g-4">
              ${viewYM !== curYM ? '<button type="button" class="btn btn-soft btn-xs c-brand" id="bud-today-btn">Tháng này</button>' : ''}
              <button type="button" class="btn btn-soft btn-xs" id="bud-prev-m"><i class="fa-solid fa-chevron-left"></i></button>
              <button type="button" class="btn btn-soft btn-xs" id="bud-next-m"><i class="fa-solid fa-chevron-right"></i></button>
              <span id="bud-hero-badge" class="badge ${hero.rawPct >= 100 ? 'badge-exp' : hero.rawPct >= 80 ? 'badge-warn' : 'badge-inc'} num">${hero.rawPct}%</span>
            </div>
          </div>

          <div class="progress-track has-milestone mt-8" id="bud-hero-track">
            <div id="bud-hero-bar" class="progress-fill bud-bar-anim ${hero.rawPct >= 100 ? 'danger' : hero.rawPct >= 80 ? 'warn' : ''}" style="width:${hero.totalPct}%"></div>
            ${pace ? `<span class="bud-pace-pin" style="left:${pace.pacePct}%" title="Đã qua ${pace.pacePct}% tháng"></span>` : ''}
          </div>
          <div class="flex just-b t-2xs c-2 mt-6">
            <span class="num" id="bud-hero-spent">Đã chi: ${FM.util.fmt(hero.totalSpent, true)}${hero.deduped ? ' · Đã chống cộng trùng' : ''}</span>
            <span class="num fw-7" id="bud-hero-pct">${hero.rawPct}%</span>
          </div>

          <div class="bud-hero-stats">
            <div>
              <div class="t-2xs c-3" id="bud-hero-rem-lbl">${heroRem >= 0 ? 'Còn lại' : 'Đã vượt'}</div>
              <div class="t-xs fw-8 num ${heroRem >= 0 ? 'c-inc' : 'c-exp'}" id="bud-hero-rem">${FM.util.fmtShort(Math.abs(heroRem), true)}</div>
            </div>
            <div>
              <div class="t-2xs c-3">${pace ? `Mỗi ngày (${pace.remainDays}N)` : 'Số mục'}</div>
              <div class="t-xs fw-8 num" id="bud-hero-daily">${pace ? (heroRem > 0 ? FM.util.fmtShort(dailySafe, true) : '0 đ') : budgets.length}</div>
            </div>
            <div class="text-r">
              <div class="t-2xs c-3">Trạng thái</div>
              <div class="t-xs fw-8 ${hero.overCount > 0 ? 'c-exp' : hero.warnCount > 0 ? 'c-warn' : 'c-inc'}" id="bud-hero-status">
                ${hero.overCount > 0 ? `${hero.overCount} vượt` : hero.warnCount > 0 ? `${hero.warnCount} gần mức` : 'An toàn'}
              </div>
            </div>
          </div>
        </div>

        <div class="scroll-x">
          <div class="tx-seg-ctrl tx-seg-sm tx-seg-scroll" data-segkey="budget-scope">
            <button type="button" class="tx-seg-btn ${scopeFilter === 'all' ? 'active' : ''}" data-bscope="all">Tất cả</button>
            ${Object.entries(SCOPE_META).map(([k, m]) => `<button type="button" class="tx-seg-btn ${scopeFilter === k ? 'active' : ''}" data-bscope="${k}"><i class="fa-solid ${m.ico}"></i> ${m.label}</button>`).join('')}
          </div>
        </div>

        <!-- Status Quick Filter + Smart Auto-Budget Action -->
        <div class="flex items-c just-b g-6">
          <div class="flex items-c g-4">
            <button type="button" class="pill ${statusFilter === 'all' ? 'active' : ''}" data-bstat="all" style="padding:4px 9px;font-size:10px;">Tất cả (${budgets.length})</button>
            <button type="button" class="pill ${statusFilter === 'alert' ? 'active' : ''}" data-bstat="alert" style="padding:4px 9px;font-size:10px;">Cảnh báo${alertTotal ? ` (${alertTotal})` : ''}</button>
            <button type="button" class="pill ${statusFilter === 'safe' ? 'active' : ''}" data-bstat="safe" style="padding:4px 9px;font-size:10px;">Ổn</button>
          </div>
          <button type="button" class="btn btn-soft btn-xs c-brand" id="bud-auto-btn" style="flex-shrink:0;">
            <i class="fa-solid fa-wand-magic-sparkles"></i> Gợi ý
          </button>
        </div>

        <div id="bud-list-wrap">${renderListHTML(budgets, viewYM)}</div>
      </div>
    `;
  }

  function openBudgetDetailSheet(budget, viewYM = getActiveYM()) {
    FM.sound.tap();
    const spent = FM.store.computeBudgetSpent(budget, { ym: viewYM, useWalletFilter: true });
    const limInfo = FM.store.getEffectiveBudgetLimit
      ? FM.store.getEffectiveBudgetLimit(budget, { ym: viewYM, useWalletFilter: true })
      : { baseLimit: Number(budget.amount) || 0, rolloverBonus: 0, effectiveLimit: Number(budget.amount) || 0 };
    const lim = limInfo.effectiveLimit;
    const pct = lim > 0 ? Math.round((spent / lim) * 100) : 0;
    const rem = lim - spent;
    const pace = getMonthPaceInfo(viewYM);
    const catIds = getSelectedCatIds(budget);
    const catNames = catIds.map((cid) => FM.util.getCategory(cid).name).join(', ') || 'Tất cả danh mục';
    const matchingTxs = [...getMatchingTxs(budget, viewYM)].sort((a, b) => String(b.date).localeCompare(String(a.date)));

    // 4-month history bars for this budget
    const trend = [];
    for (let i = 3; i >= 0; i--) {
      const mYM = stepMonthYM(viewYM, -i);
      const val = FM.store.computeBudgetSpent(budget, { ym: mYM, useWalletFilter: true });
      trend.push({ ym: mYM, lbl: `T${Number(mYM.slice(5))}`, val });
    }
    const maxTrend = Math.max(...trend.map((x) => x.val), lim, 1);

    const html = `
      <div class="card-titanium mb-8">
        <div class="flex items-c just-b mb-4">
          <span class="t-2xs c-2">${esc(catNames)} · Ngưỡng báo ${Number(budget.warnAt) || 80}%</span>
          <span class="badge ${pct >= 100 ? 'badge-exp' : pct >= (Number(budget.warnAt) || 80) ? 'badge-warn' : 'badge-inc'} num">${pct}%</span>
        </div>
        <div class="flex items-b just-b g-8">
          <div class="t-xl fw-8 num ${rem < 0 ? 'c-exp' : 'c-1'}">${FM.util.fmt(spent, true)}</div>
          <div class="t-xs c-3 num">/ ${FM.util.fmt(lim, true)}</div>
        </div>
        <div class="progress-track mt-6">
          <div class="progress-fill ${pct >= 100 ? 'danger' : pct >= (Number(budget.warnAt) || 80) ? 'warn' : ''}" style="width:${Math.min(100, pct)}%"></div>
          ${pace && budget.scope !== 'weekly' ? `<span class="bud-pace-pin" style="left:${pace.pacePct}%"></span>` : ''}
        </div>
        <div class="flex just-b t-2xs mt-6">
          <span class="${rem < 0 ? 'c-exp fw-7' : 'c-inc fw-7'} num">${rem >= 0 ? `Còn ${FM.util.fmt(rem, true)}` : `Vượt ${FM.util.fmt(Math.abs(rem), true)}`}</span>
          ${limInfo.rolloverBonus > 0 ? `<span class="c-info fw-7">+${FM.util.fmtShort(limInfo.rolloverBonus)} rollover</span>` : (pace ? `<span class="c-3">Còn ${pace.remainDays}N (${FM.util.fmtShort(Math.max(0, Math.round(rem / pace.remainDays)), true)}/N)</span>` : '')}
        </div>
      </div>

      <div class="flex g-5 mb-8">
        <button type="button" class="btn btn-soft btn-xs" data-budnudge="-0.1">-10%</button>
        <button type="button" class="btn btn-soft btn-xs" data-budnudge="0.1">+10%</button>
        <button type="button" class="btn btn-brand btn-xs f1" id="bud-det-add"><i class="fa-solid fa-plus"></i> Ghi chi</button>
        <button type="button" class="btn btn-soft btn-xs" id="bud-det-edit"><i class="fa-solid fa-pen"></i> Sửa</button>
      </div>

      <div class="card mb-8" style="padding:8px 10px;">
        <div class="flex items-c just-b mb-4">
          <span class="t-2xs fw-7 c-3 uppercase">Xu hướng 4 tháng</span>
          <span class="t-2xs c-3 num">Hạn mức: ${FM.util.fmtShort(lim, true)}</span>
        </div>
        <div class="bud-trend-bars">
          ${trend.map((t) => {
            const hPct = Math.max(8, Math.round((t.val / maxTrend) * 100));
            return `
              <div class="bud-trend-col">
                <span class="t-2xs c-3 num">${t.val > 0 ? FM.util.fmtShort(t.val, true) : '0'}</span>
                <div class="bud-trend-track"><div class="bud-trend-fill ${t.val > lim ? 'over' : ''}" style="height:${hPct}%"></div></div>
                <span class="t-2xs fw-7 ${t.ym === viewYM ? 'c-brand' : 'c-3'}">${t.lbl}</span>
              </div>
            `;
          }).join('')}
        </div>
      </div>

      <div class="t-2xs fw-7 c-3 mb-4 uppercase">Giao dịch trong kỳ (${matchingTxs.length})</div>
      <div id="bud-det-txs">
        ${matchingTxs.length ? matchingTxs.map((t) => FM.pages.transactions.renderRow(t)).join('') : '<div class="card empty-box" style="padding:12px;"><div class="t-xs">Chưa có giao dịch chi cho ngân sách này</div></div>'}
      </div>
    `;

    FM.sheet.open({
      title: budget.name,
      mode: 'medium',
      html,
      onMount: (body) => {
        body.querySelectorAll('[data-budnudge]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            FM.sound.tap();
            const delta = Number(btn.dataset.budnudge);
            const nextAmt = Math.max(50000, Math.round((budget.amount * (1 + delta)) / 50000) * 50000);
            await FM.db.put('budgets', { ...budget, amount: nextAmt });
            await FM.store.reloadAll();
            FM.sound.success();
            FM.micro.toast(`Hạn mức mới: ${FM.util.fmtShort(nextAmt)}`);
            const fresh = FM.state.budgets.find((x) => x.id === budget.id);
            FM.router.refresh();
            if (fresh) openBudgetDetailSheet(fresh, viewYM);
          });
        });

        body.querySelector('#bud-det-add')?.addEventListener('click', () => {
          FM.sound.tap();
          FM.sheet.close();
          FM.pages.addTransaction.open({
            type: 'expense',
            categoryId: catIds[0] || undefined,
            isWork: budget.scope === 'work'
          });
        });

        body.querySelector('#bud-det-edit')?.addEventListener('click', () => {
          FM.sound.tap();
          FM.sheet.close();
          openBudgetSheet(budget);
        });

        FM.swipeRow.bindAll(body.querySelector('#bud-det-txs'), {
          onTap: (id) => { FM.sheet.close(); FM.pages.transactions.openDetail(id); },
          onEdit: (id) => { FM.sheet.close(); FM.pages.addTransaction.open({ editId: id }); },
          onEditCategory: (id) => { FM.sheet.close(); FM.pages.transactions.openCategoryForTx(id); },
          onDelete: async (id) => { await FM.store.deleteTransaction(id); FM.sheet.close(); FM.router.refresh(); }
        });
      }
    });
  }

  function openAutoBudgetSheet() {
    FM.sound.tap();
    const viewYM = getActiveYM();
    const curCoveredCats = new Set();
    FM.state.budgets.filter((b) => isBudgetActiveInYM(b, viewYM)).forEach((b) => {
      getSelectedCatIds(b).forEach((cid) => curCoveredCats.add(cid));
    });

    const pastYMs = [-1, -2, -3].map((d) => stepMonthYM(viewYM, d));
    const txs = FM.store.filteredTransactionsByWallet(FM.state.transactions);
    const catTotals = {};
    txs.forEach((t) => {
      if (t.type !== 'expense' || !t.date) return;
      if (pastYMs.includes(t.date.slice(0, 7))) {
        catTotals[t.categoryId] = (catTotals[t.categoryId] || 0) + Number(t.amount);
      }
    });

    const suggestions = Object.entries(catTotals)
      .map(([cid, sum]) => {
        const cat = FM.util.getCategory(Number(cid));
        const avg = Math.round(sum / 3);
        const recLim = Math.max(200000, Math.round(avg / 100000) * 100000);
        return { cid: Number(cid), cat, avg, recLim, checked: !curCoveredCats.has(Number(cid)) };
      })
      .filter((s) => !curCoveredCats.has(s.cid) && s.avg >= 50000)
      .sort((a, b) => b.avg - a.avg)
      .slice(0, 6);

    if (!suggestions.length) {
      FM.micro.toast('Các danh mục chi gần đây đều đã có ngân sách');
      return;
    }

    const html = `
      <div class="t-2xs c-2 mb-8">Dựa trên trung bình chi 3 tháng trước (${pastYMs.map(formatYMLabel).join(', ')}):</div>
      <div class="flex col g-6" id="bud-auto-list">
        ${suggestions.map((s, idx) => `
          <div class="bud-suggest-row ${s.checked ? 'active' : ''}" data-sidx="${idx}">
            <input type="checkbox" class="tx-chk" data-suse="${idx}" ${s.checked ? 'checked' : ''}>
            ${FM.util.renderIcon(s.cat.emoji, s.cat.iconColor)}
            <div class="f1" style="min-width:0;">
              <div class="t-xs fw-7 ellipsis">${esc(s.cat.name)}</div>
              <div class="t-2xs c-3 num">TB: ${FM.util.fmtShort(s.avg, true)}/tháng</div>
            </div>
            <input type="number" class="input num" data-samt="${idx}" value="${s.recLim}" style="width:94px;padding:5px 7px;text-align:right;font-size:11px;">
          </div>
        `).join('')}
      </div>
    `;

    FM.sheet.open({
      title: 'Gợi ý Bộ Ngân sách',
      mode: 'medium',
      html,
      footerHtml: `<button type="button" class="btn btn-brand btn-block" id="bud-auto-apply"><i class="fa-solid fa-check"></i> Tạo ngân sách đã chọn</button>`,
      onMount: (body, footer) => {
        body.querySelectorAll('[data-suse]').forEach((chk) => {
          chk.addEventListener('change', () => {
            const idx = Number(chk.dataset.suse);
            suggestions[idx].checked = chk.checked;
            body.querySelector(`[data-sidx="${idx}"]`)?.classList.toggle('active', chk.checked);
          });
        });
        footer.querySelector('#bud-auto-apply')?.addEventListener('click', async () => {
          FM.sound.tap();
          let created = 0;
          for (let i = 0; i < suggestions.length; i++) {
            const s = suggestions[i];
            if (!s.checked) continue;
            const amt = Number(body.querySelector(`[data-samt="${i}"]`)?.value) || s.recLim;
            if (amt <= 0) continue;
            await FM.db.add('budgets', {
              name: s.cat.name,
              scope: 'category',
              categoryId: s.cid,
              categoryIds: [s.cid],
              amount: amt,
              warnAt: 80,
              autoRenew: true,
              rollover: false,
              month: viewYM,
              createdAt: new Date().toISOString()
            });
            created += 1;
          }
          if (!created) {
            FM.micro.toast('Chọn ít nhất 1 mục');
            return;
          }
          await FM.store.reloadAll();
          FM.sound.success();
          FM.sheet.close();
          FM.micro.toast(`Đã tạo ${created} ngân sách`);
          FM.router.refresh();
        });
      }
    });
  }

  function openMonthPicker() {
    FM.sound.tap();
    const activeYM = getActiveYM();
    const curYM = FM.util.todayISO().slice(0, 7);
    const months = [];
    for (let d = -5; d <= 2; d++) months.push(stepMonthYM(curYM, d));
    const html = `
      <div class="cal-picker-grid">
        ${months.map((ym) => `
          <button type="button" class="cal-picker-btn ${ym === activeYM ? 'active' : ''} ${ym === curYM ? 'is-cur' : ''}" data-budym="${ym}">${formatYMLabel(ym)}</button>
        `).join('')}
      </div>
    `;
    FM.sheet.open({
      title: 'Chọn tháng xem ngân sách',
      mode: 'compact',
      html,
      onMount: (body) => {
        body.querySelectorAll('[data-budym]').forEach((btn) => {
          btn.addEventListener('click', () => {
            FM.sound.tap();
            FM.store?.savePrefs?.({ budgetViewYM: btn.dataset.budym });
            FM.sheet.close();
            FM.router.refresh({ skeleton: true, delay: 140 });
          });
        });
      }
    });
  }

  function openBudgetSheet(editItem = null) {
    const isEdit = !!editItem;
    const expCats = FM.state.categories.filter((c) => c.type === 'expense');
    let autoRenew = editItem ? editItem.autoRenew !== false : true;
    let rollover = !!editItem?.rollover;
    let warnAt = Number(editItem?.warnAt) || 80;
    const selectedCats = new Set(getSelectedCatIds(editItem));

    const html = `
      ${isEdit ? `<div class="flex just-e mb-4"><button type="button" class="btn btn-xs btn-danger" id="bud-del"><i class="fa-solid fa-trash"></i> Xóa</button></div>` : ''}
      <div class="field"><label class="field-lbl">Tên ngân sách</label><input type="text" class="input" id="bud-name" value="${esc(editItem?.name || '')}" placeholder="Ăn uống, Đi chơi..."></div>
      <div class="grid-2 field">
        <div>
          <label class="field-lbl">Loại</label>
          <select class="input" id="bud-scope">
            ${Object.entries(SCOPE_META).map(([k, m]) => `<option value="${k}" ${editItem?.scope === k ? 'selected' : ''}>${m.label}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="field-lbl">Cảnh báo khi đạt</label>
          <div class="tx-seg-ctrl tx-seg-sm" data-segkey="bud-warn" style="grid-template-columns:repeat(3,minmax(0,1fr));height:36px;">
            ${[70, 80, 90].map((w) => `<button type="button" class="tx-seg-btn ${warnAt === w ? 'active' : ''}" data-budwarn="${w}">${w}%</button>`).join('')}
          </div>
        </div>
      </div>

      <div class="field">
        <label class="field-lbl">Hạn mức (₫)</label>
        <input type="number" class="input" id="bud-amt" value="${editItem?.amount || ''}" placeholder="2000000">
        <div class="scroll-x g-4 mt-4">
          ${[500000, 1000000, 2000000, 3000000, 5000000].map((v) => `
            <button type="button" class="pill" data-budpreset="${v}" style="padding:3px 8px;font-size:9.5px;">${FM.util.fmtShort(v)}</button>
          `).join('')}
        </div>
      </div>

      <div class="field">
        <label class="field-lbl">Áp dụng danh mục (để trống = tất cả)</label>
        <div class="bud-cat-chips" id="bud-cat-chips">
          ${expCats.map((c) => `
            <button type="button" class="bud-cat-chip ${selectedCats.has(c.id) ? 'active' : ''}" data-bcat="${c.id}">
              ${FM.util.renderIcon(c.emoji, c.iconColor)}
              <span>${esc(c.name)}</span>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="card flex col g-8" style="padding:8px 10px;margin-bottom:0">
        <div class="flex items-c just-b">
          <div>
            <div class="t-xs fw-7">Tự gia hạn mỗi tháng</div>
            <div class="t-2xs c-3">Sang tháng mới tự reset mức chi về 0đ</div>
          </div>
          <button type="button" class="switch ${autoRenew ? 'on' : ''}" id="bud-renew-sw"></button>
        </div>
        <div class="flex items-c just-b" style="padding-top:6px;border-top:1px solid var(--border);">
          <div>
            <div class="t-xs fw-7">Cộng dồn dư tháng trước (Rollover)</div>
            <div class="t-2xs c-3">Tháng trước tiêu chưa hết cộng sang tháng sau</div>
          </div>
          <button type="button" class="switch ${rollover ? 'on' : ''}" id="bud-roll-sw"></button>
        </div>
      </div>
    `;
    FM.sheet.open({
      title: isEdit ? 'Sửa ngân sách' : 'Thêm ngân sách',
      mode: 'medium',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: isEdit ? 'Lưu' : 'Tạo' }),
      onMount: (body, footer) => {
        const nameEl = body.querySelector('#bud-name');
        const amtEl = body.querySelector('#bud-amt');

        body.querySelectorAll('[data-budwarn]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            warnAt = Number(b.dataset.budwarn);
            body.querySelectorAll('[data-budwarn]').forEach((x) => x.classList.toggle('active', x === b));
          });
        });

        body.querySelectorAll('[data-budpreset]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            amtEl.value = b.dataset.budpreset;
          });
        });

        body.querySelectorAll('[data-bcat]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            const cid = Number(b.dataset.bcat);
            if (selectedCats.has(cid)) selectedCats.delete(cid);
            else selectedCats.add(cid);
            b.classList.toggle('active', selectedCats.has(cid));
            if (!nameEl.value.trim() && selectedCats.size === 1) {
              nameEl.value = FM.util.getCategory(cid).name;
            }
          });
        });

        body.querySelector('#bud-renew-sw')?.addEventListener('click', (e) => {
          FM.sound.tap(); autoRenew = !autoRenew; e.currentTarget.classList.toggle('on', autoRenew);
        });
        body.querySelector('#bud-roll-sw')?.addEventListener('click', (e) => {
          FM.sound.tap(); rollover = !rollover; e.currentTarget.classList.toggle('on', rollover);
        });
        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const name = nameEl.value.trim();
            const scope = body.querySelector('#bud-scope').value;
            const amount = Number(amtEl.value);
            const catArr = Array.from(selectedCats);
            if (!name || !amount || amount <= 0) {
              FM.sound.error();
              FM.micro.toast('Nhập tên và hạn mức');
              return false;
            }
            const rec = {
              name,
              scope,
              categoryId: catArr[0] || null,
              categoryIds: catArr,
              amount,
              warnAt,
              autoRenew,
              rollover,
              month: editItem?.month || getActiveYM(),
              createdAt: editItem?.createdAt || new Date().toISOString()
            };
            if (isEdit) { rec.id = editItem.id; await FM.db.put('budgets', rec); }
            else await FM.db.add('budgets', rec);
            await FM.store.reloadAll();
            FM.sound.success(); FM.sheet.close(); FM.router.refresh();
          }
        });
        body.querySelector('#bud-del')?.addEventListener('click', async () => {
          await FM.db.remove('budgets', editItem.id);
          await FM.store.reloadAll();
          FM.sound.del(); FM.sheet.close(); FM.router.refresh();
        });
      }
    });
  }

  function bindList(viewYM = getActiveYM()) {
    document.getElementById('bud-empty-auto')?.addEventListener('click', openAutoBudgetSheet);
    FM.swipeRow.bindAll(document.getElementById('bud-list-wrap'), {
      onTap: (id) => {
        const it = FM.state.budgets.find((b) => b.id === id);
        if (it) openBudgetDetailSheet(it, viewYM);
      },
      onEdit: (id) => {
        const it = FM.state.budgets.find((b) => b.id === id);
        if (it) openBudgetSheet(it);
      },
      onDelete: async (id) => {
        await FM.db.remove('budgets', id);
        await FM.store.reloadAll();
        FM.micro.toast('Đã xóa ngân sách');
        FM.router.refresh();
      }
    });
  }

  function syncScopeUI(scopeFilter) {
    const viewYM = getActiveYM();
    const budgets = FM.state.budgets
      .filter((b) => isBudgetActiveInYM(b, viewYM))
      .filter((b) => scopeFilter === 'all' || b.scope === scopeFilter);

    const hero = computeHeroStats(budgets, viewYM, scopeFilter);
    const pace = getMonthPaceInfo(viewYM);
    const heroRem = hero.totalLim - hero.totalSpent;
    const dailySafe = (pace && heroRem > 0) ? Math.round(heroRem / pace.remainDays) : 0;

    const limEl = document.getElementById('bud-hero-lim');
    const bdgEl = document.getElementById('bud-hero-badge');
    const barEl = document.getElementById('bud-hero-bar');
    const spEl = document.getElementById('bud-hero-spent');
    const pctEl = document.getElementById('bud-hero-pct');
    const remEl = document.getElementById('bud-hero-rem');
    const remLblEl = document.getElementById('bud-hero-rem-lbl');
    const dailyEl = document.getElementById('bud-hero-daily');
    const statusEl = document.getElementById('bud-hero-status');
    const cls = hero.rawPct >= 100 ? 'danger' : hero.rawPct >= 80 ? 'warn' : '';

    if (limEl) limEl.textContent = FM.util.fmt(hero.totalLim, true);
    if (bdgEl) {
      bdgEl.className = `badge ${hero.rawPct >= 100 ? 'badge-exp' : hero.rawPct >= 80 ? 'badge-warn' : 'badge-inc'} num`;
      bdgEl.textContent = `${hero.rawPct}%`;
    }
    if (barEl) {
      barEl.className = `progress-fill bud-bar-anim ${cls}`;
      barEl.style.width = `${hero.totalPct}%`;
    }
    if (spEl) spEl.textContent = `Đã chi: ${FM.util.fmt(hero.totalSpent, true)}${hero.deduped ? ' · Đã chống cộng trùng' : ''}`;
    if (pctEl) pctEl.textContent = `${hero.rawPct}%`;
    if (remLblEl) remLblEl.textContent = heroRem >= 0 ? 'Còn lại' : 'Đã vượt';
    if (remEl) {
      remEl.className = `t-xs fw-8 num ${heroRem >= 0 ? 'c-inc' : 'c-exp'}`;
      remEl.textContent = FM.util.fmtShort(Math.abs(heroRem), true);
    }
    if (dailyEl) dailyEl.textContent = pace ? (heroRem > 0 ? FM.util.fmtShort(dailySafe, true) : '0 đ') : String(budgets.length);
    if (statusEl) {
      statusEl.className = `t-xs fw-8 ${hero.overCount > 0 ? 'c-exp' : hero.warnCount > 0 ? 'c-warn' : 'c-inc'}`;
      statusEl.textContent = hero.overCount > 0 ? `${hero.overCount} vượt` : hero.warnCount > 0 ? `${hero.warnCount} gần mức` : 'An toàn';
    }

    const alertTotal = hero.warnCount + hero.overCount;
    const allStatBtn = document.querySelector('[data-bstat="all"]');
    const alStatBtn = document.querySelector('[data-bstat="alert"]');
    if (allStatBtn) allStatBtn.textContent = `Tất cả (${budgets.length})`;
    if (alStatBtn) alStatBtn.textContent = `Cảnh báo${alertTotal ? ` (${alertTotal})` : ''}`;

    const applyLive = (el) => {
      el.innerHTML = renderListHTML(budgets, viewYM);
      bindList(viewYM);
    };
    if (FM.skeleton?.swap) FM.skeleton.swap('bud-list-wrap', FM.skeleton.rows(3, 'budget'), applyLive);
    else applyLive(document.getElementById('bud-list-wrap'));
  }

  function mount() {
    const viewYM = getActiveYM();
    const heroLimEl = document.getElementById('bud-hero-lim');
    const rawLim = Number(heroLimEl?.dataset?.countAmt || 0);
    if (heroLimEl && rawLim > 0 && window.anime && !FM.state.settings?.hideBalance) {
      const obj = { val: 0 };
      window.anime({
        targets: obj,
        val: rawLim,
        round: 1,
        duration: 460,
        easing: 'easeOutExpo',
        update: () => { heroLimEl.textContent = FM.util.fmt(Math.round(obj.val), true); }
      });
    }

    document.getElementById('bud-prev-m')?.addEventListener('click', () => {
      FM.sound.tap();
      FM.store?.savePrefs?.({ budgetViewYM: stepMonthYM(getActiveYM(), -1) });
      FM.router.refresh({ skeleton: true, delay: 160 });
    });
    document.getElementById('bud-next-m')?.addEventListener('click', () => {
      FM.sound.tap();
      FM.store?.savePrefs?.({ budgetViewYM: stepMonthYM(getActiveYM(), 1) });
      FM.router.refresh({ skeleton: true, delay: 160 });
    });
    document.getElementById('bud-today-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      FM.store?.savePrefs?.({ budgetViewYM: FM.util.todayISO().slice(0, 7) });
      FM.router.refresh({ skeleton: true, delay: 140 });
    });
    document.getElementById('bud-month-btn')?.addEventListener('click', openMonthPicker);
    document.getElementById('bud-auto-btn')?.addEventListener('click', openAutoBudgetSheet);

    document.querySelectorAll('[data-bscope]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        document.querySelectorAll('[data-bscope]').forEach((x) => x.classList.toggle('active', x === b));
        FM.store?.savePrefs?.({ budgetScope: b.dataset.bscope });
        syncScopeUI(b.dataset.bscope);
      });
    });

    document.querySelectorAll('[data-bstat]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        statusFilter = b.dataset.bstat;
        document.querySelectorAll('[data-bstat]').forEach((x) => x.classList.toggle('active', x === b));
        syncScopeUI(FM.state.prefs?.budgetScope || 'all');
      });
    });

    bindList(viewYM);
  }

  FM.pages.budget = { render, mount, openBudgetSheet };
})(window.FM = window.FM || {});
