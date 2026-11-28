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
          <div class="field-lbl" style="padding-left:4px;">Giao diện iOS 26 &amp; Bảo mật</div>
          <div class="set-group" style="margin-bottom:0;">
            <div class="set-row">
              <div class="ico-box ico-box-sm" style="background:var(--brand-tint);color:var(--brand)"><i class="fa-brands fa-apple"></i></div>
              <div class="f1">
                <div class="t-sm fw-6">Liquid Glass iOS 26</div>
                <div class="t-2xs c-3">Chủ đề chuẩn Apple</div>
              </div>
              <div class="flex g-4">
                <button type="button" class="pill ${!s.darkMode ? 'active' : ''}" data-setdark="0" style="padding:3px 9px;font-size:10px;">Sáng</button>
                <button type="button" class="pill ${s.darkMode ? 'active' : ''}" data-setdark="1" style="padding:3px 9px;font-size:10px;">Tối</button>
              </div>
            </div>

            <div class="set-row">
              <div class="ico-box ico-box-sm" style="background:var(--info-bg);color:var(--info)"><i class="fa-solid fa-compress"></i></div>
              <span class="f1 t-sm fw-6">Ép ảnh</span>
              <div class="flex g-4">
                ${[50, 100, 200].map((kb) => `<button type="button" class="pill ${s.compressKB === kb ? 'active' : ''}" data-setkb="${kb}" style="padding:2px 7px;font-size:9.5px;">&lt;${kb}K</button>`).join('')}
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
              <span class="t-xs fw-7 num" id="set-stor-txt">...</span>
            </div>
            <div class="progress-track"><div class="progress-fill" id="set-stor-bar" style="width:0%"></div></div>
            <div class="t-2xs c-3 mt-4" id="set-stor-detail"></div>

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
      </div>
    `;
  }

  function openCategoryManager() {
    let catTab = 'expense';
    const renderBody = () => {
      const list = FM.state.categories.filter((c) => c.type === catTab);
      const curYM = FM.util.todayISO().slice(0, 7);
      return `
        <div class="flex items-c just-b g-8 mb-8">
          <div class="tx-seg-ctrl f1" style="grid-template-columns:1fr 1fr;">
            <button type="button" class="tx-seg-btn ${catTab === 'expense' ? 'active' : ''}" data-cmtab="expense">Chi tiêu</button>
            <button type="button" class="tx-seg-btn ${catTab === 'income' ? 'active' : ''}" data-cmtab="income">Thu nhập</button>
          </div>
          <button type="button" class="btn btn-primary btn-xs" id="cm-new-btn"><i class="fa-solid fa-plus"></i> Thêm</button>
        </div>
        <div id="cm-list-wrap">
          ${list.map((c) => {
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
          }).join('')}
        </div>
      `;
    };
    FM.sheet.open({
      title: 'Danh mục',
      mode: 'full',
      html: renderBody(),
      onMount: (body) => {
        const bind = () => {
          body.querySelectorAll('[data-cmtab]').forEach((b) => {
            b.addEventListener('click', () => { FM.sound.tap(); catTab = b.dataset.cmtab; body.innerHTML = renderBody(); bind(); });
          });
          body.querySelector('#cm-new-btn')?.addEventListener('click', () => {
            FM.sound.tap(); FM.sheet.close(); FM.pages.transactions.openCategoryDetail(null, { defaultType: catTab });
          });
          FM.swipeRow.bindAll(body.querySelector('#cm-list-wrap'), {
            onTap: (id) => { FM.sound.tap(); FM.sheet.close(); FM.pages.transactions.openCategoryDetail(id); },
            onEdit: (id) => { FM.sheet.close(); FM.pages.transactions.openCategoryDetail(id); },
            onEditCategory: (id) => { FM.sheet.close(); FM.pages.transactions.openCategoryDetail(id); },
            onDelete: async (id) => {
              if (FM.state.categories.length <= 2) { body.innerHTML = renderBody(); bind(); return; }
              await FM.db.remove('categories', id);
              await FM.store.reloadAll();
              FM.micro.toast('Đã xóa');
              body.innerHTML = renderBody(); bind();
            }
          });
        };
        bind();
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
      <div class="flex col g-6">
        ${FM.state.recurring.length ? FM.state.recurring.map((r) => {
          const c = FM.util.getCategory(r.categoryId);
          return `
            <div class="card flex items-c just-b" style="padding:7px 10px;">
              <div class="flex items-c g-8">
                <div class="ico-box ico-box-sm" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
                <div><div class="t-xs fw-7">${r.note || c.name}</div><div class="t-2xs c-3 num">${FM.util.fmt(r.amount)}/T</div></div>
              </div>
              <button class="btn btn-xs btn-danger" data-delrec="${r.id}"><i class="fa-solid fa-xmark"></i></button>
            </div>
          `;
        }).join('') : '<div class="empty-box"><div class="t-xs">Trống</div></div>'}
      </div>
    `;
    FM.sheet.open({
      title: 'Định kỳ hàng tháng',
      mode: 'full',
      html: renderBody(),
      footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Đóng', confirmLabel: 'Thêm' }),
      onMount: (body, footer) => {
        const bindDel = () => {
          body.querySelectorAll('[data-delrec]').forEach((b) => {
            b.addEventListener('click', async () => {
              await FM.db.remove('recurring', Number(b.dataset.delrec));
              await FM.store.reloadAll();
              FM.sound.del(); body.innerHTML = renderBody(); bindDel();
            });
          });
        };
        bindDel();
        FM.micro.bindBiSlider(footer?.querySelector('[data-bislider]'), {
          onConfirm: async () => {
            const note = body.querySelector('#rc-note').value.trim();
            const amount = Number(body.querySelector('#rc-amt').value);
            if (!amount || amount <= 0) { FM.sound.error(); return false; }
            await FM.db.add('recurring', {
              note, amount, type: body.querySelector('#rc-type').value,
              categoryId: Number(body.querySelector('#rc-cat').value),
              walletId: Number(body.querySelector('#rc-wal').value),
              frequency: 'monthly', isWork: false, lastApplied: FM.util.todayISO().slice(0, 7),
              createdAt: new Date().toISOString()
            });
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
        FM.sound.tap(); FM.state.settings.compressKB = Number(b.dataset.setkb);
        await FM.db.setSetting('compressKB', FM.state.settings.compressKB);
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
      await FM.db.setSetting('avatarImageId', imgId);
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
              await FM.db.setSetting('username', val);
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

    document.querySelectorAll('[data-setdark]').forEach((b) => {
      b.addEventListener('click', async () => {
        FM.sound.tap();
        FM.state.settings.darkMode = b.dataset.setdark === '1';
        await FM.db.setSetting('darkMode', FM.state.settings.darkMode);
        FM.store.applyVisualSettings();
        FM.router.refresh();
      });
    });

    document.getElementById('set-dark-btn')?.addEventListener('click', async () => {
      FM.sound.tap(); FM.state.settings.darkMode = !FM.state.settings.darkMode;
      await FM.db.setSetting('darkMode', FM.state.settings.darkMode);
      FM.store.applyVisualSettings(); FM.router.refresh();
    });

    document.getElementById('set-sound-btn')?.addEventListener('click', async () => {
      FM.state.settings.soundEnabled = !FM.state.settings.soundEnabled;
      FM.sound.setEnabled(FM.state.settings.soundEnabled);
      if (FM.state.settings.soundEnabled) FM.sound.success();
      await FM.db.setSetting('soundEnabled', FM.state.settings.soundEnabled);
      FM.router.refresh();
    });

    document.getElementById('set-haptic-btn')?.addEventListener('click', async () => {
      FM.state.settings.hapticEnabled = FM.state.settings.hapticEnabled === false;
      FM.sound.setHaptic?.(FM.state.settings.hapticEnabled);
      FM.sound.tap();
      await FM.db.setSetting('hapticEnabled', FM.state.settings.hapticEnabled);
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
              await FM.db.setSetting('pin', null); FM.state.settings.pin = null;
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
      FM.sound.success(); FM.micro.confetti(); FM.router.refresh();
    });

    document.getElementById('wipe-all-btn')?.addEventListener('click', async () => {
      if (prompt('Nhập "XOA" để xác nhận:') !== 'XOA') return;
      await FM.db.clearAllData();
      await FM.db.seedBaseOnly();
      await FM.db.setSetting('seeded', true);
      await FM.store.reloadAll();
      FM.sound.del(); FM.micro.toast('Đã xóa sạch'); FM.router.refresh();
    });
  }

  FM.pages.settings = { render, mount };
})(window.FM = window.FM || {});
