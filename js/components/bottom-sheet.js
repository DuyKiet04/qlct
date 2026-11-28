/* =========================================================
   FinMaster Component — Universal Bottom Sheet (True Bottom-Pinned)
   ========================================================= */
(function (FM) {
  const MODE_HEIGHTS = {
    compact: 'auto',
    medium:  '68%',
    full:    '92%',
    multi:   '62%'
  };
  const MULTI_SNAPS = [34, 62, 92];

  let stack = [];
  let rootEl = null;

  function ensureRoot() {
    if (!rootEl) rootEl = document.getElementById('ubs-root');
    return rootEl;
  }

  function updateParallax() {
    const shell = document.getElementById('app-shell');
    if (shell) shell.classList.toggle('parallaxed', stack.length > 0);
  }

  function open({ title = '', mode = 'medium', html = '', footerHtml = '', headerExtra = '', onMount = null, onClose = null } = {}) {
    const root = ensureRoot();
    if (!root) return null;

    const initialHeight = MODE_HEIGHTS[mode] || '68%';
    const layer = document.createElement('div');
    layer.className = 'ubs-layer active';
    layer.innerHTML = `
      <div class="ubs-backdrop"></div>
      <div class="ubs-sheet" role="dialog" aria-modal="true" style="--sheet-h:${initialHeight}">
        <div class="ubs-drag-zone">
          <div class="ubs-pill"></div>
          <div class="ubs-head">
            <div class="ubs-title">${title}</div>
            <div class="flex items-c g-6">
              ${headerExtra}
              <button type="button" class="ubs-close" aria-label="Đóng"><i class="fa-solid fa-xmark"></i></button>
            </div>
          </div>
        </div>
        <div class="ubs-body">${html}</div>
        ${footerHtml ? `<div class="ubs-footer">${footerHtml}</div>` : ''}
      </div>
    `;
    root.appendChild(layer);

    const backdrop = layer.querySelector('.ubs-backdrop');
    const sheet = layer.querySelector('.ubs-sheet');
    const dragZone = layer.querySelector('.ubs-drag-zone');
    const bodyEl = layer.querySelector('.ubs-body');
    const footerEl = layer.querySelector('.ubs-footer');
    const closeBtn = layer.querySelector('.ubs-close');

    const entry = { layer, backdrop, sheet, mode, currentPct: parseInt(initialHeight, 10) || 62, onClose };
    stack.push(entry);
    updateParallax();
    FM.sound.sheetOpen();

    requestAnimationFrame(() => {
      backdrop.classList.add('open');
      sheet.classList.add('open');
    });

    const dismiss = () => close(entry);
    backdrop.addEventListener('click', dismiss);
    closeBtn.addEventListener('click', () => { FM.sound.tap(); dismiss(); });

    let startY = 0;
    let startTime = 0;
    let lastDelta = 0;
    let dragging = false;

    const onPointerDown = (e) => {
      if (e.target.closest('button, input, select, textarea')) return;
      dragging = true;
      startY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
      startTime = performance.now();
      lastDelta = 0;
      sheet.classList.add('dragging');
    };

    const onPointerMove = (e) => {
      if (!dragging) return;
      const curY = e.clientY ?? e.touches?.[0]?.clientY ?? 0;
      let delta = curY - startY;
      if (delta < 0) delta = delta * 0.18; // soft upward resistance
      lastDelta = delta;
      sheet.style.transform = `translateY(${Math.max(-24, delta)}px)`;
      const h = sheet.offsetHeight || 400;
      backdrop.style.opacity = String(Math.max(0, Math.min(1, 1 - delta / h)));
    };

    const onPointerUp = () => {
      if (!dragging) return;
      dragging = false;
      sheet.classList.remove('dragging');
      sheet.style.transform = '';
      backdrop.style.opacity = '';

      const elapsed = Math.max(1, performance.now() - startTime);
      const velocity = lastDelta / elapsed;
      const h = sheet.offsetHeight || 400;

      if ((velocity > 0.55 && lastDelta > 40) || lastDelta > h * 0.36) {
        dismiss();
        return;
      }

      if (mode === 'multi') {
        if (lastDelta < -45) {
          const next = MULTI_SNAPS.find((s) => s > entry.currentPct) || 92;
          entry.currentPct = next;
          sheet.style.setProperty('--sheet-h', `${next}%`);
        } else if (lastDelta > 45) {
          const prev = [...MULTI_SNAPS].reverse().find((s) => s < entry.currentPct);
          if (!prev) { dismiss(); return; }
          entry.currentPct = prev;
          sheet.style.setProperty('--sheet-h', `${prev}%`);
        }
      }
      FM.sound.tap();
    };

    dragZone.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let bodyStartY = 0;
    bodyEl.addEventListener('touchstart', (e) => {
      bodyStartY = bodyEl.scrollTop <= 0 ? e.touches[0].clientY : -1;
    }, { passive: true });
    bodyEl.addEventListener('touchmove', (e) => {
      if (bodyStartY < 0 || bodyEl.scrollTop > 0) return;
      const dy = e.touches[0].clientY - bodyStartY;
      if (dy > 10 && !dragging) {
        dragging = true;
        startY = bodyStartY;
        startTime = performance.now();
        sheet.classList.add('dragging');
      }
      if (dragging) onPointerMove(e);
    }, { passive: true });
    bodyEl.addEventListener('touchend', () => {
      if (dragging) onPointerUp();
      bodyStartY = -1;
    }, { passive: true });

    entry.cleanupListeners = () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };

    if (typeof onMount === 'function') {
      onMount(bodyEl, footerEl, entry);
    }
    FM.micro?.bindLiquidSegs?.(bodyEl);
    return entry;
  }

  function close(targetEntry = null) {
    const entry = targetEntry || stack[stack.length - 1];
    if (!entry) return;
    const idx = stack.indexOf(entry);
    if (idx === -1) return;
    stack.splice(idx, 1);

    FM.sound.sheetClose();
    entry.cleanupListeners?.();
    entry.backdrop.classList.remove('open');
    entry.sheet.classList.remove('open');
    updateParallax();

    setTimeout(() => {
      entry.layer.remove();
      entry.onClose?.();
    }, 320);
  }

  function closeAll() {
    while (stack.length > 0) close(stack[stack.length - 1]);
  }

  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', () => {
      const top = stack[stack.length - 1];
      if (!top) return;
      const diff = window.innerHeight - window.visualViewport.height;
      const body = top.layer.querySelector('.ubs-body');
      if (body) body.style.paddingBottom = diff > 80 ? `${diff + 16}px` : '';
    });
  }

  FM.sheet = { open, close, closeAll };
})(window.FM = window.FM || {});
