/* =========================================================
   13. Installments — Mua Trả Góp, Nhắc Hạn Thông Minh & Tính Phí
   ========================================================= */
(function (FM) {
  const PROVIDERS = [
    { name: 'Thẻ tín dụng 0%', ico: 'fa-credit-card',   bg: '#DBEAFE', fg: '#2563EB' },
    { name: 'MoMo Ví Trả Sau', ico: 'fa-mobile-screen', bg: '#FFE4E6', fg: '#E11D48' },
    { name: 'SPayLater',       ico: 'fa-bag-shopping',  bg: '#FFEDD5', fg: '#EA580C' },
    { name: 'Kredivo',         ico: 'fa-bolt',          bg: '#E0F2FE', fg: '#0284C7' },
    { name: 'Fundiin',         ico: 'fa-shield-halved', bg: '#CCFBF1', fg: '#0D9488' },
    { name: 'Home Credit',     ico: 'fa-house',         bg: '#FEE2E2', fg: '#DC2626' },
    { name: 'FE Credit',       ico: 'fa-landmark',      bg: '#D1FAE5', fg: '#059669' },
    { name: 'Khác',            ico: 'fa-receipt',       bg: '#E2E8F0', fg: '#475569' }
  ];

  const ICONS = [
    'fa-mobile-screen-button', 'fa-laptop', 'fa-headphones', 'fa-motorcycle',
    'fa-tv', 'fa-bag-shopping', 'fa-credit-card', 'fa-couch'
  ];

  function getProviderMeta(name) {
    return PROVIDERS.find((p) => p.name === name) || PROVIDERS[PROVIDERS.length - 1];
  }

  function calcMetrics(it) {
    const due = FM.util.calcInstallmentDue
      ? FM.util.calcInstallmentDue(it)
      : { done: true, state: 'done', lbl: 'Xong', cls: 'badge-inc', dueISO: '', daysDiff: 999, remindDays: 5, totalMonths: 1, paidMonths: 1, remMonths: 0 };

    const monthlyAmount = Math.max(0, Number(it.monthlyAmount) || 0);
    const downPayment = Math.max(0, Number(it.downPayment) || 0);
    const conversionFee = Math.max(0, Number(it.conversionFee) || 0);
    const itemPrice = Math.max(0, Number(it.itemPrice) || (downPayment + monthlyAmount * due.totalMonths));

    const remAmount = due.remMonths * monthlyAmount;
    const paidAmount = downPayment + due.paidMonths * monthlyAmount;
    const totalPayable = downPayment + monthlyAmount * due.totalMonths + conversionFee;
    const extraCost = totalPayable - itemPrice;
    const extraPct = itemPrice > 0 ? Math.round((extraCost / itemPrice) * 1000) / 10 : 0;
    const pct = Math.min(100, Math.round((due.paidMonths / due.totalMonths) * 100));

    return {
      totalMonths: due.totalMonths,
      paidMonths: due.paidMonths,
      remMonths: due.remMonths,
      monthlyAmount,
      downPayment,
      conversionFee,
      itemPrice,
      remAmount,
      paidAmount,
      totalPayable,
      extraCost,
      extraPct,
      pct,
      done: due.done,
      remindDays: due.remindDays,
      status: {
        state: due.state,
        lbl: due.lbl,
        cls: due.cls,
        dueISO: due.dueISO,
        daysDiff: due.daysDiff
      }
    };
  }

  function getDueList() {
    const all = (FM.state.installments || []).map((it) => ({ item: it, m: calcMetrics(it) }));
    const rank = { overdue: 0, soon: 1, ok: 2, done: 3 };
    return all
      .filter((x) => !x.m.done && (x.m.status.state === 'overdue' || x.m.status.state === 'soon'))
      .sort((a, b) => (rank[a.m.status.state] - rank[b.m.status.state]) || (a.m.status.daysDiff - b.m.status.daysDiff));
  }

  function getFiltered(tab) {
    const all = (FM.state.installments || []).map((it) => ({ item: it, m: calcMetrics(it) }));
    const rank = { overdue: 0, soon: 1, ok: 2, done: 3 };
    all.sort((a, b) => (rank[a.m.status.state] - rank[b.m.status.state]) || (a.m.status.daysDiff - b.m.status.daysDiff));
    if (tab === 'active') return all.filter((x) => !x.m.done);
    if (tab === 'due') return all.filter((x) => !x.m.done && (x.m.status.state === 'overdue' || x.m.status.state === 'soon'));
    if (tab === 'done') return all.filter((x) => x.m.done);
    return all;
  }

  /* ── Proactive Multi-Channel Due Reminder Engine ── */
  function syncAppBadge(dueList = getDueList()) {
    try {
      if (dueList.length > 0 && typeof navigator.setAppBadge === 'function') {
        navigator.setAppBadge(dueList.length).catch?.(() => {});
      } else if (dueList.length === 0 && typeof navigator.clearAppBadge === 'function') {
        navigator.clearAppBadge().catch?.(() => {});
      }
    } catch (_) {}
  }

  async function dispatchOSNotification(title, body, data = {}) {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return false;
    try {
      if (navigator.serviceWorker?.controller) {
        const reg = await navigator.serviceWorker.getRegistration?.('./sw.js') || await navigator.serviceWorker.getRegistration?.();
        if (reg && typeof reg.showNotification === 'function') {
          await reg.showNotification(title, {
            body,
            icon: 'assets/icon.svg',
            badge: 'assets/icon.svg',
            tag: data.tag || 'finmaster-installment-due',
            renotify: true,
            data: { page: 'installments', ...data }
          });
          return true;
        }
      }
      new Notification(title, { body, icon: 'assets/icon.svg', tag: data.tag || 'finmaster-installment-due' });
      return true;
    } catch (_) {
      return false;
    }
  }

  async function maybeSendOSNotifications(dueList) {
    if (!dueList.length || typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const today = FM.util.todayISO();
    const prevLog = (FM.state.prefs?.instOsNotifLog && typeof FM.state.prefs.instOsNotifLog === 'object')
      ? { ...FM.state.prefs.instOsNotifLog }
      : {};
    let sentAny = false;

    for (const entry of dueList) {
      const key = `${entry.item.id}_${entry.m.status.dueISO}`;
      if (prevLog[key] === today) continue;
      const d = entry.m.status.daysDiff;
      const prefix = d < 0 ? `Trễ ${Math.abs(d)} ngày` : d === 0 ? 'Hôm nay đến hạn' : `Còn ${d} ngày đến hạn`;
      const title = `💳 ${prefix}: ${entry.item.title}`;
      const body = `Kỳ ${entry.m.paidMonths + 1}/${entry.m.totalMonths} · ${FM.util.fmt(entry.m.monthlyAmount)} (${entry.item.provider || 'Trả góp'})`;
      const ok = await dispatchOSNotification(title, body, { installmentId: entry.item.id, tag: `inst-${entry.item.id}` });
      if (ok) {
        prevLog[key] = today;
        sentAny = true;
      }
    }
    if (sentAny) FM.store?.savePrefs?.({ instOsNotifLog: prevLog });
  }

  function dismissReminderBanner(persistToday = false) {
    if (persistToday) {
      FM.store?.savePrefs?.({ instNotifDismissDate: FM.util.todayISO() });
    }
    const el = document.getElementById('fm-inst-banner');
    if (!el) return;
    el.classList.add('is-hiding');
    setTimeout(() => { el.remove?.(); }, 230);
  }

  function showReminderBanner(dueList = getDueList(), force = false) {
    if (!dueList.length) {
      document.getElementById('fm-inst-banner')?.remove?.();
      return;
    }
    if (!force && FM.state.prefs?.instAutoBanner === false) return;
    const today = FM.util.todayISO();
    if (!force && FM.state.prefs?.instNotifDismissDate === today) return;
    if (!force && document.getElementById('pin-lock')) return;
    if (!force && document.getElementById('fm-upd-banner')) return;

    const host = document.getElementById('app-viewport');
    if (!host) return;
    document.getElementById('fm-inst-banner')?.remove?.();

    const top = dueList[0];
    const isOverdue = top.m.status.daysDiff <= 0;
    const titlePrefix = top.m.status.daysDiff < 0
      ? `Trễ kỳ trả góp (${Math.abs(top.m.status.daysDiff)}N)`
      : top.m.status.daysDiff === 0
        ? 'Hôm nay đến hạn trả góp'
        : `Sắp tới kỳ đóng tiền (${top.m.status.daysDiff}N)`;
    const extraCount = dueList.length - 1;
    const subTxt = `${top.item.title} · Kỳ ${top.m.paidMonths + 1}/${top.m.totalMonths} · ${FM.util.fmt(top.m.monthlyAmount)}${extraCount > 0 ? ` (+${extraCount} khoản)` : ''}`;

    const banner = document.createElement('div');
    banner.id = 'fm-inst-banner';
    banner.className = `fm-upd-banner fm-inst-banner ${isOverdue ? 'is-overdue' : ''}`;
    banner.setAttribute('role', 'alert');
    banner.innerHTML = `
      <div class="fm-upd-ico"><i class="fa-solid ${isOverdue ? 'fa-triangle-exclamation' : 'fa-bell'}"></i></div>
      <div class="f1" style="min-width:0">
        <div class="t-xs fw-8 ellipsis">${titlePrefix}</div>
        <div class="t-2xs c-2 ellipsis">${subTxt}</div>
      </div>
      <button type="button" class="btn btn-primary btn-xs" id="inst-bn-pay">${dueList.length > 1 ? 'Xem' : 'Đóng'}</button>
      <button type="button" class="hdr-icon-btn" id="inst-bn-close" style="width:24px;height:24px;font-size:10px;" title="Nhắc sau" aria-label="Đóng">
        <i class="fa-solid fa-xmark"></i>
      </button>
    `;
    host.appendChild(banner);
    FM.sound?.warn?.();

    banner.querySelector('#inst-bn-pay')?.addEventListener('click', () => {
      FM.sound.tap();
      dismissReminderBanner(false);
      if (dueList.length > 1) FM.router.go('installments');
      else openPaySheet(top.item);
    });
    banner.querySelector('#inst-bn-close')?.addEventListener('click', () => {
      FM.sound.tap();
      dismissReminderBanner(true);
    });
  }

  function syncReminders({ allowBanner = true, allowOS = false, forceBanner = false } = {}) {
    const dueList = getDueList();
    syncAppBadge(dueList);
    FM.nav?.updateHeader?.();
    if (allowBanner && dueList.length) {
      showReminderBanner(dueList, forceBanner);
    }
    if (allowOS && dueList.length) {
      maybeSendOSNotifications(dueList);
    }
    return dueList;
  }

  function exportInstallmentICS(it) {
    const m = calcMetrics(it);
    if (m.done || !m.status.dueISO) {
      FM.micro.toast('Khoản này đã hoàn tất');
      return;
    }
    const lead = Math.max(1, Number(m.remindDays) || 3);
    const dtYMD = m.status.dueISO.replace(/-/g, '');
    const dtStart = `${dtYMD}T090000`;
    const dtEnd = `${dtYMD}T093000`;
    const stamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';
    const uid = `finmaster-inst-${it.id || Date.now()}@finmaster.local`;
    const amtStr = FM.util.fmt(m.monthlyAmount);
    const ics = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//FinMaster//Installment Reminder//VI',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${dtStart}`,
      `DTEND:${dtEnd}`,
      `RRULE:FREQ=MONTHLY;COUNT=${m.remMonths}`,
      `SUMMARY:Đóng trả góp ${it.title} (${amtStr})`,
      `DESCRIPTION:Đơn vị: ${it.provider || 'Trả góp'} | Mỗi kỳ: ${amtStr} | Mở FinMaster để ghi nhận đóng kỳ.`,
      'BEGIN:VALARM',
      `TRIGGER:-P${lead}D`,
      'ACTION:DISPLAY',
      `DESCRIPTION:Còn ${lead} ngày đến hạn đóng góp ${it.title} (${amtStr})`,
      'END:VALARM',
      'BEGIN:VALARM',
      'TRIGGER:PT0S',
      'ACTION:DISPLAY',
      `DESCRIPTION:Hôm nay đến hạn đóng góp ${it.title} (${amtStr})`,
      'END:VALARM',
      'END:VEVENT',
      'END:VCALENDAR'
    ].join('\r\n');

    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nhac-tra-gop-${String(it.title || 'finmaster').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.ics`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
    FM.sound.success();
    FM.micro.toast('Đã tạo lịch nhắc Lịch iPhone (.ics)');
  }

  function renderListHTML(tab) {
    const rows = getFiltered(tab);
    if (!rows.length) {
      return `
        <div class="card empty-box" style="padding:18px 12px;">
          <div class="empty-ico"><i class="fa-solid fa-credit-card c-brand"></i></div>
          <div class="t-xs fw-7">${(FM.state.installments || []).length ? 'Không có khoản phù hợp' : 'Chưa có khoản trả góp'}</div>
          <div class="t-2xs c-3 mt-2">Nhấn nút + bên dưới để thêm khoản mua trả góp</div>
        </div>
      `;
    }

    return rows.map(({ item: it, m }) => {
      const pMeta = getProviderMeta(it.provider);
      const dueTxt = m.done ? 'Hoàn thành' : `Hạn ${FM.util.fmtDateShort(m.status.dueISO).slice(0, 5)}`;
      const contentHtml = `
        <div class="ico-box" style="background:${pMeta.bg};color:${pMeta.fg}">
          <i class="fa-solid ${it.icon || pMeta.ico}"></i>
        </div>
        <div class="f1" style="min-width:0">
          <div class="flex items-c just-b g-4 mb-4">
            <span class="t-sm fw-7 ellipsis">${it.title}</span>
            <span class="badge ${m.status.cls} num" style="flex-shrink:0">${m.status.lbl}</span>
          </div>
          <div class="progress-track">
            <div class="progress-fill ${m.status.state === 'overdue' ? 'danger' : m.status.state === 'soon' ? 'warn' : ''}" style="width:${m.pct}%"></div>
          </div>
          <div class="flex just-b t-2xs mt-4 g-4">
            <span class="c-3 ellipsis">${it.provider || 'Trả góp'} · ${m.paidMonths}/${m.totalMonths} kỳ</span>
            <span class="fw-7 num ${m.done ? 'c-inc' : 'c-exp'}" style="flex-shrink:0">
              ${m.done ? '0 ₫' : `${FM.util.fmtShort(m.monthlyAmount, true)}/T · ${dueTxt}`}
            </span>
          </div>
        </div>
        ${!m.done ? `<button type="button" class="btn btn-primary btn-xs" data-instpay="${it.id}" style="flex-shrink:0">Đóng</button>` : ''}
      `;
      return FM.swipeRow.render({ id: it.id, type: 'installment', contentHtml });
    }).join('');
  }

  function computeFiveMonthForecast(all) {
    const now = new Date();
    const curYM = FM.util.todayISO().slice(0, 7);
    const out = [];
    for (let offset = 0; offset < 5; offset++) {
      const d = new Date(now.getFullYear(), now.getMonth() + offset, 1);
      let due = 0;
      all.forEach((it) => {
        const m = calcMetrics(it);
        if (m.done) return;
        const alreadyPaidThisMonth = it.lastPaidYM === curYM;
        const adjOffset = alreadyPaidThisMonth ? offset - 1 : offset;
        if (adjOffset >= 0 && adjOffset < m.remMonths) {
          due += m.monthlyAmount;
        }
      });
      out.push({ label: `T${d.getMonth() + 1}`, amount: due });
    }
    return out;
  }

  function render() {
    const tab = FM.state.prefs?.instTab || 'all';
    const all = FM.state.installments || [];
    const active = all.filter((it) => !calcMetrics(it).done);
    const monthlyObligation = active.reduce((a, it) => a + (Number(it.monthlyAmount) || 0), 0);
    const totalRemaining = active.reduce((a, it) => a + calcMetrics(it).remAmount, 0);
    const dueNow = getDueList();
    const soonCount = dueNow.length;
    const permGranted = typeof Notification !== 'undefined' && Notification.permission === 'granted';

    const curYM = FM.util.todayISO().slice(0, 7);
    const monthIncome = FM.state.transactions
      .filter((t) => t.type === 'income' && t.date && t.date.startsWith(curYM))
      .reduce((a, t) => a + t.amount, 0);
    const incRatio = monthIncome > 0 ? Math.min(100, Math.round((monthlyObligation / monthIncome) * 100)) : null;
    const ratioBadge = incRatio === null
      ? `<span class="badge badge-info num">${active.length} đang góp</span>`
      : `<span class="badge ${incRatio >= 35 ? 'badge-exp' : incRatio >= 20 ? 'badge-warn' : 'badge-inc'} num">${incRatio}% thu nhập</span>`;

    const forecast = computeFiveMonthForecast(all);
    const maxFc = Math.max(...forecast.map((f) => f.amount), 1);

    return `
      <div class="flex col g-8">
        <!-- Titanium Installment Burden Hero -->
        <div class="card-titanium">
          <div class="flex items-c just-b g-4">
            <span class="t-2xs fw-7 c-2"><i class="fa-solid fa-credit-card c-brand"></i> Góp hàng tháng</span>
            <div class="flex items-c g-4">
              ${ratioBadge}
              <button type="button" class="btn btn-soft btn-xs" id="inst-remind-btn" style="padding:2px 8px;font-size:9.5px;">
                <i class="fa-solid fa-bell ${permGranted ? 'c-inc' : 'c-brand'}"></i> Nhắc hạn
              </button>
              <button type="button" class="btn btn-soft btn-xs" id="inst-calc-btn" style="padding:2px 8px;font-size:9.5px;">
                <i class="fa-solid fa-calculator"></i> Tính thử
              </button>
            </div>
          </div>
          <div class="flex items-c just-b mt-4">
            <div class="t-2xl fw-8 num">${FM.util.fmt(monthlyObligation, true)}<span class="t-2xs c-3 fw-6">/T</span></div>
            <div class="text-r">
              <div class="t-2xs c-3">Tổng còn lại</div>
              <div class="t-sm fw-8 num c-exp">${FM.util.fmtShort(totalRemaining, true)}</div>
            </div>
          </div>
          <div class="flex items-c just-b t-2xs c-2 mt-6">
            <span>${active.length} khoản · Nhắc trước ${FM.state.prefs?.instRemindDays ?? 5}N</span>
            <span class="fw-7 ${soonCount ? 'c-warn' : 'c-inc'}">${soonCount ? `${soonCount} khoản sắp/trễ hạn` : 'Đúng tiến độ'}</span>
          </div>
        </div>

        <!-- 5-Month Installment Obligation Drop-off Timeline -->
        ${all.length ? `
          <div class="card" style="padding:9px 11px;">
            <div class="flex items-c just-b mb-6">
              <span class="t-xs fw-7"><i class="fa-solid fa-chart-column c-brand"></i> Lịch giảm góp 5 tháng tới</span>
              <span class="t-2xs c-3">${forecast.some((f) => f.amount === 0) ? 'Sắp hết góp 🎉' : 'Theo kỳ còn lại'}</span>
            </div>
            <div class="inst-fc-grid">
              ${forecast.map((f, idx) => {
                const h = f.amount > 0 ? Math.max(14, Math.round((f.amount / maxFc) * 100)) : 8;
                return `
                  <div class="inst-fc-col">
                    <span class="t-2xs fw-7 num ${f.amount === 0 ? 'c-inc' : 'c-2'}">${f.amount === 0 ? '0đ' : FM.util.fmtShort(f.amount, true)}</span>
                    <div class="inst-fc-track">
                      <div class="inst-fc-fill ${f.amount === 0 ? 'zero' : idx === 0 ? 'now' : ''}" style="height:${h}%"></div>
                    </div>
                    <span class="t-2xs fw-7 ${idx === 0 ? 'c-brand' : 'c-3'}">${f.label}</span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        ` : ''}

        <!-- Liquid Glass Filter Segmented Bar -->
        <div class="tx-seg-ctrl tx-seg-sm" data-segkey="inst-tab" style="grid-template-columns:repeat(4,minmax(0,1fr));">
          ${[
            ['all', 'Tất cả'],
            ['active', 'Đang góp'],
            ['due', 'Sắp hạn'],
            ['done', 'Xong']
          ].map(([k, lbl]) => `<button type="button" class="tx-seg-btn ${tab === k ? 'active' : ''}" data-insttab="${k}">${lbl}</button>`).join('')}
        </div>

        <!-- Swipeable Installments Feed -->
        <div id="inst-list-wrap">${renderListHTML(tab)}</div>
      </div>
    `;
  }

  function openReminderSettingsSheet() {
    const remindDays = Number(FM.state.prefs?.instRemindDays ?? 5);
    const autoBanner = FM.state.prefs?.instAutoBanner !== false;
    const perm = typeof Notification !== 'undefined' ? Notification.permission : 'unsupported';
    const permBadge = perm === 'granted'
      ? '<span class="badge badge-inc">Đã bật Push</span>'
      : perm === 'denied'
        ? '<span class="badge badge-exp">Đã chặn</span>'
        : '<span class="badge badge-warn">Chưa bật</span>';
    const nextPlan = getDueList()[0]?.item || (FM.state.installments || []).find((x) => !calcMetrics(x).done);

    const html = `
      <div class="flex col g-10">
        <div class="field" style="margin-bottom:0">
          <label class="field-lbl">Báo trước ngày đóng tiền</label>
          <div class="tx-seg-ctrl tx-seg-sm" data-segkey="inst-rdays" style="grid-template-columns:repeat(4,minmax(0,1fr));">
            ${[1, 3, 5, 7].map((d) => `<button type="button" class="tx-seg-btn ${remindDays === d ? 'active' : ''}" data-rd="${d}">${d} ngày</button>`).join('')}
          </div>
        </div>

        <div class="card flex items-c just-b" style="padding:9px 11px;">
          <div>
            <div class="t-xs fw-7">Banner nhắc tự động khi mở app</div>
            <div class="t-2xs c-3">Hiện thẻ nổi báo đóng kỳ & kèm âm nhắc</div>
          </div>
          <button type="button" class="switch ${autoBanner ? 'on' : ''}" id="ir-banner-sw" aria-label="Bật banner tự động"></button>
        </div>

        <div class="card" style="padding:10px 11px;">
          <div class="flex items-c just-b mb-6">
            <div>
              <div class="t-xs fw-7">Thông báo hệ thống PWA</div>
              <div class="t-2xs c-3">Hiện thông báo & badge số trên icon app</div>
            </div>
            <span id="ir-perm-status">${permBadge}</span>
          </div>
          <div class="grid-2 g-6">
            <button type="button" class="btn btn-primary btn-xs" id="ir-perm-btn"><i class="fa-solid fa-bell"></i> ${perm === 'granted' ? 'Gửi thử ngay' : 'Cho phép thông báo'}</button>
            <button type="button" class="btn btn-soft btn-xs" id="ir-ics-btn" ${nextPlan ? '' : 'disabled'}><i class="fa-regular fa-calendar-plus"></i> Lưu Lịch iPhone</button>
          </div>
          <div class="t-2xs c-3 mt-6">Mẹo iPhone: bấm <b>Lưu Lịch iPhone</b> (.ics) để iOS rung báo thức định kỳ mỗi tháng ngay cả khi không mở app.</div>
        </div>
      </div>
    `;

    FM.sheet.open({
      title: 'Cài đặt nhắc hạn trả góp',
      mode: 'compact',
      html,
      onMount: (body) => {
        FM.micro?.bindLiquidSegs?.(body);
        body.querySelectorAll('[data-rd]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            body.querySelectorAll('[data-rd]').forEach((x) => x.classList.toggle('active', x === b));
            FM.store?.savePrefs?.({ instRemindDays: Number(b.dataset.rd), instNotifDismissDate: '' });
            syncReminders({ allowBanner: false, allowOS: false });
            FM.micro.toast(`Nhắc trước ${b.dataset.rd} ngày`);
            FM.router.refresh();
          });
        });

        body.querySelector('#ir-banner-sw')?.addEventListener('click', (e) => {
          FM.sound.tap();
          const next = FM.state.prefs?.instAutoBanner === false;
          e.currentTarget.classList.toggle('on', next);
          FM.store?.savePrefs?.({ instAutoBanner: next });
        });

        body.querySelector('#ir-perm-btn')?.addEventListener('click', async () => {
          FM.sound.tap();
          if (typeof Notification === 'undefined') {
            FM.micro.toast('Hãy thêm app ra Màn hình chính iPhone để dùng Push');
            return;
          }
          const res = Notification.permission === 'granted'
            ? 'granted'
            : await Notification.requestPermission();
          const stEl = body.querySelector('#ir-perm-status');
          if (res === 'granted') {
            if (stEl) stEl.innerHTML = '<span class="badge badge-inc">Đã bật Push</span>';
            const due = getDueList();
            const sample = due[0];
            await dispatchOSNotification(
              sample ? `💳 Sắp hạn: ${sample.item.title}` : '🔔 Đã bật nhắc lịch FinMaster',
              sample
                ? `Kỳ ${sample.m.paidMonths + 1}/${sample.m.totalMonths} · ${FM.util.fmt(sample.m.monthlyAmount)}`
                : 'App sẽ thông báo khi có khoản trả góp sắp đến kỳ.',
              { tag: 'finmaster-test-reminder' }
            );
            FM.sound.success();
            FM.micro.toast('Đã bật thông báo trả góp');
          } else {
            if (stEl) stEl.innerHTML = '<span class="badge badge-exp">Chưa cấp quyền</span>';
            FM.micro.toast('Chưa được cấp quyền thông báo');
          }
        });

        body.querySelector('#ir-ics-btn')?.addEventListener('click', () => {
          if (nextPlan) exportInstallmentICS(nextPlan);
        });
      }
    });
  }

  function openPaySheet(it) {
    const m = calcMetrics(it);
    if (m.done) {
      openInstallmentDetail(it);
      return;
    }
    let payMode = 'period';
    let logExpense = true;
    const nextTerm = m.paidMonths + 1;
    const expCat = FM.state.categories.find((c) => Number(c.id) === Number(it.categoryId))
      || FM.state.categories.find((c) => c.type === 'expense' && /hóa đơn|mua sắm/i.test(c.name))
      || FM.state.categories.find((c) => c.type === 'expense');

    const html = `
      <div class="card mb-8" style="padding:9px 11px;">
        <div class="flex just-b items-c">
          <div class="f1" style="min-width:0">
            <div class="t-sm fw-8 ellipsis">${it.title}</div>
            <div class="t-2xs c-3">${it.provider || 'Trả góp'} · Kỳ ${nextTerm}/${m.totalMonths}</div>
          </div>
          <span class="badge badge-info num">Còn ${m.remMonths} kỳ</span>
        </div>
      </div>

      <div class="tx-seg-ctrl tx-seg-sm mb-8" data-segkey="inst-paymode" style="grid-template-columns:repeat(2,minmax(0,1fr));">
        <button type="button" class="tx-seg-btn active" data-pmode="period">Đóng 1 kỳ</button>
        <button type="button" class="tx-seg-btn" data-pmode="settle">Tất toán (${m.remMonths} kỳ)</button>
      </div>

      <div class="grid-2 field">
        <div>
          <label class="field-lbl">Số tiền (₫)</label>
          <input type="number" class="input" id="ip-amt" value="${m.monthlyAmount}">
        </div>
        <div>
          <label class="field-lbl">Ngày đóng</label>
          <input type="date" class="input" id="ip-date" value="${FM.util.todayISO()}">
        </div>
      </div>

      <div class="field">
        <label class="field-lbl">Nguồn ví trừ tiền</label>
        <select class="input" id="ip-wal">
          ${FM.state.wallets.map((w) => `<option value="${w.id}" ${Number(w.id) === Number(it.walletId) ? 'selected' : ''}>${w.name} (${FM.util.fmtShort(w.balance, true)})</option>`).join('')}
        </select>
      </div>

      <div class="flex items-c just-b" style="padding:6px 2px;">
        <div>
          <div class="t-xs fw-7">Ghi giao dịch & trừ số dư ví</div>
          <div class="t-2xs c-3">Lưu tự động vào sổ Giao dịch (${expCat ? expCat.name : 'Chi tiêu'})</div>
        </div>
        <button type="button" class="switch on" id="ip-tx-sw" aria-label="Ghi giao dịch"></button>
      </div>
    `;

    FM.sheet.open({
      title: 'Đóng kỳ trả góp',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: 'Thanh toán' }),
      onMount: (body, footer) => {
        FM.micro?.bindLiquidSegs?.(body);
        const amtInp = body.querySelector('#ip-amt');
        const txSw = body.querySelector('#ip-tx-sw');

        body.querySelectorAll('[data-pmode]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            payMode = b.dataset.pmode;
            body.querySelectorAll('[data-pmode]').forEach((x) => x.classList.toggle('active', x === b));
            if (amtInp) amtInp.value = String(payMode === 'settle' ? m.remAmount : m.monthlyAmount);
          });
        });

        txSw?.addEventListener('click', () => {
          FM.sound.tap();
          logExpense = !logExpense;
          txSw.classList.toggle('on', logExpense);
        });

        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const amount = Number(amtInp?.value);
            const date = body.querySelector('#ip-date')?.value || FM.util.todayISO();
            const walletId = Number(body.querySelector('#ip-wal')?.value);
            if (!amount || amount <= 0) {
              FM.sound.error();
              FM.micro.toast('Nhập số tiền hợp lệ');
              return false;
            }

            const paidAdd = payMode === 'settle' ? m.remMonths : 1;
            const nextPaidMonths = Math.min(m.totalMonths, m.paidMonths + paidAdd);
            const noteLbl = payMode === 'settle'
              ? `Tất toán trả góp ${it.title}`
              : `Trả góp ${it.title} (Kỳ ${nextTerm}/${m.totalMonths})`;

            it.paidMonths = nextPaidMonths;
            it.lastPaidYM = date.slice(0, 7);
            it.payments = Array.isArray(it.payments) ? it.payments : [];
            it.payments.unshift({
              term: payMode === 'settle' ? `${nextTerm}-${m.totalMonths}` : nextTerm,
              amount,
              date,
              walletId,
              note: payMode === 'settle' ? 'Tất toán hết' : `Kỳ ${nextTerm}/${m.totalMonths}`
            });
            await FM.db.put('installments', it);

            if (logExpense && expCat) {
              await FM.store.saveTransaction({
                type: 'expense',
                amount,
                categoryId: expCat.id,
                walletId,
                date,
                time: FM.util.nowTime(),
                note: noteLbl,
                isWork: false
              });
            } else {
              await FM.store.reloadAll();
            }

            FM.sound.coin();
            if (nextPaidMonths >= m.totalMonths) {
              FM.micro.confetti();
              FM.micro.toast(`🎉 Đã hoàn tất trả góp ${it.title}!`);
            } else {
              FM.micro.toast(`Đã đóng kỳ ${nextTerm}/${m.totalMonths}`);
            }
            FM.sheet.close();
            syncReminders({ allowBanner: false, allowOS: false });
            FM.router.refresh();
          }
        });
      }
    });
  }

  function openInstallmentDetail(it) {
    const m = calcMetrics(it);
    const pMeta = getProviderMeta(it.provider);
    const history = Array.isArray(it.payments) ? it.payments : [];
    const html = `
      <div class="flex col g-8">
        <div class="card flex items-c g-10" style="padding:10px 12px;">
          <div class="ico-box" style="background:${pMeta.bg};color:${pMeta.fg};width:38px;height:38px;font-size:15px;">
            <i class="fa-solid ${it.icon || pMeta.ico}"></i>
          </div>
          <div class="f1" style="min-width:0">
            <div class="t-md fw-8 ellipsis">${it.title}</div>
            <div class="t-2xs c-3">${it.provider || 'Trả góp'} · Đóng ngày ${it.dueDay || 1} · Nhắc trước ${m.remindDays}N</div>
          </div>
          <span class="badge ${m.status.cls} num">${m.pct}%</span>
        </div>

        <div class="detail-table">
          <div class="detail-row"><span>Giá sản phẩm</span><strong class="num">${FM.util.fmt(m.itemPrice, true)}</strong></div>
          <div class="detail-row"><span>Trả trước</span><strong class="num">${FM.util.fmt(m.downPayment, true)}</strong></div>
          <div class="detail-row"><span>Mỗi tháng (${m.totalMonths} kỳ)</span><strong class="num">${FM.util.fmt(m.monthlyAmount, true)}</strong></div>
          ${m.conversionFee > 0 ? `<div class="detail-row"><span>Phí chuyển đổi</span><strong class="num c-warn">${FM.util.fmt(m.conversionFee, true)}</strong></div>` : ''}
          <div class="detail-row">
            <span>Lãi & phí đội giá</span>
            <strong class="num ${m.extraCost > 0 ? 'c-exp' : 'c-inc'}">
              ${m.extraCost > 0 ? `+${FM.util.fmt(m.extraCost, true)} (+${m.extraPct}%)` : '0 ₫ (0% thực)'}
            </strong>
          </div>
          <div class="detail-row"><span>Đã đóng (${m.paidMonths}/${m.totalMonths} kỳ)</span><strong class="num c-inc">${FM.util.fmt(m.paidAmount, true)}</strong></div>
          <div class="detail-row"><span>Còn phải đóng (${m.remMonths} kỳ)</span><strong class="num c-exp">${FM.util.fmt(m.remAmount, true)}</strong></div>
        </div>

        ${!m.done ? `
          <button type="button" class="btn btn-soft btn-full btn-sm" id="id-ics">
            <i class="fa-regular fa-calendar-plus c-brand"></i> Thêm nhắc định kỳ vào Lịch iPhone (.ics)
          </button>
        ` : ''}

        <div class="card" style="padding:9px 11px;">
          <div class="t-xs fw-7 mb-4"><i class="fa-solid fa-clock-rotate-left c-brand"></i> Lịch sử đóng kỳ (${history.length})</div>
          ${history.length ? history.slice(0, 6).map((p) => `
            <div class="flex just-b t-xs" style="padding:5px 0;border-top:1px solid var(--border);">
              <span>${p.note || `Kỳ ${p.term}`} · ${FM.util.fmtDateShort(p.date)}</span>
              <strong class="num c-exp">-${FM.util.fmt(p.amount, true)}</strong>
            </div>
          `).join('') : '<div class="t-2xs c-3">Chưa có lịch sử đóng trong app</div>'}
        </div>
      </div>
    `;

    const footerHtml = `
      <div class="flex g-6">
        <button type="button" class="btn btn-danger btn-sm" id="id-del"><i class="fa-solid fa-trash"></i></button>
        <button type="button" class="btn btn-soft btn-sm f1" id="id-edit"><i class="fa-solid fa-pen"></i> Sửa</button>
        ${!m.done ? `<button type="button" class="btn btn-primary btn-sm f1" id="id-pay"><i class="fa-solid fa-check"></i> Đóng kỳ</button>` : ''}
      </div>
    `;

    FM.sheet.open({
      title: 'Chi tiết trả góp',
      mode: 'medium',
      html,
      footerHtml,
      onMount: (body, footer) => {
        body.querySelector('#id-ics')?.addEventListener('click', () => exportInstallmentICS(it));
        footer.querySelector('#id-pay')?.addEventListener('click', () => { FM.sound.tap(); FM.sheet.close(); openPaySheet(it); });
        footer.querySelector('#id-edit')?.addEventListener('click', () => { FM.sound.tap(); FM.sheet.close(); openInstallmentSheet(it); });
        footer.querySelector('#id-del')?.addEventListener('click', async () => {
          await FM.db.remove('installments', it.id);
          await FM.store.reloadAll();
          FM.sound.del();
          FM.sheet.close();
          syncReminders({ allowBanner: false, allowOS: false });
          FM.micro.toast('Đã xóa khoản trả góp');
          FM.router.refresh();
        });
      }
    });
  }

  function openInstallmentSheet(editItem = null, prefill = null) {
    const isEdit = Boolean(editItem);
    const seed = editItem || prefill || {};
    let selIcon = seed.icon || ICONS[0];

    const html = `
      ${isEdit ? `<div class="flex just-e mb-4"><button type="button" class="btn btn-xs btn-danger" id="in-del"><i class="fa-solid fa-trash"></i> Xóa</button></div>` : ''}
      <div class="field">
        <label class="field-lbl">Tên món / Hợp đồng</label>
        <input type="text" class="input" id="in-title" value="${seed.title || ''}" placeholder="VD: iPhone 17 Pro, Laptop, Xe...">
      </div>

      <div class="grid-2 field">
        <div>
          <label class="field-lbl">Đơn vị trả góp</label>
          <select class="input" id="in-prov">
            ${PROVIDERS.map((p) => `<option value="${p.name}" ${(seed.provider || PROVIDERS[0].name) === p.name ? 'selected' : ''}>${p.name}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="field-lbl">Ví thanh toán</label>
          <select class="input" id="in-wal">
            ${FM.state.wallets.map((w) => `<option value="${w.id}" ${Number(seed.walletId || FM.state.wallets[0]?.id) === Number(w.id) ? 'selected' : ''}>${w.name}</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="field">
        <label class="field-lbl">Biểu tượng</label>
        <div class="flex g-6 wrap">
          ${ICONS.map((ic) => `
            <button type="button" class="ico-box ico-box-sm ${selIcon === ic ? 'btn-primary' : ''}" data-inico="${ic}"
              style="border:1px solid var(--border);${selIcon === ic ? '' : 'background:var(--surf-2);color:var(--text-2);'}">
              <i class="fa-solid ${ic}"></i>
            </button>
          `).join('')}
        </div>
      </div>

      <div class="grid-2 field">
        <div><label class="field-lbl">Giá mua thẳng (₫)</label><input type="number" class="input" id="in-price" value="${seed.itemPrice || ''}" placeholder="25000000"></div>
        <div><label class="field-lbl">Trả trước (₫)</label><input type="number" class="input" id="in-down" value="${seed.downPayment ?? 0}"></div>
      </div>

      <div class="field">
        <label class="field-lbl">Kỳ hạn (tháng)</label>
        <div class="flex items-c g-6">
          <div class="scroll-x g-4 f1">
            ${[3, 6, 9, 12, 18, 24].map((m) => `<button type="button" class="pill ${(Number(seed.totalMonths || 12) === m) ? 'active' : ''}" data-inm="${m}" style="padding:4px 8px;font-size:10px;">${m}T</button>`).join('')}
          </div>
          <input type="number" class="input" id="in-months" value="${seed.totalMonths || 12}" style="width:64px;text-align:center;">
        </div>
      </div>

      <div class="grid-2 field">
        <div><label class="field-lbl">Góp mỗi tháng (₫)</label><input type="number" class="input" id="in-monthly" value="${seed.monthlyAmount || ''}" placeholder="2000000"></div>
        <div><label class="field-lbl">Phí chuyển đổi (₫)</label><input type="number" class="input" id="in-fee" value="${seed.conversionFee ?? 0}"></div>
      </div>

      <div class="grid-3 field">
        <div><label class="field-lbl">Đã đóng (kỳ)</label><input type="number" class="input" id="in-paidm" value="${seed.paidMonths ?? 0}"></div>
        <div><label class="field-lbl">Ngày đóng/T</label><input type="number" class="input" id="in-dueday" min="1" max="31" value="${seed.dueDay || new Date().getDate()}"></div>
        <div>
          <label class="field-lbl">Nhắc trước</label>
          <select class="input" id="in-remind">
            <option value="" ${seed.remindDays == null ? 'selected' : ''}>Mặc định</option>
            ${[1, 3, 5, 7].map((d) => `<option value="${d}" ${Number(seed.remindDays) === d ? 'selected' : ''}>${d} ngày</option>`).join('')}
          </select>
        </div>
      </div>

      <div class="inst-sim-box" id="in-live-calc"></div>
    `;

    FM.sheet.open({
      title: isEdit ? 'Sửa khoản trả góp' : 'Thêm trả góp',
      mode: 'full',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: isEdit ? 'Lưu' : 'Tạo' }),
      onMount: (body, footer) => {
        const priceEl = body.querySelector('#in-price');
        const downEl = body.querySelector('#in-down');
        const monEl = body.querySelector('#in-months');
        const mAmtEl = body.querySelector('#in-monthly');
        const feeEl = body.querySelector('#in-fee');
        const calcBox = body.querySelector('#in-live-calc');

        const syncCalc = () => {
          const price = Number(priceEl?.value) || 0;
          const down = Number(downEl?.value) || 0;
          const months = Math.max(1, Number(monEl?.value) || 1);
          const fee = Number(feeEl?.value) || 0;
          let mAmt = Number(mAmtEl?.value) || 0;
          if (!mAmt && price > down) {
            mAmt = Math.round((price - down) / months);
          }
          const totalPay = down + mAmt * months + fee;
          const extra = price > 0 ? totalPay - price : 0;
          const pct = price > 0 ? Math.round((extra / price) * 1000) / 10 : 0;
          if (calcBox) {
            calcBox.innerHTML = `
              <div class="flex just-b t-2xs c-2">
                <span>Tổng chi thực tế</span>
                <strong class="num c-1">${FM.util.fmt(totalPay)}</strong>
              </div>
              <div class="flex just-b t-2xs mt-2">
                <span class="c-2">Chênh lệch lãi / phí</span>
                <strong class="num ${extra > 0 ? 'c-exp' : 'c-inc'}">${extra > 0 ? `+${FM.util.fmt(extra)} (+${pct}%)` : '0 ₫ (0%)'}</strong>
              </div>
            `;
          }
        };

        [priceEl, downEl, monEl, mAmtEl, feeEl].forEach((el) => el?.addEventListener('input', syncCalc));
        syncCalc();

        body.querySelectorAll('[data-inico]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            selIcon = b.dataset.inico;
            body.querySelectorAll('[data-inico]').forEach((x) => {
              const active = x === b;
              x.classList.toggle('btn-primary', active);
              x.style.background = active ? '' : 'var(--surf-2)';
              x.style.color = active ? '' : 'var(--text-2)';
            });
          });
        });

        body.querySelectorAll('[data-inm]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            if (monEl) monEl.value = b.dataset.inm;
            body.querySelectorAll('[data-inm]').forEach((x) => x.classList.toggle('active', x === b));
            syncCalc();
          });
        });

        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const title = body.querySelector('#in-title')?.value.trim();
            const totalMonths = Math.max(1, Number(monEl?.value) || 0);
            const downPayment = Math.max(0, Number(downEl?.value) || 0);
            const itemPrice = Math.max(0, Number(priceEl?.value) || 0);
            const conversionFee = Math.max(0, Number(feeEl?.value) || 0);
            let monthlyAmount = Number(mAmtEl?.value) || 0;
            if (!monthlyAmount && itemPrice > downPayment) {
              monthlyAmount = Math.round((itemPrice - downPayment) / totalMonths);
            }
            const paidMonths = Math.max(0, Math.min(totalMonths, Number(body.querySelector('#in-paidm')?.value) || 0));
            const dueDay = Math.max(1, Math.min(31, Number(body.querySelector('#in-dueday')?.value) || 1));
            const remindVal = body.querySelector('#in-remind')?.value;

            if (!title || !monthlyAmount || monthlyAmount <= 0) {
              FM.sound.error();
              FM.micro.toast('Nhập tên món & số tiền góp/tháng');
              return false;
            }

            const expCat = FM.state.categories.find((c) => c.type === 'expense' && /mua sắm|hóa đơn/i.test(c.name))
              || FM.state.categories.find((c) => c.type === 'expense');

            const rec = {
              title,
              provider: body.querySelector('#in-prov')?.value || 'Thẻ tín dụng 0%',
              icon: selIcon,
              walletId: Number(body.querySelector('#in-wal')?.value) || FM.state.wallets[0]?.id,
              categoryId: editItem?.categoryId || expCat?.id || null,
              itemPrice: itemPrice || (downPayment + monthlyAmount * totalMonths),
              downPayment,
              totalMonths,
              paidMonths,
              monthlyAmount,
              conversionFee,
              dueDay,
              remindDays: remindVal ? Number(remindVal) : null,
              startDate: editItem?.startDate || FM.util.todayISO(),
              lastPaidYM: editItem?.lastPaidYM || '',
              payments: editItem?.payments || [],
              createdAt: editItem?.createdAt || new Date().toISOString()
            };

            if (isEdit) { rec.id = editItem.id; await FM.db.put('installments', rec); }
            else await FM.db.add('installments', rec);

            await FM.store.reloadAll();
            FM.sound.success();
            FM.sheet.close();
            syncReminders({ allowBanner: true, allowOS: true, forceBanner: false });
            FM.micro.toast(isEdit ? 'Đã cập nhật trả góp' : 'Đã tạo khoản trả góp');
            FM.router.refresh();
          }
        });

        body.querySelector('#in-del')?.addEventListener('click', async () => {
          await FM.db.remove('installments', editItem.id);
          await FM.store.reloadAll();
          FM.sound.del();
          FM.sheet.close();
          syncReminders({ allowBanner: false, allowOS: false });
          FM.micro.toast('Đã xóa khoản trả góp');
          FM.router.refresh();
        });
      }
    });
  }

  function openCalculatorSheet() {
    let months = 12;
    let mode = 'zero';
    const html = `
      <div class="tx-seg-ctrl tx-seg-sm mb-8" data-segkey="inst-calcmode" style="grid-template-columns:repeat(2,minmax(0,1fr));">
        <button type="button" class="tx-seg-btn active" data-cmode="zero">Thẻ 0% + Phí</button>
        <button type="button" class="tx-seg-btn" data-cmode="flat">Lãi suất %/T</button>
      </div>
      <div class="grid-2 field">
        <div><label class="field-lbl">Giá sản phẩm (₫)</label><input type="number" class="input" id="sc-price" value="25000000"></div>
        <div><label class="field-lbl">Trả trước (₫)</label><input type="number" class="input" id="sc-down" value="5000000"></div>
      </div>
      <div class="grid-2 field">
        <div>
          <label class="field-lbl" id="sc-rate-lbl">Phí chuyển đổi (%)</label>
          <input type="number" step="0.1" class="input" id="sc-rate" value="3.5">
        </div>
        <div>
          <label class="field-lbl">Kỳ hạn (tháng)</label>
          <select class="input" id="sc-months">
            ${[3, 6, 9, 12, 18, 24].map((m) => `<option value="${m}" ${m === months ? 'selected' : ''}>${m} tháng</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="inst-sim-box" id="sc-out"></div>
    `;

    const footerHtml = `<button type="button" class="btn btn-primary btn-full btn-sm" id="sc-create-btn"><i class="fa-solid fa-plus"></i> Tạo khoản trả góp này</button>`;

    FM.sheet.open({
      title: 'Tính nhanh thiệt hơn trả góp',
      mode: 'compact',
      html,
      footerHtml,
      onMount: (body, footer) => {
        FM.micro?.bindLiquidSegs?.(body);
        const priceEl = body.querySelector('#sc-price');
        const downEl = body.querySelector('#sc-down');
        const rateEl = body.querySelector('#sc-rate');
        const monEl = body.querySelector('#sc-months');
        const rateLbl = body.querySelector('#sc-rate-lbl');
        const outEl = body.querySelector('#sc-out');

        const compute = () => {
          const price = Math.max(0, Number(priceEl?.value) || 0);
          const down = Math.min(price, Math.max(0, Number(downEl?.value) || 0));
          const principal = Math.max(0, price - down);
          months = Math.max(1, Number(monEl?.value) || 12);
          const rate = Math.max(0, Number(rateEl?.value) || 0);

          let convFee = 0;
          let monthly = 0;
          if (mode === 'zero') {
            convFee = Math.round((principal * rate) / 100);
            monthly = Math.round(principal / months);
          } else {
            const mInt = Math.round((principal * rate) / 100);
            monthly = Math.round(principal / months) + mInt;
          }
          const totalPay = down + monthly * months + convFee;
          const extra = Math.max(0, totalPay - price);
          const extraPct = price > 0 ? Math.round((extra / price) * 1000) / 10 : 0;

          if (outEl) {
            outEl.innerHTML = `
              <div class="detail-row" style="padding:4px 0;"><span>Góp mỗi tháng</span><strong class="num t-md c-brand">${FM.util.fmt(monthly)}</strong></div>
              ${convFee > 0 ? `<div class="detail-row" style="padding:4px 0;"><span>Phí chuyển đổi 1 lần</span><strong class="num c-warn">${FM.util.fmt(convFee)}</strong></div>` : ''}
              <div class="detail-row" style="padding:4px 0;"><span>Tổng tiền phải trả</span><strong class="num">${FM.util.fmt(totalPay)}</strong></div>
              <div class="detail-row" style="padding:4px 0;"><span>Đội giá so với mua thẳng</span><strong class="num ${extra > 0 ? 'c-exp' : 'c-inc'}">+${FM.util.fmt(extra)} (+${extraPct}%)</strong></div>
            `;
          }
          return { price, down, months, monthly, convFee };
        };

        body.querySelectorAll('[data-cmode]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            mode = b.dataset.cmode;
            body.querySelectorAll('[data-cmode]').forEach((x) => x.classList.toggle('active', x === b));
            if (rateLbl) rateLbl.textContent = mode === 'zero' ? 'Phí chuyển đổi (%)' : 'Lãi phẳng (%/tháng)';
            if (rateEl) rateEl.value = mode === 'zero' ? '3.5' : '1.8';
            compute();
          });
        });

        [priceEl, downEl, rateEl].forEach((el) => el?.addEventListener('input', compute));
        monEl?.addEventListener('change', compute);
        const snap = compute();

        footer.querySelector('#sc-create-btn')?.addEventListener('click', () => {
          const cur = compute() || snap;
          FM.sound.tap();
          FM.sheet.close();
          openInstallmentSheet(null, {
            itemPrice: cur.price,
            downPayment: cur.down,
            totalMonths: cur.months,
            monthlyAmount: cur.monthly,
            conversionFee: cur.convFee,
            provider: mode === 'zero' ? 'Thẻ tín dụng 0%' : 'Home Credit'
          });
        });
      }
    });
  }

  function bindList() {
    document.querySelectorAll('[data-instpay]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        FM.sound.tap();
        const it = FM.state.installments.find((x) => Number(x.id) === Number(btn.dataset.instpay));
        if (it) openPaySheet(it);
      });
    });

    FM.swipeRow.bindAll(document.getElementById('inst-list-wrap'), {
      onTap: (id) => {
        const it = FM.state.installments.find((x) => Number(x.id) === Number(id));
        if (it) { FM.sound.tap(); openInstallmentDetail(it); }
      },
      onEdit: (id) => {
        const it = FM.state.installments.find((x) => Number(x.id) === Number(id));
        if (it) openInstallmentSheet(it);
      },
      onDelete: async (id) => {
        await FM.db.remove('installments', Number(id));
        await FM.store.reloadAll();
        FM.micro.toast('Đã xóa khoản trả góp');
        syncReminders({ allowBanner: false, allowOS: false });
        FM.router.refresh();
      }
    });
  }

  function mount() {
    document.getElementById('inst-remind-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      openReminderSettingsSheet();
    });

    document.getElementById('inst-calc-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      openCalculatorSheet();
    });

    document.querySelectorAll('[data-insttab]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        const tab = b.dataset.insttab;
        document.querySelectorAll('[data-insttab]').forEach((x) => x.classList.toggle('active', x === b));
        FM.store?.savePrefs?.({ instTab: tab });
        const applyLive = (el) => {
          el.innerHTML = renderListHTML(tab);
          bindList();
        };
        if (FM.skeleton?.swap) FM.skeleton.swap('inst-list-wrap', FM.skeleton.rows(3, 'budget'), applyLive);
        else applyLive(document.getElementById('inst-list-wrap'));
      });
    });

    bindList();
  }

  FM.pages.installments = {
    render, mount,
    openInstallmentSheet, openInstallmentDetail, openPaySheet,
    openCalculatorSheet, openReminderSettingsSheet,
    calcMetrics, getDueList, syncReminders, showReminderBanner,
    dismissReminderBanner, exportInstallmentICS
  };
})(window.FM = window.FM || {});
