/* =========================================================
   FinMaster Component — Micro-interactions, Bi-Directional Action Slider
   ========================================================= */
(function (FM) {
  let toastTimer = null;

  function toast(message, durationOrOpts = 2200) {
    const el = document.getElementById('toast-container');
    if (!el) return;
    const dur = typeof durationOrOpts === 'number' ? durationOrOpts : (durationOrOpts?.duration || 2200);
    const msgLow = String(message || '').toLowerCase();
    let ico = 'fa-circle-check', col = '#34D399';
    if (typeof durationOrOpts === 'object' && durationOrOpts?.icon) {
      ico = durationOrOpts.icon; col = durationOrOpts.color || '#34D399';
    } else if (/lỗi|không|nhập|vượt/.test(msgLow)) {
      ico = 'fa-circle-exclamation'; col = '#FB7185';
    } else if (/xóa/.test(msgLow)) {
      ico = 'fa-trash-can'; col = '#FDA4AF';
    } else if (/ảnh/.test(msgLow)) {
      ico = 'fa-image'; col = '#60A5FA';
    } else if (/vệ tinh|gps/.test(msgLow)) {
      ico = 'fa-location-crosshairs'; col = '#38BDF8';
    }
    el.innerHTML = `<i class="fa-solid ${ico}" style="color:${col};font-size:12px;"></i><span>${message}</span>`;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), dur);
  }

  function countUp(el, target, suffix = ' ₫') {
    if (!el) return;
    const obj = { val: 0 };
    const end = Math.round(Number(target) || 0);
    if (window.anime) {
      window.anime({
        targets: obj,
        val: end,
        round: 1,
        duration: 550,
        easing: 'easeOutExpo',
        update: () => { el.textContent = Number(obj.val).toLocaleString('vi-VN') + suffix; }
      });
    } else {
      el.textContent = end.toLocaleString('vi-VN') + suffix;
    }
  }

  function confetti() {
    const canvas = document.getElementById('confetti-canvas');
    if (!canvas) return;
    const parent = canvas.parentElement;
    canvas.width = parent.clientWidth || 400;
    canvas.height = parent.clientHeight || 700;
    const ctx = canvas.getContext('2d');
    const colors = ['#FF6B00', '#007AFF', '#34C759', '#FF9500', '#5856D6'];
    const particles = Array.from({ length: 42 }, () => ({
      x: canvas.width * 0.5 + (Math.random() - 0.5) * 80,
      y: canvas.height * 0.48,
      vx: (Math.random() - 0.5) * 9,
      vy: -Math.random() * 10 - 3,
      size: Math.random() * 5 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 0.25,
      alpha: 1
    }));

    let frame = 0;
    const tick = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let alive = false;
      particles.forEach((p) => {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.34;
        p.rot += p.vrot;
        if (frame > 30) p.alpha -= 0.03;
        if (p.alpha > 0 && p.y < canvas.height + 20) {
          alive = true;
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.65);
          ctx.restore();
        }
      });
      frame++;
      if (alive && frame < 90) requestAnimationFrame(tick);
      else ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
    requestAnimationFrame(tick);
  }

  /* ── Center-Out Bi-Directional Slider:
     Slide Right -> Confirm | Slide Left -> Cancel ── */
  function biSliderHTML({ cancelLabel = 'Hủy', confirmLabel = 'Xác nhận' } = {}) {
    return `
      <div class="bi-slider" data-bislider="1">
        <div class="bi-fill-left"></div>
        <div class="bi-fill-right"></div>
        <span class="bi-side bi-side-l"><i class="fa-solid fa-xmark"></i> ${cancelLabel}</span>
        <div class="bi-knob"><i class="fa-solid fa-arrows-left-right"></i></div>
        <span class="bi-side bi-side-r">${confirmLabel} <i class="fa-solid fa-check"></i></span>
      </div>
    `;
  }

  function bindBiSlider(container, { onConfirm, onCancel } = {}) {
    if (!container) return;
    const knob = container.querySelector('.bi-knob');
    const fillL = container.querySelector('.bi-fill-left');
    const fillR = container.querySelector('.bi-fill-right');
    if (!knob) return;

    let dragging = false;
    let locked = false;
    let startX = 0;
    let dx = 0;
    let crossed = null;

    const getMaxOffset = () => Math.max(48, (container.clientWidth || 300) / 2 - (knob.offsetWidth || 40) / 2 - 4);

    const reset = () => {
      dx = 0;
      crossed = null;
      container.classList.remove('dragging', 'is-confirm', 'is-cancel');
      knob.style.transform = 'translateX(0px)';
      if (fillL) fillL.style.width = '0%';
      if (fillR) fillR.style.width = '0%';
    };

    const detachWin = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    const onDown = (e) => {
      if (locked) return;
      dragging = true;
      startX = e.clientX ?? 0;
      dx = 0;
      crossed = null;
      container.classList.add('dragging');
      if (knob.setPointerCapture && e.pointerId !== undefined) {
        try { knob.setPointerCapture(e.pointerId); } catch (_) {}
      }
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };

    const onMove = (e) => {
      if (!dragging || locked) return;
      const max = getMaxOffset();
      dx = Math.max(-max, Math.min(max, (e.clientX ?? 0) - startX));
      knob.style.transform = `translateX(${dx}px)`;

      const pct = Math.min(50, (Math.abs(dx) / max) * 50);
      if (dx > 0) {
        if (fillR) fillR.style.width = `${pct}%`;
        if (fillL) fillL.style.width = '0%';
        const isConf = dx >= max * 0.72;
        container.classList.toggle('is-confirm', isConf);
        container.classList.remove('is-cancel');
        if (isConf && crossed !== 'R') { crossed = 'R'; FM.sound.tap(); }
        else if (!isConf && crossed === 'R') crossed = null;
      } else if (dx < 0) {
        if (fillL) fillL.style.width = `${pct}%`;
        if (fillR) fillR.style.width = '0%';
        const isCanc = dx <= -max * 0.72;
        container.classList.toggle('is-cancel', isCanc);
        container.classList.remove('is-confirm');
        if (isCanc && crossed !== 'L') { crossed = 'L'; FM.sound.tap(); }
        else if (!isCanc && crossed === 'L') crossed = null;
      } else {
        if (fillL) fillL.style.width = '0%';
        if (fillR) fillR.style.width = '0%';
        container.classList.remove('is-confirm', 'is-cancel');
      }
    };

    const onUp = async () => {
      detachWin();
      if (!dragging || locked) return;
      dragging = false;
      container.classList.remove('dragging');
      const max = getMaxOffset();

      if (dx >= max * 0.72) {
        locked = true;
        knob.style.transform = `translateX(${max}px)`;
        if (fillR) fillR.style.width = '50%';
        const ok = await onConfirm?.();
        if (ok === false) {
          locked = false;
          reset();
        }
      } else if (dx <= -max * 0.72) {
        locked = true;
        knob.style.transform = `translateX(-${max}px)`;
        if (fillL) fillL.style.width = '50%';
        onCancel ? onCancel() : FM.sheet.close();
      } else {
        reset();
      }
    };

    knob.addEventListener('pointerdown', onDown);
  }

  /* ── Right-to-Left Confirm Slider (Knob starts at Right -> Drag Left to Save) ── */
  function rtlSliderHTML({ label = 'Kéo sang trái để lưu', readyLabel = 'Thả để hoàn tất' } = {}) {
    return `
      <div class="rtl-slider" data-rtlslider="1" data-label="${label}" data-ready="${readyLabel}">
        <div class="rtl-fill"></div>
        <span class="rtl-label"><i class="fa-solid fa-angles-left"></i> ${label}</span>
        <div class="rtl-knob"><i class="fa-solid fa-arrow-left"></i></div>
      </div>
    `;
  }

  function bindRtlSlider(container, { onConfirm } = {}) {
    if (!container) return;
    const knob = container.querySelector('.rtl-knob');
    const fill = container.querySelector('.rtl-fill');
    const lbl = container.querySelector('.rtl-label');
    if (!knob) return;

    const baseLabel = container.dataset.label || 'Kéo sang trái để lưu';
    const readyLabel = container.dataset.ready || 'Thả để hoàn tất';

    let dragging = false;
    let locked = false;
    let startX = 0;
    let dx = 0;
    let crossed = false;

    const getMaxSlide = () => Math.max(80, (container.clientWidth || 300) - (knob.offsetWidth || 44) - 8);

    const reset = () => {
      dx = 0;
      crossed = false;
      container.classList.remove('dragging', 'is-ready');
      knob.style.transform = 'translateX(0px)';
      if (fill) fill.style.width = '48px';
      if (lbl) lbl.innerHTML = `<i class="fa-solid fa-angles-left"></i> ${baseLabel}`;
    };

    const detachWin = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      window.removeEventListener('pointercancel', onUp);
    };

    const onDown = (e) => {
      if (locked) return;
      dragging = true;
      startX = e.clientX ?? 0;
      dx = 0;
      crossed = false;
      container.classList.add('dragging');
      if (knob.setPointerCapture && e.pointerId !== undefined) {
        try { knob.setPointerCapture(e.pointerId); } catch (_) {}
      }
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', onUp);
    };

    const onMove = (e) => {
      if (!dragging || locked) return;
      const max = getMaxSlide();
      dx = Math.max(-max, Math.min(0, (e.clientX ?? 0) - startX));
      knob.style.transform = `translateX(${dx}px)`;

      const pct = Math.min(100, Math.max(14, (Math.abs(dx) / max) * 86 + 14));
      if (fill) fill.style.width = `${pct}%`;

      const ready = Math.abs(dx) >= max * 0.78;
      container.classList.toggle('is-ready', ready);
      if (ready && !crossed) {
        crossed = true;
        FM.sound.tap();
        if (lbl) lbl.innerHTML = `<i class="fa-solid fa-check"></i> ${readyLabel}`;
      } else if (!ready && crossed) {
        crossed = false;
        if (lbl) lbl.innerHTML = `<i class="fa-solid fa-angles-left"></i> ${baseLabel}`;
      }
    };

    const onUp = async () => {
      detachWin();
      if (!dragging || locked) return;
      dragging = false;
      container.classList.remove('dragging');
      const max = getMaxSlide();

      if (Math.abs(dx) >= max * 0.78) {
        locked = true;
        knob.style.transform = `translateX(-${max}px)`;
        if (fill) fill.style.width = '100%';
        try {
          const ok = await onConfirm?.();
          if (ok === false) {
            locked = false;
            reset();
          }
        } catch (_) {
          locked = false;
          reset();
        }
      } else {
        reset();
      }
    };

    knob.addEventListener('pointerdown', onDown);
  }

  /* ── Interactive Apple Card 3D Specular Tilt ── */
  function bindTitaniumTilt(scope = document) {
    scope?.querySelectorAll?.('.card-titanium').forEach((card) => {
      const update = (e) => {
        const rect = card.getBoundingClientRect?.();
        if (!rect || !rect.width || !rect.height) return;
        const px = Math.max(0, Math.min(1, ((e.clientX ?? rect.left) - rect.left) / rect.width));
        const py = Math.max(0, Math.min(1, ((e.clientY ?? rect.top) - rect.top) / rect.height));
        const ry = (px - 0.5) * 6;
        const rx = (0.5 - py) * 5;
        card.classList.add('tilting');
        card.style.setProperty('--rx', `${rx.toFixed(2)}deg`);
        card.style.setProperty('--ry', `${ry.toFixed(2)}deg`);
        card.style.setProperty('--mx', `${Math.round(px * 100)}%`);
        card.style.setProperty('--my', `${Math.round(py * 100)}%`);
      };
      const reset = () => {
        card.classList.remove('tilting');
        card.style.setProperty('--rx', '0deg');
        card.style.setProperty('--ry', '0deg');
        card.style.setProperty('--mx', '86%');
        card.style.setProperty('--my', '16%');
      };
      card.addEventListener('pointermove', update);
      card.addEventListener('pointerleave', reset);
      card.addEventListener('pointerup', reset);
      card.addEventListener('pointercancel', reset);
    });
  }

  /* ── Staggered Spring Page Reveal ── */
  function staggerEntrance(scope = document) {
    const stack = scope?.querySelector?.('.flex.col');
    if (!stack) return;
    if (typeof window.anime === 'function') {
      const items = stack.querySelectorAll(':scope > *');
      if (items?.length) {
        window.anime({
          targets: items,
          translateY: [10, 0],
          opacity: [0, 1],
          duration: 360,
          delay: window.anime.stagger(32),
          easing: 'easeOutQuart'
        });
        return;
      }
    }
    stack.classList.add('stagger-in');
  }

  function wrapCanvasText(ctx, text, maxW) {
    const words = String(text || '').split(/\s+/).filter(Boolean);
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? `${line} ${w}` : w;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines.slice(0, 2);
  }

  function formatShortStreet(full) {
    const raw = String(full || '').split(',')[0].trim();
    if (!raw) return 'Vị trí';
    if (/^-?\d+(\.\d+)?$/.test(raw)) return 'Bản đồ';
    if (raw.length <= 13) return raw;
    const words = raw.split(/\s+/).filter(Boolean);
    if (words.length >= 3 && /\d/.test(words[0])) {
      return `${words[0]} ${words.slice(1).map((w) => w[0].toUpperCase()).join('.')}`;
    }
    if (words.length >= 3) {
      return `${words[0]} ${words.slice(1).map((w) => w[0].toUpperCase()).join('.')}`;
    }
    return raw.slice(0, 12);
  }

  function fetchCorsMapTile(lat, lng, zoom = 15) {
    return new Promise((resolve) => {
      if (!isFinite(lat) || !isFinite(lng) || typeof Image === 'undefined') {
        resolve(null);
        return;
      }
      const n = Math.pow(2, zoom);
      const xExact = ((lng + 180) / 360) * n;
      const latRad = (lat * Math.PI) / 180;
      const yExact = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
      const tileX = Math.floor(xExact);
      const tileY = Math.floor(yExact);
      const fracX = xExact - tileX;
      const fracY = yExact - tileY;

      const tileImg = new Image();
      tileImg.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), 1600);
      tileImg.onload = () => { clearTimeout(timer); resolve({ img: tileImg, fracX, fracY }); };
      tileImg.onerror = () => { clearTimeout(timer); resolve(null); };
      tileImg.src = `https://tile.openstreetmap.org/${zoom}/${tileX}/${tileY}.png`;
    });
  }

  function drawCanvasVectorIcon(ctx, type, x, y, s, color = '#fff') {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = Math.max(1.2, 1.35 * s);
    if (type === 'clock') {
      const r = 4.2 * s;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y - r * 0.55);
      ctx.moveTo(x, y);
      ctx.lineTo(x + r * 0.45, y + r * 0.25);
      ctx.stroke();
    } else if (type === 'pin') {
      const r = 3.8 * s;
      ctx.beginPath();
      ctx.arc(x, y - r * 0.35, r, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.lineTo(x, y + r * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#0B1018';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.35, r * 0.38, 0, Math.PI * 2);
      ctx.fill();
    } else if (type === 'gpin') {
      const r = 3.6 * s;
      ctx.fillStyle = '#EA4335';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.35, r, Math.PI * 0.15, Math.PI * 0.85, true);
      ctx.lineTo(x, y + r * 1.15);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#4285F4';
      ctx.beginPath();
      ctx.arc(x, y - r * 0.35, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function renderShowcaseCanvas(imgSource, { catLabel, amtLabel, amtColor, dateLine, addrLabel, shortStreet, walletLine, hasCoords, mapTile }) {
    const nw = imgSource.naturalWidth || imgSource.width || 1080;
    const nh = imgSource.naturalHeight || imgSource.height || 1440;
    const targetW = Math.max(960, Math.min(1440, nw));
    const ratio = Math.max(0.75, Math.min(1.78, nh / nw));
    const targetH = Math.round(targetW * ratio);
    const s = targetW / 380;

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;
    const ctx = canvas.getContext('2d');

    // 1. Background cover photo
    const imgRatio = nw / nh;
    const boxRatio = targetW / targetH;
    let sx = 0, sy = 0, sw = nw, sh = nh;
    if (imgRatio > boxRatio) {
      sw = nh * boxRatio;
      sx = (nw - sw) / 2;
    } else {
      sh = nw / boxRatio;
      sy = (nh - sh) / 2;
    }
    ctx.drawImage(imgSource, sx, sy, sw, sh, 0, 0, targetW, targetH);

    // 2. Top & subtle bottom scrim gradients
    const topGrad = ctx.createLinearGradient(0, 0, 0, targetH * 0.38);
    topGrad.addColorStop(0, 'rgba(5, 7, 11, 0.78)');
    topGrad.addColorStop(0.65, 'rgba(5, 7, 11, 0.28)');
    topGrad.addColorStop(1, 'rgba(5, 7, 11, 0)');
    ctx.fillStyle = topGrad;
    ctx.fillRect(0, 0, targetW, targetH * 0.38);

    const botGrad = ctx.createLinearGradient(0, targetH * 0.78, 0, targetH);
    botGrad.addColorStop(0, 'rgba(5, 7, 11, 0)');
    botGrad.addColorStop(1, 'rgba(5, 7, 11, 0.50)');
    ctx.fillStyle = botGrad;
    ctx.fillRect(0, targetH * 0.78, targetW, targetH * 0.22);

    const pad = Math.round(14 * s);

    // 3. Top-Right Telemetry HUD (Right-aligned)
    const rx = targetW - pad;
    let ry = Math.round(14 * s);

    const pillFs = Math.round(10 * s);
    const pillFont = `700 ${pillFs}px system-ui, -apple-system, sans-serif`;
    ctx.font = pillFont;
    const dotGap = Math.round(12 * s);
    const chipW = Math.round(ctx.measureText(catLabel).width + 20 * s + dotGap);
    const chipH = Math.round(4.5 * s * 2 + pillFs * 1.15);
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.66)';
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(rx - chipW, ry, chipW, chipH, chipH / 2);
    else ctx.rect(rx - chipW, ry, chipW, chipH);
    ctx.fill();
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(rx - chipW + Math.round(13 * s), ry + chipH / 2, Math.round(2.5 * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(catLabel, rx - chipW + Math.round(20 * s), ry + chipH / 2 + 0.5);
    ctx.restore();
    ry += Math.round(28 * s);

    // Price (right-aligned)
    ctx.save();
    ctx.font = `800 ${Math.round(24 * s)}px system-ui, -apple-system, sans-serif`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
    ctx.shadowBlur = Math.round(10 * s);
    ctx.fillStyle = amtColor;
    ctx.fillText(amtLabel, rx, ry);
    ctx.restore();
    ry += Math.round(29 * s);

    // Date & Time with clock icon (right-aligned)
    const metaFs = Math.round(10.5 * s);
    const metaFont = `600 ${metaFs}px system-ui, -apple-system, sans-serif`;
    ctx.save();
    ctx.font = metaFont;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    ctx.shadowColor = 'rgba(0, 0, 0, 0.72)';
    ctx.shadowBlur = Math.round(6 * s);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.95)';
    const dateTw = ctx.measureText(dateLine).width;
    drawCanvasVectorIcon(ctx, 'clock', rx - dateTw - Math.round(10 * s), ry + Math.round(5.5 * s), s, 'rgba(255,255,255,0.92)');
    ctx.fillText(dateLine, rx, ry);
    ry += Math.round(16 * s);

    // Full Address with red pin icon on line 1 (right-aligned, max 2 lines)
    if (addrLabel) {
      const addrLines = wrapCanvasText(ctx, addrLabel, Math.round(220 * s));
      addrLines.forEach((ln, idx) => {
        if (idx === 0) {
          const lineW = ctx.measureText(ln).width;
          drawCanvasVectorIcon(ctx, 'pin', rx - lineW - Math.round(9 * s), ry + Math.round(5.5 * s), s, '#FB7185');
        }
        ctx.fillText(ln, rx, ry);
        ry += Math.round(14 * s);
      });
    }
    if (walletLine) {
      ctx.font = `600 ${Math.round(9 * s)}px system-ui, -apple-system, sans-serif`;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.76)';
      ctx.fillText(walletLine, rx, ry + Math.round(1 * s));
    }
    ctx.restore();

    // 4. Bottom-Left FINMASTER Equalizer Pill
    const wmFs = Math.round(9.5 * s);
    const wmFont = `800 ${wmFs}px system-ui, -apple-system, sans-serif`;
    ctx.font = wmFont;
    const barsW = Math.round(15 * s);
    const bw = Math.round(ctx.measureText('FINMASTER').width + Math.round(22 * s) + barsW);
    const bh = Math.round(Math.round(6 * s) * 2 + wmFs * 1.15);
    const bx = pad;
    const by = targetH - pad - bh;
    ctx.save();
    ctx.fillStyle = 'rgba(15, 23, 42, 0.72)';
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = Math.max(1, 1 * s);
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, Math.round(12 * s));
    else ctx.rect(bx, by, bw, bh);
    ctx.fill();
    ctx.stroke();

    // 3 vertical equalizer bars
    const barBaseY = by + bh / 2 + Math.round(5 * s);
    const barHeights = [5 * s, 10 * s, 7 * s];
    barHeights.forEach((bht, idx) => {
      ctx.fillStyle = '#FFFFFF';
      const barX = bx + Math.round(11 * s + idx * 4.2 * s);
      const rW = Math.max(2, Math.round(2.2 * s));
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(barX, barBaseY - bht, rW, bht, rW / 2);
      else ctx.rect(barX, barBaseY - bht, rW, bht);
      ctx.fill();
    });

    ctx.fillStyle = '#FFFFFF';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('FINMASTER', bx + Math.round(11 * s) + barsW, by + bh / 2 + 0.5);
    ctx.restore();

    // 5. Bottom-Right Mini-Map Card with Photo Pin Marker & White Street Pill
    if (hasCoords || addrLabel) {
      const mw = Math.round(108 * s);
      const mh = Math.round(114 * s);
      const mx = targetW - pad - mw;
      const my = targetH - pad - mh;
      const mr = Math.round(16 * s);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.48)';
      ctx.shadowBlur = Math.round(20 * s);
      ctx.fillStyle = '#EFECE6';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(mx, my, mw, mh, mr);
      else ctx.rect(mx, my, mw, mh);
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(mx, my, mw, mh, mr);
      else ctx.rect(mx, my, mw, mh);
      ctx.clip();

      if (mapTile?.img) {
        ctx.drawImage(mapTile.img, mx, my, mw, mh);
      } else {
        // Stylized pastel offline map fallback
        ctx.fillStyle = '#F2EFE9';
        ctx.fillRect(mx, my, mw, mh);
        ctx.fillStyle = '#D9EAD3';
        ctx.fillRect(mx + mw * 0.52, my + mh * 0.08, mw * 0.4, mh * 0.28);
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = Math.max(2, 3.2 * s);
        for (let g = 0.22; g <= 0.82; g += 0.25) {
          ctx.beginPath();
          ctx.moveTo(mx, my + mh * g);
          ctx.lineTo(mx + mw, my + mh * (g - 0.1));
          ctx.moveTo(mx + mw * g, my);
          ctx.lineTo(mx + mw * (g + 0.08), my + mh);
          ctx.stroke();
        }
      }

      // iPhone-style square photo thumbnail marker + orange top category circle
      const fx = mapTile?.fracX !== undefined ? Math.max(0.28, Math.min(0.72, mapTile.fracX)) : 0.52;
      const fy = mapTile?.fracY !== undefined ? Math.max(0.28, Math.min(0.50, mapTile.fracY)) : 0.43;
      const thumbSize = Math.round(30 * s);
      const txPos = Math.round(mx + mw * fx - thumbSize / 2);
      const tyPos = Math.round(my + mh * fy - thumbSize / 2);
      const thumbR = Math.round(7 * s);

      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.35)';
      ctx.shadowBlur = Math.round(8 * s);
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(txPos - Math.round(2 * s), tyPos - Math.round(2 * s), thumbSize + Math.round(4 * s), thumbSize + Math.round(4 * s), thumbR + Math.round(1.5 * s));
      else ctx.rect(txPos - Math.round(2 * s), tyPos - Math.round(2 * s), thumbSize + Math.round(4 * s), thumbSize + Math.round(4 * s));
      ctx.fill();
      ctx.restore();

      ctx.save();
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(txPos, tyPos, thumbSize, thumbSize, thumbR);
      else ctx.rect(txPos, tyPos, thumbSize, thumbSize);
      ctx.clip();
      const thumbCrop = Math.min(nw, nh);
      ctx.drawImage(imgSource, (nw - thumbCrop) / 2, (nh - thumbCrop) / 2, thumbCrop, thumbCrop, txPos, tyPos, thumbSize, thumbSize);
      ctx.restore();

      // Orange category pin badge overlapping top of photo thumbnail
      const catR = Math.round(8.5 * s);
      const catCx = txPos + thumbSize / 2;
      const catCy = tyPos - Math.round(3 * s);
      ctx.save();
      ctx.fillStyle = '#F97316';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.5, 1.5 * s);
      ctx.beginPath();
      ctx.arc(catCx, catCy, catR, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(catCx, catCy, catR * 0.36, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Floating White Street Pill near bottom inside mini-map card
      const mpX = mx + Math.round(6 * s);
      const mpW = mw - Math.round(12 * s);
      const mpH = Math.round(20 * s);
      const mpY = my + mh - mpH - Math.round(6 * s);
      ctx.save();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.24)';
      ctx.shadowBlur = Math.round(8 * s);
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(mpX, mpY, mpW, mpH, mpH / 2);
      else ctx.rect(mpX, mpY, mpW, mpH);
      ctx.fill();
      ctx.restore();

      const streetTxt = shortStreet || formatShortStreet(addrLabel);
      const stFs = Math.round(8.8 * s);
      ctx.font = `800 ${stFs}px system-ui, -apple-system, sans-serif`;
      const stW = Math.min(mpW - Math.round(22 * s), ctx.measureText(streetTxt).width);
      const contentStartX = mx + mw / 2 - (stW + Math.round(10 * s)) / 2;
      drawCanvasVectorIcon(ctx, 'gpin', contentStartX + Math.round(3 * s), mpY + mpH / 2, s * 0.92, '#EA4335');
      ctx.fillStyle = '#111827';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(streetTxt, contentStartX + Math.round(11 * s), mpY + mpH / 2 + 0.5, mpW - Math.round(20 * s));

      ctx.restore();

      // Crisp white card border
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.94)';
      ctx.lineWidth = Math.max(2, 2 * s);
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(mx, my, mw, mh, mr);
      else ctx.rect(mx, my, mw, mh);
      ctx.stroke();
      ctx.restore();
    }

    return canvas;
  }

  /* ── Strava Running-App HUD + Bottom-Right Floating Photo-Pin Mini Map ── */
  function openPhotoShowcase({ src, tx = {} } = {}) {
    if (!src) return;
    const mountHost = document.getElementById('app-viewport') || document.body;
    const cat = FM.util.getCategory(tx.categoryId);
    const wal = FM.util.getWallet(tx.walletId);
    const isInc = tx.type === 'income';
    const isTr = tx.type === 'transfer';
    const sign = isInc ? '+' : isTr ? '' : '-';
    const amtColor = isInc ? '#34D399' : isTr ? '#FFFFFF' : '#FB7185';
    const amtText = `${sign}${FM.util.fmt(tx.amount || 0)}`;
    const dateLine = FM.util.fmtShowcaseDate(tx.date || FM.util.todayISO(), tx.time || '');
    const lat = Number(tx.lat);
    const lng = Number(tx.lng);
    const hasCoords = isFinite(lat) && isFinite(lng) && lat !== 0 && lng !== 0;
    const mapLat = hasCoords ? lat : 10.7769;
    const mapLng = hasCoords ? lng : 106.7009;
    let currentAddr = tx.location || (hasCoords ? `${lat.toFixed(4)}, ${lng.toFixed(4)}` : '');
    const chipLabel = (isTr ? 'Chuyển ví' : cat.name) + (tx.note ? ` · ${tx.note}` : '');
    const walletLine = (isTr && tx.toWalletId)
      ? `${wal.name} → ${FM.util.getWallet(tx.toWalletId).name}`
      : `${wal.name}${tx.isWork ? ' · Đi làm' : ''}`;
    const gPinSvg = '<svg width="10" height="12" viewBox="0 0 24 32" aria-hidden="true"><path d="M12 0C5.37 0 0 5.37 0 12c0 8.5 12 20 12 20s12-11.5 12-20C24 5.37 18.63 0 12 0z" fill="#EA4335"/><path d="M12 0v20s12-11.5 12-20C24 5.37 18.63 0 12 0z" fill="#4285F4" opacity="0.9"/><circle cx="12" cy="11.5" r="4.5" fill="#fff"/></svg>';
    const markerHtml = `
      <div class="psv-photo-pin">
        <div class="psv-marker-cat">${isTr ? '<i class="fa-solid fa-right-left"></i>' : FM.util.renderIcon(cat.emoji, '#fff')}</div>
        <div class="psv-marker-thumb"><img src="${src}" alt="Vị trí"></div>
      </div>
    `;

    const overlay = document.createElement('div');
    overlay.className = 'psv-overlay';
    overlay.innerHTML = `
      <div class="psv-stage">
        <img src="${src}" alt="Ảnh giao dịch" class="psv-img" id="psv-img">
        <div class="psv-scrim"></div>

        <!-- Top-Left Controls -->
        <div class="psv-actions">
          <button type="button" class="psv-act-btn" id="psv-toggle-hud" title="Ẩn/hiện thông số"><i class="fa-regular fa-eye"></i></button>
          <button type="button" class="psv-act-btn" id="psv-dl-btn" title="Tải ảnh trình diễn"><i class="fa-solid fa-download"></i></button>
          <button type="button" class="psv-act-btn" id="psv-close" title="Đóng"><i class="fa-solid fa-xmark"></i></button>
        </div>

        <!-- Top-Right Full Transaction Telemetry HUD -->
        <div class="psv-hud" id="psv-hud">
          <div class="psv-hud-chip">
            ${isTr ? '<i class="fa-solid fa-right-left"></i>' : FM.util.renderIcon(cat.emoji, '#fff')}
            <span class="ellipsis">${chipLabel}</span>
          </div>
          <div class="psv-hud-amt num" style="color:${amtColor}">${amtText}</div>
          <div class="psv-hud-meta"><i class="fa-regular fa-clock"></i> <span>${dateLine}</span></div>
          ${currentAddr ? `
            <div class="psv-hud-meta">
              <i class="fa-solid fa-location-dot" style="color:#FB7185;flex-shrink:0;"></i>
              <span id="psv-hud-addr">${currentAddr}</span>
            </div>
          ` : ''}
          <div class="psv-hud-meta psv-hud-wal">
            <i class="fa-solid fa-wallet"></i> <span>${walletLine}</span>
          </div>
        </div>

        <!-- Bottom-Left FINMASTER Equalizer Badge -->
        <div class="psv-hud-brand">
          <span class="psv-brand-bars"><i></i><i></i><i></i></span>
          <span>FINMASTER</span>
        </div>

        <!-- Bottom-Right Floating White Mini-Map Card + Photo Pin + White Street Pill -->
        ${hasCoords ? `
          <div class="psv-mini-card" id="psv-mini-card">
            <div id="psv-mini-map"></div>
            <div class="map-offline-canvas hidden flex items-c just-c" id="psv-map-offline" style="z-index:2;">
              ${markerHtml}
            </div>
            <a href="https://www.google.com/maps?q=${mapLat},${mapLng}" target="_blank" rel="noopener" class="psv-mini-pill" id="psv-maps-link">
              ${gPinSvg}
              <span id="psv-mini-cap-txt">${formatShortStreet(currentAddr)}</span>
            </a>
          </div>
        ` : ''}
      </div>
    `;
    mountHost.appendChild(overlay);
    requestAnimationFrame(() => overlay.classList.add('open'));

    let miniMap = null;
    const closeViewer = () => {
      FM.sound.tap();
      overlay.classList.remove('open');
      setTimeout(() => {
        try { miniMap?.remove?.(); } catch (_) {}
        overlay.remove();
      }, 240);
    };

    overlay.querySelector('#psv-close')?.addEventListener('click', closeViewer);
    overlay.querySelector('#psv-img')?.addEventListener('click', (e) => e.currentTarget.classList.toggle('fit'));
    overlay.querySelector('#psv-toggle-hud')?.addEventListener('click', (e) => {
      FM.sound.tap();
      const hud = overlay.querySelector('#psv-hud');
      const miniCard = overlay.querySelector('#psv-mini-card');
      const brand = overlay.querySelector('.psv-hud-brand');
      const hidden = hud.classList.toggle('hidden-hud');
      miniCard?.classList.toggle('hidden-hud', hidden);
      brand?.classList.toggle('hidden-hud', hidden);
      e.currentTarget.innerHTML = `<i class="fa-regular ${hidden ? 'fa-eye-slash' : 'fa-eye'}"></i>`;
    });

    overlay.querySelector('#psv-dl-btn')?.addEventListener('click', async () => {
      const btn = overlay.querySelector('#psv-dl-btn');
      const imgEl = overlay.querySelector('#psv-img');
      if (!imgEl) return;
      if (btn) btn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i>';
      try {
        const mapTile = hasCoords ? await fetchCorsMapTile(mapLat, mapLng, 15) : null;
        const exportCanvas = renderShowcaseCanvas(imgEl, {
          catLabel: chipLabel,
          amtLabel: amtText,
          amtColor,
          dateLine,
          addrLabel: currentAddr,
          shortStreet: formatShortStreet(currentAddr),
          walletLine,
          hasCoords,
          mapTile
        });
        const fileName = `finmaster-${tx.date || 'receipt'}.jpg`;
        const triggerDownload = (href) => {
          const a = document.createElement('a');
          a.href = href;
          a.download = fileName;
          document.body.appendChild(a);
          a.click();
          a.remove();
        };
        if (exportCanvas.toBlob) {
          await new Promise((resolve) => {
            exportCanvas.toBlob((blob) => {
              if (blob && typeof URL?.createObjectURL === 'function') {
                const url = URL.createObjectURL(blob);
                triggerDownload(url);
                setTimeout(() => URL.revokeObjectURL(url), 4000);
              } else {
                triggerDownload(exportCanvas.toDataURL('image/jpeg', 0.92));
              }
              resolve();
            }, 'image/jpeg', 0.92);
          });
        } else {
          triggerDownload(exportCanvas.toDataURL('image/jpeg', 0.92));
        }
        FM.sound.success();
        toast('Đã tải ảnh trình diễn');
      } catch (_) {
        FM.sound.error();
        toast('Lỗi xuất ảnh');
      } finally {
        if (btn) btn.innerHTML = '<i class="fa-solid fa-download"></i>';
      }
    });

    if (hasCoords) {
      const mapEl = overlay.querySelector('#psv-mini-map');
      const offEl = overlay.querySelector('#psv-map-offline');
      if (window.L && mapEl) {
        try {
          miniMap = window.L.map(mapEl, { zoomControl: false, attributionControl: false, dragging: false, scrollWheelZoom: false }).setView([mapLat, mapLng], 15);
          const gLayer = window.L.tileLayer('https://mt{s}.google.com/vt/lyrs=m&hl=vi&x={x}&y={y}&z={z}', {
            subdomains: ['0', '1', '2', '3'], maxZoom: 20
          });
          gLayer.on('tileerror', () => offEl?.classList.remove('hidden'));
          gLayer.addTo(miniMap);
          const pinIcon = window.L.divIcon({
            className: '',
            html: markerHtml,
            iconSize: [0, 0]
          });
          window.L.marker([mapLat, mapLng], { icon: pinIcon }).addTo(miniMap);
        } catch (_) {
          offEl?.classList.remove('hidden');
        }
      } else {
        offEl?.classList.remove('hidden');
      }

      const rawCoordRe = /^-?\d+(\.\d+)?\s*,\s*-?\d+(\.\d+)?$/;
      if (!tx.location || rawCoordRe.test(tx.location.trim())) {
        FM.util.reverseGeocode(lat, lng).then((resolved) => {
          if (!resolved) return;
          currentAddr = resolved;
          const hEl = overlay.querySelector('#psv-hud-addr');
          const cEl = overlay.querySelector('#psv-mini-cap-txt');
          if (hEl) hEl.textContent = resolved;
          if (cEl) cEl.textContent = formatShortStreet(resolved);
        });
      }
    }
  }

  FM.micro = {
    toast, countUp, confetti,
    biSliderHTML, bindBiSlider,
    rtlSliderHTML, bindRtlSlider,
    bindTitaniumTilt, staggerEntrance,
    openPhotoShowcase, renderShowcaseCanvas
  };
})(window.FM = window.FM || {});
