/* =========================================================
   07. Wallets — Fintech Wallets, Transfer & Balance Reconcile
   ========================================================= */
(function (FM) {
  const TYPE_INFO = {
    cash:    { label: 'Tiền mặt',     color: '#D1FAE5', iconColor: '#059669', icon: 'fa-money-bill-wave' },
    bank:    { label: 'Ngân hàng',    color: '#DBEAFE', iconColor: '#2563EB', icon: 'fa-building-columns' },
    ewallet: { label: 'Ví điện tử',   color: '#FFE4E6', iconColor: '#E11D48', icon: 'fa-mobile-screen' },
    credit:  { label: 'Thẻ tín dụng', color: '#EDE9FE', iconColor: '#7C3AED', icon: 'fa-credit-card' }
  };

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
            return `
              <button type="button" class="wal-card wal-card-${w.type || 'cash'} ${isSel ? 'active' : ''}" data-focuswal="${w.id}">
                <div class="flex items-c just-b w-full">
                  <span class="t-2xs fw-7 ellipsis" style="opacity:0.88;max-width:96px;">${w.name}</span>
                  <i class="fa-solid fa-wifi t-2xs" style="transform:rotate(90deg);opacity:0.75;"></i>
                </div>
                <div>
                  <div class="t-md fw-8 num">${FM.util.fmtShort(w.balance, true)}</div>
                  <div class="t-2xs" style="opacity:0.78;">${share}% tài sản${isSel ? ' · Đang lọc' : ''}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>

        <div id="wal-list-wrap">
          ${wallets.map((w) => {
            const meta = TYPE_INFO[w.type] || TYPE_INFO.cash;
            const isSel = String(activeWId) === String(w.id);
            const contentHtml = `
              <div class="ico-box" style="background:${w.color || meta.color}">${FM.util.renderIcon(w.icon, w.iconColor || meta.iconColor)}</div>
              <div class="f1" style="min-width:0">
                <div class="flex items-c g-6">
                  <span class="t-sm fw-7 ellipsis">${w.name}</span>
                  ${isSel ? '<span class="badge badge-brand">Đang lọc</span>' : ''}
                </div>
                <div class="t-2xs c-3">${meta.label}</div>
              </div>
              <div class="text-r" style="flex-shrink:0">
                <div class="t-sm fw-8 num">${FM.util.fmt(w.balance, true)}</div>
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

  function openWalletSheet(editItem = null) {
    const isEdit = !!editItem;
    const icons = ['fa-money-bill-wave', 'fa-building-columns', 'fa-mobile-screen', 'fa-credit-card', 'fa-coins', 'fa-vault', 'fa-briefcase'];
    const html = `
      ${isEdit && FM.state.wallets.length > 1 ? `<div class="flex just-e mb-4"><button type="button" class="btn btn-xs btn-danger" id="wal-del"><i class="fa-solid fa-trash"></i> Xóa</button></div>` : ''}
      <div class="field"><label class="field-lbl">Tên ví</label><input type="text" class="input" id="wal-name" value="${editItem?.name || ''}" placeholder="Vietcombank..."></div>
      <div class="grid-2 field">
        <div>
          <label class="field-lbl">Loại</label>
          <select class="input" id="wal-type">
            ${Object.entries(TYPE_INFO).map(([k, v]) => `<option value="${k}" ${editItem?.type === k ? 'selected' : ''}>${v.label}</option>`).join('')}
          </select>
        </div>
        <div><label class="field-lbl">Số dư (₫)</label><input type="number" class="input" id="wal-bal" value="${editItem ? editItem.balance : 0}"></div>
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
            const rec = { name, type, balance, icon: selIcon, color: meta.color, iconColor: meta.iconColor, createdAt: editItem?.createdAt || new Date().toISOString() };
            if (isEdit) { rec.id = editItem.id; await FM.db.put('wallets', rec); }
            else await FM.db.add('wallets', rec);
            await FM.store.reloadAll();
            FM.sound.coin(); FM.sheet.close(); FM.router.refresh();
          }
        });
        body.querySelector('#wal-del')?.addEventListener('click', async () => {
          await FM.db.remove('wallets', editItem.id);
          await FM.store.reloadAll();
          FM.sound.del(); FM.sheet.close(); FM.router.refresh();
        });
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
      onDelete: async (id) => {
        if (FM.state.wallets.length <= 1) {
          FM.sound.error();
          FM.micro.toast('Cần giữ ít nhất 1 ví');
          FM.router.refresh();
          return;
        }
        await FM.db.remove('wallets', Number(id));
        if (String(FM.state.settings.activeWalletId) === String(id)) {
          await FM.store.setSetting('activeWalletId', 'all');
        }
        await FM.store.reloadAll();
        FM.micro.toast('Đã xóa ví');
        FM.router.refresh();
      }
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
