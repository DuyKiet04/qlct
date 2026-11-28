/* =========================================================
   06. Budget — Compact Budgets with Gmail Swipe Edit/Delete
   ========================================================= */
(function (FM) {
  const SCOPE_META = {
    monthly:  { label: 'Tháng',     ico: 'fa-calendar' },
    category: { label: 'Danh mục',  ico: 'fa-tag' },
    weekly:   { label: 'Tuần',      ico: 'fa-bolt' },
    work:     { label: 'Đi làm',    ico: 'fa-briefcase' },
    trip:     { label: 'Chuyến đi', ico: 'fa-plane' }
  };

  function renderListHTML(budgets) {
    if (budgets.length === 0) {
      return '<div class="card empty-box"><div class="empty-ico"><i class="fa-solid fa-bullseye"></i></div><div class="t-xs">Chưa có ngân sách</div></div>';
    }
    return budgets.map((b) => {
      const spent = FM.store.computeBudgetSpent(b);
      const pct = b.amount > 0 ? Math.round((spent / b.amount) * 100) : 0;
      const barW = Math.min(100, pct);
      const rem = b.amount - spent;
      const cat = b.categoryId ? FM.util.getCategory(b.categoryId) : null;
      const meta = SCOPE_META[b.scope] || SCOPE_META.monthly;
      const badge = pct >= 100 ? `<span class="badge badge-exp">Vượt ${pct}%</span>`
                  : pct >= 80 ? `<span class="badge badge-warn">Đạt ${pct}%</span>`
                  : `<span class="badge badge-inc">${pct}%</span>`;

      const contentHtml = `
        <div class="ico-box" style="background:${cat ? cat.color : 'var(--brand-tint)'};color:${cat ? cat.iconColor : 'var(--brand)'}">
          ${cat ? FM.util.renderIcon(cat.emoji, cat.iconColor) : `<i class="fa-solid ${meta.ico}"></i>`}
        </div>
        <div class="f1" style="min-width:0">
          <div class="flex just-b items-c mb-4">
            <span class="t-sm fw-7 ellipsis">${b.name}</span>
            ${badge}
          </div>
          <div class="progress-track"><div class="progress-fill ${pct >= 100 ? 'danger' : pct >= 80 ? 'warn' : ''}" style="width:${barW}%"></div></div>
          <div class="flex just-b t-2xs mt-4">
            <span class="c-3 num">${FM.util.fmtShort(spent, true)} / ${FM.util.fmtShort(b.amount, true)}</span>
            <span class="fw-7 num ${rem < 0 ? 'c-exp' : 'c-inc'}">${rem >= 0 ? `Còn ${FM.util.fmtShort(rem, true)}` : `Vượt ${FM.util.fmtShort(Math.abs(rem), true)}`}</span>
          </div>
        </div>
      `;
      return FM.swipeRow.render({ id: b.id, type: 'budget', contentHtml });
    }).join('');
  }

  function render() {
    const scopeFilter = FM.state.prefs?.budgetScope || 'all';
    const budgets = FM.state.budgets.filter((b) => scopeFilter === 'all' || b.scope === scopeFilter);
    const totalLim = budgets.reduce((a, b) => a + Number(b.amount || 0), 0);
    const totalSpent = budgets.reduce((a, b) => a + FM.store.computeBudgetSpent(b), 0);
    const totalPct = totalLim > 0 ? Math.min(100, Math.round((totalSpent / totalLim) * 100)) : 0;

    return `
      <div class="flex col g-10">
        <div class="card-titanium">
          <div class="flex just-b items-c">
            <div>
              <div class="t-2xs c-2"><i class="fa-solid fa-bullseye c-brand"></i> Hạn mức theo dõi</div>
              <div class="t-xl fw-8 num mt-2" id="bud-hero-lim">${FM.util.fmt(totalLim, true)}</div>
            </div>
            <span id="bud-hero-badge" class="badge ${totalPct >= 100 ? 'badge-exp' : totalPct >= 80 ? 'badge-warn' : 'badge-inc'} num">${totalPct}%</span>
          </div>
          <div class="progress-track mt-8">
            <div id="bud-hero-bar" class="progress-fill ${totalPct >= 100 ? 'danger' : totalPct >= 80 ? 'warn' : ''}" style="width:${totalPct}%"></div>
          </div>
          <div class="flex just-b t-2xs c-2 mt-6">
            <span class="num" id="bud-hero-spent">Đã chi: ${FM.util.fmt(totalSpent, true)}</span>
            <span class="num fw-7" id="bud-hero-pct">${totalPct}%</span>
          </div>
        </div>

        <div class="scroll-x">
          <div class="tx-seg-ctrl tx-seg-sm tx-seg-scroll" data-segkey="budget-scope">
            <button type="button" class="tx-seg-btn ${scopeFilter === 'all' ? 'active' : ''}" data-bscope="all">Tất cả</button>
            ${Object.entries(SCOPE_META).map(([k, m]) => `<button type="button" class="tx-seg-btn ${scopeFilter === k ? 'active' : ''}" data-bscope="${k}"><i class="fa-solid ${m.ico}"></i> ${m.label}</button>`).join('')}
          </div>
        </div>

        <div id="bud-list-wrap">${renderListHTML(budgets)}</div>
      </div>
    `;
  }

  function openBudgetSheet(editItem = null) {
    const isEdit = !!editItem;
    const expCats = FM.state.categories.filter((c) => c.type === 'expense');
    const html = `
      ${isEdit ? `<div class="flex just-e mb-4"><button type="button" class="btn btn-xs btn-danger" id="bud-del"><i class="fa-solid fa-trash"></i> Xóa</button></div>` : ''}
      <div class="field"><label class="field-lbl">Tên ngân sách</label><input type="text" class="input" id="bud-name" value="${editItem?.name || ''}" placeholder="Ăn uống, Du lịch..."></div>
      <div class="grid-2 field">
        <div>
          <label class="field-lbl">Loại</label>
          <select class="input" id="bud-scope">
            ${Object.entries(SCOPE_META).map(([k, m]) => `<option value="${k}" ${editItem?.scope === k ? 'selected' : ''}>${m.label}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="field-lbl">Danh mục</label>
          <select class="input" id="bud-cat">
            <option value="">Tất cả</option>
            ${expCats.map((c) => `<option value="${c.id}" ${Number(editItem?.categoryId) === c.id ? 'selected' : ''}>${c.name}</option>`).join('')}
          </select>
        </div>
      </div>
      <div class="field" style="margin-bottom:0"><label class="field-lbl">Hạn mức (₫)</label><input type="number" class="input" id="bud-amt" value="${editItem?.amount || ''}" placeholder="2000000"></div>
    `;
    FM.sheet.open({
      title: isEdit ? 'Sửa ngân sách' : 'Thêm ngân sách',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: isEdit ? 'Lưu' : 'Tạo' }),
      onMount: (body, footer) => {
        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const name = body.querySelector('#bud-name').value.trim();
            const scope = body.querySelector('#bud-scope').value;
            const catVal = body.querySelector('#bud-cat').value;
            const amount = Number(body.querySelector('#bud-amt').value);
            if (!name || !amount || amount <= 0) {
              FM.sound.error();
              FM.micro.toast('Nhập tên và hạn mức');
              return false;
            }
            const rec = { name, scope, categoryId: catVal ? Number(catVal) : null, amount, month: FM.util.todayISO().slice(0, 7), createdAt: editItem?.createdAt || new Date().toISOString() };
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

  function bindList() {
    FM.swipeRow.bindAll(document.getElementById('bud-list-wrap'), {
      onTap: (id) => { const it = FM.state.budgets.find((b) => b.id === id); if (it) openBudgetSheet(it); },
      onEdit: (id) => { const it = FM.state.budgets.find((b) => b.id === id); if (it) openBudgetSheet(it); },
      onDelete: async (id) => { await FM.db.remove('budgets', id); await FM.store.reloadAll(); FM.micro.toast('Đã xóa ngân sách'); FM.router.refresh(); }
    });
  }

  function syncScopeUI(scopeFilter) {
    const budgets = FM.state.budgets.filter((b) => scopeFilter === 'all' || b.scope === scopeFilter);
    const totalLim = budgets.reduce((a, b) => a + Number(b.amount || 0), 0);
    const totalSpent = budgets.reduce((a, b) => a + FM.store.computeBudgetSpent(b), 0);
    const totalPct = totalLim > 0 ? Math.min(100, Math.round((totalSpent / totalLim) * 100)) : 0;

    const limEl = document.getElementById('bud-hero-lim');
    const bdgEl = document.getElementById('bud-hero-badge');
    const barEl = document.getElementById('bud-hero-bar');
    const spEl = document.getElementById('bud-hero-spent');
    const pctEl = document.getElementById('bud-hero-pct');
    const cls = totalPct >= 100 ? 'danger' : totalPct >= 80 ? 'warn' : '';
    if (limEl) limEl.textContent = FM.util.fmt(totalLim, true);
    if (bdgEl) {
      bdgEl.className = `badge ${totalPct >= 100 ? 'badge-exp' : totalPct >= 80 ? 'badge-warn' : 'badge-inc'} num`;
      bdgEl.textContent = `${totalPct}%`;
    }
    if (barEl) {
      barEl.className = `progress-fill ${cls}`;
      barEl.style.width = `${totalPct}%`;
    }
    if (spEl) spEl.textContent = `Đã chi: ${FM.util.fmt(totalSpent, true)}`;
    if (pctEl) pctEl.textContent = `${totalPct}%`;

    const applyLive = (el) => {
      el.innerHTML = renderListHTML(budgets);
      bindList();
    };
    if (FM.skeleton?.swap) FM.skeleton.swap('bud-list-wrap', FM.skeleton.rows(3, 'budget'), applyLive);
    else applyLive(document.getElementById('bud-list-wrap'));
  }

  function mount() {
    document.querySelectorAll('[data-bscope]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        document.querySelectorAll('[data-bscope]').forEach((x) => x.classList.toggle('active', x === b));
        FM.store?.savePrefs?.({ budgetScope: b.dataset.bscope });
        syncScopeUI(b.dataset.bscope);
      });
    });
    bindList();
  }

  FM.pages.budget = { render, mount, openBudgetSheet };
})(window.FM = window.FM || {});
