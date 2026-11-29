/* =========================================================
   11. Life Journal — Compact Micro Journal & Liquid Glass Filters
   ========================================================= */
(function (FM) {
  const MOODS = [
    { id: 'fa-face-smile-beam',   label: 'Vui',      bg: '#FEF3C7', fg: '#D97706' },
    { id: 'fa-face-laugh-squint', label: 'Tuyệt',    bg: '#D1FAE5', fg: '#059669' },
    { id: 'fa-mug-hot',           label: 'Chill',    bg: '#FFEDD5', fg: '#EA580C' },
    { id: 'fa-briefcase',         label: 'Làm',      bg: '#DBEAFE', fg: '#2563EB' },
    { id: 'fa-dumbbell',          label: 'Tập',      bg: '#EDE9FE', fg: '#7C3AED' },
    { id: 'fa-cloud-rain',        label: 'Buồn',     bg: '#E2E8F0', fg: '#475569' },
    { id: 'fa-bolt',              label: 'Năng lượng', bg: '#FFE4E6', fg: '#E11D48' }
  ];

  let searchQ = '';

  function getMoodMeta(id) {
    return MOODS.find((m) => m.id === id) || MOODS[0];
  }

  function computeStreak(entries) {
    const dates = [...new Set(entries.map((e) => e.date).filter(Boolean))].sort((a, b) => b.localeCompare(a));
    if (!dates.length) return 0;
    const today = FM.util.todayISO();
    const yd = new Date();
    yd.setDate(yd.getDate() - 1);
    const yesterday = `${yd.getFullYear()}-${String(yd.getMonth() + 1).padStart(2, '0')}-${String(yd.getDate()).padStart(2, '0')}`;
    if (dates[0] !== today && dates[0] !== yesterday) return 0;

    let streak = 1;
    const cur = new Date(dates[0] + 'T00:00:00');
    for (let i = 1; i < dates.length; i++) {
      cur.setDate(cur.getDate() - 1);
      const expIso = `${cur.getFullYear()}-${String(cur.getMonth() + 1).padStart(2, '0')}-${String(cur.getDate()).padStart(2, '0')}`;
      if (dates[i] === expIso) streak++;
      else break;
    }
    return streak;
  }

  function formatDayShort(iso) {
    if (!iso) return '';
    const today = FM.util.todayISO();
    if (iso === today) return 'Hôm nay';
    const d = new Date();
    d.setDate(d.getDate() - 1);
    const yest = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (iso === yest) return 'Hôm qua';
    return FM.util.fmtDateShort(iso).slice(0, 5);
  }

  function getFiltered(entries) {
    const tab = FM.state.prefs?.journalTab || 'all';
    const moodF = FM.state.prefs?.journalMood || 'all';
    const curYM = FM.util.todayISO().slice(0, 7);
    const q = searchQ.trim().toLowerCase();

    return entries.filter((j) => {
      if (tab === 'work' && !j.workNote) return false;
      if (tab === 'photo' && (!j.imageId || !FM.state.imagesMap[j.imageId])) return false;
      if (tab === 'month' && (!j.date || !j.date.startsWith(curYM))) return false;
      if (moodF !== 'all' && j.mood !== moodF) return false;
      if (q) {
        const hay = `${j.title || ''} ${j.content || ''} ${j.workNote || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderFeedHTML(allEntries, list) {
    if (list.length === 0) {
      return `
        <div class="card empty-box" style="padding:16px 10px;">
          <div class="empty-ico" style="font-size:18px;"><i class="fa-solid fa-feather c-brand"></i></div>
          <div class="t-xs fw-6">${allEntries.length ? 'Không có kết quả' : 'Chưa có nhật ký'}</div>
        </div>
      `;
    }
    return list.map((j) => {
      const moodMeta = getMoodMeta(j.mood);
      const coverSrc = j.imageId ? FM.state.imagesMap[j.imageId] : null;
      const dayTxs = FM.state.transactions.filter((t) => t.date === j.date && t.type !== 'transfer');
      const dayExp = dayTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
      const dayInc = dayTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);
      const subLine = j.content || j.workNote || '';

      const contentHtml = `
        ${coverSrc ? `
          <div class="jr-thumb-wrap">
            <img src="${coverSrc}" alt="" class="jr-thumb-img">
            <span class="jr-thumb-mood" style="color:${moodMeta.fg};"><i class="fa-solid ${moodMeta.id}"></i></span>
          </div>
        ` : `
          <div class="ico-box ico-box-sm" style="background:${moodMeta.bg};color:${moodMeta.fg};width:34px;height:34px;border-radius:10px;">
            <i class="fa-solid ${moodMeta.id}"></i>
          </div>
        `}
        <div class="f1" style="min-width:0">
          <div class="flex items-c g-4">
            <span class="t-xs fw-7 ellipsis">${j.title || 'Nhật ký'}</span>
            ${j.workNote ? `<i class="fa-solid fa-briefcase c-info" style="font-size:9px;flex-shrink:0;" title="${j.workNote}"></i>` : ''}
          </div>
          ${subLine ? `<div class="t-2xs c-2 ellipsis mt-2">${subLine}</div>` : ''}
        </div>
        <div class="text-r" style="flex-shrink:0">
          ${dayExp ? `<div class="t-xs fw-7 num c-exp">-${FM.util.fmtShort(dayExp, true)}</div>`
                   : dayInc ? `<div class="t-xs fw-7 num c-inc">+${FM.util.fmtShort(dayInc, true)}</div>`
                   : ''}
          <div class="t-2xs c-3 num">${formatDayShort(j.date)}</div>
        </div>
      `;
      return FM.swipeRow.render({ id: j.id, type: 'journal', contentHtml });
    }).join('');
  }

  function render() {
    const allEntries = FM.state.journal;
    const tab = FM.state.prefs?.journalTab || 'all';
    const moodF = FM.state.prefs?.journalMood || 'all';
    const streak = computeStreak(allEntries);
    const photoCount = allEntries.filter((j) => j.imageId && FM.state.imagesMap[j.imageId]).length;
    const list = getFiltered(allEntries);

    return `
      <div class="flex col g-8">
        <!-- Compact Single-Row Hero -->
        <div class="card-titanium flex items-c just-b" style="padding:11px 13px;">
          <div class="flex items-c g-6">
            <i class="fa-solid fa-book-open c-brand t-sm"></i>
            <span class="t-sm fw-8">Nhật ký</span>
          </div>
          <div class="flex items-c g-4">
            <span class="badge badge-info num">${allEntries.length} bài</span>
            ${photoCount ? `<span class="badge badge-inc num">${photoCount} ảnh</span>` : ''}
            ${streak > 0 ? `<span class="badge badge-brand num"><i class="fa-solid fa-fire"></i> ${streak}N</span>` : ''}
            <button type="button" class="btn btn-soft btn-xs" id="jr-trip-btn" style="padding:3px 7px;font-size:9.5px;"><i class="fa-solid fa-images"></i> Album</button>
          </div>
        </div>

        <!-- Compact Search -->
        <div class="search-bar" style="padding:4.5px 10px;background:var(--surf);">
          <i class="fa-solid fa-magnifying-glass"></i>
          <input type="search" id="jr-search-inp" placeholder="Tìm nhật ký..." value="${searchQ}" style="font-size:11px;">
          <button type="button" id="jr-search-clr" class="t-2xs c-3 ${searchQ ? '' : 'hidden'}"><i class="fa-solid fa-circle-xmark"></i></button>
        </div>

        <!-- Liquid Glass Tab Filter -->
        <div class="tx-seg-ctrl tx-seg-sm" data-segkey="journal-tab" style="grid-template-columns:repeat(4,minmax(0,1fr));">
          ${[
            ['all', 'Tất cả'],
            ['work', 'Làm'],
            ['photo', 'Ảnh'],
            ['month', 'Tháng']
          ].map(([k, lbl]) => `<button type="button" class="tx-seg-btn ${tab === k ? 'active' : ''}" data-jtab="${k}">${lbl}</button>`).join('')}
        </div>

        <!-- Icon-Compact Liquid Glass Mood Filter -->
        <div class="tx-seg-ctrl tx-seg-sm" data-segkey="journal-mood" style="grid-template-columns:repeat(8,minmax(0,1fr));">
          <button type="button" class="tx-seg-btn ${moodF === 'all' ? 'active' : ''}" data-jmood="all" title="Tất cả">All</button>
          ${MOODS.map((m) => `
            <button type="button" class="tx-seg-btn ${moodF === m.id ? 'active' : ''}" data-jmood="${m.id}" title="${m.label}">
              <i class="fa-solid ${m.id}" style="${moodF === m.id ? '' : `color:${m.fg}`}"></i>
            </button>
          `).join('')}
        </div>

        <!-- Compact Swipe Feed -->
        <div id="jr-list-wrap">${renderFeedHTML(allEntries, list)}</div>
      </div>
    `;
  }

  function openJournalReader(entry) {
    if (!entry) return;
    const moodMeta = getMoodMeta(entry.mood);
    const coverSrc = entry.imageId ? FM.state.imagesMap[entry.imageId] : null;
    const dayTxs = FM.state.transactions.filter((t) => t.date === entry.date && t.type !== 'transfer');
    const dayExp = dayTxs.filter((t) => t.type === 'expense').reduce((a, b) => a + b.amount, 0);
    const dayInc = dayTxs.filter((t) => t.type === 'income').reduce((a, b) => a + b.amount, 0);

    const html = `
      <div class="flex col g-8">
        ${coverSrc ? `<img src="${coverSrc}" alt="${entry.title || 'Nhật ký'}" class="jr-reader-photo">` : ''}

        <div class="flex items-c just-b">
          <span class="badge" style="background:${moodMeta.bg};color:${moodMeta.fg};">
            <i class="fa-solid ${moodMeta.id}"></i> ${moodMeta.label}
          </span>
          <span class="t-2xs fw-7 c-3">${FM.util.fmtShowcaseDate(entry.date, '')}</span>
        </div>

        <div class="t-md fw-8">${entry.title || 'Nhật ký'}</div>

        ${entry.workNote ? `
          <div class="jr-work-callout">
            <i class="fa-solid fa-briefcase c-info" style="margin-top:2px;"></i>
            <span class="c-1 fw-6">${entry.workNote}</span>
          </div>
        ` : ''}

        <div class="card" style="padding:9px 11px;">
          <div class="jr-story-text">${entry.content || '<span class="c-3">Trống</span>'}</div>
        </div>

        <div class="card" style="padding:9px 11px;">
          <div class="flex items-c just-b mb-4">
            <span class="t-xs fw-7"><i class="fa-solid fa-receipt c-brand"></i> Trong ngày (${dayTxs.length})</span>
            <span class="t-xs fw-7 num">
              ${dayInc ? `<span class="c-inc">+${FM.util.fmtShort(dayInc, true)}</span> ` : ''}
              ${dayExp ? `<span class="c-exp">-${FM.util.fmtShort(dayExp, true)}</span>` : (!dayInc ? '<span class="c-3">0</span>' : '')}
            </span>
          </div>
          ${dayTxs.length ? `
            <div class="detail-table">
              ${dayTxs.slice(0, 4).map((t) => {
                const cat = FM.util.getCategory(t.categoryId);
                return `
                  <div class="detail-row" style="padding:6px 9px;font-size:10.5px;">
                    <span class="flex items-c g-5 ellipsis">${FM.util.renderIcon(cat.emoji, cat.iconColor)} <span class="ellipsis">${t.note || cat.name}</span></span>
                    <span class="fw-7 num ${t.type === 'income' ? 'c-inc' : 'c-exp'}">${t.type === 'income' ? '+' : '-'}${FM.util.fmtShort(t.amount, true)}</span>
                  </div>
                `;
              }).join('')}
            </div>
          ` : ''}
        </div>
      </div>
    `;

    const footerHtml = `
      <div class="flex g-8">
        <button type="button" class="btn btn-danger btn-sm f1" id="jrd-del"><i class="fa-solid fa-trash"></i> Xóa</button>
        <button type="button" class="btn btn-primary btn-sm f1" id="jrd-edit"><i class="fa-solid fa-pen"></i> Sửa</button>
      </div>
    `;

    FM.sheet.open({
      title: 'Chi tiết',
      mode: 'compact',
      html,
      footerHtml,
      onMount: (_body, footer) => {
        footer.querySelector('#jrd-edit').addEventListener('click', () => {
          FM.sound.tap();
          FM.sheet.close();
          openJournalSheet(entry);
        });
        footer.querySelector('#jrd-del').addEventListener('click', async () => {
          if (entry.imageId) await FM.db.remove('images', entry.imageId);
          await FM.db.remove('journal', entry.id);
          await FM.store.reloadAll();
          FM.sound.del();
          FM.sheet.close();
          FM.micro.toast('Đã xóa');
          FM.router.refresh();
        });
      }
    });
  }

  function openJournalSheet(editItem = null) {
    const isEdit = !!editItem;
    let mood = editItem?.mood || MOODS[0].id;
    let imgData = editItem?.imageId ? FM.state.imagesMap[editItem.imageId] : null;
    let removeOldImg = false;
    let compressedObj = null;

    const html = `
      ${isEdit ? `<div class="flex just-e mb-4"><button type="button" class="btn btn-xs btn-danger" id="jr-del"><i class="fa-solid fa-trash"></i> Xóa</button></div>` : ''}
      <div class="field">
        <label class="field-lbl">Tâm trạng</label>
        <div class="tx-seg-ctrl tx-seg-sm" data-segkey="jr-mood" style="grid-template-columns:repeat(7,minmax(0,1fr));">
          ${MOODS.map((m) => `<button type="button" class="tx-seg-btn ${mood === m.id ? 'active' : ''}" data-mood="${m.id}" title="${m.label}"><i class="fa-solid ${m.id}"></i></button>`).join('')}
        </div>
      </div>
      <div class="grid-2 field" style="grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);">
        <div><label class="field-lbl">Ngày</label><input type="date" class="input" id="jr-date" value="${editItem?.date || FM.util.todayISO()}"></div>
        <div><label class="field-lbl">Tiêu đề</label><input type="text" class="input" id="jr-title" value="${editItem?.title || ''}" placeholder="Tiêu đề"></div>
      </div>
      <div class="field"><label class="field-lbl">Công việc</label><input type="text" class="input" id="jr-work" value="${editItem?.workNote || ''}" placeholder="Ghi chú việc..."></div>
      <div class="field"><label class="field-lbl">Nội dung</label><textarea class="input" id="jr-content" rows="3" placeholder="Viết nhanh...">${editItem?.content || ''}</textarea></div>
      <div class="field" style="margin-bottom:0">
        <div class="flex items-c just-b mb-4">
          <label class="field-lbl" style="margin:0">Ảnh</label>
          <div class="flex g-4">
            <button type="button" class="btn btn-xs btn-danger ${imgData ? '' : 'hidden'}" id="jr-img-rm"><i class="fa-solid fa-xmark"></i> Gỡ</button>
            <button type="button" class="btn btn-xs btn-soft" id="jr-img-btn"><i class="fa-solid fa-image"></i> Chọn</button>
          </div>
        </div>
        <input type="file" id="jr-img-inp" accept="image/*" class="hidden">
        <div id="jr-img-box">${imgData ? `<img src="${imgData}" class="thumb-preview">` : ''}</div>
      </div>
    `;

    FM.sheet.open({
      title: isEdit ? 'Sửa nhật ký' : 'Viết nhật ký',
      mode: 'compact',
      html,
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: 'Lưu' }),
      onMount: (body, footer) => {
        body.querySelectorAll('[data-mood]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            mood = b.dataset.mood;
            body.querySelectorAll('[data-mood]').forEach((x) => x.classList.toggle('active', x === b));
          });
        });

        const rmBtn = body.querySelector('#jr-img-rm');
        const imgBox = body.querySelector('#jr-img-box');
        rmBtn?.addEventListener('click', () => {
          FM.sound.tap();
          compressedObj = null;
          imgData = null;
          removeOldImg = true;
          imgBox.innerHTML = '';
          rmBtn.classList.add('hidden');
        });

        body.querySelector('#jr-img-btn').addEventListener('click', () => body.querySelector('#jr-img-inp').click());
        body.querySelector('#jr-img-inp').addEventListener('change', async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          compressedObj = await FM.image.compressFile(f, FM.state.settings.compressKB || 100);
          imgData = compressedObj.dataUrl;
          removeOldImg = false;
          imgBox.innerHTML = `<img src="${imgData}" class="thumb-preview">`;
          rmBtn?.classList.remove('hidden');
          FM.sound.success();
        });

        FM.micro.bindBiSlider(footer.querySelector('[data-bislider]'), {
          onCancel: () => { FM.sound.tap(); FM.sheet.close(); },
          onConfirm: async () => {
            const title = body.querySelector('#jr-title').value.trim() || 'Nhật ký';
            const date = body.querySelector('#jr-date').value || FM.util.todayISO();
            const workNote = body.querySelector('#jr-work').value.trim();
            const content = body.querySelector('#jr-content').value.trim();
            let imageId = editItem?.imageId || null;
            if (removeOldImg && imageId) {
              await FM.db.remove('images', imageId);
              imageId = null;
            }
            if (compressedObj) {
              if (editItem?.imageId) await FM.db.remove('images', editItem.imageId);
              imageId = await FM.image.saveImage(compressedObj, 'journal');
            }
            const rec = { date, title, workNote, content, mood, imageId, createdAt: editItem?.createdAt || new Date().toISOString() };
            if (isEdit) { rec.id = editItem.id; await FM.db.put('journal', rec); }
            else await FM.db.add('journal', rec);
            await FM.store.reloadAll();
            FM.sound.success(); FM.sheet.close(); FM.router.refresh();
          }
        });

        body.querySelector('#jr-del')?.addEventListener('click', async () => {
          if (editItem.imageId) await FM.db.remove('images', editItem.imageId);
          await FM.db.remove('journal', editItem.id);
          await FM.store.reloadAll();
          FM.sound.del(); FM.sheet.close(); FM.router.refresh();
        });
      }
    });
  }

  function bindFeed() {
    FM.swipeRow.bindAll(document.getElementById('jr-list-wrap'), {
      onTap: (id) => {
        const j = FM.state.journal.find((x) => Number(x.id) === Number(id) || String(x.id) === String(id));
        if (j) { FM.sound.tap(); openJournalReader(j); }
      },
      onEdit: (id) => {
        const j = FM.state.journal.find((x) => Number(x.id) === Number(id) || String(x.id) === String(id));
        if (j) openJournalSheet(j);
      },
      onDelete: async (id) => {
        const j = FM.state.journal.find((x) => Number(x.id) === Number(id) || String(x.id) === String(id));
        if (j?.imageId) await FM.db.remove('images', j.imageId);
        await FM.db.remove('journal', Number(id) || id);
        await FM.store.reloadAll();
        FM.micro.toast('Đã xóa');
        FM.router.refresh();
      }
    });
  }

  function updateFeed(withSkeleton = false) {
    const allEntries = FM.state.journal;
    const renderLive = (el) => {
      el.innerHTML = renderFeedHTML(allEntries, getFiltered(allEntries));
      bindFeed();
    };
    if (withSkeleton && FM.skeleton?.swap) {
      FM.skeleton.swap('jr-list-wrap', FM.skeleton.rows(3, 'journal'), renderLive);
    } else {
      const wrap = document.getElementById('jr-list-wrap');
      if (wrap) renderLive(wrap);
    }
  }

  function openTripSummarySheet() {
    const trips = FM.store.getTripSummaries ? FM.store.getTripSummaries() : [];
    const html = trips.length ? `
      <div class="flex col g-8">
        ${trips.slice(0, 12).map((tr, idx) => `
          <div class="card" style="padding:9px 11px;">
            <div class="flex items-c just-b g-6 mb-4">
              <div class="f1" style="min-width:0">
                <div class="t-xs fw-8 ellipsis">${tr.title}</div>
                <div class="t-2xs c-3">${FM.util.fmtDateShort(tr.date)} · ${tr.txs.length} GD${tr.locationList.length ? ` · ${tr.locationList[0]}` : ''}</div>
              </div>
              <div class="text-r" style="flex-shrink:0">
                <div class="t-xs fw-8 num c-exp">-${FM.util.fmtShort(tr.totalExp, true)}</div>
                <button type="button" class="btn btn-soft btn-xs mt-2" data-exptrip="${idx}" style="padding:2px 7px;font-size:9px;"><i class="fa-solid fa-share-nodes"></i> Xuất</button>
              </div>
            </div>
            ${tr.photos.length ? `
              <div class="trip-photo-strip">
                ${tr.photos.slice(0, 6).map((p, pIdx) => `<img src="${p.src}" alt="${p.caption}" data-tripphoto="${idx}:${pIdx}">`).join('')}
              </div>
            ` : ''}
          </div>
        `).join('')}
      </div>
    ` : `
      <div class="card empty-box">
        <div class="empty-ico"><i class="fa-solid fa-images"></i></div>
        <div class="t-xs fw-7">Chưa có Album / Ngày công tác</div>
        <div class="t-2xs c-3 mt-4">Ghi chi tiêu kèm ảnh hoặc viết nhật ký cùng ngày để tự gom Album.</div>
      </div>
    `;
    FM.sheet.open({
      title: 'Album Chuyến đi & Nhật ký',
      mode: 'medium',
      html,
      onMount: (body) => {
        body.querySelectorAll('[data-exptrip]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            const tr = trips[Number(b.dataset.exptrip)];
            if (tr) FM.backup?.exportTripSummary?.(tr);
          });
        });
        body.querySelectorAll('[data-tripphoto]').forEach((img) => {
          img.addEventListener('click', () => {
            const [ti, pi] = img.dataset.tripphoto.split(':').map(Number);
            const ph = trips[ti]?.photos?.[pi];
            if (ph) {
              FM.sound.tap();
              FM.micro.openPhotoShowcase({ src: ph.src, tx: ph.tx || null });
            }
          });
        });
      }
    });
  }

  function mount() {
    document.getElementById('jr-trip-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      openTripSummarySheet();
    });
    const searchInp = document.getElementById('jr-search-inp');
    const clrBtn = document.getElementById('jr-search-clr');
    searchInp?.addEventListener('input', (e) => {
      searchQ = e.target.value;
      clrBtn?.classList.toggle('hidden', !searchQ);
      updateFeed(false);
    });

    clrBtn?.addEventListener('click', () => {
      FM.sound.tap();
      searchQ = '';
      if (searchInp) searchInp.value = '';
      clrBtn.classList.add('hidden');
      updateFeed(false);
    });

    document.querySelectorAll('[data-jtab]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        document.querySelectorAll('[data-jtab]').forEach((x) => x.classList.toggle('active', x === b));
        FM.store?.savePrefs?.({ journalTab: b.dataset.jtab });
        updateFeed(true);
      });
    });

    document.querySelectorAll('[data-jmood]').forEach((b) => {
      b.addEventListener('click', () => {
        FM.sound.tap();
        const cur = b.dataset.jmood;
        document.querySelectorAll('[data-jmood]').forEach((x) => {
          const isAct = x === b;
          x.classList.toggle('active', isAct);
          const ico = x.querySelector('i');
          if (ico) {
            const meta = MOODS.find((m) => m.id === x.dataset.jmood);
            ico.style.color = isAct ? '' : (meta?.fg || '');
          }
        });
        FM.store?.savePrefs?.({ journalMood: cur });
        updateFeed(true);
      });
    });

    bindFeed();
  }

  FM.pages.journal = { render, mount, openJournalSheet, openJournalReader, openTripSummarySheet };
})(window.FM = window.FM || {});
