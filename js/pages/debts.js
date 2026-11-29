/* =========================================================
   09. Debts — Khoản vay, Cho vay, Lịch sử trả nợ & Gmail Swipe
   ========================================================= */
(function (FM) {
  function renderListHTML(tab) {
    const debts = FM.state.debts.filter((d) => tab === 'all' || d.direction === tab);
    const today = FM.util.todayISO();
    if (debts.length === 0) {
      return '<div class="card empty-box"><div class="empty-ico"><i class="fa-solid fa-handshake"></i></div><div class="t-xs">Không có khoản nợ</div></div>';
    }
    return debts.map((d) => {
      const paid = d.paidAmount || 0;
      const rem = Math.max(0, d.amount - paid);
      const pct = d.amount > 0 ? Math.min(100, Math.round((paid / d.amount) * 100)) : 0;
      const isOver = rem > 0 && d.dueDate && d.dueDate <= today;
      const contentHtml = `
        <div class="ico-box" style="background:${d.direction === 'lent' ? 'var(--inc-bg)' : 'var(--exp-bg)'};color:${d.direction === 'lent' ? 'var(--inc)' : 'var(--exp)'}">
          <i class="fa-solid ${d.direction === 'lent' ? 'fa-arrow-down' : 'fa-arrow-up'}"></i>
        </div>
        <div class="f1" style="min-width:0">
          <div class="flex just-b items-c mb-4">
            <span class="t-sm fw-7 ellipsis">${d.person}</span>
            ${rem === 0 ? '<span class="badge badge-inc">Xong</span>' : isOver ? '<span class="badge badge-exp">Đến hạn</span>' : `<span class="badge badge-info">${pct}%</span>`}
          </div>
          <div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div>
          <div class="flex just-b t-2xs mt-4">
            <span class="c-3">Hạn ${d.dueDate ? FM.util.fmtDateShort(d.dueDate) : '—'}</span>
            <span class="fw-7 num ${d.direction === 'lent' ? 'c-inc' : 'c-exp'}">Còn ${FM.util.fmtShort(rem, true)}</span>
          </div>
        </div>
      `;
      return FM.swipeRow.render({ id: d.id, type: 'debt', contentHtml });
    }).join('');
  }

  function render() {
    const tab = FM.state.prefs?.debtsTab || 'all';
    const totalLentRem = FM.state.debts.filter((d) => d.direction === 'lent').reduce((a, d) => a + Math.max(0, d.amount - (d.paidAmount || 0)), 0);
    const totalBorRem = FM.state.debts.filter((d) => d.direction === 'borrowed').reduce((a, d) => a + Math.max(0, d.amount - (d.paidAmount || 0)), 0);

    return `
      <div class="flex col g-10">
        <div class="grid-2">
          <div class="bento-tile">
            <div class="ico-box ico-box-sm" style="background:var(--inc-bg);color:var(--inc)"><i class="fa-solid fa-hand-holding-dollar"></i></div>
            <div><div class="t-2xs c-3">Cho vay</div><div class="t-sm fw-8 num c-inc">+${FM.util.fmt(totalLentRem, true)}</div></div>
          </div>
          <div class="bento-tile">
            <div class="ico-box ico-box-sm" style="background:var(--exp-bg);color:var(--exp)"><i class="fa-solid fa-file-invoice-dollar"></i></div>
            <div><div class="t-2xs c-3">Đang vay</div><div class="t-sm fw-8 num c-exp">-${FM.util.fmt(totalBorRem, true)}</div></div>
          </div>
        </div>

        <div class="tx-seg-ctrl tx-seg-sm" data-segkey="debts-tab" style="grid-template-columns:repeat(3,minmax(0,1fr));">
          ${[['all', 'Tất cả'], ['lent', 'Cho vay'], ['borrowed', 'Đang vay']].map(([k, l]) => `<button type="button" class="tx-seg-btn ${tab === k ? 'active' : ''}" data-dtab="${k}">${l}</button>`).join('')}
        </div>

        <div id="debt-list-wrap">${renderListHTML(tab)}</div>
      </div>
    `;
  }

  function openDebtSheet(editItem = null) {
    const isEdit = !!editItem;
    let dir = editItem?.direction || 'lent';
    const html = `
      <div class="tx-seg-ctrl mb-8" data-segkey="debts-dir" style="grid-template-columns:repeat(2,minmax(0,1fr));">
        <button type="button" class="tx-seg-btn ${dir === 'lent' ? 'active' : ''}" data-ddir="lent">Cho vay</button>
        <button type="button" class="tx-seg-btn ${dir === 'borrowed' ? 'active' : ''}" data-ddir="borrowed">Đi vay</button>
      </div>
      <div class="field"><label class="field-lbl">Tên</label><input type="text" class="input" id="db-person" value="${editItem?.person || ''}"></div>
      <div class="grid-2 field" style="grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);">
        <div><label class="field-lbl">Số tiền (₫)</label><input type="number" class="input" id="db-amt" value="${editItem?.amount || ''}"></div>
        <div><label class="field-lbl">Hạn trả</label><input type="date" class="input" id="db-due" value="${editItem?.dueDate || FM.util.todayISO()}"></div>
      </div>
      <div class="field" style="margin-bottom:0"><label class="field-lbl">Ghi chú</label><input type="text" class="input" id="db-note" value="${editItem?.note || ''}"></div>
    `;
    FM.sheet.open({
      title: isEdit ? 'Sửa khoản nợ' : 'Thêm khoản nợ',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: 'Lưu' }),
      onMount: (body, footer) => {
        body.querySelectorAll('[data-ddir]').forEach((b) => {
          b.addEventListener('click', () => { FM.sound.tap(); dir = b.dataset.ddir; body.querySelectorAll('[data-ddir]').forEach((x) => x.classList.toggle('active', x === b)); });
        });
        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const person = body.querySelector('#db-person').value.trim();
            const amount = Number(body.querySelector('#db-amt').value);
            const dueDate = body.querySelector('#db-due').value;
            const note = body.querySelector('#db-note').value.trim();
            if (!person || !amount || amount <= 0) {
              FM.sound.error();
              FM.micro.toast('Nhập tên và số tiền');
              return false;
            }
            const rec = { direction: dir, person, amount, paidAmount: editItem?.paidAmount || 0, dueDate, note, payments: editItem?.payments || [], createdAt: editItem?.createdAt || new Date().toISOString() };
            if (isEdit) { rec.id = editItem.id; await FM.db.put('debts', rec); }
            else await FM.db.add('debts', rec);
            await FM.store.reloadAll();
            FM.sound.success(); FM.sheet.close(); FM.router.refresh();
          }
        });
      }
    });
  }

  function openDebtDetailSheet(debt) {
    const rem = Math.max(0, debt.amount - (debt.paidAmount || 0));
    const history = debt.payments || [];
    const html = `
      <div class="card mb-8">
        <div class="flex just-b items-c">
          <span class="t-md fw-8">${debt.person}</span>
          <span class="t-md fw-8 num">${FM.util.fmt(rem)} / ${FM.util.fmt(debt.amount)}</span>
        </div>
        <div class="t-xs c-3 mt-2">${debt.note || ''}</div>
      </div>
      ${rem > 0 ? `
        <div class="card mb-8">
          <div class="grid-2 field">
            <input type="number" class="input" id="dp-amt" value="${rem}">
            <input type="text" class="input" id="dp-note" placeholder="Ghi chú trả...">
          </div>
          <div class="field">
            <label class="field-lbl">${debt.direction === 'borrowed' ? 'Trừ tiền từ ví' : 'Cộng tiền vào ví'}</label>
            <select class="input" id="dp-wal">
              <option value="">Chỉ ghi nhận tiến độ (không đụng ví)</option>
              ${FM.state.wallets.map((w) => `<option value="${w.id}">${w.name} (${FM.util.fmtShort(w.balance, true)})</option>`).join('')}
            </select>
          </div>
          <button class="btn btn-primary btn-full btn-sm" id="dp-pay-btn"><i class="fa-solid fa-check"></i> Ghi nhận thanh toán</button>
        </div>
      ` : ''}
      <div class="card" style="margin-bottom:0">
        <div class="t-xs fw-7 mb-6"><i class="fa-solid fa-clock-rotate-left"></i> Lịch sử (${history.length})</div>
        ${history.length ? history.map((p) => `
          <div class="flex just-b t-xs" style="padding:5px 0;border-top:1px solid var(--border);">
            <span>${p.note || 'Thanh toán'} (${FM.util.fmtDateShort(p.date)})</span>
            <strong class="num c-inc">${FM.util.fmt(p.amount)}</strong>
          </div>
        `).join('') : '<div class="t-2xs c-3">Chưa có</div>'}
      </div>
    `;
    const footerHtml = `
      <div class="flex g-8">
        <button class="btn btn-danger f1" id="dp-del"><i class="fa-solid fa-trash"></i> Xóa</button>
        <button class="btn btn-soft f1" id="dp-edit"><i class="fa-solid fa-pen"></i> Sửa</button>
      </div>
    `;
    FM.sheet.open({
      title: 'Chi tiết khoản nợ',
      mode: 'compact',
      html,
      footerHtml,
      onMount: (body, footer) => {
        body.querySelector('#dp-pay-btn')?.addEventListener('click', async () => {
          const payAmt = Number(body.querySelector('#dp-amt').value);
          if (!payAmt || payAmt <= 0) return;
          const payNote = body.querySelector('#dp-note').value.trim() || 'Thanh toán';
          const wid = body.querySelector('#dp-wal')?.value;
          debt.paidAmount = Math.min(debt.amount, (debt.paidAmount || 0) + payAmt);
          debt.payments = debt.payments || [];
          debt.payments.unshift({ amount: payAmt, date: FM.util.todayISO(), walletId: wid ? Number(wid) : null, note: payNote });
          await FM.db.put('debts', debt);
          if (wid) {
            const txType = debt.direction === 'borrowed' ? 'expense' : 'income';
            const cat = FM.state.categories.find((c) => c.type === txType) || FM.state.categories[0];
            await FM.store.saveTransaction({
              type: txType,
              amount: payAmt,
              categoryId: cat?.id || 1,
              walletId: Number(wid),
              date: FM.util.todayISO(),
              time: FM.util.nowTime(),
              note: `${debt.direction === 'borrowed' ? 'Trả nợ' : 'Thu nợ'}: ${debt.person}${payNote !== 'Thanh toán' ? ` (${payNote})` : ''}`,
              isWork: false
            });
          } else {
            await FM.store.reloadAll();
          }
          FM.sound.coin();
          if (debt.paidAmount >= debt.amount) FM.micro.confetti();
          FM.sheet.close(); FM.router.refresh();
        });
        footer.querySelector('#dp-edit').addEventListener('click', () => { FM.sheet.close(); openDebtSheet(debt); });
        footer.querySelector('#dp-del').addEventListener('click', async () => {
          await FM.db.remove('debts', debt.id); await FM.store.reloadAll();
          FM.sound.del(); FM.sheet.close(); FM.router.refresh();
        });
      }
    });
  }

  function bindList() {
    FM.swipeRow.bindAll(document.getElementById('debt-list-wrap'), {
      onTap: (id) => { const d = FM.state.debts.find((x) => x.id === id); if (d) openDebtDetailSheet(d); },
      onEdit: (id) => { const d = FM.state.debts.find((x) => x.id === id); if (d) openDebtSheet(d); },
      onDelete: async (id) => { await FM.db.remove('debts', id); await FM.store.reloadAll(); FM.micro.toast('Đã xóa'); FM.router.refresh(); }
    });
  }

  function mount() {
    document.querySelectorAll('[data-dtab]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        const tab = b.dataset.dtab;
        document.querySelectorAll('[data-dtab]').forEach((x) => x.classList.toggle('active', x === b));
        FM.store?.savePrefs?.({ debtsTab: tab });
        const applyLive = (el) => {
          el.innerHTML = renderListHTML(tab);
          bindList();
        };
        if (FM.skeleton?.swap) FM.skeleton.swap('debt-list-wrap', FM.skeleton.rows(3, 'debt'), applyLive);
        else applyLive(document.getElementById('debt-list-wrap'));
      });
    });
    bindList();
  }

  FM.pages.debts = { render, mount, openDebtSheet, openDebtDetailSheet };
})(window.FM = window.FM || {});
