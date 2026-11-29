/* =========================================================
   07. Wallets — Fintech Wallets, Credit Card Limit & Safe Migration
   ========================================================= */
(function (FM) {
  const TYPE_INFO = {
    cash:    { label: 'Tiền mặt',     color: '#D1FAE5', iconColor: '#059669', icon: 'fa-money-bill-wave' },
    bank:    { label: 'Ngân hàng',    color: '#DBEAFE', iconColor: '#2563EB', icon: 'fa-building-columns' },
    ewallet: { label: 'Ví điện tử',   color: '#FFE4E6', iconColor: '#E11D48', icon: 'fa-mobile-screen' },
    credit:  { label: 'Thẻ tín dụng', color: '#EDE9FE', iconColor: '#7C3AED', icon: 'fa-credit-card' }
  };

  function calcCreditInfo(w) {
    const limit = Math.max(0, Number(w.creditLimit) || 0);
    if (w.type !== 'credit' || limit <= 0) return null;
    const spent = w.balance < 0 ? Math.abs(Number(w.balance)) : 0;
    const instHold = (FM.state.installments || []).reduce((acc, it) => {
      if (Number(it.walletId) !== Number(w.id)) return acc;
      const due = FM.util.calcInstallmentDue ? FM.util.calcInstallmentDue(it) : { done: false, remMonths: 0 };
      if (due.done) return acc;
      return acc + due.remMonths * (Number(it.monthlyAmount) || 0);
    }, 0);
    const used = spent + instHold;
    const avail = Math.max(0, limit - used);
    const utilPct = Math.min(100, Math.round((used / limit) * 100));

    let payCountdown = '';
    const dueDay = Number(w.paymentDueDay) || 0;
    if (dueDay > 0) {
      const now = new Date();
      let y = now.getFullYear();
      let m = now.getMonth();
      let dueISO = FM.util.makeClampedISO(y, m, dueDay);
      const today = FM.util.todayISO();
      if (dueISO < today) {
        m += 1;
        if (m > 11) { m = 0; y += 1; }
        dueISO = FM.util.makeClampedISO(y, m, dueDay);
      }
      const diff = Math.round((new Date(dueISO + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
      payCountdown = diff === 0 ? 'Hạn hôm nay' : `Hạn trả còn ${diff}N`;
    }
    return { limit, spent, instHold, used, avail, utilPct, payCountdown };
  }

  function render() {
    const wallets = FM.state.wallets;
    const total = wallets.reduce((a, w) => a + (Number(w.balance) || 0), 0);
    const transfers = FM.state.transactions.filter((t) => t.type === 'transfer').slice(0, 8);
    const activeWId = FM.state.settings.activeWalletId;

    return `
      <div class="flex col g-10">
        <div class="card-titanium">
          <div class="flex just-b items-c">
            <div>
              <div class="t-2xs c-2"><i class="fa-solid fa-wallet c-brand"></i> Tổng ví</div>
              <div class="t-xl fw-8 num mt-2">${FM.util.fmt(total, true)}</div>
            </div>
            <button class="btn btn-soft btn-xs" id="wal-transfer-btn"><i class="fa-solid fa-right-left"></i> Chuyển</button>
          </div>
        </div>

        <!-- Apple Wallet / Revolut Swipeable Virtual Card Deck -->
        <div class="wal-deck">
          ${wallets.map((w) => {
            const share = total > 0 ? Math.max(0, Math.round((Number(w.balance) / total) * 100)) : 0;
            const isSel = String(activeWId) === String(w.id);
            const cr = calcCreditInfo(w);
            return `
              <button type="button" class="wal-card wal-card-${w.type || 'cash'} ${isSel ? 'active' : ''}" data-focuswal="${w.id}">
                <div class="flex items-c just-b w-full">
                  <span class="t-2xs fw-7 ellipsis" style="opacity:0.88;max-width:96px;">${w.name}</span>
                  <i class="fa-solid fa-wifi t-2xs" style="transform:rotate(90deg);opacity:0.75;"></i>
                </div>
                <div class="w-full">
                  <div class="t-md fw-8 num">${cr ? FM.util.fmtShort(cr.avail, true) : FM.util.fmtShort(w.balance, true)}</div>
                  <div class="t-2xs" style="opacity:0.8;">${cr ? `Khả dụng ${100 - cr.utilPct}%` : `${share}% tài sản`}${isSel ? ' · Đang lọc' : ''}</div>
                  ${cr ? `<div class="wal-credit-bar"><div class="wal-credit-fill" style="width:${cr.utilPct}%"></div></div>` : ''}
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div id="wal-list-wrap">
          ${wallets.map((w) => {
            const meta = TYPE_INFO[w.type] || TYPE_INFO.cash;
            const isSel = String(activeWId) === String(w.id);
            const cr = calcCreditInfo(w);
            const contentHtml = `
              <div class="ico-box" style="background:${w.color || meta.color}">${FM.util.renderIcon(w.icon, w.iconColor || meta.iconColor)}</div>
              <div class="f1" style="min-width:0">
                <div class="flex items-c g-6">
                  <span class="t-sm fw-7 ellipsis">${w.name}</span>
                  ${isSel ? '<span class="badge badge-brand">Đang lọc</span>' : ''}
                  ${cr?.payCountdown ? `<span class="badge badge-warn">${cr.payCountdown}</span>` : ''}
                </div>
                <div class="t-2xs c-3">
                  ${cr ? `Hạn mức ${FM.util.fmtShort(cr.limit, true)}${cr.instHold ? ` · Góp ${FM.util.fmtShort(cr.instHold, true)}` : ''}` : meta.label}
                </div>
              </div>
              <div class="text-r" style="flex-shrink:0">
                <div class="t-sm fw-8 num">${FM.util.fmt(w.balance, true)}</div>
                ${cr ? `<div class="t-2xs c-inc num">Còn ${FM.util.fmtShort(cr.avail, true)}</div>` : ''}
              </div>
            `;
            return FM.swipeRow.render({ id: w.id, type: 'wallet', contentHtml });
          }).join('')}
        </div>

        <div>
          <div class="sec-hd"><div class="sec-title"><i class="fa-solid fa-right-left"></i> Chuyển ví</div></div>
          <div id="wal-transfers-list">
            ${transfers.length ? transfers.map((t) => FM.pages.transactions.renderRow(t)).join('') : `
              <div class="card empty-box"><div class="t-xs">Chưa có giao dịch chuyển ví</div></div>
            `}
          </div>
        </div>
      </div>
    `;
  }

  function safeDeleteWalletFlow(walletId) {
    if (FM.state.wallets.length <= 1) {
      FM.sound.error();
      FM.micro.toast('Cần giữ ít nhất 1 ví');
      FM.router.refresh();
      return;
    }
    const w = FM.state.wallets.find((x) => Number(x.id) === Number(walletId));
    if (!w) return;
    const relTxCount = FM.state.transactions.filter((t) => Number(t.walletId) === w.id || Number(t.toWalletId) === w.id).length;
    const others = FM.state.wallets.filter((x) => x.id !== w.id);
    if (relTxCount === 0) {
      FM.store.deleteWalletSafe(w.id, null).then(() => {
        FM.sound.del();
        FM.sheet.close();
        FM.micro.toast('Đã xóa ví');
        FM.router.refresh();
      });
      return;
    }
    FM.sheet.open({
      title: `Chuyển dữ liệu trước khi xóa "${w.name}"`,
      mode: 'compact',
      html: `
        <div class="card mb-8" style="background:var(--warn-bg);border-color:rgba(255,149,0,0.3);">
          <div class="t-xs fw-7">Ví này đang gắn với ${relTxCount} giao dịch.</div>
          <div class="t-2xs c-2 mt-2">Chọn ví nhận để không bị thất lạc lịch sử giao dịch/trả góp:</div>
        </div>
        <div class="field" style="margin-bottom:0">
          <label class="field-lbl">Chuyển sang ví</label>
          <select class="input" id="wd-target">
            ${others.map((o) => `<option value="${o.id}">${o.name} (${FM.util.fmtShort(o.balance)})</option>`).join('')}
          </select>
        </div>
      `,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Giữ lại', confirmLabel: 'Chuyển & Xóa' }),
      onMount: (body, footer) => {
        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sheet.close(); FM.router.refresh(); },
          onConfirm: async () => {
            const targetId = Number(body.querySelector('#wd-target').value);
            await FM.store.deleteWalletSafe(w.id, targetId);
            FM.sound.del();
            FM.sheet.close();
            FM.sheet.close();
            FM.micro.toast(`Đã chuyển ${relTxCount} GD & xóa ví`);
            FM.router.refresh();
          }
        });
      }
    });
  }

  function openWalletSheet(editItem = null) {
    const isEdit = !!editItem;
    const icons = ['fa-money-bill-wave', 'fa-building-columns', 'fa-mobile-screen', 'fa-credit-card', 'fa-coins', 'fa-vault', 'fa-briefcase'];
    const curType = editItem?.type || 'cash';
    const html = `
      ${isEdit && FM.state.wallets.length > 1 ? `<div class="flex just-e mb-4"><button type="button" class="btn btn-xs btn-danger" id="wal-del"><i class="fa-solid fa-trash"></i> Xóa</button></div>` : ''}
      <div class="field"><label class="field-lbl">Tên ví</label><input type="text" class="input" id="wal-name" value="${editItem?.name || ''}" placeholder="Vietcombank..."></div>
      <div class="grid-2 field">
        <div>
          <label class="field-lbl">Loại</label>
          <select class="input" id="wal-type">
            ${Object.entries(TYPE_INFO).map(([k, v]) => `<option value="${k}" ${curType === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </div>
        <div><label class="field-lbl">Số dư (₫)</label><input type="number" class="input" id="wal-bal" value="${editItem ? editItem.balance : 0}"></div>
      </div>
      <div id="wal-credit-fields" class="${curType === 'credit' ? '' : 'hidden'} card mb-8" style="padding:9px 10px;">
        <div class="t-2xs fw-7 c-brand mb-6"><i class="fa-solid fa-credit-card"></i> Thông số Thẻ tín dụng</div>
        <div class="field"><label class="field-lbl">Hạn mức thẻ (₫)</label><input type="number" class="input" id="wal-climit" value="${editItem?.creditLimit || 30000000}" placeholder="30000000"></div>
        <div class="grid-2" style="margin-bottom:0">
          <div><label class="field-lbl">Ngày sao kê</label><input type="number" min="1" max="31" class="input" id="wal-sday" value="${editItem?.statementDay || 20}"></div>
          <div><label class="field-lbl">Hạn thanh toán</label><input type="number" min="1" max="31" class="input" id="wal-pday" value="${editItem?.paymentDueDay || 5}"></div>
        </div>
      </div>
      <div class="field" style="margin-bottom:0">
        <label class="field-lbl">Biểu tượng</label>
        <div class="flex g-6 wrap">
          ${icons.map((ic) => `<button type="button" class="pill ${(editItem?.icon || 'fa-money-bill-wave') === ic ? 'active' : ''}" data-wico="${ic}"><i class="fa-solid ${ic}"></i></button>`).join('')}
        </div>
      </div>
    `;
    FM.sheet.open({
      title: isEdit ? 'Sửa ví' : 'Thêm ví',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: isEdit ? 'Lưu' : 'Tạo' }),
      onMount: (body, footer) => {
        let selIcon = editItem?.icon || 'fa-money-bill-wave';
        body.querySelector('#wal-type')?.addEventListener('change', (e) => {
          body.querySelector('#wal-credit-fields')?.classList.toggle('hidden', e.target.value !== 'credit');
        });
        body.querySelectorAll('[data-wico]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap(); selIcon = b.dataset.wico;
            body.querySelectorAll('[data-wico]').forEach((x) => x.classList.toggle('active', x === b));
          });
        });
        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const name = body.querySelector('#wal-name').value.trim();
            const type = body.querySelector('#wal-type').value;
            const balance = Number(body.querySelector('#wal-bal').value) || 0;
            if (!name) {
              FM.sound.error();
              FM.micro.toast('Nhập tên ví');
              return false;
            }
            const meta = TYPE_INFO[type] || TYPE_INFO.cash;
            const rec = {
              name, type, balance, icon: selIcon, color: meta.color, iconColor: meta.iconColor,
              creditLimit: type === 'credit' ? Math.max(0, Number(body.querySelector('#wal-climit')?.value) || 0) : 0,
              statementDay: type === 'credit' ? Number(body.querySelector('#wal-sday')?.value) || 20 : null,
              paymentDueDay: type === 'credit' ? Number(body.querySelector('#wal-pday')?.value) || 5 : null,
              createdAt: editItem?.createdAt || new Date().toISOString()
            };
            if (isEdit) { rec.id = editItem.id; await FM.db.put('wallets', rec); }
            else await FM.db.add('wallets', rec);
            await FM.store.reloadAll();
            FM.sound.coin(); FM.sheet.close(); FM.router.refresh();
          }
        });
        body.querySelector('#wal-del')?.addEventListener('click', () => safeDeleteWalletFlow(editItem.id));
      }
    });
  }

  function mount() {
    document.getElementById('wal-transfer-btn')?.addEventListener('click', () => { FM.sound.tap(); FM.pages.addTransaction.open({ type: 'transfer' }); });
    document.querySelectorAll('[data-focuswal]').forEach((el) => {
      el.addEventListener('click', async () => {
        FM.sound.tap();
        const wid = Number(el.dataset.focuswal);
        const cur = FM.state.settings.activeWalletId;
        const nextWid = String(cur) === String(wid) ? 'all' : wid;
        await FM.store.setSetting('activeWalletId', nextWid);
        FM.micro.toast(nextWid === 'all' ? 'Xem tất cả ví' : `Lọc: ${FM.util.getWallet(wid).name}`);
        FM.router.refresh();
      });
    });
    FM.swipeRow.bindAll(document.getElementById('wal-list-wrap'), {
      onTap: (id) => {
        FM.sound.tap();
        const w = FM.state.wallets.find((x) => Number(x.id) === Number(id));
        if (w) openWalletSheet(w);
      },
      onEdit: (id) => {
        const w = FM.state.wallets.find((x) => Number(x.id) === Number(id));
        if (w) openWalletSheet(w);
      },
      onDelete: (id) => safeDeleteWalletFlow(id)
    });
    FM.swipeRow.bindAll(document.getElementById('wal-transfers-list'), {
      onTap: (id) => FM.pages.transactions.openDetail(id),
      onEdit: (id) => FM.pages.addTransaction.open({ editId: id }),
      onEditCategory: (id) => FM.pages.transactions.openCategoryForTx(id),
      onDelete: async (id) => { await FM.store.deleteTransaction(id); FM.micro.toast('Đã xóa'); FM.router.refresh(); }
    });
  }

  FM.pages.wallets = { render, mount, openWalletSheet };
})(window.FM = window.FM || {});
