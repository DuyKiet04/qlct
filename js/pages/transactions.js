/* =========================================================
   02. Transactions Ledger & Category Detail / Edit Sheet
   ========================================================= */
(function (FM) {
  const filter = {
    view: 'timeline', // 'timeline' | 'list' | 'category'
    search: '',
    type: 'all',
    month: '',
    walletId: 'all',
    tag: 'all',
    minAmount: '',
    maxAmount: ''
  };
  let prefsHydrated = false;
  let bulkMode = false;
  const selectedIds = new Set();

  function hydrateFilter() {
    if (prefsHydrated) return;
    const p = FM.state.prefs;
    if (!p) return;
    prefsHydrated = true;
    filter.view = p.txView || 'timeline';
    filter.type = p.txType || 'all';
    filter.month = p.txMonth || '';
    filter.walletId = p.txWalletId || 'all';
    filter.tag = p.txTag || 'all';
  }

  function persistFilter() {
    FM.store?.savePrefs?.({
      txView: filter.view,
      txType: filter.type,
      txMonth: filter.month,
      txWalletId: filter.walletId,
      txTag: filter.tag
    });
  }

  const CAT_PALETTES = [
    { bg: '#FFE4E6', fg: '#E11D48', name: 'Đỏ' },
    { bg: '#FEF3C7', fg: '#D97706', name: 'Vàng' },
    { bg: '#D1FAE5', fg: '#059669', name: 'Xanh lá' },
    { bg: '#DBEAFE', fg: '#2563EB', name: 'Xanh dương' },
    { bg: '#EDE9FE', fg: '#7C3AED', name: 'Tím' },
    { bg: '#CCFBF1', fg: '#0D9488', name: 'Ngọc' }
  ];

  const CAT_ICONS = [
    'fa-utensils', 'fa-mug-hot', 'fa-motorcycle', 'fa-bag-shopping', 'fa-bolt', 'fa-heart-pulse',
    'fa-film', 'fa-plane', 'fa-sack-dollar', 'fa-gift', 'fa-chart-line', 'fa-house',
    'fa-dumbbell', 'fa-book', 'fa-gamepad', 'fa-car', 'fa-cart-shopping', 'fa-box-open'
  ];

  function renderRow(t) {
    const cat = FM.util.getCategory(t.categoryId);
    const wal = FM.util.getWallet(t.walletId);
    const isInc = t.type === 'income';
    const isTr = t.type === 'transfer';
    const iconHtml = isTr ? '<i class="fa-solid fa-right-left"></i>' : FM.util.renderIcon(cat.emoji, cat.iconColor);
    const bg = isTr ? 'var(--violet-bg)' : (cat.color || 'var(--surf-2)');
    const title = t.note || (isTr ? `→ ${FM.util.getWallet(t.toWalletId).name}` : cat.name);
    const sign = isInc ? '+' : isTr ? '' : '-';
    const amtCls = isInc ? 'c-inc' : isTr ? 'c-1' : 'c-exp';

    const contentHtml = `
      ${bulkMode ? `<span class="tx-chk ${selectedIds.has(t.id) ? 'on' : ''}" data-txchk="${t.id}">${selectedIds.has(t.id) ? '<i class="fa-solid fa-check"></i>' : ''}</span>` : ''}
      <div class="ico-box" style="background:${bg}">${iconHtml}</div>
      <div class="f1" style="min-width:0">
        <div class="flex items-c g-4">
          <span class="t-sm fw-7 ellipsis">${title}</span>
          ${t.isWork ? '<span class="badge badge-info"><i class="fa-solid fa-briefcase"></i></span>' : ''}
          ${t.imageId ? `<button type="button" class="badge badge-brand" data-txphoto="${t.id}" title="Xem toàn ảnh"><i class="fa-solid fa-image"></i></button>` : ''}
        </div>
        <div class="t-2xs c-3 ellipsis mt-2">
          ${cat.name} · ${wal.name}${t.location ? ` · <i class="fa-solid fa-location-dot"></i> ${t.location}` : ''}
        </div>
      </div>
      <div class="text-r" style="flex-shrink:0">
        <div class="t-sm fw-8 num ${amtCls}">${sign}${FM.util.fmt(t.amount, true)}</div>
        <div class="t-2xs c-3">${t.time || FM.util.fmtDateShort(t.date).slice(0, 5)}</div>
      </div>
    `;

    return FM.swipeRow.render({
      id: t.id,
      type: 'tx',
      contentHtml,
      leftLabel: isTr ? 'Sửa chuyển ví' : `Sửa "${cat.name}"`
    });
  }

  function getFiltered() {
    let list = FM.store.filteredTransactionsByWallet(FM.state.transactions);
    if (filter.type === 'work') list = list.filter((t) => FM.util.isWorkTx ? FM.util.isWorkTx(t) : !!t.isWork);
    else if (filter.type !== 'all') list = list.filter((t) => t.type === filter.type);

    if (filter.month) list = list.filter((t) => t.date && t.date.startsWith(filter.month));
    if (filter.walletId !== 'all') list = list.filter((t) => Number(t.walletId) === Number(filter.walletId));
    if (filter.tag === 'photo') list = list.filter((t) => !!t.imageId);
    else if (filter.tag === 'recurring') list = list.filter((t) => !!t.recurringId);
    else if (filter.tag === 'location') list = list.filter((t) => !!t.location);
    if (filter.minAmount) list = list.filter((t) => t.amount >= Number(filter.minAmount));
    if (filter.maxAmount) list = list.filter((t) => t.amount <= Number(filter.maxAmount));
    if (filter.search.trim()) {
      const q = filter.search.trim().toLowerCase();
      list = list.filter((t) => {
        const cat = FM.util.getCategory(t.categoryId).name.toLowerCase();
        return (t.note || '').toLowerCase().includes(q) || (t.location || '').toLowerCase().includes(q) || cat.includes(q);
      });
    }
    return list;
  }

  function formatDayTitle(iso) {
    const today = FM.util.todayISO();
    const yest = new Date(Date.now() - 86400000);
    const yestISO = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;
    if (iso === today) return 'Hôm nay';
    if (iso === yestISO) return 'Hôm qua';
    return FM.util.fmtDateShort(iso);
  }

  function computeCashflowSummary(list) {
    const totalIn = list.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
    const totalOut = list.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const net = totalIn - totalOut;
    const sumAbs = totalIn + totalOut;
    const incPct = sumAbs > 0 ? Math.round((totalIn / sumAbs) * 100) : 50;
    const expPct = sumAbs > 0 ? 100 - incPct : 50;
    return { totalIn, totalOut, net, incPct, expPct };
  }

  function renderFeedHTML(list) {
    if (list.length === 0) {
      return `
        <div class="card empty-box">
          <div class="empty-ico"><i class="fa-solid fa-receipt"></i></div>
          <div class="t-sm fw-7">Chưa có giao dịch phù hợp</div>
          <div class="t-2xs c-3 mt-4">Nhấn dấu + trên thanh điều hướng để thêm mới</div>
        </div>
      `;
    }

    if (filter.view === 'category') {
      const catSummary = {};
      list.forEach((t) => {
        if (t.type === 'transfer') return;
        if (!catSummary[t.categoryId]) catSummary[t.categoryId] = { count: 0, total: 0, type: t.type };
        catSummary[t.categoryId].count++;
        catSummary[t.categoryId].total += t.amount;
      });
      const totalOut = list.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
      const sortedCatGroups = Object.entries(catSummary).sort((a, b) => b[1].total - a[1].total);
      return `
        <div class="flex col g-6">
          ${sortedCatGroups.map(([cid, info]) => {
            const c = FM.util.getCategory(cid);
            const share = info.type === 'expense' && totalOut > 0 ? Math.round((info.total / totalOut) * 100) : 0;
            return `
              <button type="button" class="tx-cat-group-card" data-opencat="${c.id}">
                <div class="ico-box" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
                <div class="f1" style="text-align:left;min-width:0">
                  <div class="flex items-c g-6">
                    <span class="t-sm fw-7 ellipsis">${c.name}</span>
                    ${c.isWork ? '<span class="badge badge-info">Đi làm</span>' : ''}
                  </div>
                  <div class="t-2xs c-3 mt-2">${info.count} giao dịch ${share ? `· ${share}% tổng chi` : ''}</div>
                </div>
                <div class="text-r">
                  <div class="t-sm fw-8 num ${info.type === 'income' ? 'c-inc' : 'c-exp'}">${info.type === 'income' ? '+' : '-'}${FM.util.fmt(info.total, true)}</div>
                  <div class="t-2xs c-3">Chi tiết ›</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      `;
    }

    if (filter.view === 'timeline') {
      const grouped = {};
      list.forEach((t) => {
        const d = t.date || FM.util.todayISO();
        if (!grouped[d]) grouped[d] = [];
        grouped[d].push(t);
      });
      const dates = Object.keys(grouped).sort((a, b) => b.localeCompare(a));
      return `
        <div class="timeline-rail flex col g-8">
          ${dates.map((d) => {
            const items = grouped[d];
            const dOut = items.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
            const dIn = items.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
            return `
              <div>
                <div class="tx-day-bar">
                  <span class="tx-day-pill"><i class="fa-regular fa-calendar"></i> ${formatDayTitle(d)}</span>
                  <span class="num">
                    ${dIn ? `<span class="c-inc">+${FM.util.fmtShort(dIn, true)}</span> ` : ''}
                    ${dOut ? `<span class="c-exp">-${FM.util.fmtShort(dOut, true)}</span>` : ''}
                  </span>
                </div>
                <div>${items.map(renderRow).join('')}</div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    }

    return `<div>${list.map(renderRow).join('')}</div>`;
  }

  function render() {
    hydrateFilter();
    const list = getFiltered();
    const { totalIn, totalOut, net, incPct, expPct } = computeCashflowSummary(list);
    const activeFilters = [filter.month, filter.walletId !== 'all', filter.tag !== 'all', filter.minAmount, filter.maxAmount].filter(Boolean).length;
    const curYM = FM.util.todayISO().slice(0, 7);

    return `
      <div class="flex col g-8">
        <!-- Redesigned Ledger Top Card -->
        <div class="tx-ledger-card flex col g-8">
          <div class="flex items-c g-6">
            <div class="search-bar f1" style="background:var(--surf-2);border-color:transparent;">
              <i class="fa-solid fa-magnifying-glass"></i>
              <input type="search" id="tx-search-inp" placeholder="Tìm..." value="${filter.search}">
              <button type="button" id="tx-search-clr" class="t-xs c-3 ${filter.search ? '' : 'hidden'}"><i class="fa-solid fa-circle-xmark"></i></button>
            </div>
            <button class="pill ${filter.month === curYM ? 'active' : ''}" id="tx-curmonth-chip">
              <i class="fa-regular fa-calendar"></i> T.${Number(curYM.slice(5))}
            </button>
            <button class="pill ${bulkMode ? 'active' : ''}" id="tx-bulk-btn" title="Chọn nhiều">
              <i class="fa-solid fa-list-check"></i>${bulkMode && selectedIds.size ? ` ${selectedIds.size}` : ''}
            </button>
            <button class="pill ${activeFilters ? 'active' : ''}" id="tx-filter-btn">
              <i class="fa-solid fa-sliders"></i>${activeFilters ? ` ${activeFilters}` : ''}
            </button>
          </div>

          <!-- 3-Mode Liquid Glass Segmented Control -->
          <div class="tx-seg-ctrl" data-segkey="tx-view">
            <button type="button" class="tx-seg-btn ${filter.view === 'timeline' ? 'active' : ''}" data-txview="timeline">
              <i class="fa-solid fa-timeline"></i> Timeline
            </button>
            <button type="button" class="tx-seg-btn ${filter.view === 'list' ? 'active' : ''}" data-txview="list">
              <i class="fa-solid fa-list-ul"></i> Danh sách
            </button>
            <button type="button" class="tx-seg-btn ${filter.view === 'category' ? 'active' : ''}" data-txview="category">
              <i class="fa-solid fa-tags"></i> Danh mục
            </button>
          </div>

          <!-- Cashflow Ratio Strip -->
          <div class="grid-3 items-c">
            <div>
              <div class="t-2xs c-3"><span style="color:var(--inc)">●</span> Thu</div>
              <div class="t-sm fw-8 num c-inc" id="tx-stat-in">+${FM.util.fmtShort(totalIn, true)}</div>
            </div>
            <div class="text-c">
              <div class="t-2xs c-3"><span style="color:var(--exp)">●</span> Chi</div>
              <div class="t-sm fw-8 num c-exp" id="tx-stat-out">-${FM.util.fmtShort(totalOut, true)}</div>
            </div>
            <div class="text-r">
              <div class="t-2xs c-3" id="tx-stat-net-lbl">Ròng (${list.length} GD)</div>
              <div class="t-sm fw-8 num ${net >= 0 ? 'c-inc' : 'c-exp'}" id="tx-stat-net">${net >= 0 ? '+' : ''}${FM.util.fmtShort(net, true)}</div>
            </div>
          </div>
          <div class="tx-ratio-bar">
            <div id="tx-ratio-in" style="width:${incPct}%;background:var(--inc);border-radius:4px;"></div>
            <div id="tx-ratio-exp" style="width:${expPct}%;background:var(--exp);border-radius:4px;"></div>
          </div>
        </div>

        <!-- Quick Type Liquid Glass Control -->
        <div class="tx-seg-ctrl tx-seg-sm" data-segkey="tx-type" style="grid-template-columns:repeat(5,minmax(0,1fr));">
          ${[
            ['all', 'Tất cả'],
            ['expense', 'Chi'],
            ['income', 'Thu'],
            ['work', 'Làm'],
            ['transfer', 'Chuyển']
          ].map(([k, lbl]) => `<button type="button" class="tx-seg-btn ${filter.type === k ? 'active' : ''}" data-ftype="${k}">${lbl}</button>`).join('')}
        </div>

        <!-- Feed Container -->
        <div id="tx-list-container">${renderFeedHTML(list)}</div>

        ${bulkMode ? `
          <div class="tx-bulk-bar" id="tx-bulk-bar">
            <span class="t-xs fw-8 num">${selectedIds.size} đã chọn</span>
            <div class="flex items-c g-4">
              <button type="button" class="btn btn-soft btn-xs" id="bulk-cat-btn" ${selectedIds.size ? '' : 'disabled'}><i class="fa-solid fa-tags"></i> DM</button>
              <button type="button" class="btn btn-soft btn-xs" id="bulk-work-btn" ${selectedIds.size ? '' : 'disabled'}><i class="fa-solid fa-briefcase"></i> Làm</button>
              <button type="button" class="btn btn-danger btn-xs" id="bulk-del-btn" ${selectedIds.size ? '' : 'disabled'}><i class="fa-solid fa-trash"></i> Xóa</button>
            </div>
          </div>
        ` : ''}
      </div>
    `;
  }

  function toggleBulkSelection(id) {
    const numId = Number(id);
    if (selectedIds.has(numId)) selectedIds.delete(numId);
    else selectedIds.add(numId);
    FM.router.refresh();
  }

  function bindFeed() {
    document.querySelectorAll('#tx-list-container [data-opencat]').forEach((card) => {
      card.addEventListener('click', () => {
        FM.sound.tap();
        openCategoryDetail(Number(card.dataset.opencat));
      });
    });

    FM.swipeRow.bindAll(document.getElementById('tx-list-container'), {
      onTap: (id) => {
        FM.sound.tap();
        if (bulkMode) toggleBulkSelection(id);
        else openDetail(id);
      },
      onEdit: (id) => FM.pages.addTransaction.open({ editId: id }),
      onEditCategory: (id) => openCategoryForTx(id),
      onDelete: async (id) => {
        const snapshot = FM.state.transactions.find((t) => Number(t.id) === Number(id));
        await FM.store.deleteTransaction(id);
        FM.router.refresh();
        FM.micro.toast('Đã xóa giao dịch', snapshot ? {
          duration: 4200,
          actionLabel: 'Hoàn tác',
          onAction: async () => {
            const { id: _old, createdAt: _c, ...rest } = snapshot;
            await FM.store.saveTransaction(rest);
            FM.sound.coin();
            FM.micro.toast('Đã khôi phục giao dịch');
            FM.router.refresh();
          }
        } : 2200);
      }
    });

    FM.micro?.bindLongPressContext?.(document.getElementById('tx-list-container'), '.sw-wrap', (wrap) => {
      const id = Number(wrap.dataset.swid);
      const t = FM.state.transactions.find((x) => Number(x.id) === id);
      if (!t) return null;
      const cat = FM.util.getCategory(t.categoryId);
      const items = [
        {
          label: 'Nhân bản cho hôm nay',
          icon: 'fa-clone',
          onClick: async () => {
            const { id: _old, createdAt: _c, recurringId: _r, ...rest } = t;
            await FM.store.saveTransaction({ ...rest, date: FM.util.todayISO(), time: FM.util.nowTime() });
            FM.sound.coin();
            FM.micro.toast(`⚡ Đã nhân bản: ${t.note || cat.name}`);
            FM.router.refresh();
          }
        },
        {
          label: 'Chỉnh sửa giao dịch',
          icon: 'fa-pen',
          onClick: () => FM.pages.addTransaction.open({ editId: t.id })
        }
      ];
      if (t.lat && t.lng) {
        items.push({
          label: 'Xem vị trí trên Bản đồ',
          icon: 'fa-map-location-dot',
          onClick: () => FM.router.go('map')
        });
      }
      items.push({
        label: 'Xóa giao dịch',
        icon: 'fa-trash',
        danger: true,
        onClick: async () => {
          const snap = { ...t };
          await FM.store.deleteTransaction(t.id);
          FM.sound.del();
          FM.router.refresh();
          FM.micro.toast('Đã xóa giao dịch', {
            duration: 4200,
            actionLabel: 'Hoàn tác',
            onAction: async () => {
              const { id: _old, createdAt: _c, ...rest } = snap;
              await FM.store.saveTransaction(rest);
              FM.sound.coin();
              FM.router.refresh();
            }
          });
        }
      });
      return {
        title: t.note || cat.name,
        subtitle: `${t.type === 'income' ? '+' : '-'}${FM.util.fmt(t.amount)} · ${FM.util.fmtDateShort(t.date)}`,
        items
      };
    });
  }

  function refreshFeed(withSkeleton = false) {
    const list = getFiltered();
    const { totalIn, totalOut, net, incPct, expPct } = computeCashflowSummary(list);
    const elIn = document.getElementById('tx-stat-in');
    const elOut = document.getElementById('tx-stat-out');
    const elNetLbl = document.getElementById('tx-stat-net-lbl');
    const elNet = document.getElementById('tx-stat-net');
    const elRIn = document.getElementById('tx-ratio-in');
    const elRExp = document.getElementById('tx-ratio-exp');

    if (elIn) elIn.textContent = `+${FM.util.fmtShort(totalIn, true)}`;
    if (elOut) elOut.textContent = `-${FM.util.fmtShort(totalOut, true)}`;
    if (elNetLbl) elNetLbl.textContent = `Ròng (${list.length} GD)`;
    if (elNet) {
      elNet.className = `t-sm fw-8 num ${net >= 0 ? 'c-inc' : 'c-exp'}`;
      elNet.textContent = `${net >= 0 ? '+' : ''}${FM.util.fmtShort(net, true)}`;
    }
    if (elRIn) elRIn.style.width = `${incPct}%`;
    if (elRExp) elRExp.style.width = `${expPct}%`;

    const applyLive = (el) => {
      el.innerHTML = renderFeedHTML(list);
      bindFeed();
    };
    if (withSkeleton && FM.skeleton?.swap) {
      FM.skeleton.swap('tx-list-container', FM.skeleton.rows(4, 'tx'), applyLive);
    } else {
      const wrap = document.getElementById('tx-list-container');
      if (wrap) applyLive(wrap);
    }
  }

  function mount() {
    const searchInp = document.getElementById('tx-search-inp');
    const clrBtn = document.getElementById('tx-search-clr');
    searchInp?.addEventListener('input', (e) => {
      filter.search = e.target.value;
      clrBtn?.classList.toggle('hidden', !filter.search);
      refreshFeed(false);
    });

    clrBtn?.addEventListener('click', () => {
      FM.sound.tap();
      filter.search = '';
      if (searchInp) searchInp.value = '';
      clrBtn.classList.add('hidden');
      refreshFeed(false);
    });

    document.querySelectorAll('[data-txview]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        filter.view = btn.dataset.txview;
        document.querySelectorAll('[data-txview]').forEach((x) => x.classList.toggle('active', x === btn));
        persistFilter();
        refreshFeed(true);
      });
    });

    document.getElementById('tx-curmonth-chip')?.addEventListener('click', (e) => {
      FM.sound.tap();
      const curYM = FM.util.todayISO().slice(0, 7);
      filter.month = filter.month === curYM ? '' : curYM;
      e.currentTarget.classList.toggle('active', filter.month === curYM);
      persistFilter();
      refreshFeed(true);
    });

    document.querySelectorAll('[data-ftype]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        filter.type = btn.dataset.ftype;
        document.querySelectorAll('[data-ftype]').forEach((x) => x.classList.toggle('active', x === btn));
        persistFilter();
        refreshFeed(true);
      });
    });

    document.getElementById('tx-bulk-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      bulkMode = !bulkMode;
      if (!bulkMode) selectedIds.clear();
      FM.router.refresh();
    });

    document.getElementById('bulk-work-btn')?.addEventListener('click', async () => {
      if (!selectedIds.size) return;
      const txs = FM.state.transactions.filter((t) => selectedIds.has(t.id));
      const nextWork = txs.some((t) => !t.isWork);
      for (const t of txs) {
        await FM.db.put('transactions', { ...t, isWork: nextWork });
      }
      await FM.store.reloadAll();
      FM.sound.success();
      FM.micro.toast(`${nextWork ? 'Đã gắn' : 'Đã gỡ'} nhãn Đi làm (${txs.length} GD)`);
      selectedIds.clear();
      bulkMode = false;
      FM.router.refresh();
    });

    document.getElementById('bulk-cat-btn')?.addEventListener('click', () => {
      if (!selectedIds.size) return;
      FM.sound.tap();
      FM.sheet.open({
        title: `Đổi danh mục (${selectedIds.size} GD)`,
        mode: 'compact',
        html: `<div class="grid-3 g-6">${FM.state.categories.map((c) => `
          <button type="button" class="card flex col items-c g-4 card-tap" style="padding:9px 5px;" data-bcat="${c.id}">
            <div class="ico-box ico-box-sm" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
            <span class="t-2xs fw-7 ellipsis w-full text-c">${c.name}</span>
          </button>
        `).join('')}</div>`,
        onMount: (bBody) => {
          bBody.querySelectorAll('[data-bcat]').forEach((cb) => {
            cb.addEventListener('click', async () => {
              const cid = Number(cb.dataset.bcat);
              const txs = FM.state.transactions.filter((t) => selectedIds.has(t.id));
              for (const t of txs) {
                if (t.type !== 'transfer') await FM.db.put('transactions', { ...t, categoryId: cid });
              }
              await FM.store.reloadAll();
              FM.sound.success();
              FM.sheet.close();
              selectedIds.clear();
              bulkMode = false;
              FM.micro.toast(`Đã chuyển ${txs.length} GD → ${FM.util.getCategory(cid).name}`);
              FM.router.refresh();
            });
          });
        }
      });
    });

    document.getElementById('bulk-del-btn')?.addEventListener('click', async () => {
      if (!selectedIds.size) return;
      if (!confirm(`Xóa ${selectedIds.size} giao dịch đã chọn?`)) return;
      for (const id of Array.from(selectedIds)) {
        await FM.store.deleteTransaction(id);
      }
      FM.sound.del();
      FM.micro.toast(`Đã xóa ${selectedIds.size} giao dịch`);
      selectedIds.clear();
      bulkMode = false;
      FM.router.refresh();
    });

    document.getElementById('tx-filter-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      openFilterSheet();
    });

    bindFeed();
  }

  function openFilterSheet() {
    const html = `
      <div class="flex items-c just-b mb-4">
        <label class="field-lbl" style="margin:0">Tháng</label>
        <button type="button" class="btn btn-xs btn-soft" id="flt-reset"><i class="fa-solid fa-rotate-left"></i> Đặt lại</button>
      </div>
      <div class="field"><input type="month" class="input" id="flt-month" value="${filter.month}"></div>
      <div class="field">
        <label class="field-lbl">Ví tiền</label>
        <select class="input" id="flt-wallet">
          <option value="all">Tất cả ví</option>
          ${FM.state.wallets.map((w) => `<option value="${w.id}" ${String(filter.walletId) === String(w.id) ? 'selected' : ''}>${w.name}</option>`).join('')}
        </select>
      </div>
      <div class="field">
        <label class="field-lbl">Nhãn đặc biệt</label>
        <select class="input" id="flt-tag">
          <option value="all" ${filter.tag === 'all' ? 'selected' : ''}>Tất cả</option>
          <option value="photo" ${filter.tag === 'photo' ? 'selected' : ''}>Có ảnh hóa đơn</option>
          <option value="location" ${filter.tag === 'location' ? 'selected' : ''}>Có gắn vị trí</option>
          <option value="recurring" ${filter.tag === 'recurring' ? 'selected' : ''}>Tạo tự động định kỳ</option>
        </select>
      </div>
      <div class="grid-2 field" style="margin-bottom:0">
        <div><label class="field-lbl">Từ (₫)</label><input type="number" class="input" id="flt-min" value="${filter.minAmount}"></div>
        <div><label class="field-lbl">Đến (₫)</label><input type="number" class="input" id="flt-max" value="${filter.maxAmount}"></div>
      </div>
    `;
    FM.sheet.open({
      title: 'Bộ lọc',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: 'Lọc' }),
      onMount: (body, footer) => {
        body.querySelector('#flt-reset').addEventListener('click', () => {
          filter.type = 'all'; filter.month = ''; filter.walletId = 'all'; filter.tag = 'all'; filter.minAmount = ''; filter.maxAmount = '';
          persistFilter();
          FM.sound.tap(); FM.sheet.close(); FM.router.refresh();
        });
        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: () => {
            filter.month = body.querySelector('#flt-month').value;
            filter.walletId = body.querySelector('#flt-wallet').value;
            filter.tag = body.querySelector('#flt-tag').value;
            filter.minAmount = body.querySelector('#flt-min').value;
            filter.maxAmount = body.querySelector('#flt-max').value;
            persistFilter();
            FM.sound.tap(); FM.sheet.close(); FM.router.refresh();
          }
        });
      }
    });
  }

  function openPhotoForTx(id) {
    const t = FM.state.transactions.find((x) => x.id === Number(id));
    if (!t || !t.imageId) return;
    const src = FM.state.imagesMap[t.imageId];
    if (src) FM.micro.openPhotoShowcase({ src, tx: t });
  }

  /* ── Clean Apple-Receipt Transaction Detail Sheet ── */
  function openDetail(id) {
    const t = FM.state.transactions.find((x) => x.id === Number(id));
    if (!t) return;
    const cat = FM.util.getCategory(t.categoryId);
    const wal = FM.util.getWallet(t.walletId);
    const imgSrc = t.imageId ? FM.state.imagesMap[t.imageId] : null;
    const isInc = t.type === 'income';
    const isTr = t.type === 'transfer';

    const html = `
      <div class="cat-hero-box mb-10">
        <div class="cat-hero-ico" style="background:${isTr ? 'var(--violet-bg)' : cat.color}">
          ${isTr ? '<i class="fa-solid fa-right-left" style="color:var(--violet)"></i>' : FM.util.renderIcon(cat.emoji, cat.iconColor)}
        </div>
        <div class="f1" style="min-width:0">
          <div class="t-xs c-3">${isInc ? 'Thu nhập' : isTr ? 'Chuyển ví' : 'Chi tiêu'} · ${FM.util.fmtDateShort(t.date)}</div>
          <div class="t-xl fw-8 num ${isInc ? 'c-inc' : isTr ? '' : 'c-exp'}">${isInc ? '+' : isTr ? '' : '-'}${FM.util.fmt(t.amount)}</div>
          ${t.note ? `<div class="t-xs c-2 ellipsis">${t.note}</div>` : ''}
        </div>
      </div>

      <div class="detail-table mb-10">
        ${!isTr ? `
          <button type="button" class="detail-row w-full" id="txd-cat-btn">
            <span class="c-3">Danh mục</span>
            <span class="fw-7 flex items-c g-6">${FM.util.renderIcon(cat.emoji, cat.iconColor)} ${cat.name} <i class="fa-solid fa-chevron-right t-2xs c-3"></i></span>
          </button>
        ` : ''}
        <div class="detail-row"><span class="c-3">Ví nguồn</span><span class="fw-7">${wal.name}</span></div>
        ${isTr && t.toWalletId ? `<div class="detail-row"><span class="c-3">Ví nhận</span><span class="fw-7">${FM.util.getWallet(t.toWalletId).name}</span></div>` : ''}
        <div class="detail-row"><span class="c-3">Thời gian</span><span class="fw-7">${FM.util.fmtDateShort(t.date)} · ${t.time || '—'}</span></div>
        ${t.location ? `<div class="detail-row"><span class="c-3">Địa điểm</span><span class="fw-7"><i class="fa-solid fa-location-dot c-exp"></i> ${t.location}</span></div>` : ''}
        ${t.isWork ? `<div class="detail-row"><span class="c-3">Nhãn</span><span class="badge badge-info">🏢 Đi làm</span></div>` : ''}
      </div>

      ${imgSrc ? `
        <button type="button" class="txd-photo-wrap" id="txd-photo-btn">
          <img src="${imgSrc}" alt="Hóa đơn" class="thumb-preview">
          <span class="txd-photo-badge"><i class="fa-solid fa-expand"></i> Xem toàn ảnh &amp; Vị trí</span>
        </button>
      ` : ''}
    `;

    const footerHtml = `
      <div class="flex g-8">
        <button class="btn btn-danger f1" id="txd-del"><i class="fa-solid fa-trash"></i> Xóa</button>
        <button class="btn btn-primary f1" id="txd-edit"><i class="fa-solid fa-pen"></i> Sửa</button>
      </div>
    `;

    FM.sheet.open({
      title: 'Chi tiết',
      mode: 'compact',
      html,
      footerHtml,
      onMount: (body, footer) => {
        body.querySelector('#txd-photo-btn')?.addEventListener('click', () => {
          FM.sound.tap();
          FM.micro.openPhotoShowcase({ src: imgSrc, tx: t });
        });
        body.querySelector('#txd-cat-btn')?.addEventListener('click', () => {
          FM.sound.tap();
          FM.sheet.close();
          openCategoryDetail(cat.id, { txId: t.id });
        });
        footer.querySelector('#txd-del').addEventListener('click', async () => {
          FM.sound.del();
          await FM.store.deleteTransaction(t.id);
          FM.sheet.close();
          FM.micro.toast('Đã xóa');
          FM.router.refresh();
        });
        footer.querySelector('#txd-edit').addEventListener('click', () => {
          FM.sound.tap();
          FM.sheet.close();
          FM.pages.addTransaction.open({ editId: t.id });
        });
      }
    });
  }

  /* ── Redesigned Compact Category Detail & Editor Sheet ── */
  function openCategoryForTx(txId) {
    const t = FM.state.transactions.find((x) => x.id === Number(txId));
    if (!t) return;
    if (t.type === 'transfer') {
      FM.pages.addTransaction.open({ editId: t.id });
      return;
    }
    openCategoryDetail(t.categoryId, { txId: t.id });
  }

  function openCategoryDetail(catId, opts = {}) {
    const isCreate = catId === null;
    const tx = opts.txId ? FM.state.transactions.find((x) => x.id === Number(opts.txId)) : null;
    const original = isCreate
      ? { name: '', type: opts.defaultType || 'expense', emoji: 'fa-utensils', color: '#FFE4E6', iconColor: '#E11D48', isWork: false }
      : FM.util.getCategory(catId);

    const draft = { ...original };
    let activeTab = 'edit'; // 'edit' | 'swap' (when opened from tx)

    const curYM = FM.util.todayISO().slice(0, 7);
    const catTxs = isCreate ? [] : FM.state.transactions.filter((t) => Number(t.categoryId) === Number(catId) && t.type !== 'transfer');
    const monthSum = catTxs.filter((t) => t.date && t.date.startsWith(curYM)).reduce((a, b) => a + b.amount, 0);

    const renderBody = () => {
      const sameTypeCats = tx ? FM.state.categories.filter((c) => c.type === tx.type) : [];
      return `
        <!-- Compact Category Hero -->
        <div class="cat-hero-box mb-10">
          <div class="cat-hero-ico" style="background:${draft.color}">
            ${FM.util.renderIcon(draft.emoji, draft.iconColor)}
          </div>
          <div class="f1" style="min-width:0">
            <div class="flex items-c g-6">
              <span class="t-md fw-8 ellipsis">${draft.name || 'Danh mục mới'}</span>
              <span class="badge ${draft.type === 'income' ? 'badge-inc' : 'badge-exp'}">${draft.type === 'income' ? 'Thu' : 'Chi'}</span>
              ${draft.isWork ? '<span class="badge badge-info">Làm</span>' : ''}
            </div>
            <div class="t-2xs c-3 mt-2 num">
              ${isCreate ? 'Tên, màu & icon' : `${catTxs.length} GD · ${FM.util.fmtShort(monthSum, true)}`}
            </div>
          </div>
          ${!isCreate && FM.state.categories.length > 2 ? `<button type="button" class="hdr-icon-btn" id="cd-del" style="color:var(--exp);background:var(--exp-bg);" title="Xóa"><i class="fa-solid fa-trash"></i></button>` : ''}
        </div>

        ${tx ? `
          <div class="tx-seg-ctrl mb-10" data-segkey="cat-detail-tab" style="grid-template-columns:repeat(2,minmax(0,1fr));">
            <button type="button" class="tx-seg-btn ${activeTab === 'edit' ? 'active' : ''}" data-cdtab="edit">
              <i class="fa-solid fa-pen-to-square"></i> Sửa DM
            </button>
            <button type="button" class="tx-seg-btn ${activeTab === 'swap' ? 'active' : ''}" data-cdtab="swap">
              <i class="fa-solid fa-shuffle"></i> Đổi DM
            </button>
          </div>
        ` : ''}

        ${activeTab === 'swap' && tx ? `
          <div class="t-2xs c-3 mb-6">${tx.note || original.name} · ${FM.util.fmt(tx.amount)}</div>
          <div class="grid-3 g-6">
            ${sameTypeCats.map((c) => `
              <button type="button" class="card flex col items-c g-4 card-tap" style="${c.id === tx.categoryId ? 'border-color:var(--brand);background:var(--brand-tint)' : ''};padding:9px 5px;" data-swapcat="${c.id}">
                <div class="ico-box ico-box-sm" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
                <span class="t-2xs fw-7 ellipsis w-full text-c">${c.name}</span>
              </button>
            `).join('')}
          </div>
        ` : `
          <div class="card mb-10">
            <div class="grid-2 field">
              <div>
                <label class="field-lbl">Tên</label>
                <input type="text" class="input" id="cd-name" value="${draft.name}" placeholder="Ăn sáng...">
              </div>
              <div>
                <label class="field-lbl">Loại</label>
                <select class="input" id="cd-type">
                  <option value="expense" ${draft.type === 'expense' ? 'selected' : ''}>Chi tiêu</option>
                  <option value="income" ${draft.type === 'income' ? 'selected' : ''}>Thu nhập</option>
                </select>
              </div>
            </div>

            <div class="flex items-c just-b mb-8" style="padding:6px 2px;border-top:1px solid var(--border);border-bottom:1px solid var(--border);">
              <div class="t-xs fw-7"><i class="fa-solid fa-briefcase c-info"></i> Đi làm</div>
              <button type="button" class="switch ${draft.isWork ? 'on' : ''}" id="cd-work-sw"></button>
            </div>

            <div class="field">
              <label class="field-lbl">Màu</label>
              <div class="flex items-c g-8">
                ${CAT_PALETTES.map((p, idx) => `
                  <button type="button" class="cat-color-dot ${draft.color === p.bg ? 'active' : ''}" data-cpal="${idx}" style="background:${p.bg};color:${p.fg};">
                    ${draft.color === p.bg ? '<i class="fa-solid fa-check"></i>' : ''}
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="field" style="margin-bottom:0;">
              <label class="field-lbl">Icon</label>
              <div class="cat-ico-grid">
                ${CAT_ICONS.map((ic) => `
                  <button type="button" class="cat-ico-cell ${draft.emoji === ic ? 'active' : ''}" data-cico="${ic}">
                    <i class="fa-solid ${ic}"></i>
                  </button>
                `).join('')}
              </div>
            </div>
          </div>

          ${!isCreate && catTxs.length ? `
            <div class="detail-table">
              <div class="detail-row" style="background:var(--surf-2);font-size:10px;font-weight:700;color:var(--text-3);">
                <span>Gần đây</span>
                <span>${catTxs.length} GD</span>
              </div>
              ${catTxs.slice(0, 3).map((item) => `
                <div class="detail-row">
                  <span class="ellipsis">${item.note || draft.name} <span class="c-3">· ${FM.util.fmtDateShort(item.date).slice(0, 5)}</span></span>
                  <span class="fw-7 num ${item.type === 'income' ? 'c-inc' : 'c-exp'}">${item.type === 'income' ? '+' : '-'}${FM.util.fmtShort(item.amount)}</span>
                </div>
              `).join('')}
            </div>
          ` : ''}
        `}
      `;
    };

    FM.sheet.open({
      title: isCreate ? 'Thêm danh mục' : 'Danh mục',
      mode: 'compact',
      html: renderBody(),
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: isCreate ? 'Tạo' : 'Lưu' }),
      onMount: (body, footer) => {
        const syncFooter = () => {
          if (footer) footer.style.display = (tx && activeTab === 'swap') ? 'none' : '';
        };
        const bind = () => {
          syncFooter();
          FM.micro?.bindLiquidSegs?.(body);
          body.querySelectorAll('[data-cdtab]').forEach((b) => {
            b.addEventListener('click', () => {
              FM.sound.tap();
              activeTab = b.dataset.cdtab;
              body.innerHTML = renderBody();
              bind();
            });
          });

          body.querySelectorAll('[data-swapcat]').forEach((b) => {
            b.addEventListener('click', async () => {
              const newCatId = Number(b.dataset.swapcat);
              await FM.store.saveTransaction({ categoryId: newCatId }, tx.id);
              FM.sound.success();
              FM.sheet.close();
              FM.micro.toast(`Đổi → ${FM.util.getCategory(newCatId).name}`);
              FM.router.refresh();
            });
          });

          body.querySelector('#cd-name')?.addEventListener('input', (e) => { draft.name = e.target.value; });
          body.querySelector('#cd-type')?.addEventListener('change', (e) => { draft.type = e.target.value; });
          body.querySelector('#cd-work-sw')?.addEventListener('click', () => {
            FM.sound.tap();
            draft.isWork = !draft.isWork;
            body.innerHTML = renderBody();
            bind();
          });

          body.querySelectorAll('[data-cpal]').forEach((b) => {
            b.addEventListener('click', () => {
              FM.sound.tap();
              const p = CAT_PALETTES[Number(b.dataset.cpal)];
              draft.color = p.bg;
              draft.iconColor = p.fg;
              body.innerHTML = renderBody();
              bind();
            });
          });

          body.querySelectorAll('[data-cico]').forEach((b) => {
            b.addEventListener('click', () => {
              FM.sound.tap();
              draft.emoji = b.dataset.cico;
              body.innerHTML = renderBody();
              bind();
            });
          });

          body.querySelector('#cd-del')?.addEventListener('click', async () => {
            const others = FM.state.categories.filter((c) => c.id !== Number(catId) && c.type === original.type);
            const fallback = others[0] || FM.state.categories.find((c) => c.id !== Number(catId));
            if (catTxs.length > 0 && fallback) {
              if (!confirm(`Chuyển ${catTxs.length} GD sang "${fallback.name}" và xóa danh mục "${original.name}"?`)) return;
              await FM.store.deleteCategorySafe(Number(catId), fallback.id);
            } else {
              if (!confirm(`Xóa danh mục "${original.name}"?`)) return;
              await FM.store.deleteCategorySafe(Number(catId), null);
            }
            FM.sound.del();
            FM.sheet.close();
            FM.micro.toast('Đã xóa danh mục');
            FM.router.refresh();
          });
        };

        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const name = (draft.name || '').trim();
            if (!name) {
              FM.sound.error();
              FM.micro.toast('Nhập tên danh mục');
              return false;
            }
            const rec = {
              name,
              type: draft.type,
              emoji: draft.emoji,
              color: draft.color,
              iconColor: draft.iconColor,
              isWork: !!draft.isWork
            };
            if (isCreate) {
              await FM.db.add('categories', rec);
            } else {
              rec.id = Number(catId);
              await FM.db.put('categories', rec);
            }
            await FM.store.reloadAll();
            FM.sound.success();
            FM.sheet.close();
            FM.micro.toast(isCreate ? 'Đã thêm danh mục' : `Đã lưu "${name}"`);
            FM.router.refresh();
          }
        });
        bind();
      }
    });
  }

  function openAddSheet() {
    const opts = {};
    if (filter.type === 'income' || filter.type === 'transfer' || filter.type === 'expense') {
      opts.type = filter.type;
    } else if (filter.type === 'work') {
      opts.isWork = true;
    }
    FM.pages.addTransaction.open(opts);
  }

  FM.pages.transactions = { render, mount, renderRow, openDetail, openPhotoForTx, openCategoryDetail, openCategoryForTx, openAddSheet };
})(window.FM = window.FM || {});
