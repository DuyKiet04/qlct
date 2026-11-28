/* =========================================================
   08. Savings Goals — Compact Goals + Gmail Swipe + Forecast
   ========================================================= */
(function (FM) {
  function estimateCompletionDate(goal) {
    const remaining = Math.max(0, (goal.targetAmount || 0) - (goal.currentAmount || 0));
    if (remaining <= 0) return 'Hoàn thành';
    const monthly = Number(goal.monthlyContribution) || 0;
    if (monthly <= 0) return 'Chưa đặt mức/tháng';
    const monthsNeeded = Math.ceil(remaining / monthly);
    const d = new Date();
    d.setMonth(d.getMonth() + monthsNeeded);
    return `T${d.getMonth() + 1}/${d.getFullYear()} (~${monthsNeeded}T)`;
  }

  function render() {
    const goals = FM.state.goals;
    const totalSaved = goals.reduce((a, g) => a + (Number(g.currentAmount) || 0), 0);
    const totalTarget = goals.reduce((a, g) => a + (Number(g.targetAmount) || 0), 0);

    return `
      <div class="flex col g-10">
        <div class="card-titanium">
          <div class="flex just-b items-c">
            <div>
              <div class="t-2xs c-2"><i class="fa-solid fa-piggy-bank c-brand"></i> Đã tích lũy</div>
              <div class="t-xl fw-8 num mt-2">${FM.util.fmt(totalSaved, true)}</div>
              <div class="t-2xs c-2 mt-2">Mục tiêu: ${FM.util.fmtShort(totalTarget, true)}</div>
            </div>
            <span class="badge badge-inc num">${goals.length} mục tiêu</span>
          </div>
        </div>

        <div id="sav-list-wrap">
          ${goals.length === 0 ? `
            <div class="card empty-box"><div class="empty-ico"><i class="fa-solid fa-piggy-bank"></i></div><div class="t-xs">Chưa có mục tiêu</div></div>
          ` : goals.map((g) => {
            const pct = g.targetAmount > 0 ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100)) : 0;
            const circ = 2 * Math.PI * 17;
            const dashOffset = circ - (circ * pct) / 100;
            const contentHtml = `
              <div class="goal-ring">
                <svg viewBox="0 0 42 42">
                  <circle cx="21" cy="21" r="17" fill="none" stroke="var(--surf-2)" stroke-width="3.8"/>
                  <circle cx="21" cy="21" r="17" fill="none" stroke="var(--brand)" stroke-width="3.8"
                    stroke-linecap="round" stroke-dasharray="${circ}" stroke-dashoffset="${dashOffset}"/>
                </svg>
                <div class="goal-ring-ico">${FM.util.renderIcon(g.icon || 'fa-bullseye', 'var(--brand)')}</div>
              </div>
              <div class="f1" style="min-width:0">
                <div class="flex just-b items-c">
                  <span class="t-sm fw-7 ellipsis">${g.name}</span>
                  <span class="badge badge-inc num">${pct}%</span>
                </div>
                <div class="t-2xs c-2 num mt-2">${FM.util.fmtShort(g.currentAmount, true)} / ${FM.util.fmtShort(g.targetAmount, true)}</div>
                <div class="t-2xs c-3 mt-2"><i class="fa-regular fa-clock"></i> ${estimateCompletionDate(g)}</div>
              </div>
              <button type="button" class="btn btn-inc btn-xs" data-gdeposit="${g.id}" title="Nạp tiền">
                Nạp
              </button>
            `;
            return FM.swipeRow.render({ id: g.id, type: 'goal', contentHtml });
          }).join('')}
        </div>
      </div>
    `;
  }

  function openGoalSheet(editItem = null) {
    const isEdit = !!editItem;
    const presets = [
      { ico: 'fa-mobile-screen-button', name: 'Điện thoại' },
      { ico: 'fa-laptop', name: 'Laptop' },
      { ico: 'fa-shield-halved', name: 'Quỹ dự phòng' },
      { ico: 'fa-plane', name: 'Du lịch' }
    ];
    const html = `
      ${isEdit ? `<div class="flex just-e mb-4"><button type="button" class="btn btn-xs btn-danger" id="gl-del"><i class="fa-solid fa-trash"></i> Xóa</button></div>` : ''}
      ${!isEdit ? `<div class="scroll-x g-4 mb-8">${presets.map((p) => `<button type="button" class="pill" data-gpreset="${p.name}" data-gico="${p.ico}"><i class="fa-solid ${p.ico}"></i> ${p.name}</button>`).join('')}</div>` : ''}
      <div class="field"><label class="field-lbl">Tên mục tiêu</label><input type="text" class="input" id="gl-name" value="${editItem?.name || ''}"></div>
      <div class="grid-2 field">
        <div><label class="field-lbl">Mục tiêu (₫)</label><input type="number" class="input" id="gl-target" value="${editItem?.targetAmount || ''}"></div>
        <div><label class="field-lbl">Đã có (₫)</label><input type="number" class="input" id="gl-cur" value="${editItem?.currentAmount || 0}"></div>
      </div>
      <div class="field" style="margin-bottom:0"><label class="field-lbl">Mỗi tháng (₫)</label><input type="number" class="input" id="gl-monthly" value="${editItem?.monthlyContribution || 2000000}"></div>
    `;
    FM.sheet.open({
      title: isEdit ? 'Sửa mục tiêu' : 'Thêm mục tiêu',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: isEdit ? 'Lưu' : 'Tạo' }),
      onMount: (body, footer) => {
        let selIcon = editItem?.icon || 'fa-bullseye';
        body.querySelectorAll('[data-gpreset]').forEach((b) => {
          b.addEventListener('click', () => { FM.sound.tap(); body.querySelector('#gl-name').value = b.dataset.gpreset; selIcon = b.dataset.gico; });
        });
        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const name = body.querySelector('#gl-name').value.trim();
            const targetAmount = Number(body.querySelector('#gl-target').value);
            const currentAmount = Number(body.querySelector('#gl-cur').value) || 0;
            const monthlyContribution = Number(body.querySelector('#gl-monthly').value) || 0;
            if (!name || !targetAmount || targetAmount <= 0) {
              FM.sound.error();
              FM.micro.toast('Nhập tên và số tiền');
              return false;
            }
            const rec = { name, targetAmount, currentAmount, monthlyContribution, icon: selIcon, color: '#D1FAE5', createdAt: editItem?.createdAt || new Date().toISOString() };
            if (isEdit) { rec.id = editItem.id; await FM.db.put('goals', rec); }
            else await FM.db.add('goals', rec);
            await FM.store.reloadAll();
            FM.sound.success(); FM.sheet.close(); FM.router.refresh();
          }
        });
        body.querySelector('#gl-del')?.addEventListener('click', async () => {
          await FM.db.remove('goals', editItem.id);
          await FM.store.reloadAll();
          FM.sound.del(); FM.sheet.close(); FM.router.refresh();
        });
      }
    });
  }

  function openDepositSheet(goal) {
    const html = `
      <div class="field"><label class="field-lbl">Nạp cho ${goal.name}</label><input type="number" class="input" id="gd-amt" value="${goal.monthlyContribution || 500000}"></div>
      <div class="field" style="margin-bottom:0">
        <label class="field-lbl">Nguồn tiền</label>
        <select class="input" id="gd-wal">
          <option value="">Chỉ cập nhật tiến độ</option>
          ${FM.state.wallets.map((w) => `<option value="${w.id}">${w.name} (${FM.util.fmtShort(w.balance)})</option>`).join('')}
        </select>
      </div>
    `;
    FM.sheet.open({
      title: 'Nạp tích lũy',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: 'Nạp' }),
      onMount: (body, footer) => {
        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const amt = Number(body.querySelector('#gd-amt').value);
            if (!amt || amt <= 0) {
              FM.sound.error();
              FM.micro.toast('Nhập số tiền');
              return false;
            }
            goal.currentAmount = (Number(goal.currentAmount) || 0) + amt;
            await FM.db.put('goals', goal);
            const wid = body.querySelector('#gd-wal').value;
            if (wid) {
              await FM.store.saveTransaction({
                type: 'expense', amount: amt, categoryId: FM.state.categories[0]?.id || 1,
                walletId: Number(wid), date: FM.util.todayISO(), time: FM.util.nowTime(),
                note: `Tiết kiệm: ${goal.name}`, isWork: false
              });
            } else await FM.store.reloadAll();
            FM.sound.coin();
            if (goal.currentAmount >= goal.targetAmount) FM.micro.confetti();
            FM.sheet.close();
            FM.micro.toast(`+${FM.util.fmtShort(amt)}`);
            FM.router.refresh();
          }
        });
      }
    });
  }

  function mount() {
    document.querySelectorAll('[data-gdeposit]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        FM.sound.tap();
        const g = FM.state.goals.find((x) => x.id === Number(b.dataset.gdeposit));
        if (g) openDepositSheet(g);
      });
    });
    FM.swipeRow.bindAll(document.getElementById('sav-list-wrap'), {
      onTap: (id) => { const g = FM.state.goals.find((x) => x.id === id); if (g) openDepositSheet(g); },
      onEdit: (id) => { const g = FM.state.goals.find((x) => x.id === id); if (g) openGoalSheet(g); },
      onDelete: async (id) => { await FM.db.remove('goals', id); await FM.store.reloadAll(); FM.micro.toast('Đã xóa mục tiêu'); FM.router.refresh(); }
    });
  }

  FM.pages.savings = { render, mount, openGoalSheet };
})(window.FM = window.FM || {});
