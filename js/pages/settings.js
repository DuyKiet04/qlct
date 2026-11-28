/* =========================================================
   12. Settings — Clean iOS Grouped Sections & Bi-Slider Forms
   ========================================================= */
(function (FM) {
  function render() {
    const s = FM.state.settings;
    const initial = (s.username || 'F').charAt(0).toUpperCase();
    const avaHTML = s.avatarData ? `<img src="${s.avatarData}" style="width:100%;height:100%;object-fit:cover;">` : initial;

    return `
      <div class="flex col g-10">
        <!-- Profile Header -->
        <div class="card flex items-c g-10" style="padding:10px 12px;">
          <button id="set-ava-btn" class="hdr-avatar" style="width:40px;height:40px;font-size:15px;">${avaHTML}</button>
          <div class="f1" style="min-width:0">
            <div class="t-md fw-8 ellipsis">${s.username}</div>
            <div class="t-2xs c-3">Chạm ảnh để đổi avatar</div>
          </div>
          <button class="btn btn-soft btn-xs" id="set-name-btn"><i class="fa-solid fa-pen"></i> Tên</button>
          <input type="file" id="set-ava-inp" accept="image/*" class="hidden">
        </div>

        <!-- Group 1: Tài chính -->
        <div>
          <div class="field-lbl" style="padding-left:4px;">Tài chính</div>
          <div class="set-group" style="margin-bottom:0;">
            <button class="set-row" id="set-cats-btn">
              <div class="ico-box ico-box-sm" style="background:var(--violet-bg);color:var(--violet)"><i class="fa-solid fa-tags"></i></div>
              <span class="f1 t-sm fw-6">Danh mục</span>
              <span class="t-2xs c-3">${FM.state.categories.length}</span>
              <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
            </button>
            <button class="set-row" id="set-rec-btn">
              <div class="ico-box ico-box-sm" style="background:var(--warn-bg);color:var(--warn)"><i class="fa-solid fa-rotate"></i></div>
              <span class="f1 t-sm fw-6">Định kỳ</span>
              <span class="t-2xs c-3">${FM.state.recurring.length}</span>
              <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
            </button>
            <button class="set-row" data-go="wallets">
              <div class="ico-box ico-box-sm" style="background:var(--inc-bg);color:var(--inc)"><i class="fa-solid fa-wallet"></i></div>
              <span class="f1 t-sm fw-6">Ví tiền</span>
              <span class="t-2xs c-3">${FM.state.wallets.length}</span>
              <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
            </button>
            <button class="set-row" data-go="savings">
              <div class="ico-box ico-box-sm" style="background:var(--brand-tint);color:var(--brand)"><i class="fa-solid fa-piggy-bank"></i></div>
              <span class="f1 t-sm fw-6">Tiết kiệm</span>
              <span class="t-2xs c-3">${FM.state.goals.length}</span>
              <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
            </button>
            <button class="set-row" data-go="debts">
              <div class="ico-box ico-box-sm" style="background:var(--info-bg);color:var(--info)"><i class="fa-solid fa-handshake"></i></div>
              <span class="f1 t-sm fw-6">Khoản nợ</span>
              <span class="t-2xs c-3">${FM.state.debts.length}</span>
              <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
            </button>
            <button class="set-row" data-go="journal">
              <div class="ico-box ico-box-sm" style="background:var(--exp-bg);color:var(--exp)"><i class="fa-solid fa-book-open"></i></div>
              <span class="f1 t-sm fw-6">Nhật ký</span>
              <span class="t-2xs c-3">${FM.state.journal.length}</span>
              <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
            </button>
          </div>
        </div>

        <!-- Group 2: Hệ thống & Giao diện -->
        <div>
          <div class="field-lbl" style="padding-left:4px;">Chủ đề &amp; Giao diện</div>
          <div class="set-group" style="margin-bottom:0;">
            <div style="padding:10px 12px;border-bottom:1px solid var(--border);">
              <div class="flex items-c just-b mb-8">
                <div>
                  <div class="t-sm fw-7">${(FM.THEMES?.[s.theme] || { name: 'Apple iOS 26' }).name}</div>
                  <div class="t-2xs c-3">Chủ đề các tập đoàn công nghệ lớn</div>
                </div>
                <div class="tx-seg-ctrl tx-seg-sm" data-segkey="set-dark" style="grid-template-columns:repeat(2,minmax(0,1fr));width:116px;">
                  <button type="button" class="tx-seg-btn ${!s.darkMode ? 'active' : ''}" data-setdark="0">Sáng</button>
                  <button type="button" class="tx-seg-btn ${s.darkMode ? 'active' : ''}" data-setdark="1">Tối</button>
                </div>
              </div>
              <div class="theme-grid">
                ${Object.values(FM.THEMES || {}).map((t) => `
                  <button type="button" class="theme-card ${s.theme === t.id ? 'active' : ''}" data-settheme="${t.id}">
                    <span class="theme-orb" style="background:linear-gradient(135deg, ${t.accent}, ${t.darkBg});"></span>
                    <div class="f1" style="min-width:0">
                      <div class="t-xs fw-7 ellipsis">${t.name}</div>
                      <div class="t-2xs c-3 ellipsis">${t.sub}</div>
                    </div>
                  </button>
                `).join('')}
              </div>
            </div>

            <div class="set-row">
              <div class="ico-box ico-box-sm" style="background:var(--info-bg);color:var(--info)"><i class="fa-solid fa-compress"></i></div>
              <span class="f1 t-sm fw-6">Ép ảnh</span>
              <div class="tx-seg-ctrl tx-seg-sm" data-segkey="set-kb" style="grid-template-columns:repeat(3,minmax(0,1fr));width:154px;">
                ${[50, 100, 200].map((kb) => `<button type="button" class="tx-seg-btn ${s.compressKB === kb ? 'active' : ''}" data-setkb="${kb}">&lt;${kb}K</button>`).join('')}
              </div>
            </div>

            <button class="set-row" id="set-dark-btn">
              <div class="ico-box ico-box-sm" style="background:var(--surf-2)"><i class="fa-solid fa-moon"></i></div>
              <span class="f1 t-sm fw-6">Chế độ tối</span>
              <div class="switch ${s.darkMode ? 'on' : ''}"></div>
            </button>

            <button class="set-row" id="set-sound-btn">
              <div class="ico-box ico-box-sm" style="background:var(--inc-bg);color:var(--inc)"><i class="fa-solid fa-volume-high"></i></div>
              <span class="f1 t-sm fw-6">Âm thanh</span>
              <div class="switch ${s.soundEnabled ? 'on' : ''}"></div>
            </button>

            <button class="set-row" id="set-haptic-btn">
              <div class="ico-box ico-box-sm" style="background:var(--violet-bg);color:var(--violet)"><i class="fa-solid fa-mobile-screen-button"></i></div>
              <span class="f1 t-sm fw-6">Rung phản hồi</span>
              <div class="switch ${s.hapticEnabled !== false ? 'on' : ''}"></div>
            </button>

            <button class="set-row" id="set-pin-btn">
              <div class="ico-box ico-box-sm" style="background:var(--exp-bg);color:var(--exp)"><i class="fa-solid fa-lock"></i></div>
              <span class="f1 t-sm fw-6">Khóa PIN</span>
              <span class="badge ${s.pin ? 'badge-inc' : 'badge-exp'}">${s.pin ? 'Bật' : 'Tắt'}</span>
            </button>
          </div>
        </div>

        <!-- Group 3: Dữ liệu -->
        <div>
          <div class="field-lbl" style="padding-left:4px;">Dữ liệu & Sao lưu</div>
          <div class="card">
            <div class="flex just-b items-c mb-4">
              <span class="t-xs fw-7"><i class="fa-solid fa-database c-brand"></i> IndexedDB</span>
              <span class="t-xs fw-7 num" id="set-stor-txt"><span class="sk sk-pill" style="display:inline-block;width:44px;height:12px;vertical-align:middle;"></span></span>
            </div>
            <div class="progress-track"><div class="progress-fill" id="set-stor-bar" style="width:0%"></div></div>
            <div class="t-2xs c-3 mt-4" id="set-stor-detail"><span class="sk sk-line-xs" style="display:block;width:54%;margin-top:4px;"></span></div>

            <div class="grid-3 mt-8">
              <button class="btn btn-soft btn-xs" id="exp-json"><i class="fa-solid fa-file-code"></i> JSON</button>
              <button class="btn btn-soft btn-xs" id="exp-csv"><i class="fa-solid fa-file-csv"></i> CSV</button>
              <button class="btn btn-soft btn-xs" id="exp-xls"><i class="fa-solid fa-file-excel"></i> Excel</button>
            </div>
            <div class="grid-2 mt-6">
              <button class="btn btn-inc btn-xs" id="imp-json-btn"><i class="fa-solid fa-upload"></i> Khôi phục</button>
              <button class="btn btn-soft btn-xs" id="seed-demo-btn"><i class="fa-solid fa-wand-magic-sparkles"></i> Dữ liệu mẫu</button>
            </div>
            <input type="file" id="imp-json-inp" accept=".json" class="hidden">
            <button class="btn btn-danger btn-full btn-xs mt-8" id="wipe-all-btn"><i class="fa-solid fa-trash"></i> Xóa tất cả dữ liệu</button>
          </div>
        </div>

        <!-- Group 4: Phiên bản & Tự động cập nhật -->
        <div>
          <div class="field-lbl" style="padding-left:4px;">Phiên bản & Cập nhật</div>
          <div class="set-group" style="margin-bottom:0;">
            <button type="button" class="set-row" id="set-check-upd-btn">
              <div class="ico-box ico-box-sm" style="background:var(--brand-tint);color:var(--brand)"><i class="fa-solid fa-rotate"></i></div>
              <div class="f1" style="min-width:0">
                <div class="t-sm fw-6">Kiểm tra cập nhật</div>
                <div class="t-2xs c-3">Tự động thông báo khi có bản mới</div>
              </div>
              <span class="badge ${FM.updater?.getState?.().hasWaiting ? 'badge-brand' : 'badge-inc'}" id="set-ver-badge">
                ${FM.updater?.getState?.().hasWaiting ? 'Có bản mới' : `v${FM.APP_VERSION || '2.7.0'}`}
              </span>
            </button>
          </div>
        </div>
      </div>
    `;
  }

  function openCategoryManager() {
    let catTab = 'expense';
    const renderListOnly = () => {
      const list = FM.state.categories.filter((c) => c.type === catTab);
      const curYM = FM.util.todayISO().slice(0, 7);
      return list.map((c) => {
        const cnt = FM.state.transactions.filter((t) => Number(t.categoryId) === c.id).length;
        const monthAmt = FM.state.transactions
          .filter((t) => Number(t.categoryId) === c.id && t.date && t.date.startsWith(curYM))
          .reduce((a, b) => a + b.amount, 0);
        const contentHtml = `
          <div class="ico-box ico-box-sm" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
          <div class="f1" style="min-width:0">
            <div class="flex items-c g-4">
              <span class="t-xs fw-7 ellipsis">${c.name}</span>
              ${c.isWork ? '<span class="badge badge-info">Làm</span>' : ''}
            </div>
            <div class="t-2xs c-3">${cnt} GD · ${FM.util.fmtShort(monthAmt, true)}</div>
          </div>
          <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
        `;
        return FM.swipeRow.render({ id: c.id, type: 'cat', contentHtml, leftLabel: 'Sửa danh mục' });
      }).join('');
    };
    const renderBody = () => `
      <div class="flex items-c just-b g-8 mb-8">
        <div class="tx-seg-ctrl f1" data-segkey="cm-tab" style="grid-template-columns:repeat(2,minmax(0,1fr));">
          <button type="button" class="tx-seg-btn ${catTab === 'expense' ? 'active' : ''}" data-cmtab="expense">Chi tiêu</button>
          <button type="button" class="tx-seg-btn ${catTab === 'income' ? 'active' : ''}" data-cmtab="income">Thu nhập</button>
        </div>
        <button type="button" class="btn btn-primary btn-xs" id="cm-new-btn"><i class="fa-solid fa-plus"></i> Thêm</button>
      </div>
      <div id="cm-list-wrap">${renderListOnly()}</div>
    `;
    FM.sheet.open({
      title: 'Danh mục',
      mode: 'full',
      html: renderBody(),
      onMount: (body) => {
        const bindList = () => {
          FM.swipeRow.bindAll(body.querySelector('#cm-list-wrap'), {
            onTap: (id) => { FM.sound.tap(); FM.sheet.close(); FM.pages.transactions.openCategoryDetail(id); },
            onEdit: (id) => { FM.sheet.close(); FM.pages.transactions.openCategoryDetail(id); },
            onEditCategory: (id) => { FM.sheet.close(); FM.pages.transactions.openCategoryDetail(id); },
            onDelete: async (id) => {
              if (FM.state.categories.length <= 2) { body.querySelector('#cm-list-wrap').innerHTML = renderListOnly(); bindList(); return; }
              await FM.db.remove('categories', id);
              await FM.store.reloadAll();
              FM.micro.toast('Đã xóa');
              body.querySelector('#cm-list-wrap').innerHTML = renderListOnly();
              bindList();
            }
          });
        };
        FM.micro?.bindLiquidSegs?.(body);
        body.querySelectorAll('[data-cmtab]').forEach((b) => {
          b.addEventListener('click', () => {
            FM.sound.tap();
            catTab = b.dataset.cmtab;
            body.querySelectorAll('[data-cmtab]').forEach((x) => x.classList.toggle('active', x === b));
            const wrap = body.querySelector('#cm-list-wrap');
            if (FM.skeleton?.swap && wrap) {
              FM.skeleton.swap(wrap, FM.skeleton.rows(4, 'cat'), (el) => { el.innerHTML = renderListOnly(); bindList(); }, { delay: 160 });
            } else if (wrap) {
              wrap.innerHTML = renderListOnly();
              bindList();
            }
          });
        });
        body.querySelector('#cm-new-btn')?.addEventListener('click', () => {
          FM.sound.tap(); FM.sheet.close(); FM.pages.transactions.openCategoryDetail(null, { defaultType: catTab });
        });
        bindList();
      }
    });
  }

  function openRecurringManager() {
    const renderBody = () => `
      <div class="card mb-8">
        <div class="grid-2 field">
          <input type="text" class="input" id="rc-note" placeholder="Tên khoản">
          <input type="number" class="input" id="rc-amt" placeholder="Số tiền">
        </div>
        <div class="grid-3">
          <select class="input" id="rc-type"><option value="expense">Chi</option><option value="income">Thu</option></select>
          <select class="input" id="rc-cat">${FM.state.categories.map((c) => `<option value="${c.id}">${c.name}</option>`).join('')}</select>
          <select class="input" id="rc-wal">${FM.state.wallets.map((w) => `<option value="${w.id}">${w.name}</option>`).join('')}</select>
        </div>
      </div>
      <div id="rc-list-wrap">
        ${FM.state.recurring.length ? FM.state.recurring.map((r) => {
          const c = FM.util.getCategory(r.categoryId);
          const contentHtml = `
            <div class="ico-box ico-box-sm" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
            <div class="f1" style="min-width:0">
              <div class="t-xs fw-7 ellipsis">${r.note || c.name}</div>
              <div class="t-2xs c-3 num">${r.type === 'income' ? '+' : '-'}${FM.util.fmt(r.amount)}/T · ${FM.util.getWallet(r.walletId).name}</div>
            </div>
          `;
          return FM.swipeRow.render({ id: r.id, type: 'recurring', contentHtml });
        }).join('') : '<div class="empty-box"><div class="t-xs">Trống</div></div>'}
      </div>
    `;
    FM.sheet.open({
      title: 'Định kỳ hàng tháng',
      mode: 'full',
      html: renderBody(),
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Đóng', confirmLabel: 'Thêm' }),
      onMount: (body, footer) => {
        let editingRecId = null;
        const fillForm = (id, isEdit) => {
          const r = FM.state.recurring.find((x) => Number(x.id) === Number(id));
          if (!r) return;
          editingRecId = isEdit ? r.id : null;
          body.querySelector('#rc-note').value = r.note || '';
          body.querySelector('#rc-amt').value = r.amount || '';
          body.querySelector('#rc-type').value = r.type || 'expense';
          body.querySelector('#rc-cat').value = String(r.categoryId);
          body.querySelector('#rc-wal').value = String(r.walletId);
          FM.micro.toast(isEdit ? 'Đang sửa định kỳ · kéo sang phải để lưu' : 'Đã điền lên form để tạo bản sao');
        };
        const bindList = () => {
          FM.swipeRow.bindAll(body.querySelector('#rc-list-wrap'), {
            onTap: (id) => fillForm(id, false),
            onEdit: (id) => fillForm(id, true),
            onDelete: async (id) => {
              await FM.db.remove('recurring', Number(id));
              await FM.store.reloadAll();
              FM.micro.toast('Đã xóa khoản định kỳ');
              body.innerHTML = renderBody();
              bindList();
            }
          });
        };
        bindList();
        FM.micro.bindBiSlider(footer?.querySelector('[data-bislider]'), {
          onConfirm: async () => {
            const note = body.querySelector('#rc-note').value.trim();
            const amount = Number(body.querySelector('#rc-amt').value);
            if (!amount || amount <= 0) { FM.sound.error(); return false; }
            const existing = editingRecId ? FM.state.recurring.find((x) => Number(x.id) === Number(editingRecId)) : null;
            const rec = {
              note, amount, type: body.querySelector('#rc-type').value,
              categoryId: Number(body.querySelector('#rc-cat').value),
              walletId: Number(body.querySelector('#rc-wal').value),
              frequency: 'monthly', isWork: existing ? !!existing.isWork : false,
              lastApplied: existing?.lastApplied || FM.util.todayISO().slice(0, 7),
              createdAt: existing?.createdAt || new Date().toISOString()
            };
            if (editingRecId) { rec.id = Number(editingRecId); await FM.db.put('recurring', rec); }
            else await FM.db.add('recurring', rec);
            await FM.store.reloadAll();
            FM.sound.success(); FM.sheet.close(); FM.router.refresh();
          },
          onCancel: () => FM.sheet.close()
        });
      }
    });
  }

  function mount() {
    document.querySelectorAll('[data-go]').forEach((b) => b.addEventListener('click', () => FM.router.go(b.dataset.go)));
    document.querySelectorAll('[data-setkb]').forEach((b) => {
      b.addEventListener('click', async () => {
        FM.sound.tap();
        await FM.store.setSetting('compressKB', Number(b.dataset.setkb));
        FM.router.refresh();
      });
    });

    document.getElementById('set-ava-btn')?.addEventListener('click', () => document.getElementById('set-ava-inp').click());
    document.getElementById('set-ava-inp')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      const res = await FM.image.compressFile(f, FM.state.settings.compressKB || 100);
      if (FM.state.settings.avatarImageId) await FM.db.remove('images', FM.state.settings.avatarImageId);
      const imgId = await FM.image.saveImage(res, 'avatar');
      await FM.store.setSetting('avatarImageId', imgId);
      await FM.store.reloadAll();
      FM.sound.success();
      FM.micro.toast(`Ảnh ${res.origKB}KB → ${res.compKB}KB`);
      FM.router.refresh();
    });

    document.getElementById('set-name-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      FM.sheet.open({
        title: 'Đổi tên',
        mode: 'compact',
        html: `<div class="field" style="margin:0"><label class="field-lbl">Tên hiển thị</label><input type="text" class="input" id="sn-inp" value="${FM.state.settings.username}"></div>`,
        footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: 'Lưu' }),
        onMount: (body, footer) => {
          FM.micro.bindBiSlider(footer?.querySelector('[data-bislider]'), {
            onConfirm: async () => {
              const val = body.querySelector('#sn-inp').value.trim();
              if (!val) return false;
              await FM.store.setSetting('username', val);
              await FM.store.reloadAll();
              FM.sound.success(); FM.sheet.close(); FM.router.refresh();
            },
            onCancel: () => FM.sheet.close()
          });
        }
      });
    });

    document.getElementById('set-cats-btn')?.addEventListener('click', () => { FM.sound.tap(); openCategoryManager(); });
    document.getElementById('set-rec-btn')?.addEventListener('click', () => { FM.sound.tap(); openRecurringManager(); });

    document.querySelectorAll('[data-settheme]').forEach((b) => {
      b.addEventListener('click', async () => {
        FM.sound.tap();
        await FM.store.setSetting('theme', b.dataset.settheme);
        FM.router.refresh();
      });
    });

    document.querySelectorAll('[data-setdark]').forEach((b) => {
      b.addEventListener('click', async () => {
        FM.sound.tap();
        await FM.store.setSetting('darkMode', b.dataset.setdark === '1');
        FM.router.refresh();
      });
    });

    document.getElementById('set-dark-btn')?.addEventListener('click', async () => {
      FM.sound.tap();
      await FM.store.setSetting('darkMode', !FM.state.settings.darkMode);
      FM.router.refresh();
    });

    document.getElementById('set-sound-btn')?.addEventListener('click', async () => {
      const next = !FM.state.settings.soundEnabled;
      FM.sound.setEnabled(next);
      if (next) FM.sound.success();
      await FM.store.setSetting('soundEnabled', next);
      FM.router.refresh();
    });

    document.getElementById('set-haptic-btn')?.addEventListener('click', async () => {
      const next = FM.state.settings.hapticEnabled === false;
      FM.sound.setHaptic?.(next);
      FM.sound.tap();
      await FM.store.setSetting('hapticEnabled', next);
      FM.router.refresh();
    });

    document.getElementById('set-pin-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      if (FM.state.settings.pin) {
        FM.sheet.open({
          title: 'PIN 4 số',
          mode: 'compact',
          html: `<div class="flex col g-6"><button class="btn btn-primary btn-full" id="pin-chg">Đổi PIN</button><button class="btn btn-danger btn-full" id="pin-off">Tắt PIN</button></div>`,
          onMount: (body) => {
            body.querySelector('#pin-chg').addEventListener('click', () => { FM.sheet.close(); FM.lock.startSetup(); });
            body.querySelector('#pin-off').addEventListener('click', async () => {
              await FM.store.setSetting('pin', null);
              FM.sound.del(); FM.sheet.close(); FM.router.refresh();
            });
          }
        });
      } else FM.lock.startSetup();
    });

    FM.db.estimateUsage().then((info) => {
      const kb = (info.totalBytes / 1024).toFixed(1);
      const imgKb = (info.imageBytes / 1024).toFixed(1);
      const pct = Math.min(100, Math.max(1, (info.totalBytes / info.quotaBytes) * 100));
      const txtEl = document.getElementById('set-stor-txt');
      const barEl = document.getElementById('set-stor-bar');
      const detEl = document.getElementById('set-stor-detail');
      if (txtEl) txtEl.textContent = `${kb} KB`;
      if (barEl) barEl.style.width = `${pct.toFixed(2)}%`;
      if (detEl) detEl.textContent = `${info.counts.transactions || 0} GD · ${info.counts.images || 0} ảnh (${imgKb} KB)`;
    });

    document.getElementById('exp-json')?.addEventListener('click', () => FM.backup.exportJSON());
    document.getElementById('exp-csv')?.addEventListener('click', () => FM.backup.exportCSV());
    document.getElementById('exp-xls')?.addEventListener('click', () => FM.backup.exportExcel());
    document.getElementById('imp-json-btn')?.addEventListener('click', () => document.getElementById('imp-json-inp').click());
    document.getElementById('imp-json-inp')?.addEventListener('change', async (e) => {
      const f = e.target.files?.[0];
      if (!f) return;
      try { await FM.backup.importJSON(f); } catch (err) { FM.sound.error(); FM.micro.toast(err.message); }
      e.target.value = '';
    });

    document.getElementById('seed-demo-btn')?.addEventListener('click', async () => {
      if (!confirm('Nạp dữ liệu mẫu?')) return;
      await FM.db.seedDemoData();
      await FM.store.reloadAll();
      FM.sound.success(); FM.micro.confetti(); FM.router.refresh({ skeleton: true });
    });

    document.getElementById('wipe-all-btn')?.addEventListener('click', async () => {
      if (prompt('Nhập "XOA" để xác nhận:') !== 'XOA') return;
      await FM.db.clearAllData();
      try {
        localStorage.removeItem('fm_theme');
        localStorage.removeItem('fm_dark');
        localStorage.removeItem('fm_settings_v2');
        localStorage.removeItem('fm_prefs_v1');
      } catch (_) {}
      await FM.db.seedBaseOnly();
      await FM.db.setSetting('seeded', true);
      await FM.store.reloadAll();
      FM.sound.del(); FM.micro.toast('Đã xóa sạch'); FM.router.refresh();
    });

    document.getElementById('set-check-upd-btn')?.addEventListener('click', async () => {
      FM.sound.tap();
      const badge = document.getElementById('set-ver-badge');
      const prevTxt = badge?.textContent;
      if (badge) badge.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Kiểm tra';
      const res = await FM.updater?.checkForUpdate?.({ manual: true });
      if (badge) {
        if (res?.status === 'available' || res?.status === 'downloading') {
          badge.className = 'badge badge-brand';
          badge.textContent = 'Có bản mới';
        } else {
          badge.textContent = prevTxt || `v${FM.APP_VERSION || '2.7.0'}`;
        }
      }
    });
  }

  FM.pages.settings = { render, mount };
})(window.FM = window.FM || {});
