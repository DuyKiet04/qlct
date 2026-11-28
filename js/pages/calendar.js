/* =========================================================
   04. Calendar — Heatmap, Work Toggle Mode & Day Breakdown
   ========================================================= */
(function (FM) {
  const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];

  function isWorkOnly() { return !!FM.state.prefs?.calWorkOnly; }
  function setWorkOnly(val) {
    FM.store?.savePrefs?.({ calWorkOnly: !!val });
  }

  function isWorkTx(t) {
    if (!t || t.type === 'transfer') return false;
    return Boolean(t.isWork || FM.util.getCategory(t.categoryId)?.isWork);
  }

  function render() {
    const workOnly = isWorkOnly();
    const y = FM.state.calYear;
    const m = FM.state.calMonth;
    const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
    const allWalletTxs = FM.store.filteredTransactionsByWallet(FM.state.transactions);
    const scopedTxs = workOnly ? allWalletTxs.filter(isWorkTx) : allWalletTxs;
    const monthTxs = scopedTxs.filter((t) => t.date && t.date.startsWith(ym));

    const mInc = monthTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const mExp = monthTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const mNet = mInc - mExp;

    // Breakdown by category when Work mode is active ("Đi làm tiêu những gì")
    const workCatMap = {};
    if (workOnly) {
      monthTxs.filter((t) => t.type === 'expense').forEach((t) => {
        workCatMap[t.categoryId] = (workCatMap[t.categoryId] || 0) + t.amount;
      });
    }
    const workTopCats = Object.entries(workCatMap).sort((a, b) => b[1] - a[1]);

    const firstDow = new Date(y, m, 1).getDay();
    const totalDays = new Date(y, m + 1, 0).getDate();
    const today = FM.util.todayISO();
    const sel = FM.state.calSelectedDate || today;

    const dayTotals = {};
    monthTxs.filter((t) => t.type === 'expense').forEach((t) => {
      dayTotals[t.date] = (dayTotals[t.date] || 0) + t.amount;
    });
    const maxDayExp = Math.max(...Object.values(dayTotals), 1);

    let noSpendDays = 0;
    let workDaysCount = 0;
    const todayDate = new Date();
    const capDay = (y === todayDate.getFullYear() && m === todayDate.getMonth()) ? todayDate.getDate() : totalDays;

    let cells = '';
    for (let i = 0; i < firstDow; i++) cells += '<div class="cal-cell empty"></div>';
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${ym}-${String(d).padStart(2, '0')}`;
      const dayTxs = monthTxs.filter((t) => t.date === iso);
      const hasInc = dayTxs.some((t) => t.type === 'income');
      const hasExp = dayTxs.some((t) => t.type === 'expense');
      const hasJour = !workOnly && FM.state.journal.some((j) => j.date === iso);
      const dayExp = dayTotals[iso] || 0;
      const dayInc = dayTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);

      if (d <= capDay && dayExp === 0) noSpendDays++;
      if (dayTxs.length > 0) workDaysCount++;

      let heatCls = '';
      if (dayExp > 0) {
        const ratio = dayExp / maxDayExp;
        heatCls = ratio > 0.66 ? 'heat-3' : ratio > 0.3 ? 'heat-2' : 'heat-1';
      } else if (workOnly && dayInc > 0) {
        heatCls = 'work-inc';
      }

      cells += `
        <button class="cal-cell ${heatCls} ${iso === today ? 'today' : ''} ${iso === sel ? 'selected' : ''}" data-calday="${iso}">
          <span class="cal-num">${d}</span>
          <div class="cal-dots">
            ${hasInc ? '<span class="cal-dot" style="background:var(--inc)"></span>' : ''}
            ${hasExp ? '<span class="cal-dot" style="background:var(--exp)"></span>' : ''}
            ${hasJour ? '<span class="cal-dot" style="background:var(--violet)"></span>' : ''}
          </div>
          ${dayExp ? `<span class="cal-mini-amt c-exp">-${FM.util.fmtShort(dayExp, true)}</span>` : dayInc ? `<span class="cal-mini-amt c-inc">+${FM.util.fmtShort(dayInc, true)}</span>` : ''}
        </button>
      `;
    }

    const selTxs = scopedTxs.filter((t) => t.date === sel);
    const selExp = selTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const selInc = selTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);

    return `
      <div class="flex col g-10">
        <div class="card">
          <div class="flex items-c just-b mb-6">
            <button class="btn btn-soft btn-xs" id="cal-prev"><i class="fa-solid fa-chevron-left"></i></button>
            <div class="text-c">
              <div class="t-md fw-8">${MONTHS[m]} ${y}</div>
              <div class="t-2xs ${workOnly ? 'c-info' : 'c-inc'} fw-6">
                ${workOnly
                  ? `<i class="fa-solid fa-briefcase"></i> ${workDaysCount} ngày đi làm`
                  : `<i class="fa-solid fa-leaf"></i> ${noSpendDays} ngày 0đ`}
              </div>
            </div>
            <button class="btn btn-soft btn-xs" id="cal-next"><i class="fa-solid fa-chevron-right"></i></button>
          </div>

          <!-- Work Filter Switch Bar -->
          <div class="flex items-c just-b mb-8" style="background:var(--surf-2);padding:6px 10px;border-radius:12px;">
            <div class="flex items-c g-6">
              <div class="ico-box ico-box-sm" style="width:22px;height:22px;border-radius:7px;background:${workOnly ? 'var(--info)' : 'var(--surf)'};color:${workOnly ? '#fff' : 'var(--info)'}">
                <i class="fa-solid fa-briefcase" style="font-size:10px;"></i>
              </div>
              <span class="t-xs fw-7">Đi làm</span>
              ${workOnly ? `<span class="badge badge-info">Thu · Chi đi làm</span>` : ''}
            </div>
            <button type="button" class="switch ${workOnly ? 'on' : ''}" id="cal-work-sw" aria-label="Lọc giao dịch đi làm"></button>
          </div>

          <div class="grid-3 mb-8">
            <div class="text-c" style="background:var(--inc-bg);padding:5px;border-radius:9px;">
              <div class="t-2xs c-2">${workOnly ? 'Thu làm' : 'Thu'}</div>
              <div class="t-xs fw-8 num c-inc">+${FM.util.fmtShort(mInc, true)}</div>
            </div>
            <div class="text-c" style="background:var(--exp-bg);padding:5px;border-radius:9px;">
              <div class="t-2xs c-2">${workOnly ? 'Chi làm' : 'Chi'}</div>
              <div class="t-xs fw-8 num c-exp">-${FM.util.fmtShort(mExp, true)}</div>
            </div>
            <div class="text-c" style="background:var(--brand-tint);padding:5px;border-radius:9px;">
              <div class="t-2xs c-2">${workOnly ? 'Dư làm' : 'Ròng'}</div>
              <div class="t-xs fw-8 num ${mNet >= 0 ? 'c-inc' : 'c-exp'}">${mNet >= 0 ? '+' : ''}${FM.util.fmtShort(mNet, true)}</div>
            </div>
          </div>

          <div class="cal-grid" id="cal-swipe-area">
            ${['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'].map((w) => `<div class="cal-dow">${w}</div>`).join('')}
            ${cells}
          </div>
        </div>

        ${workOnly ? `
          <div class="card" style="padding:9px 11px;">
            <div class="flex items-c just-b mb-6">
              <div class="sec-title"><i class="fa-solid fa-briefcase"></i> Đi làm tiêu gì (${MONTHS[m]})</div>
              <span class="t-2xs c-3 num">${workDaysCount ? `TB ${FM.util.fmtShort(Math.round(mExp / workDaysCount), true)}/ngày` : ''}</span>
            </div>
            ${workTopCats.length ? `
              <div class="scroll-x g-6">
                ${workTopCats.map(([cid, amt]) => {
                  const c = FM.util.getCategory(cid);
                  const pct = mExp > 0 ? Math.round((amt / mExp) * 100) : 0;
                  return `
                    <button type="button" class="pill" data-calwcat="${c.id}" style="padding:4px 9px;">
                      ${FM.util.renderIcon(c.emoji, c.iconColor)}
                      <span>${c.name}</span>
                      <strong class="num c-exp">-${FM.util.fmtShort(amt, true)}</strong>
                      <span class="t-2xs c-3">${pct}%</span>
                    </button>
                  `;
                }).join('')}
              </div>
            ` : `<div class="t-2xs c-3">Chưa có chi tiêu đi làm tháng này</div>`}
          </div>
        ` : ''}

        <div>
          <div class="sec-hd">
            <div class="sec-title" id="cal-sel-hdr">
              <i class="fa-regular fa-calendar-check"></i> ${FM.util.fmtDateShort(sel)}
              ${workOnly ? '<span class="badge badge-info">Đi làm</span>' : ''}
              ${selExp ? `<span class="t-2xs c-exp num">-${FM.util.fmtShort(selExp, true)}</span>` : ''}
              ${selInc ? `<span class="t-2xs c-inc num">+${FM.util.fmtShort(selInc, true)}</span>` : ''}
            </div>
          </div>
          <div id="cal-day-list">
            ${selTxs.length ? selTxs.map((t) => FM.pages.transactions.renderRow(t)).join('') : `
              <div class="card empty-box"><div class="t-xs">${workOnly ? 'Không có chi/thu đi làm ngày này' : 'Không có giao dịch ngày này'}</div></div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  function stepMonth(delta) {
    FM.sound.tap();
    FM.state.calMonth += delta;
    if (FM.state.calMonth > 11) { FM.state.calMonth = 0; FM.state.calYear++; }
    if (FM.state.calMonth < 0)  { FM.state.calMonth = 11; FM.state.calYear--; }
    FM.store?.savePrefs?.({ calYear: FM.state.calYear, calMonth: FM.state.calMonth });
    FM.router.refresh({ skeleton: true, delay: 170 });
  }

  function openAddSheet() {
    FM.pages.addTransaction.open({
      date: FM.state.calSelectedDate || FM.util.todayISO(),
      isWork: isWorkOnly()
    });
  }

  function bindDayList() {
    FM.swipeRow.bindAll(document.getElementById('cal-day-list'), {
      onTap: (id) => { FM.sound.tap(); FM.pages.transactions.openDetail(id); },
      onEdit: (id) => FM.pages.addTransaction.open({ editId: id }),
      onEditCategory: (id) => FM.pages.transactions.openCategoryForTx(id),
      onDelete: async (id) => { await FM.store.deleteTransaction(id); FM.micro.toast('Đã xóa'); FM.router.refresh(); }
    });
  }

  function mount() {
    document.getElementById('cal-prev')?.addEventListener('click', () => stepMonth(-1));
    document.getElementById('cal-next')?.addEventListener('click', () => stepMonth(1));
    document.getElementById('cal-work-sw')?.addEventListener('click', () => {
      FM.sound.tap();
      setWorkOnly(!isWorkOnly());
      FM.router.refresh({ skeleton: true, delay: 170 });
    });
    document.querySelectorAll('[data-calday]').forEach((c) => {
      c.addEventListener('click', () => {
        FM.sound.tap();
        const iso = c.dataset.calday;
        FM.state.calSelectedDate = iso;
        FM.store?.savePrefs?.({ calSelectedDate: iso });
        document.querySelectorAll('[data-calday]').forEach((x) => x.classList.toggle('selected', x === c));

        const workOnly = isWorkOnly();
        const allWalletTxs = FM.store.filteredTransactionsByWallet(FM.state.transactions);
        const scopedTxs = workOnly ? allWalletTxs.filter(isWorkTx) : allWalletTxs;
        const selTxs = scopedTxs.filter((t) => t.date === iso);
        const selExp = selTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
        const selInc = selTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
        const hdr = document.getElementById('cal-sel-hdr');
        if (hdr) {
          hdr.innerHTML = `<i class="fa-regular fa-calendar-check"></i> ${FM.util.fmtDateShort(iso)} ${workOnly ? '<span class="badge badge-info">Đi làm</span>' : ''} ${selExp ? `<span class="t-2xs c-exp num">-${FM.util.fmtShort(selExp, true)}</span>` : ''} ${selInc ? `<span class="t-2xs c-inc num">+${FM.util.fmtShort(selInc, true)}</span>` : ''}`;
        }
        const applyLive = (el) => {
          el.innerHTML = selTxs.length ? selTxs.map((t) => FM.pages.transactions.renderRow(t)).join('') : `<div class="card empty-box"><div class="t-xs">${workOnly ? 'Không có chi/thu đi làm ngày này' : 'Không có giao dịch ngày này'}</div></div>`;
          bindDayList();
        };
        if (FM.skeleton?.swap) FM.skeleton.swap('cal-day-list', FM.skeleton.rows(2, 'tx'), applyLive, { delay: 145 });
        else applyLive(document.getElementById('cal-day-list'));
      });
    });
    document.querySelectorAll('[data-calwcat]').forEach((b) => {
      b.addEventListener('click', () => { FM.sound.tap(); FM.pages.transactions.openCategoryDetail(Number(b.dataset.calwcat)); });
    });

    bindDayList();

    const grid = document.getElementById('cal-swipe-area');
    if (grid) {
      let sx = 0;
      grid.addEventListener('touchstart', (e) => { sx = e.touches[0].clientX; }, { passive: true });
      grid.addEventListener('touchend', (e) => {
        const dx = e.changedTouches[0].clientX - sx;
        if (Math.abs(dx) > 55) stepMonth(dx < 0 ? 1 : -1);
      }, { passive: true });
    }
  }

  FM.pages.calendar = { render, mount, setWorkOnly, isWorkOnly, openAddSheet };
})(window.FM = window.FM || {});
