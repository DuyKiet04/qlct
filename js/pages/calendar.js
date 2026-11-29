/* =========================================================
   04. Calendar — Bill Calendar, Heatmaps, Journal Links & Work Mode
   ========================================================= */
(function (FM) {
  const MONTHS = ['Tháng 1', 'Tháng 2', 'Tháng 3', 'Tháng 4', 'Tháng 5', 'Tháng 6', 'Tháng 7', 'Tháng 8', 'Tháng 9', 'Tháng 10', 'Tháng 11', 'Tháng 12'];
  const CAL_MODES = [
    ['all', 'Tất cả'],
    ['expense', 'Chỉ Chi'],
    ['income', 'Chỉ Thu'],
    ['bills', 'Góp/Nợ'],
    ['work', 'Đi làm']
  ];

  let lastSlideDir = ''; // '' | 'next' | 'prev'

  function curMode() {
    if (FM.state.prefs?.calMode) return FM.state.prefs.calMode;
    return FM.state.prefs?.calWorkOnly ? 'work' : 'all';
  }
  function isWorkOnly() { return !!FM.state.prefs?.calWorkOnly || curMode() === 'work'; }
  function setWorkOnly(val) {
    const on = !!val;
    FM.store?.savePrefs?.({ calWorkOnly: on, calMode: on ? 'work' : 'all' });
  }
  function isMonFirst() { return FM.state.prefs?.calMondayFirst !== false; }
  function curSubView() { return FM.state.prefs?.calSubView === 'bills' ? 'bills' : 'day'; }

  function isWorkTx(t) {
    return FM.util.isWorkTx ? FM.util.isWorkTx(t) : !!t?.isWork;
  }

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function getMonthBillsMap(year, month0) {
    const map = {};
    const ym = `${year}-${String(month0 + 1).padStart(2, '0')}`;
    const today = FM.util.todayISO();
    const curYM = today.slice(0, 7);
    const curY = Number(curYM.slice(0, 4));
    const curM0 = Number(curYM.slice(5, 7)) - 1;
    const monthOffset = (year - curY) * 12 + (month0 - curM0);

    const pushBill = (iso, bill) => {
      if (!iso || !iso.startsWith(ym)) return;
      if (!map[iso]) map[iso] = [];
      map[iso].push(bill);
    };

    // 1. Installments accurately projected up to totalMonths
    (FM.state.installments || []).forEach((it) => {
      const due = FM.util.calcInstallmentDue(it);
      const alreadyPaidThisM = it.lastPaidYM === ym;
      if (due.done && !alreadyPaidThisM) return;

      const iso = FM.util.makeClampedISO(year, month0, Number(it.dueDay) || 1);
      if (ym === curYM) {
        const kLabel = alreadyPaidThisM ? due.paidMonths : (due.paidMonths + 1);
        pushBill(iso, {
          kind: 'installment',
          id: it.id,
          date: iso,
          title: it.title,
          amount: Number(it.monthlyAmount) || 0,
          paid: alreadyPaidThisM,
          overdue: !alreadyPaidThisM && iso < today,
          sub: `${it.provider || 'Trả góp'} · Kỳ ${kLabel}/${due.totalMonths}`,
          item: it
        });
      } else if (ym > curYM && !due.done) {
        const offsetFromNext = it.lastPaidYM === curYM ? monthOffset - 1 : monthOffset;
        const projK = due.paidMonths + 1 + offsetFromNext;
        if (projK >= 1 && projK <= due.totalMonths) {
          pushBill(iso, {
            kind: 'installment',
            id: it.id,
            date: iso,
            title: it.title,
            amount: Number(it.monthlyAmount) || 0,
            paid: false,
            overdue: false,
            sub: `${it.provider || 'Trả góp'} · Kỳ ${projK}/${due.totalMonths}`,
            item: it
          });
        }
      }
    });

    // 2. Unpaid Debts due in this month
    (FM.state.debts || []).forEach((d) => {
      const rem = (Number(d.amount) || 0) - (Number(d.paidAmount) || 0);
      if (rem > 0 && d.dueDate && d.dueDate.startsWith(ym)) {
        pushBill(d.dueDate, {
          kind: 'debt',
          id: d.id,
          date: d.dueDate,
          direction: d.direction,
          title: `${d.direction === 'borrowed' ? 'Trả nợ' : 'Thu nợ'}: ${d.person}`,
          amount: rem,
          paid: false,
          overdue: d.dueDate < today,
          sub: d.note || 'Khoản nợ',
          debt: d
        });
      }
    });

    // 3. Scheduled Recurring items
    const recList = FM.store.getRecurringDatesInMonth ? FM.store.getRecurringDatesInMonth(year, month0) : [];
    recList.forEach((entry) => {
      const r = entry.recurring;
      pushBill(entry.date, {
        kind: 'recurring',
        id: r.id,
        date: entry.date,
        title: r.note || FM.util.getCategory(r.categoryId).name,
        amount: Number(r.amount) || 0,
        paid: entry.applied,
        overdue: !entry.applied && entry.date < today,
        txType: r.type,
        sub: `Định kỳ · ${FM.util.getWallet(r.walletId).name}`,
        rec: r
      });
    });

    return map;
  }

  function renderBillRowHTML(b, withDateChip = false) {
    const icoCls = b.kind === 'installment' ? 'fa-credit-card' : b.kind === 'debt' ? 'fa-handshake' : 'fa-rotate';
    const bg = b.overdue ? 'var(--exp-bg)' : (b.kind === 'installment' ? 'var(--warn-bg)' : b.kind === 'debt' ? 'var(--info-bg)' : 'var(--violet-bg)');
    const col = b.overdue ? 'var(--exp)' : (b.kind === 'installment' ? 'var(--warn)' : b.kind === 'debt' ? 'var(--info)' : 'var(--violet)');
    return `
      <div class="flex items-c just-b g-8" style="padding:6px 8px;border-radius:10px;background:var(--surf-2);" ${withDateChip ? `data-caljump="${b.date}"` : ''}>
        <div class="ico-box ico-box-sm" style="background:${bg};color:${col};">
          <i class="fa-solid ${icoCls}"></i>
        </div>
        <div class="f1" style="min-width:0">
          <div class="flex items-c g-4">
            <span class="t-xs fw-7 ellipsis">${esc(b.title)}</span>
            ${withDateChip ? `<span class="badge ${b.overdue ? 'badge-exp' : 'badge-info'}" style="font-size:8px;">${FM.util.fmtDateShort(b.date).slice(0, 5)}</span>` : ''}
            ${b.overdue ? '<span class="badge badge-exp" style="font-size:8px;">Quá hạn</span>' : ''}
          </div>
          <div class="t-2xs c-3 ellipsis">${esc(b.sub)}</div>
        </div>
        <div class="text-r" style="flex-shrink:0">
          <div class="t-xs fw-8 num ${b.txType === 'income' || b.direction === 'lent' ? 'c-inc' : 'c-exp'}">${FM.util.fmtShort(b.amount, true)}</div>
          ${b.paid
            ? '<span class="badge badge-inc" style="font-size:8.5px;">Đã xong</span>'
            : b.kind === 'installment'
              ? `<button type="button" class="btn btn-primary btn-xs" data-calpayinst="${b.id}" style="padding:2px 7px;font-size:9px;">Đóng</button>`
              : b.kind === 'debt'
                ? `<button type="button" class="btn btn-soft btn-xs" data-calpaydebt="${b.id}" style="padding:2px 7px;font-size:9px;">Chi tiết</button>`
                : `<button type="button" class="btn btn-soft btn-xs" data-calrunrec="${b.id}" style="padding:2px 7px;font-size:9px;">Ghi ngay</button>`}
        </div>
      </div>
    `;
  }

  function renderBillsSection(selISO, billsMap) {
    const bills = billsMap[selISO] || [];
    if (!bills.length) return '';
    return `
      <div class="card mb-8" style="padding:8px 10px;">
        <div class="flex items-c just-b mb-6">
          <span class="t-xs fw-8"><i class="fa-regular fa-calendar-check c-brand"></i> Lịch hóa đơn &amp; nghĩa vụ (${bills.length})</span>
        </div>
        <div class="flex col g-6">
          ${bills.map((b) => renderBillRowHTML(b, false)).join('')}
        </div>
      </div>
    `;
  }

  function renderMonthBillsList(billsMap) {
    const all = Object.values(billsMap).flat().sort((a, b) => {
      if (a.paid !== b.paid) return a.paid ? 1 : -1;
      if (a.overdue !== b.overdue) return a.overdue ? -1 : 1;
      return String(a.date).localeCompare(String(b.date));
    });
    if (!all.length) {
      return '<div class="card empty-box"><div class="t-xs">Tháng này không có lịch trả góp, nợ hay định kỳ</div></div>';
    }
    const pendingSum = all.filter((b) => !b.paid && b.txType !== 'income' && b.direction !== 'lent').reduce((s, b) => s + b.amount, 0);
    return `
      <div class="card" style="padding:9px 10px;">
        <div class="flex items-c just-b mb-6">
          <span class="t-xs fw-8"><i class="fa-solid fa-file-invoice-dollar c-warn"></i> Nghĩa vụ trong tháng (${all.length})</span>
          ${pendingSum > 0 ? `<span class="t-2xs fw-8 num c-exp">Còn chi: ${FM.util.fmtShort(pendingSum, true)}</span>` : '<span class="badge badge-inc">Đã xong hết</span>'}
        </div>
        <div class="flex col g-6">
          ${all.map((b) => renderBillRowHTML(b, true)).join('')}
        </div>
      </div>
    `;
  }

  function renderDayJournalHTML(iso) {
    const entries = (FM.state.journal || []).filter((j) => j.date === iso);
    if (!entries.length) return '';
    return entries.map((j, idx) => {
      const coverSrc = j.imageId ? FM.state.imagesMap[j.imageId] : null;
      const summary = j.content || j.workNote || 'Bấm để đọc chi tiết nhật ký';
      return `
        <button type="button" class="cal-jour-card" data-caljour="${idx}">
          ${coverSrc
            ? `<img src="${coverSrc}" alt="Ảnh" class="cal-jour-thumb" data-caljourimg="${idx}">`
            : `<div class="ico-box ico-box-sm" style="background:rgba(124,58,237,0.16);color:var(--violet);"><i class="fa-solid fa-feather"></i></div>`}
          <div class="f1" style="min-width:0;">
            <div class="flex items-c g-4">
              <span class="t-xs fw-8 ellipsis">${esc(j.title || 'Nhật ký ngày')}</span>
              <span class="badge badge-violet" style="font-size:8px;">Nhật ký</span>
            </div>
            <div class="t-2xs c-2 ellipsis mt-2">${esc(summary)}</div>
          </div>
          <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
        </button>
      `;
    }).join('');
  }

  function getScopedTxs(mode) {
    const all = FM.store.filteredTransactionsByWallet(FM.state.transactions);
    if (mode === 'work') return all.filter(isWorkTx);
    if (mode === 'expense') return all.filter((t) => t.type === 'expense');
    if (mode === 'income') return all.filter((t) => t.type === 'income');
    return all;
  }

  function render() {
    const mode = curMode();
    const workOnly = mode === 'work';
    const monFirst = isMonFirst();
    const subView = curSubView();
    const y = FM.state.calYear;
    const m = FM.state.calMonth;
    const ym = `${y}-${String(m + 1).padStart(2, '0')}`;

    const scopedTxs = getScopedTxs(mode);
    const monthTxs = scopedTxs.filter((t) => t.date && t.date.startsWith(ym));
    const billsMap = workOnly ? {} : getMonthBillsMap(y, m);

    const mInc = monthTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const mExp = monthTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const mNet = mInc - mExp;

    const workCatMap = {};
    if (workOnly) {
      monthTxs.filter((t) => t.type === 'expense').forEach((t) => {
        workCatMap[t.categoryId] = (workCatMap[t.categoryId] || 0) + t.amount;
      });
    }
    const workTopCats = Object.entries(workCatMap).sort((a, b) => b[1] - a[1]);

    const rawDow = new Date(y, m, 1).getDay();
    const firstOffset = monFirst ? (rawDow === 0 ? 6 : rawDow - 1) : rawDow;
    const totalDays = new Date(y, m + 1, 0).getDate();
    const today = FM.util.todayISO();
    const curYM = today.slice(0, 7);

    // Ensure selected date aligns with displayed month
    let sel = FM.state.calSelectedDate || today;
    if (!sel.startsWith(ym)) {
      sel = ym === curYM ? today : FM.util.makeClampedISO(y, m, Number(sel.slice(8)) || 1);
      FM.state.calSelectedDate = sel;
    }

    const dayTotals = {};
    const dayIncTotals = {};
    monthTxs.forEach((t) => {
      if (t.type === 'expense') dayTotals[t.date] = (dayTotals[t.date] || 0) + t.amount;
      if (t.type === 'income') dayIncTotals[t.date] = (dayIncTotals[t.date] || 0) + t.amount;
    });
    const maxDayExp = Math.max(...Object.values(dayTotals), 1);
    const maxDayInc = Math.max(...Object.values(dayIncTotals), 1);

    let noSpendDays = 0;
    let curZeroRun = 0;
    let maxZeroStreak = 0;
    let activeDays = 0;
    const todayDate = new Date();
    const capDay = (y === todayDate.getFullYear() && m === todayDate.getMonth()) ? todayDate.getDate() : (ym < curYM ? totalDays : 0);

    let cells = '';
    for (let i = 0; i < firstOffset; i++) cells += '<div class="cal-cell empty"></div>';
    for (let d = 1; d <= totalDays; d++) {
      const iso = `${ym}-${String(d).padStart(2, '0')}`;
      const dayTxs = monthTxs.filter((t) => t.date === iso);
      const dayBills = billsMap[iso] || [];
      const pendingBills = dayBills.filter((b) => !b.paid);
      const hasOverdueBill = pendingBills.some((b) => b.overdue);
      const hasInc = dayTxs.some((t) => t.type === 'income');
      const hasExp = dayTxs.some((t) => t.type === 'expense');
      const hasJour = !workOnly && (FM.state.journal || []).some((j) => j.date === iso);
      const dayExp = dayTotals[iso] || 0;
      const dayInc = dayIncTotals[iso] || 0;

      if (d <= capDay) {
        if (dayExp === 0) {
          noSpendDays += 1;
          curZeroRun += 1;
          if (curZeroRun > maxZeroStreak) maxZeroStreak = curZeroRun;
        } else {
          curZeroRun = 0;
        }
      }
      if (dayTxs.length > 0) activeDays += 1;

      let stateCls = '';
      if (mode === 'income') {
        if (dayInc > 0) {
          const rInc = dayInc / maxDayInc;
          stateCls = rInc > 0.35 ? 'work-inc' : '';
        }
      } else if (mode === 'bills') {
        if (hasOverdueBill) stateCls = 'heat-3 is-overdue';
        else if (pendingBills.length) stateCls = 'heat-2';
      } else {
        if (dayExp > 0) {
          const ratio = dayExp / maxDayExp;
          stateCls = ratio > 0.66 ? 'heat-3' : ratio > 0.3 ? 'heat-2' : 'heat-1';
        } else if (workOnly && dayInc > 0) {
          stateCls = 'work-inc';
        } else if (iso < today && !pendingBills.length) {
          stateCls = 'is-zero';
        } else if (iso > today && !pendingBills.length) {
          stateCls = 'is-future';
        }
        if (hasOverdueBill) stateCls += ' is-overdue';
      }

      const miniAmtHTML = (mode === 'bills' && pendingBills.length)
        ? `<span class="cal-mini-amt ${hasOverdueBill ? 'c-exp' : 'c-warn'}">${pendingBills.length} kỳ</span>`
        : dayExp
          ? `<span class="cal-mini-amt c-exp">-${FM.util.fmtShort(dayExp, true)}</span>`
          : dayInc
            ? `<span class="cal-mini-amt c-inc">+${FM.util.fmtShort(dayInc, true)}</span>`
            : pendingBills.length
              ? `<span class="cal-mini-amt c-warn">${pendingBills.length} kỳ</span>`
              : '';

      cells += `
        <button type="button" class="cal-cell ${stateCls} ${iso === today ? 'today' : ''} ${iso === sel ? 'selected is-sel-pop' : ''}" data-calday="${iso}">
          ${pendingBills.length ? `<span class="cal-bill-tag ${hasOverdueBill ? 'is-overdue' : ''}">${pendingBills.length}</span>` : ''}
          <span class="cal-num">${d}</span>
          <div class="cal-dots">
            ${hasInc ? '<span class="cal-dot" style="background:var(--inc)"></span>' : ''}
            ${hasExp ? '<span class="cal-dot" style="background:var(--exp)"></span>' : ''}
            ${pendingBills.length ? `<span class="cal-dot" style="background:${hasOverdueBill ? 'var(--exp)' : 'var(--warn)'}"></span>` : ''}
            ${hasJour ? '<span class="cal-dot" style="background:var(--violet)"></span>' : ''}
          </div>
          ${miniAmtHTML}
        </button>
      `;
    }

    const selTxs = scopedTxs.filter((t) => t.date === sel);
    const selExp = selTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const selInc = selTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const dowHeaders = monFirst ? ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'] : ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
    const allMonthBills = Object.values(billsMap).flat();
    const pendingBillCount = allMonthBills.filter((b) => !b.paid).length;
    const isNotTodayMonth = ym !== curYM || sel !== today;
    const slideCls = lastSlideDir === 'next' ? 'is-slide-next' : lastSlideDir === 'prev' ? 'is-slide-prev' : '';
    lastSlideDir = '';

    return `
      <div class="flex col g-10">
        <div class="card">
          <div class="flex items-c just-b mb-6 g-4">
            <button type="button" class="btn btn-soft btn-xs" id="cal-prev" title="Tháng trước"><i class="fa-solid fa-chevron-left"></i></button>
            <div class="text-c f1" style="min-width:0;">
              <button type="button" class="t-md fw-8 inline-flex items-c g-4" id="cal-title-btn" title="Chọn nhanh Tháng & Năm">
                <span>${MONTHS[m]} ${y}</span>
                <i class="fa-solid fa-caret-down t-2xs c-3"></i>
              </button>
              <div class="t-2xs ${workOnly ? 'c-info' : 'c-inc'} fw-6 ellipsis">
                ${workOnly
                  ? `<i class="fa-solid fa-briefcase"></i> ${activeDays} ngày đi làm`
                  : `<i class="fa-solid fa-leaf"></i> ${noSpendDays} ngày 0đ${maxZeroStreak >= 2 ? ` · Chuỗi ${maxZeroStreak}N` : ''}${pendingBillCount ? ` · <span class="c-warn">${pendingBillCount} kỳ</span>` : ''}`}
              </div>
            </div>
            <div class="flex g-4" style="flex-shrink:0;">
              ${isNotTodayMonth ? '<button type="button" class="btn btn-soft btn-xs c-brand" id="cal-today-btn">Hôm nay</button>' : ''}
              <button type="button" class="btn btn-soft btn-xs" id="cal-dow-btn" title="Đổi đầu tuần">${monFirst ? 'T2' : 'CN'}</button>
              <button type="button" class="btn btn-soft btn-xs" id="cal-next" title="Tháng sau"><i class="fa-solid fa-chevron-right"></i></button>
            </div>
          </div>

          <!-- Compact Filter Pills + Preserved Work Switch -->
          <div class="flex items-c just-b g-6 mb-8">
            <div class="scroll-x g-4 f1">
              ${CAL_MODES.map(([k, lbl]) => `
                <button type="button" class="pill ${mode === k ? 'active' : ''}" data-calmode="${k}" style="padding:4px 9px;font-size:10px;">${lbl}</button>
              `).join('')}
            </div>
            <button type="button" class="switch ${workOnly ? 'on' : ''}" id="cal-work-sw" aria-label="Lọc giao dịch đi làm" title="Đi làm"></button>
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

          <div class="cal-grid ${slideCls}" id="cal-swipe-area">
            ${dowHeaders.map((w) => `<div class="cal-dow">${w}</div>`).join('')}
            ${cells}
          </div>

          <div class="cal-legend">
            <span class="cal-legend-item"><span class="cal-dot" style="background:var(--inc)"></span>Thu</span>
            <span class="cal-legend-item"><span class="cal-dot" style="background:var(--exp)"></span>Chi</span>
            <span class="cal-legend-item"><span class="cal-dot" style="background:var(--warn)"></span>Góp/Nợ</span>
            <span class="cal-legend-item"><span class="cal-dot" style="background:var(--violet)"></span>Nhật ký</span>
            <span class="cal-legend-item"><i class="fa-solid fa-leaf c-inc" style="font-size:8px;"></i>0đ</span>
          </div>
        </div>

        ${workOnly ? `
          <div class="card" style="padding:9px 11px;">
            <div class="flex items-c just-b mb-6">
              <div class="sec-title"><i class="fa-solid fa-briefcase"></i> Đi làm tiêu gì (${MONTHS[m]})</div>
              <span class="t-2xs c-3 num">${activeDays ? `TB ${FM.util.fmtShort(Math.round(mExp / activeDays), true)}/ngày` : ''}</span>
            </div>
            ${workTopCats.length ? `
              <div class="scroll-x g-6">
                ${workTopCats.map(([cid, amt]) => {
                  const c = FM.util.getCategory(cid);
                  const pct = mExp > 0 ? Math.round((amt / mExp) * 100) : 0;
                  return `
                    <button type="button" class="pill" data-calwcat="${c.id}" style="padding:4px 9px;">
                      ${FM.util.renderIcon(c.emoji, c.iconColor)}
                      <span>${esc(c.name)}</span>
                      <strong class="num c-exp">-${FM.util.fmtShort(amt, true)}</strong>
                      <span class="t-2xs c-3">${pct}%</span>
                    </button>
                  `;
                }).join('')}
              </div>
            ` : `<div class="t-2xs c-3">Chưa có chi tiêu đi làm tháng này</div>`}
          </div>
        ` : ''}

        <!-- Sub-view Switch: Day Detail vs Full Month Obligations -->
        <div class="tx-seg-ctrl tx-seg-sm" data-segkey="cal-subview" style="grid-template-columns:repeat(2,minmax(0,1fr));">
          <button type="button" class="tx-seg-btn ${subView === 'day' ? 'active' : ''}" data-calsub="day">
            <i class="fa-regular fa-calendar-day"></i> Chi tiết ngày ${FM.util.fmtDateShort(sel).slice(0, 5)}
          </button>
          <button type="button" class="tx-seg-btn ${subView === 'bills' ? 'active' : ''}" data-calsub="bills">
            <i class="fa-solid fa-file-invoice-dollar"></i> Hóa đơn tháng (${allMonthBills.length})
          </button>
        </div>

        <div id="cal-day-view" class="${subView === 'day' ? '' : 'hidden'}">
          <div class="sec-hd">
            <div class="sec-title" id="cal-sel-hdr">
              <i class="fa-regular fa-calendar-check"></i> ${FM.util.fmtDateShort(sel)}
              ${workOnly ? '<span class="badge badge-info">Đi làm</span>' : ''}
              ${selExp ? `<span class="t-2xs c-exp num">-${FM.util.fmtShort(selExp, true)}</span>` : ''}
              ${selInc ? `<span class="t-2xs c-inc num">+${FM.util.fmtShort(selInc, true)}</span>` : ''}
            </div>
            <button type="button" class="btn btn-brand btn-xs" id="cal-quick-add" style="padding:4px 9px;">
              <i class="fa-solid fa-plus"></i> Ghi ngày này
            </button>
          </div>
          <div id="cal-journal-wrap">${workOnly ? '' : renderDayJournalHTML(sel)}</div>
          <div id="cal-bills-wrap">${renderBillsSection(sel, billsMap)}</div>
          <div id="cal-day-list">
            ${selTxs.length ? selTxs.map((t) => FM.pages.transactions.renderRow(t)).join('') : `
              <div class="card empty-box"><div class="t-xs">${workOnly ? 'Không có chi/thu đi làm ngày này' : 'Không có giao dịch ngày này'}</div></div>
            `}
          </div>
        </div>

        <div id="cal-month-bills-view" class="${subView === 'bills' ? '' : 'hidden'}">
          ${renderMonthBillsList(billsMap)}
        </div>
      </div>
    `;
  }

  function stepMonth(delta) {
    FM.sound.tap();
    lastSlideDir = delta > 0 ? 'next' : 'prev';
    FM.state.calMonth += delta;
    if (FM.state.calMonth > 11) { FM.state.calMonth = 0; FM.state.calYear++; }
    if (FM.state.calMonth < 0)  { FM.state.calMonth = 11; FM.state.calYear--; }
    const y = FM.state.calYear;
    const m = FM.state.calMonth;
    const ym = `${y}-${String(m + 1).padStart(2, '0')}`;
    const today = FM.util.todayISO();
    const oldDay = Number((FM.state.calSelectedDate || '').slice(8)) || 1;
    FM.state.calSelectedDate = ym === today.slice(0, 7) ? today : FM.util.makeClampedISO(y, m, oldDay);
    FM.store?.savePrefs?.({ calYear: y, calMonth: m, calSelectedDate: FM.state.calSelectedDate });
    FM.router.refresh({ skeleton: true, delay: 140 });
  }

  function jumpToToday() {
    FM.sound.tap();
    const today = FM.util.todayISO();
    const nowY = Number(today.slice(0, 4));
    const nowM = Number(today.slice(5, 7)) - 1;
    if (nowY !== FM.state.calYear || nowM !== FM.state.calMonth) {
      lastSlideDir = (nowY * 12 + nowM) >= (FM.state.calYear * 12 + FM.state.calMonth) ? 'next' : 'prev';
    }
    FM.state.calYear = nowY;
    FM.state.calMonth = nowM;
    FM.state.calSelectedDate = today;
    FM.store?.savePrefs?.({ calYear: nowY, calMonth: nowM, calSelectedDate: today });
    FM.router.refresh({ skeleton: true, delay: 120 });
  }

  function openMonthYearPicker() {
    FM.sound.tap();
    let pickYear = FM.state.calYear;
    const curY = Number(FM.util.todayISO().slice(0, 4));
    const curM0 = Number(FM.util.todayISO().slice(5, 7)) - 1;

    const buildBody = () => `
      <div class="flex items-c just-b mb-10">
        <button type="button" class="btn btn-soft btn-sm" id="cpk-y-prev"><i class="fa-solid fa-chevron-left"></i></button>
        <div class="t-lg fw-8 num" id="cpk-year">${pickYear}</div>
        <button type="button" class="btn btn-soft btn-sm" id="cpk-y-next"><i class="fa-solid fa-chevron-right"></i></button>
      </div>
      <div class="cal-picker-grid">
        ${MONTHS.map((lbl, idx) => `
          <button type="button" class="cal-picker-btn ${pickYear === FM.state.calYear && idx === FM.state.calMonth ? 'active' : ''} ${pickYear === curY && idx === curM0 ? 'is-cur' : ''}" data-cpkmonth="${idx}">${lbl}</button>
        `).join('')}
      </div>
      <div class="flex g-8 mt-10">
        <button type="button" class="btn btn-soft btn-sm f1" id="cpk-today">Về tháng hiện tại</button>
      </div>
    `;

    FM.sheet.open({
      title: 'Chọn nhanh Tháng & Năm',
      mode: 'medium',
      html: buildBody(),
      onMount: (body) => {
        const rebind = () => {
          body.querySelector('#cpk-y-prev')?.addEventListener('click', () => {
            FM.sound.tap(); pickYear -= 1; body.innerHTML = buildBody(); rebind();
          });
          body.querySelector('#cpk-y-next')?.addEventListener('click', () => {
            FM.sound.tap(); pickYear += 1; body.innerHTML = buildBody(); rebind();
          });
          body.querySelector('#cpk-today')?.addEventListener('click', () => {
            FM.sheet.close();
            jumpToToday();
          });
          body.querySelectorAll('[data-cpkmonth]').forEach((btn) => {
            btn.addEventListener('click', () => {
              FM.sound.tap();
              const nextM = Number(btn.dataset.cpkmonth);
              lastSlideDir = (pickYear * 12 + nextM) >= (FM.state.calYear * 12 + FM.state.calMonth) ? 'next' : 'prev';
              FM.state.calYear = pickYear;
              FM.state.calMonth = nextM;
              const ym = `${pickYear}-${String(nextM + 1).padStart(2, '0')}`;
              const today = FM.util.todayISO();
              FM.state.calSelectedDate = ym === today.slice(0, 7) ? today : FM.util.makeClampedISO(pickYear, nextM, 1);
              FM.store?.savePrefs?.({ calYear: pickYear, calMonth: nextM, calSelectedDate: FM.state.calSelectedDate });
              FM.sheet.close();
              FM.router.refresh({ skeleton: true, delay: 130 });
            });
          });
        };
        rebind();
      }
    });
  }

  function openAddSheet() {
    FM.pages.addTransaction.open({
      date: FM.state.calSelectedDate || FM.util.todayISO(),
      isWork: isWorkOnly(),
      type: curMode() === 'income' ? 'income' : 'expense'
    });
  }

  function bindBillsEvents(scopeEl = document) {
    scopeEl.querySelectorAll('[data-calpayinst]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        FM.sound.tap();
        const it = FM.state.installments.find((x) => Number(x.id) === Number(b.dataset.calpayinst));
        if (it) FM.pages.installments?.openPaySheet?.(it);
      });
    });
    scopeEl.querySelectorAll('[data-calpaydebt]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        FM.sound.tap();
        const d = FM.state.debts.find((x) => Number(x.id) === Number(b.dataset.calpaydebt));
        if (d && FM.pages.debts?.openDebtDetailSheet) FM.pages.debts.openDebtDetailSheet(d);
        else FM.router.go('debts');
      });
    });
    scopeEl.querySelectorAll('[data-calrunrec]').forEach((b) => {
      b.addEventListener('click', async (e) => {
        e.stopPropagation();
        const rec = FM.state.recurring.find((x) => Number(x.id) === Number(b.dataset.calrunrec));
        if (!rec) return;
        FM.sound.coin();
        await FM.store.runRecurringNow(rec, FM.state.calSelectedDate || FM.util.todayISO());
        FM.micro.toast(`Đã ghi định kỳ: ${rec.note || 'Khoản định kỳ'}`);
        FM.router.refresh();
      });
    });
    scopeEl.querySelectorAll('[data-caljump]').forEach((row) => {
      row.addEventListener('click', () => {
        const iso = row.dataset.caljump;
        if (!iso) return;
        FM.sound.tap();
        FM.store?.savePrefs?.({ calSubView: 'day' });
        const dayBtn = document.querySelector(`[data-calday="${iso}"]`);
        document.querySelector('[data-calsub="day"]')?.click();
        dayBtn?.click();
      });
    });
  }

  function bindDayJournalEvents(iso) {
    const jWrap = document.getElementById('cal-journal-wrap');
    if (!jWrap) return;
    const entries = (FM.state.journal || []).filter((j) => j.date === iso);
    jWrap.querySelectorAll('[data-caljourimg]').forEach((img) => {
      img.addEventListener('click', (e) => {
        e.stopPropagation();
        const entry = entries[Number(img.dataset.caljourimg)];
        const src = entry?.imageId ? FM.state.imagesMap[entry.imageId] : null;
        if (src) { FM.sound.tap(); FM.micro.openPhotoShowcase?.({ src, tx: null }); }
      });
    });
    jWrap.querySelectorAll('[data-caljour]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const entry = entries[Number(btn.dataset.caljour)];
        if (entry) { FM.sound.tap(); FM.pages.journal?.openJournalReader?.(entry); }
      });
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
    const billsMap = isWorkOnly() ? {} : getMonthBillsMap(FM.state.calYear, FM.state.calMonth);
    document.getElementById('cal-prev')?.addEventListener('click', () => stepMonth(-1));
    document.getElementById('cal-next')?.addEventListener('click', () => stepMonth(1));
    document.getElementById('cal-today-btn')?.addEventListener('click', jumpToToday);
    document.getElementById('cal-title-btn')?.addEventListener('click', openMonthYearPicker);
    document.getElementById('cal-quick-add')?.addEventListener('click', () => { FM.sound.tap(); openAddSheet(); });

    document.getElementById('cal-dow-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      FM.store?.savePrefs?.({ calMondayFirst: !isMonFirst() });
      FM.router.refresh();
    });

    document.getElementById('cal-work-sw')?.addEventListener('click', () => {
      FM.sound.tap();
      setWorkOnly(!isWorkOnly());
      FM.router.refresh({ skeleton: true, delay: 170 });
    });

    document.querySelectorAll('[data-calmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        const nextMode = btn.dataset.calmode;
        FM.store?.savePrefs?.({ calMode: nextMode, calWorkOnly: nextMode === 'work' });
        FM.router.refresh({ skeleton: true, delay: 150 });
      });
    });

    document.querySelectorAll('[data-calsub]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        const nextSub = btn.dataset.calsub === 'bills' ? 'bills' : 'day';
        document.querySelectorAll('[data-calsub]').forEach((x) => x.classList.toggle('active', x === btn));
        FM.store?.savePrefs?.({ calSubView: nextSub });
        document.getElementById('cal-day-view')?.classList.toggle('hidden', nextSub !== 'day');
        document.getElementById('cal-month-bills-view')?.classList.toggle('hidden', nextSub !== 'bills');
      });
    });

    document.querySelectorAll('[data-calday]').forEach((c) => {
      // Long-press any day cell to quick-add expense for that exact date
      let lpTimer = null;
      let lpX = 0, lpY = 0;
      c.addEventListener('pointerdown', (e) => {
        lpX = e.clientX || 0;
        lpY = e.clientY || 0;
        if (lpTimer) clearTimeout(lpTimer);
        lpTimer = setTimeout(() => {
          lpTimer = null;
          c._lpHandled = true;
          FM.sound.tap();
          const iso = c.dataset.calday;
          FM.state.calSelectedDate = iso;
          FM.pages.addTransaction.open({ date: iso, isWork: isWorkOnly() });
        }, 520);
      });
      c.addEventListener('pointermove', (e) => {
        if (!lpTimer) return;
        if (Math.hypot((e.clientX || 0) - lpX, (e.clientY || 0) - lpY) > 8) {
          clearTimeout(lpTimer);
          lpTimer = null;
        }
      });
      const cancelLp = () => { if (lpTimer) { clearTimeout(lpTimer); lpTimer = null; } };
      c.addEventListener('pointerup', cancelLp);
      c.addEventListener('pointercancel', cancelLp);

      c.addEventListener('click', () => {
        if (c._lpHandled) { c._lpHandled = false; return; }
        FM.sound.tap();
        const iso = c.dataset.calday;
        FM.state.calSelectedDate = iso;
        FM.store?.savePrefs?.({ calSelectedDate: iso });
        document.querySelectorAll('[data-calday]').forEach((x) => {
          const isSel = x === c;
          x.classList.toggle('selected', isSel);
          x.classList.toggle('is-sel-pop', isSel);
        });

        const daySubBtn = document.querySelector('[data-calsub="day"]');
        if (daySubBtn) {
          daySubBtn.innerHTML = `<i class="fa-regular fa-calendar-day"></i> Chi tiết ngày ${FM.util.fmtDateShort(iso).slice(0, 5)}`;
        }

        const mode = curMode();
        const workOnly = mode === 'work';
        const scopedTxs = getScopedTxs(mode);
        const selTxs = scopedTxs.filter((t) => t.date === iso);
        const selExp = selTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
        const selInc = selTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
        const hdr = document.getElementById('cal-sel-hdr');
        if (hdr) {
          hdr.innerHTML = `<i class="fa-regular fa-calendar-check"></i> ${FM.util.fmtDateShort(iso)} ${workOnly ? '<span class="badge badge-info">Đi làm</span>' : ''} ${selExp ? `<span class="t-2xs c-exp num">-${FM.util.fmtShort(selExp, true)}</span>` : ''} ${selInc ? `<span class="t-2xs c-inc num">+${FM.util.fmtShort(selInc, true)}</span>` : ''}`;
        }

        const jWrap = document.getElementById('cal-journal-wrap');
        if (jWrap) {
          jWrap.innerHTML = workOnly ? '' : renderDayJournalHTML(iso);
          bindDayJournalEvents(iso);
        }

        const billsEl = document.getElementById('cal-bills-wrap');
        if (billsEl) {
          billsEl.innerHTML = renderBillsSection(iso, billsMap);
          bindBillsEvents(billsEl);
        }

        const applyLive = (el) => {
          el.innerHTML = selTxs.length ? selTxs.map((t) => FM.pages.transactions.renderRow(t)).join('') : `<div class="card empty-box"><div class="t-xs">${workOnly ? 'Không có chi/thu đi làm ngày này' : 'Không có giao dịch ngày này'}</div></div>`;
          bindDayList();
        };
        if (FM.skeleton?.swap) FM.skeleton.swap('cal-day-list', FM.skeleton.rows(2, 'tx'), applyLive, { delay: 135 });
        else applyLive(document.getElementById('cal-day-list'));
      });
    });

    document.querySelectorAll('[data-calwcat]').forEach((b) => {
      b.addEventListener('click', () => { FM.sound.tap(); FM.pages.transactions.openCategoryDetail(Number(b.dataset.calwcat)); });
    });

    bindDayJournalEvents(FM.state.calSelectedDate || FM.util.todayISO());
    bindBillsEvents(document.getElementById('cal-bills-wrap') || document);
    bindBillsEvents(document.getElementById('cal-month-bills-view') || document);
    bindDayList();

    const grid = document.getElementById('cal-swipe-area');
    if (grid) {
      let sx = 0, sy = 0, ignoreSwipe = false;
      grid.addEventListener('touchstart', (e) => {
        ignoreSwipe = !!e.target.closest?.('.scroll-x');
        sx = e.touches[0].clientX;
        sy = e.touches[0].clientY;
      }, { passive: true });
      grid.addEventListener('touchend', (e) => {
        if (ignoreSwipe) return;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          stepMonth(dx < 0 ? 1 : -1);
        }
      }, { passive: true });
    }
  }

  FM.pages.calendar = { render, mount, setWorkOnly, isWorkOnly, openAddSheet };
})(window.FM = window.FM || {});
