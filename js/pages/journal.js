/* =========================================================
   11. Life Journal — Compact Journal + Work + Spending + Gmail Swipe
   ========================================================= */
(function (FM) {
  const MOODS = ['fa-face-smile-beam', 'fa-face-laugh-squint', 'fa-mug-hot', 'fa-briefcase', 'fa-dumbbell', 'fa-cloud-rain', 'fa-bolt'];

  function render() {
    const entries = FM.state.journal;
    return `
      <div class="flex col g-10">
        <div class="card-titanium flex items-c just-b">
          <div>
            <div class="t-2xs c-2">Nhật ký cuộc sống</div>
            <div class="t-lg fw-8 mt-2"><i class="fa-solid fa-book-open c-brand"></i> Nhật ký</div>
          </div>
          <span class="badge badge-info num">${entries.length} ghi chép</span>
        </div>

        <div id="jr-list-wrap">
          ${entries.length === 0 ? `
            <div class="card empty-box"><div class="empty-ico"><i class="fa-solid fa-feather"></i></div><div class="t-xs">Chưa có nhật ký</div></div>
          ` : entries.map((j) => {
            const dayTxs = FM.state.transactions.filter((t) => t.date === j.date && t.type === 'expense');
            const daySpend = dayTxs.reduce((a, b) => a + b.amount, 0);
            const contentHtml = `
              <div class="ico-box" style="background:var(--violet-bg);color:var(--violet)">
                ${FM.util.renderIcon(j.mood || 'fa-face-smile-beam')}
              </div>
              <div class="f1" style="min-width:0">
                <div class="flex just-b items-c">
                  <span class="t-sm fw-7 ellipsis">${j.title}</span>
                  <span class="badge badge-exp num">-${FM.util.fmtShort(daySpend, true)}</span>
                </div>
                <div class="t-2xs c-2 ellipsis mt-2">${j.content || j.workNote || ''}</div>
                <div class="t-2xs c-3 mt-2">${FM.util.fmtDateShort(j.date)} ${j.workNote ? `· <i class="fa-solid fa-briefcase"></i> ${j.workNote}` : ''}</div>
              </div>
            `;
            return FM.swipeRow.render({ id: j.id, type: 'journal', contentHtml });
          }).join('')}
        </div>
      </div>
    `;
  }

  function openJournalSheet(editItem = null) {
    const isEdit = !!editItem;
    let mood = editItem?.mood || 'fa-face-smile-beam';
    let imgData = editItem?.imageId ? FM.state.imagesMap[editItem.imageId] : null;
    let compressedObj = null;

    const html = `
      ${isEdit ? `<div class="flex just-e mb-4"><button type="button" class="btn btn-xs btn-danger" id="jr-del"><i class="fa-solid fa-trash"></i> Xóa</button></div>` : ''}
      <div class="field">
        <label class="field-lbl">Tâm trạng</label>
        <div class="scroll-x g-6">
          ${MOODS.map((m) => `<button type="button" class="pill ${mood === m ? 'active' : ''}" data-mood="${m}"><i class="fa-solid ${m}"></i></button>`).join('')}
        </div>
      </div>
      <div class="grid-2 field">
        <div><label class="field-lbl">Ngày</label><input type="date" class="input" id="jr-date" value="${editItem?.date || FM.util.todayISO()}"></div>
        <div><label class="field-lbl">Tiêu đề</label><input type="text" class="input" id="jr-title" value="${editItem?.title || ''}"></div>
      </div>
      <div class="field"><label class="field-lbl">Công việc</label><input type="text" class="input" id="jr-work" value="${editItem?.workNote || ''}"></div>
      <div class="field"><label class="field-lbl">Nội dung</label><textarea class="input" id="jr-content" rows="2">${editItem?.content || ''}</textarea></div>
      <div class="field" style="margin-bottom:0">
        <div class="flex items-c just-b mb-4">
          <label class="field-lbl" style="margin:0">Ảnh</label>
          <button type="button" class="btn btn-xs btn-soft" id="jr-img-btn"><i class="fa-solid fa-image"></i> Chọn</button>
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
          b.addEventListener('click', () => { FM.sound.tap(); mood = b.dataset.mood; body.querySelectorAll('[data-mood]').forEach((x) => x.classList.toggle('active', x === b)); });
        });
        body.querySelector('#jr-img-btn').addEventListener('click', () => body.querySelector('#jr-img-inp').click());
        body.querySelector('#jr-img-inp').addEventListener('change', async (e) => {
          const f = e.target.files?.[0];
          if (!f) return;
          compressedObj = await FM.image.compressFile(f, FM.state.settings.compressKB || 100);
          imgData = compressedObj.dataUrl;
          body.querySelector('#jr-img-box').innerHTML = `<img src="${imgData}" class="thumb-preview">`;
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
            if (compressedObj) imageId = await FM.image.saveImage(compressedObj, 'journal');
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

  function mount() {
    FM.swipeRow.bindAll(document.getElementById('jr-list-wrap'), {
      onTap: (id) => { const j = FM.state.journal.find((x) => x.id === id); if (j) openJournalSheet(j); },
      onEdit: (id) => { const j = FM.state.journal.find((x) => x.id === id); if (j) openJournalSheet(j); },
      onDelete: async (id) => { await FM.db.remove('journal', id); await FM.store.reloadAll(); FM.micro.toast('Đã xóa nhật ký'); FM.router.refresh(); }
    });
  }

  FM.pages.journal = { render, mount, openJournalSheet };
})(window.FM = window.FM || {});
