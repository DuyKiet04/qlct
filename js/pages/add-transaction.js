/* =========================================================
   03. Add / Edit Transaction — 4-Step Adaptive Bottom Wizard
   Step 1: Camera -> Step 2: Type -> Step 3: Input -> Step 4: Review & RTL Slide
   ========================================================= */
(function (FM) {
  const QUICK_LOCATIONS = [
    { name: 'Nguyễn Huệ, P. Bến Nghé, TP.HCM',       lat: 10.7745, lng: 106.7037 },
    { name: 'Điện Biên Phủ, P. 22, Bình Thạnh, HCM',  lat: 10.8012, lng: 106.7152 },
    { name: 'Võ Văn Tần, P. 6, Q.3, TP.HCM',          lat: 10.7798, lng: 106.6894 },
    { name: '208 Nguyễn Hữu Cảnh, P. 22, TP.HCM',     lat: 10.7950, lng: 106.7218 },
    { name: 'Lê Lợi, P. Bến Thành, Q.1, TP.HCM',      lat: 10.7731, lng: 106.6989 }
  ];

  const STEPS = [
    { id: 1, lbl: 'Chụp' },
    { id: 2, lbl: 'Loại' },
    { id: 3, lbl: 'Nhập' },
    { id: 4, lbl: 'Lưu' }
  ];

  function stopTracks(stream) {
    try {
      stream?.getTracks?.().forEach((t) => t.stop());
    } catch (_) {}
  }

  function open(opts = {}) {
    const isEdit = !!opts.editId;
    const existing = isEdit ? FM.state.transactions.find((t) => t.id === Number(opts.editId)) : null;

    const draft = existing
      ? {
          editId: existing.id,
          type: existing.type,
          amountStr: String(existing.amount || ''),
          categoryId: existing.categoryId,
          walletId: existing.walletId,
          toWalletId: existing.toWalletId || (FM.state.wallets[1]?.id || FM.state.wallets[0]?.id),
          date: existing.date || FM.util.todayISO(),
          time: existing.time || FM.util.nowTime(),
          note: existing.note || '',
          location: existing.location || '',
          lat: existing.lat || null,
          lng: existing.lng || null,
          isWork: !!existing.isWork,
          imageId: existing.imageId || null,
          imageData: existing.imageId ? FM.state.imagesMap[existing.imageId] : null,
          compKB: null
        }
      : {
          editId: null,
          type: opts.type || 'expense',
          amountStr: '',
          categoryId: (FM.state.categories.find((c) => c.type === (opts.type || 'expense')) || FM.state.categories[0])?.id,
          walletId: FM.state.settings.activeWalletId !== 'all' ? Number(FM.state.settings.activeWalletId) : (FM.state.wallets[0]?.id || 1),
          toWalletId: FM.state.wallets[1]?.id || FM.state.wallets[0]?.id || 1,
          date: opts.date || FM.util.todayISO(),
          time: FM.util.nowTime(),
          note: opts.note || '',
          location: opts.location || '',
          lat: opts.lat ? Number(opts.lat) : null,
          lng: opts.lng ? Number(opts.lng) : null,
          isWork: !!opts.isWork,
          imageId: null,
          imageData: null,
          compKB: null
        };

    let step = opts.step || (isEdit || opts.type === 'transfer' ? 3 : 1);
    let mediaStream = null;
    let facingMode = 'environment';
    let camState = 'init'; // 'init' | 'live' | 'unavailable'
    let isClosed = false;
    let navTimer = null;
    let scanSeq = 0;
    let ocrStatus = 'idle'; // 'idle' | 'scanning' | 'found' | 'none'
    let ocrSummary = '';
    const dirty = { type: isEdit, amount: isEdit, category: isEdit, note: isEdit, date: isEdit };
    let bodyRef = null;
    let footerRef = null;
    let sheetEntry = null;

    const clearPhoto = () => {
      scanSeq++;
      ocrStatus = 'idle';
      ocrSummary = '';
      draft.imageData = null;
      draft.compressedObj = null;
      draft.imageId = null;
      draft.compKB = null;
    };

    const ocrBadgeHTML = () => {
      if (ocrStatus === 'scanning') {
        return FM.skeleton?.ocrPillHTML
          ? FM.skeleton.ocrPillHTML('Đang quét hóa đơn...')
          : '<div class="wiz-ocr-badge scanning" id="wiz-ocr-pill"><i class="fa-solid fa-wand-magic-sparkles fa-spin"></i> Đang quét hóa đơn...</div>';
      }
      if (ocrStatus === 'found' && ocrSummary) {
        return `<div class="wiz-ocr-badge found" id="wiz-ocr-pill"><i class="fa-solid fa-wand-magic-sparkles"></i> ${ocrSummary}</div>`;
      }
      return '';
    };

    const startAutoScan = (ocrSource) => {
      const seq = ++scanSeq;
      if (!FM.ocr?.scanReceipt || !ocrSource) {
        ocrStatus = 'idle';
        return;
      }
      ocrStatus = 'scanning';
      ocrSummary = '';
      FM.ocr.scanReceipt(ocrSource).then((res) => {
        if (isClosed || seq !== scanSeq) return;
        if (!res?.isReceipt) {
          ocrStatus = 'none';
          ocrSummary = '';
          bodyRef?.querySelector('#wiz-ocr-pill')?.remove();
          return;
        }
        ocrStatus = 'found';
        if (!dirty.type && res.type && step <= 2) {
          draft.type = res.type;
        }
        if (!dirty.amount && res.amount > 0) {
          draft.amountStr = String(res.amount);
        }
        if (!dirty.category && res.categoryId) {
          draft.categoryId = res.categoryId;
          if (FM.util.getCategory(draft.categoryId).isWork) draft.isWork = true;
        }
        if (!dirty.note && res.note) {
          draft.note = res.note;
        }
        if (!dirty.date && res.date) draft.date = res.date;
        if (!dirty.date && res.time) draft.time = res.time;

        const catName = res.categoryId ? FM.util.getCategory(res.categoryId).name : '';
        ocrSummary = [FM.util.fmt(res.amount), res.merchant || catName].filter(Boolean).join(' · ');

        FM.sound.coin();
        FM.micro.toast(`Quét hóa đơn: ${ocrSummary}`);

        const activeId = document.activeElement?.id;
        if (step === 3 && (activeId === 'add-note-inp' || activeId === 'add-loc-inp')) {
          const amtEl = bodyRef?.querySelector('#add-amt-view');
          if (amtEl) amtEl.textContent = Number(draft.amountStr) ? FM.util.fmt(Number(draft.amountStr)) : '0 ₫';
          if (activeId !== 'add-note-inp') {
            const noteEl = bodyRef?.querySelector('#add-note-inp');
            if (noteEl && !dirty.note) noteEl.value = draft.note;
          }
          const pillEl = bodyRef?.querySelector('#wiz-ocr-pill');
          if (pillEl) {
            pillEl.className = 'wiz-ocr-badge found';
            pillEl.innerHTML = `<i class="fa-solid fa-wand-magic-sparkles"></i> ${ocrSummary}`;
          }
          syncFooter();
        } else {
          renderAll();
        }
      }).catch(() => {
        if (isClosed || seq !== scanSeq) return;
        ocrStatus = 'none';
        bodyRef?.querySelector('#wiz-ocr-pill')?.remove();
      });
    };

    const stopCamera = () => {
      stopTracks(mediaStream);
      mediaStream = null;
      if (camState === 'live') camState = 'init';
    };

    const startCamera = async () => {
      stopCamera();
      if (isClosed || step !== 1 || draft.imageData) return;
      if (!navigator.mediaDevices?.getUserMedia) {
        camState = 'unavailable';
        if (step === 1 && bodyRef) syncCamBox();
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false
        });
        if (isClosed || step !== 1 || draft.imageData) {
          stopTracks(stream);
          return;
        }
        mediaStream = stream;
        camState = 'live';
        syncCamBox();
      } catch (_) {
        camState = 'unavailable';
        if (step === 1 && bodyRef) syncCamBox();
      }
    };

    const syncCamBox = () => {
      const vid = bodyRef?.querySelector('#wiz-cam-video');
      const fb = bodyRef?.querySelector('#wiz-cam-fallback');
      const ret = bodyRef?.querySelector('.wiz-cam-reticle');
      const flipBtn = bodyRef?.querySelector('#wiz-flip-btn');
      const live = Boolean(mediaStream && camState === 'live');
      if (vid) {
        if (live) {
          vid.srcObject = mediaStream;
          vid.play?.().catch?.(() => {});
          vid.classList?.remove('hidden');
        } else {
          vid.classList?.add('hidden');
        }
      }
      fb?.classList?.toggle('hidden', live);
      ret?.classList?.toggle('hidden', !live);
      if (flipBtn) flipBtn.style.display = live ? '' : 'none';
    };

    const syncSheetSize = () => {
      if (!sheetEntry?.sheet) return;
      sheetEntry.sheet.style.setProperty('--sheet-h', 'auto');
    };

    const renderStepper = () => `
      <div class="wiz-prog">
        ${step > 1 ? `
          <button type="button" class="ubs-close" id="wiz-step-back" title="Quay lại" style="flex-shrink:0">
            <i class="fa-solid fa-chevron-left"></i>
          </button>
        ` : ''}
        <div class="wiz-dots">
          ${STEPS.map((st) => `
            <button type="button" class="wiz-seg ${step === st.id ? 'active' : step > st.id ? 'done' : ''}" data-wizstep="${st.id}">
              <div class="wiz-seg-bar"></div>
              <span class="wiz-seg-lbl">${st.lbl}</span>
            </button>
          `).join('')}
        </div>
      </div>
    `;

    const renderStep1 = () => `
      <div class="wiz-pane">
        <div class="wiz-cam-box">
          ${draft.imageData ? `
            <img src="${draft.imageData}" alt="Hóa đơn" class="wiz-cam-shot">
            <div class="wiz-cam-top">
              <span class="wiz-cam-pill"><i class="fa-solid fa-check c-inc"></i> ${draft.compKB ? `${draft.compKB}KB` : 'Đã chụp'}</span>
              <button type="button" class="wiz-cam-pill" id="wiz-img-clear"><i class="fa-solid fa-rotate-right"></i> Chụp lại</button>
            </div>
          ` : `
            <video id="wiz-cam-video" autoplay playsinline muted class="${camState === 'live' ? '' : 'hidden'}"></video>
            <div class="wiz-cam-reticle ${camState === 'live' ? '' : 'hidden'}"></div>
            <div class="wiz-cam-flash" id="wiz-cam-flash"></div>
            <div id="wiz-cam-fallback" class="flex col items-c just-c g-10 ${camState === 'live' ? 'hidden' : ''}" style="position:relative;z-index:2;color:#E2E8F0;padding:18px;text-align:center;">
              <div class="ico-box" style="width:48px;height:48px;border-radius:16px;background:rgba(255,255,255,0.1);color:var(--brand-l);font-size:20px;">
                <i class="fa-solid fa-camera"></i>
              </div>
              <div class="t-xs fw-7">Chụp hóa đơn</div>
              <div class="flex g-6">
                <button type="button" class="btn btn-primary btn-xs" id="wiz-native-btn"><i class="fa-solid fa-camera"></i> Mở máy ảnh</button>
                <button type="button" class="btn btn-soft btn-xs" id="wiz-gal-fb-btn"><i class="fa-regular fa-image"></i> Thư viện</button>
              </div>
            </div>
            <div class="wiz-cam-top">
              <button type="button" class="wiz-cam-pill" id="wiz-native-pill"><i class="fa-solid fa-mobile-screen"></i> Cam gốc</button>
              <button type="button" class="wiz-cam-pill" id="wiz-flip-btn" style="${camState === 'live' ? '' : 'display:none'}"><i class="fa-solid fa-camera-rotate"></i></button>
            </div>
          `}
        </div>

        <input type="file" id="add-cam-inp" accept="image/*" capture="environment" class="hidden">
        <input type="file" id="add-gal-inp" accept="image/*" class="hidden">

        <div class="wiz-shutter-bar">
          <button type="button" class="btn btn-soft btn-xs" id="wiz-gal-btn">
            <i class="fa-regular fa-image"></i> Ảnh
          </button>
          ${draft.imageData ? `
            <button type="button" class="btn btn-primary" id="wiz-use-photo-btn">
              Tiếp tục <i class="fa-solid fa-arrow-right"></i>
            </button>
          ` : `
            <button type="button" class="wiz-shutter-btn" id="wiz-snap-btn" title="Chụp">
              <i class="fa-solid fa-camera"></i>
            </button>
          `}
          <button type="button" class="btn btn-soft btn-xs" id="wiz-skip-btn">
            Bỏ qua <i class="fa-solid fa-forward"></i>
          </button>
        </div>
      </div>
    `;

    const renderStep2 = () => `
      <div class="wiz-pane">
        ${draft.imageData ? `
          <div class="wiz-row-btn mb-8" id="wiz-retake-chip" style="padding:7px 10px;">
            <div class="flex items-c g-8">
              <img src="${draft.imageData}" alt="Hóa đơn" style="width:30px;height:30px;object-fit:cover;border-radius:8px;border:1px solid var(--border);">
              <span class="t-xs fw-7"><i class="fa-solid fa-circle-check c-inc"></i> Ảnh ${draft.compKB ? `· ${draft.compKB}KB` : ''}</span>
            </div>
            <span class="t-2xs c-brand fw-7">Chụp lại</span>
          </div>
          ${ocrBadgeHTML()}
        ` : ''}

        <div class="grid-2 g-8 mb-8">
          <button type="button" class="wiz-type-card ${draft.type === 'expense' ? 'active-exp' : ''}" data-picktype="expense">
            <div class="wiz-type-ico" style="background:var(--exp-bg);color:var(--exp);">
              <i class="fa-solid fa-arrow-up"></i>
            </div>
            <div class="t-sm fw-8">Chi tiêu</div>
          </button>
          <button type="button" class="wiz-type-card ${draft.type === 'income' ? 'active-inc' : ''}" data-picktype="income">
            <div class="wiz-type-ico" style="background:var(--inc-bg);color:var(--inc);">
              <i class="fa-solid fa-arrow-down"></i>
            </div>
            <div class="t-sm fw-8">Thu nhập</div>
          </button>
        </div>

        <button type="button" class="wiz-row-btn ${draft.type === 'transfer' ? 'active-tr' : ''}" data-picktype="transfer">
          <div class="flex items-c g-8">
            <div class="ico-box ico-box-sm" style="background:var(--violet-bg);color:var(--violet);">
              <i class="fa-solid fa-right-left"></i>
            </div>
            <span class="t-xs fw-7">Chuyển ví nội bộ</span>
          </div>
          <i class="fa-solid fa-chevron-right t-2xs c-3"></i>
        </button>
      </div>
    `;

    const renderStep3 = () => {
      const wal = FM.util.getWallet(draft.walletId);
      const toWal = FM.util.getWallet(draft.toWalletId);
      const amtNum = Number(draft.amountStr) || 0;
      const inlineCats = FM.state.categories.filter((c) => c.type === draft.type).slice(0, 6);

      return `
        <div class="wiz-pane">
          <div class="card text-c mb-8" style="padding:9px 10px 7px;">
            ${ocrBadgeHTML()}
            <div class="t-3xl fw-8 num ${draft.type === 'income' ? 'c-inc' : draft.type === 'expense' ? 'c-exp' : ''}" id="add-amt-view">
              ${amtNum ? FM.util.fmt(amtNum) : '0 ₫'}
            </div>
            <div class="flex just-c g-4 mt-6">
              ${[20000, 50000, 100000, 500000].map((v) => `
                <button type="button" class="pill" data-quickamt="${v}" style="padding:2px 7px;font-size:9.5px;">+${FM.util.fmtShort(v)}</button>
              `).join('')}
            </div>
          </div>

          ${draft.type !== 'transfer' ? `
            <div class="scroll-x g-4 mb-8">
              ${inlineCats.map((c) => `
                <button type="button" class="pill ${Number(draft.categoryId) === c.id ? 'active' : ''}" data-inlcat="${c.id}">
                  ${FM.util.renderIcon(c.emoji, Number(draft.categoryId) === c.id ? '#fff' : c.iconColor)} ${c.name}
                </button>
              `).join('')}
              <button type="button" class="pill" id="pick-cat-btn"><i class="fa-solid fa-table-cells"></i></button>
            </div>
          ` : ''}

          <div class="numpad-grid mb-8">
            ${['1', '2', '3', '4', '5', '6', '7', '8', '9', '000', '0', 'DEL'].map((k) => `
              <button type="button" class="numpad-key ${k === '000' ? 'sub' : ''}" data-num="${k}">
                ${k === 'DEL' ? '<i class="fa-solid fa-delete-left"></i>' : k}
              </button>
            `).join('')}
          </div>

          <div class="grid-3 mb-8">
            <button type="button" class="card flex items-c g-5 card-tap" id="pick-wal-btn" style="padding:7px 8px;">
              <span class="t-xs" style="color:${wal.iconColor}">${FM.util.renderIcon(wal.icon)}</span>
              <span class="t-2xs fw-7 ellipsis">${wal.name}</span>
            </button>
            ${draft.type === 'transfer' ? `
              <button type="button" class="card flex items-c g-5 card-tap" id="pick-towal-btn" style="padding:7px 8px;">
                <span class="t-xs" style="color:${toWal.iconColor}">${FM.util.renderIcon(toWal.icon)}</span>
                <span class="t-2xs fw-7 ellipsis">→ ${toWal.name}</span>
              </button>
            ` : `
              <button type="button" class="card flex items-c g-5 card-tap" id="pick-date-btn" style="padding:7px 8px;">
                <i class="fa-regular fa-calendar c-info t-xs"></i>
                <span class="t-2xs fw-7 ellipsis">${FM.util.fmtDateShort(draft.date).slice(0, 5)}</span>
              </button>
            `}
            <button type="button" class="card flex items-c just-b card-tap" id="toggle-work-btn" style="padding:7px 8px;">
              <span class="t-2xs fw-7"><i class="fa-solid fa-briefcase" style="color:var(--violet)"></i> Làm</span>
              <span class="badge ${draft.isWork ? 'badge-inc' : ''}" style="padding:1px 5px;">${draft.isWork ? 'Bật' : 'Tắt'}</span>
            </button>
          </div>

          <div class="grid-2 mb-6">
            <input type="text" class="input" id="add-note-inp" placeholder="Ghi chú" value="${draft.note}">
            <div class="flex g-4">
              <input type="text" class="input f1" id="add-loc-inp" placeholder="Địa điểm" value="${draft.location}">
              <button type="button" class="btn btn-soft btn-xs" id="add-gps-btn"><i class="fa-solid fa-location-crosshairs"></i></button>
            </div>
          </div>

          <div class="scroll-x g-4">
            ${QUICK_LOCATIONS.map((loc) => `<button type="button" class="pill" data-qloc="${loc.name}" data-lat="${loc.lat}" data-lng="${loc.lng}" style="padding:2px 7px;font-size:9.5px;"><i class="fa-solid fa-location-dot"></i> ${loc.name}</button>`).join('')}
          </div>
        </div>
      `;
    };

    const renderStep4 = () => {
      const cat = FM.util.getCategory(draft.categoryId);
      const wal = FM.util.getWallet(draft.walletId);
      const toWal = FM.util.getWallet(draft.toWalletId);
      const amtNum = Number(draft.amountStr) || 0;
      const isInc = draft.type === 'income';
      const isTr = draft.type === 'transfer';

      return `
        <div class="wiz-pane">
          <div class="cat-hero-box mb-8">
            <div class="cat-hero-ico" style="background:${isTr ? 'var(--violet-bg)' : cat.color}">
              ${isTr ? '<i class="fa-solid fa-right-left" style="color:var(--violet)"></i>' : FM.util.renderIcon(cat.emoji, cat.iconColor)}
            </div>
            <div class="f1" style="min-width:0">
              <div class="t-xs c-3">${isInc ? 'Thu nhập' : isTr ? 'Chuyển ví' : 'Chi tiêu'} · ${FM.util.fmtDateShort(draft.date)}</div>
              <div class="t-xl fw-8 num ${isInc ? 'c-inc' : isTr ? '' : 'c-exp'}">${isInc ? '+' : isTr ? '' : '-'}${FM.util.fmt(amtNum)}</div>
              ${draft.note ? `<div class="t-xs c-2 ellipsis">${draft.note}</div>` : ''}
            </div>
            <button type="button" class="btn btn-soft btn-xs" id="wiz-s4-edit"><i class="fa-solid fa-pen"></i> Sửa</button>
          </div>

          <div class="detail-table ${draft.imageData ? 'mb-8' : ''}">
            ${!isTr ? `<div class="detail-row"><span class="c-3">Danh mục</span><span class="fw-7 flex items-c g-5">${FM.util.renderIcon(cat.emoji, cat.iconColor)} ${cat.name}</span></div>` : ''}
            <div class="detail-row"><span class="c-3">Ví nguồn</span><span class="fw-7">${wal.name}</span></div>
            ${isTr ? `<div class="detail-row"><span class="c-3">Ví nhận</span><span class="fw-7">${toWal.name}</span></div>` : ''}
            <div class="detail-row"><span class="c-3">Thời gian</span><span class="fw-7">${FM.util.fmtDateShort(draft.date)} · ${draft.time}</span></div>
            ${draft.location ? `<div class="detail-row"><span class="c-3">Địa điểm</span><span class="fw-7"><i class="fa-solid fa-location-dot c-exp"></i> ${draft.location}</span></div>` : ''}
            ${draft.isWork ? `<div class="detail-row"><span class="c-3">Nhãn</span><span class="badge badge-info">Đi làm</span></div>` : ''}
          </div>

          ${draft.imageData ? `
            <div class="wiz-row-btn" id="wiz-s4-retake" style="padding:7px 10px;">
              <div class="flex items-c g-8">
                <img src="${draft.imageData}" alt="Hóa đơn" class="wiz-receipt-thumb">
                <div>
                  <div class="t-xs fw-7">Ảnh hóa đơn</div>
                  <div class="t-2xs c-3">${draft.compKB ? `${draft.compKB}KB` : 'Đã đính kèm'}</div>
                </div>
              </div>
              <span class="t-2xs c-brand fw-7">Chụp lại</span>
            </div>
          ` : ''}
        </div>
      `;
    };

    const renderBodyHTML = () => `
      ${renderStepper()}
      ${step === 1 ? renderStep1() : step === 2 ? renderStep2() : step === 3 ? renderStep3() : renderStep4()}
    `;

    const doSave = async () => {
      const amt = Number(draft.amountStr);
      if (!amt || amt <= 0) {
        FM.sound.error();
        FM.micro.toast('Nhập số tiền > 0');
        goStep(3);
        return false;
      }
      let finalImageId = draft.imageId;
      if (draft.compressedObj) finalImageId = await FM.image.saveImage(draft.compressedObj, 'receipt');
      let lat = draft.lat, lng = draft.lng;
      if (draft.location && (!lat || !lng)) {
        lat = 10.7769 + (Math.random() - 0.5) * 0.035;
        lng = 106.7009 + (Math.random() - 0.5) * 0.035;
      }
      await FM.store.saveTransaction({
        type: draft.type, amount: amt, categoryId: draft.categoryId,
        walletId: draft.walletId, toWalletId: draft.type === 'transfer' ? draft.toWalletId : null,
        date: draft.date, time: draft.time, note: draft.note.trim(),
        location: draft.location.trim(), lat, lng, isWork: draft.isWork, imageId: finalImageId
      }, draft.editId);

      FM.sound.success();
      FM.micro.confetti();
      FM.micro.toast(draft.editId ? 'Đã cập nhật' : 'Đã lưu');
      stopCamera();
      FM.sheet.close();
      FM.router.refresh();
      return true;
    };

    const goStep = (nextStep) => {
      clearTimeout(navTimer);
      if (nextStep === 4 && (!Number(draft.amountStr) || Number(draft.amountStr) <= 0)) {
        FM.sound.error();
        FM.micro.toast('Nhập số tiền > 0');
        return;
      }
      if (nextStep !== 1) stopCamera();
      step = nextStep;
      renderAll();
      if (step === 1 && !draft.imageData) startCamera();
    };

    const scheduleStep = (nextStep, delay = 150) => {
      clearTimeout(navTimer);
      navTimer = setTimeout(() => {
        if (!isClosed) goStep(nextStep);
      }, delay);
    };

    const syncFooter = () => {
      if (!footerRef) return;
      if (step === 1 || step === 2) {
        footerRef.style.display = 'none';
        footerRef.innerHTML = '';
        return;
      }
      footerRef.style.display = '';
      if (step === 3) {
        const amt = Number(draft.amountStr) || 0;
        footerRef.innerHTML = `
          <div class="flex g-8 items-c">
            <button type="button" class="btn btn-soft" id="wiz-back-2" style="padding:9px 13px;"><i class="fa-solid fa-arrow-left"></i></button>
            <button type="button" class="btn btn-primary f1" id="wiz-to-4" ${amt <= 0 ? 'style="opacity:0.55"' : ''}>
              Xem lại${amt > 0 ? ` · ${FM.util.fmtShort(amt)}` : ''} <i class="fa-solid fa-arrow-right"></i>
            </button>
          </div>
        `;
        footerRef.querySelector('#wiz-back-2')?.addEventListener('click', () => { FM.sound.tap(); goStep(2); });
        footerRef.querySelector('#wiz-to-4')?.addEventListener('click', () => { FM.sound.tap(); goStep(4); });
      } else if (step === 4) {
        footerRef.innerHTML = FM.micro.rtlSliderHTML({
          label: isEdit ? 'Kéo sang trái để cập nhật' : 'Kéo sang trái để hoàn tất',
          readyLabel: 'Thả để lưu'
        });
        FM.micro.bindRtlSlider(footerRef.querySelector('[data-rtlslider]'), { onConfirm: doSave });
      }
    };

    const bindStepperEvents = () => {
      bodyRef.querySelector('#wiz-step-back')?.addEventListener('click', () => {
        FM.sound.tap();
        goStep(Math.max(1, step - 1));
      });
      bodyRef.querySelectorAll('[data-wizstep]').forEach((b) => {
        b.addEventListener('click', () => {
          FM.sound.tap();
          goStep(Number(b.dataset.wizstep));
        });
      });
    };

    const bindStep1Events = () => {
      const handleImgFile = async (e) => {
        const f = e.target.files?.[0];
        if (!f) return;
        startAutoScan(f);
        const kb = FM.state.settings.compressKB || 100;
        const res = await FM.image.compressFile(f, kb);
        draft.compressedObj = res;
        draft.imageData = res.dataUrl;
        draft.compKB = res.compKB;
        FM.sound.success();
        FM.micro.toast(`Ảnh ${res.compKB}KB`);
        stopCamera();
        goStep(2);
      };

      bodyRef.querySelector('#add-cam-inp')?.addEventListener('change', handleImgFile);
      bodyRef.querySelector('#add-gal-inp')?.addEventListener('change', handleImgFile);

      const openNativeCam = () => bodyRef.querySelector('#add-cam-inp')?.click();
      const openGallery = () => bodyRef.querySelector('#add-gal-inp')?.click();

      bodyRef.querySelector('#wiz-gal-btn')?.addEventListener('click', () => { FM.sound.tap(); openGallery(); });
      bodyRef.querySelector('#wiz-gal-fb-btn')?.addEventListener('click', () => { FM.sound.tap(); openGallery(); });
      bodyRef.querySelector('#wiz-native-btn')?.addEventListener('click', () => { FM.sound.tap(); openNativeCam(); });
      bodyRef.querySelector('#wiz-native-pill')?.addEventListener('click', () => { FM.sound.tap(); openNativeCam(); });
      bodyRef.querySelector('#wiz-skip-btn')?.addEventListener('click', () => { FM.sound.tap(); goStep(2); });
      bodyRef.querySelector('#wiz-use-photo-btn')?.addEventListener('click', () => { FM.sound.tap(); goStep(2); });

      bodyRef.querySelector('#wiz-img-clear')?.addEventListener('click', () => {
        FM.sound.tap();
        clearPhoto();
        renderAll();
        startCamera();
      });

      bodyRef.querySelector('#wiz-flip-btn')?.addEventListener('click', () => {
        FM.sound.tap();
        facingMode = facingMode === 'environment' ? 'user' : 'environment';
        startCamera();
      });

      bodyRef.querySelector('#wiz-snap-btn')?.addEventListener('click', () => {
        const vid = bodyRef.querySelector('#wiz-cam-video');
        if (!mediaStream || camState !== 'live' || !vid || !vid.videoWidth) {
          openNativeCam();
          return;
        }
        const flash = bodyRef.querySelector('#wiz-cam-flash');
        if (flash) {
          flash.classList.add('on');
          setTimeout(() => flash.classList.remove('on'), 140);
        }
        const snapCanvas = document.createElement('canvas');
        snapCanvas.width = vid.videoWidth;
        snapCanvas.height = vid.videoHeight;
        snapCanvas.getContext('2d').drawImage(vid, 0, 0, snapCanvas.width, snapCanvas.height);

        startAutoScan(snapCanvas);
        const kb = FM.state.settings.compressKB || 100;
        const res = FM.image.compressCanvas(snapCanvas, kb);
        draft.compressedObj = res;
        draft.imageData = res.dataUrl;
        draft.compKB = res.compKB;
        FM.sound.success();
        FM.micro.toast(`Ảnh ${res.compKB}KB`);
        stopCamera();
        scheduleStep(2, 160);
      });
    };

    const bindStep2Events = () => {
      bodyRef.querySelector('#wiz-retake-chip')?.addEventListener('click', () => {
        FM.sound.tap();
        clearPhoto();
        goStep(1);
      });

      bodyRef.querySelectorAll('[data-picktype]').forEach((b) => {
        b.addEventListener('click', () => {
          FM.sound.tap();
          dirty.type = true;
          draft.type = b.dataset.picktype;
          if (draft.type !== 'transfer') {
            const curCat = FM.util.getCategory(draft.categoryId);
            if (!curCat || curCat.type !== draft.type) {
              const match = FM.state.categories.find((c) => c.type === draft.type);
              if (match) draft.categoryId = match.id;
            }
          }
          bodyRef.querySelectorAll('[data-picktype]').forEach((x) => {
            const t = x.dataset.picktype;
            x.classList.remove('active-exp', 'active-inc', 'active-tr');
            if (x === b) x.classList.add(t === 'expense' ? 'active-exp' : t === 'income' ? 'active-inc' : 'active-tr');
          });
          scheduleStep(3, 150);
        });
      });
    };

    const bindStep3Events = () => {
      const updateAmtUI = () => {
        const amt = Number(draft.amountStr) || 0;
        const el = bodyRef.querySelector('#add-amt-view');
        if (el) el.textContent = amt ? FM.util.fmt(amt) : '0 ₫';
        const nextBtn = footerRef?.querySelector('#wiz-to-4');
        if (nextBtn) {
          nextBtn.style.opacity = amt <= 0 ? '0.55' : '1';
          nextBtn.innerHTML = `Xem lại${amt > 0 ? ` · ${FM.util.fmtShort(amt)}` : ''} <i class="fa-solid fa-arrow-right"></i>`;
        }
      };

      bodyRef.querySelectorAll('[data-num]').forEach((b) => {
        b.addEventListener('click', () => {
          FM.sound.key();
          dirty.amount = true;
          const k = b.dataset.num;
          if (k === 'DEL') draft.amountStr = draft.amountStr.slice(0, -1);
          else if (draft.amountStr.length < 11) draft.amountStr = (draft.amountStr === '0' ? '' : draft.amountStr) + k;
          updateAmtUI();
        });
      });

      bodyRef.querySelectorAll('[data-quickamt]').forEach((b) => {
        b.addEventListener('click', () => {
          FM.sound.coin();
          dirty.amount = true;
          draft.amountStr = String((Number(draft.amountStr) || 0) + Number(b.dataset.quickamt));
          updateAmtUI();
        });
      });

      bodyRef.querySelectorAll('[data-inlcat]').forEach((b) => {
        b.addEventListener('click', () => {
          FM.sound.tap();
          dirty.category = true;
          draft.categoryId = Number(b.dataset.inlcat);
          if (FM.util.getCategory(draft.categoryId).isWork) draft.isWork = true;
          renderAll();
        });
      });

      bodyRef.querySelector('#pick-cat-btn')?.addEventListener('click', () => {
        FM.sound.tap();
        const cats = FM.state.categories.filter((c) => c.type === draft.type);
        FM.sheet.open({
          title: 'Danh mục',
          mode: 'compact',
          html: `<div class="grid-4 g-6">${cats.map((c) => `
            <button type="button" class="card flex col items-c g-4 card-tap" style="${Number(draft.categoryId) === c.id ? 'border-color:var(--brand);background:var(--brand-tint)' : ''};padding:8px 4px;" data-pickcat="${c.id}">
              <div class="ico-box ico-box-sm" style="background:${c.color}">${FM.util.renderIcon(c.emoji, c.iconColor)}</div>
              <span class="t-2xs fw-7 ellipsis" style="max-width:100%">${c.name}</span>
            </button>
          `).join('')}</div>`,
          onMount: (cBody) => {
            cBody.querySelectorAll('[data-pickcat]').forEach((cb) => {
              cb.addEventListener('click', () => {
                FM.sound.tap();
                dirty.category = true;
                draft.categoryId = Number(cb.dataset.pickcat);
                if (FM.util.getCategory(draft.categoryId).isWork) draft.isWork = true;
                FM.sheet.close();
                renderAll();
              });
            });
          }
        });
      });

      const openWalPicker = (field) => {
        FM.sound.tap();
        FM.sheet.open({
          title: field === 'toWalletId' ? 'Ví nhận' : 'Ví nguồn',
          mode: 'compact',
          html: `<div class="flex col g-6">${FM.state.wallets.map((w) => `
            <button type="button" class="card flex items-c just-b card-tap" style="${Number(draft[field]) === w.id ? 'border-color:var(--brand);background:var(--brand-tint)' : ''}" data-pickwal="${w.id}">
              <div class="flex items-c g-8">
                <div class="ico-box ico-box-sm" style="background:${w.color}">${FM.util.renderIcon(w.icon, w.iconColor)}</div>
                <span class="t-sm fw-7">${w.name}</span>
              </div>
              <span class="num fw-7 t-xs">${FM.util.fmt(w.balance)}</span>
            </button>
          `).join('')}</div>`,
          onMount: (wBody) => {
            wBody.querySelectorAll('[data-pickwal]').forEach((wb) => {
              wb.addEventListener('click', () => { FM.sound.tap(); draft[field] = Number(wb.dataset.pickwal); FM.sheet.close(); renderAll(); });
            });
          }
        });
      };
      bodyRef.querySelector('#pick-wal-btn')?.addEventListener('click', () => openWalPicker('walletId'));
      bodyRef.querySelector('#pick-towal-btn')?.addEventListener('click', () => openWalPicker('toWalletId'));

      bodyRef.querySelector('#pick-date-btn')?.addEventListener('click', () => {
        FM.sound.tap();
        FM.sheet.open({
          title: 'Ngày & Giờ',
          mode: 'compact',
          html: `
            <div class="scroll-x g-4 mb-8">
              <button type="button" class="pill" data-qdate="today">Hôm nay</button>
              <button type="button" class="pill" data-qdate="yesterday">Hôm qua</button>
              <button type="button" class="pill" data-qdate="now">Ngay bây giờ</button>
            </div>
            <div class="grid-2 field" style="grid-template-columns:minmax(0,1.4fr) minmax(0,0.9fr);margin-bottom:0">
              <div><label class="field-lbl">Ngày</label><input type="date" class="input" id="pd-date" value="${draft.date}"></div>
              <div><label class="field-lbl">Giờ</label><input type="time" class="input" id="pd-time" value="${draft.time}"></div>
            </div>
          `,
          footerHtml: FM.micro.biSliderHTML({ cancelLabel: 'Hủy', confirmLabel: 'Chọn' }),
          onMount: (dBody, dFoot) => {
            dBody.querySelectorAll('[data-qdate]').forEach((qb) => {
              qb.addEventListener('click', () => {
                FM.sound.tap();
                const d = new Date();
                if (qb.dataset.qdate === 'yesterday') d.setDate(d.getDate() - 1);
                const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                dBody.querySelector('#pd-date').value = iso;
                if (qb.dataset.qdate === 'now') dBody.querySelector('#pd-time').value = FM.util.nowTime();
              });
            });
            FM.micro.bindBiSlider(dFoot.querySelector('[data-bislider]'), {
              onConfirm: () => {
                dirty.date = true;
                draft.date = dBody.querySelector('#pd-date').value || draft.date;
                draft.time = dBody.querySelector('#pd-time').value || draft.time;
                FM.sound.tap(); FM.sheet.close(); renderAll();
              },
              onCancel: () => FM.sheet.close()
            });
          }
        });
      });

      bodyRef.querySelector('#toggle-work-btn')?.addEventListener('click', () => { FM.sound.tap(); draft.isWork = !draft.isWork; renderAll(); });
      bodyRef.querySelector('#add-note-inp')?.addEventListener('input', (e) => { dirty.note = true; draft.note = e.target.value; });
      bodyRef.querySelector('#add-loc-inp')?.addEventListener('input', (e) => { draft.location = e.target.value; });
      bodyRef.querySelectorAll('[data-qloc]').forEach((lb) => {
        lb.addEventListener('click', () => {
          FM.sound.tap();
          draft.location = lb.dataset.qloc; draft.lat = Number(lb.dataset.lat); draft.lng = Number(lb.dataset.lng);
          bodyRef.querySelector('#add-loc-inp').value = draft.location;
        });
      });
      bodyRef.querySelector('#add-gps-btn')?.addEventListener('click', () => {
        if (!navigator.geolocation) {
          FM.micro.toast('Thiết bị không hỗ trợ GPS');
          return;
        }
        const gpsBtn = bodyRef.querySelector('#add-gps-btn');
        if (gpsBtn) gpsBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            draft.lat = pos.coords.latitude;
            draft.lng = pos.coords.longitude;
            const addr = await FM.util.reverseGeocode(draft.lat, draft.lng);
            draft.location = addr || `${draft.lat.toFixed(4)}, ${draft.lng.toFixed(4)}`;
            const inp = bodyRef.querySelector('#add-loc-inp');
            if (inp) inp.value = draft.location;
            if (gpsBtn) gpsBtn.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i>';
            FM.sound.success();
            FM.micro.toast('Đã lấy địa chỉ GPS');
          },
          () => {
            if (gpsBtn) gpsBtn.innerHTML = '<i class="fa-solid fa-location-crosshairs"></i>';
            FM.sound.error();
            FM.micro.toast('Lỗi GPS');
          },
          { enableHighAccuracy: true, timeout: 8000 }
        );
      });
    };

    const bindStep4Events = () => {
      bodyRef.querySelector('#wiz-s4-edit')?.addEventListener('click', () => { FM.sound.tap(); goStep(3); });
      bodyRef.querySelector('.wiz-receipt-thumb')?.addEventListener('click', (e) => {
        e.stopPropagation();
        FM.sound.tap();
        FM.micro.openPhotoShowcase({
          src: draft.imageData,
          tx: {
            amount: Number(draft.amountStr) || 0,
            type: draft.type,
            categoryId: draft.categoryId,
            date: draft.date,
            time: draft.time,
            note: draft.note,
            location: draft.location,
            lat: draft.lat,
            lng: draft.lng
          }
        });
      });
      bodyRef.querySelector('#wiz-s4-retake')?.addEventListener('click', () => {
        FM.sound.tap();
        clearPhoto();
        goStep(1);
      });
    };

    const renderAll = () => {
      if (!bodyRef) return;
      syncSheetSize();
      bodyRef.innerHTML = renderBodyHTML();
      bindStepperEvents();
      if (step === 1) { bindStep1Events(); syncCamBox(); }
      else if (step === 2) bindStep2Events();
      else if (step === 3) bindStep3Events();
      else bindStep4Events();
      syncFooter();
    };

    FM.sheet.open({
      title: isEdit ? 'Sửa giao dịch' : 'Giao dịch mới',
      mode: 'compact',
      html: renderBodyHTML(),
      footerHtml: '<div data-wiz-foot-slot="1"></div>',
      onClose: () => {
        isClosed = true;
        clearTimeout(navTimer);
        stopCamera();
      },
      onMount: (body, footer, entry) => {
        bodyRef = body;
        footerRef = footer;
        sheetEntry = entry;
        renderAll();
        if (step === 1 && !draft.imageData) startCamera();
      }
    });
  }

  FM.pages.addTransaction = { open };
})(window.FM = window.FM || {});
