/* =========================================================
   FinMaster Component — Directional Gmail Swipe Engine
   - Phải -> Trái: hiện to dần [Sửa] [Xóa]; vuốt dài -> Xóa luôn như Gmail
   - Trái -> Phải: bỏ Sửa/Xóa; kéo dài -> Sửa danh mục luôn
   ========================================================= */
(function (FM) {
  let activeOpenWrap = null;

  function render({ id, type = 'tx', contentHtml, leftLabel = 'Sửa danh mục' }) {
    return `
      <div class="sw-wrap" data-swid="${id}" data-swtype="${type}">
        <div class="sw-tray sw-tray-left">
          <div class="sw-cat-pill">
            <i class="fa-solid fa-tags"></i>
            <span class="sw-cat-txt">${leftLabel}</span>
          </div>
        </div>
        <div class="sw-tray sw-tray-right">
          <button type="button" class="sw-btn sw-btn-edit" data-swact="edit" aria-label="Sửa">
            <i class="fa-solid fa-pen"></i><span>Sửa</span>
          </button>
          <button type="button" class="sw-btn sw-btn-del" data-swact="delete" aria-label="Xóa">
            <i class="fa-solid fa-trash"></i><span class="sw-del-txt">Xóa</span>
          </button>
        </div>
        <div class="sw-content">${contentHtml}</div>
      </div>
    `;
  }

  function closeWrap(wrap) {
    if (!wrap) return;
    const content = wrap.querySelector('.sw-content');
    const leftTray = wrap.querySelector('.sw-tray-left');
    const rightTray = wrap.querySelector('.sw-tray-right');
    const delTxt = wrap.querySelector('.sw-del-txt');
    const catTxt = wrap.querySelector('.sw-cat-txt');

    wrap.classList.remove('open', 'dragging');
    wrap.style.setProperty('--sw-p', '0');
    if (content) content.style.transform = 'translateX(0px)';
    leftTray?.classList.remove('visible', 'ready');
    rightTray?.classList.remove('visible', 'full-del');
    if (delTxt) delTxt.textContent = 'Xóa';
    if (catTxt) catTxt.textContent = 'Sửa danh mục';
    if (activeOpenWrap === wrap) activeOpenWrap = null;
  }

  function animateDelete(wrap, cb) {
    const content = wrap.querySelector('.sw-content');
    if (content) {
      content.style.transition = 'transform 0.2s ease';
      content.style.transform = 'translateX(-110%)';
    }
    wrap.classList.add('removing');
    FM.sound.del();
    setTimeout(() => cb?.(), 210);
  }

  function bindAll(rootEl, handlers = {}) {
    if (!rootEl) return;
    const SNAP_OPEN_PX = 110;
    const SNAP_THRESHOLD = 46;
    const LEFT_ACTION_THRESHOLD = 86;

    rootEl.querySelectorAll('.sw-wrap').forEach((wrap) => {
      const content = wrap.querySelector('.sw-content');
      const leftTray = wrap.querySelector('.sw-tray-left');
      const rightTray = wrap.querySelector('.sw-tray-right');
      const delTxt = wrap.querySelector('.sw-del-txt');
      const catTxt = wrap.querySelector('.sw-cat-txt');
      const itemId = Number(wrap.dataset.swid);
      const itemType = wrap.dataset.swtype;

      let startX = 0;
      let startY = 0;
      let baseOffset = 0;
      let currentDx = 0;
      let tracking = false;
      let horizontalLock = null;
      let moved = false;
      let crossedFullDel = false;
      let crossedLeftReady = false;

      const getFullDelThreshold = () => {
        const w = wrap.clientWidth || 320;
        return Math.max(168, Math.round(w * 0.52));
      };

      const applyVisual = (dx) => {
        const fullDelPx = getFullDelThreshold();
        const maxRightPull = Math.max(220, fullDelPx + 45);
        const allowLeftAction = typeof handlers.onEditCategory === 'function';
        const clamped = Math.max(-maxRightPull, Math.min(allowLeftAction ? 155 : 0, dx));
        content.style.transform = `translateX(${clamped}px)`;

        if (clamped < -4) {
          // Swiping Right -> Left
          rightTray.classList.add('visible');
          leftTray.classList.remove('visible', 'ready');
          const p = Math.min(1, Math.abs(clamped) / SNAP_OPEN_PX);
          wrap.style.setProperty('--sw-p', p.toFixed(3));

          const isFullDel = clamped <= -fullDelPx;
          rightTray.classList.toggle('full-del', isFullDel);
          if (delTxt) delTxt.textContent = isFullDel ? 'Thả để xóa' : 'Xóa';

          if (isFullDel && !crossedFullDel) {
            crossedFullDel = true;
            FM.sound.warn();
          } else if (!isFullDel && crossedFullDel) {
            crossedFullDel = false;
            FM.sound.tap();
          }
        } else if (clamped > 4) {
          // Swiping Left -> Right (Category action only)
          leftTray.classList.add('visible');
          rightTray.classList.remove('visible', 'full-del');
          const p = Math.min(1, clamped / LEFT_ACTION_THRESHOLD);
          wrap.style.setProperty('--sw-p', p.toFixed(3));

          const isReady = clamped >= LEFT_ACTION_THRESHOLD;
          leftTray.classList.toggle('ready', isReady);
          if (catTxt) catTxt.textContent = isReady ? 'Thả để sửa danh mục' : 'Sửa danh mục';

          if (isReady && !crossedLeftReady) {
            crossedLeftReady = true;
            FM.sound.tap();
          } else if (!isReady && crossedLeftReady) {
            crossedLeftReady = false;
          }
        } else {
          leftTray.classList.remove('visible', 'ready');
          rightTray.classList.remove('visible', 'full-del');
          wrap.style.setProperty('--sw-p', '0');
        }
      };

      content.addEventListener('pointerdown', (e) => {
        if (e.button && e.button !== 0) return;
        if (e.target.closest('button, a, input, [data-txphoto]')) return;
        if (activeOpenWrap && activeOpenWrap !== wrap) closeWrap(activeOpenWrap);
        tracking = true;
        horizontalLock = null;
        moved = false;
        crossedFullDel = false;
        crossedLeftReady = false;
        startX = e.clientX;
        startY = e.clientY;
        const m = content.style.transform.match(/-?\d+(\.\d+)?/);
        baseOffset = m ? Number(m[0]) : 0;
        currentDx = baseOffset;
        wrap.classList.add('dragging');
        if (content.setPointerCapture) {
          try { content.setPointerCapture(e.pointerId); } catch (_) {}
        }
      });

      content.addEventListener('pointermove', (e) => {
        if (!tracking) return;
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        if (horizontalLock === null) {
          if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
            horizontalLock = Math.abs(dx) > Math.abs(dy);
            if (!horizontalLock) {
              tracking = false;
              wrap.classList.remove('dragging');
              return;
            }
          } else {
            return;
          }
        }
        moved = true;
        currentDx = baseOffset + dx;
        applyVisual(currentDx);
      });

      const finish = () => {
        if (!tracking) return;
        tracking = false;
        wrap.classList.remove('dragging');

        if (!moved) {
          if (wrap.classList.contains('open')) closeWrap(wrap);
          else handlers.onTap?.(itemId, itemType);
          return;
        }

        const fullDelPx = getFullDelThreshold();

        // 1. Long swipe Right -> Left: Instant Gmail Delete!
        if (currentDx <= -fullDelPx) {
          animateDelete(wrap, () => handlers.onDelete?.(itemId, itemType));
          return;
        }

        // 2. Medium swipe Right -> Left: Snap open [Sửa] & [Xóa]
        if (currentDx <= -SNAP_THRESHOLD) {
          wrap.classList.add('open');
          wrap.style.setProperty('--sw-p', '1');
          content.style.transform = `translateX(-${SNAP_OPEN_PX}px)`;
          rightTray.classList.add('visible');
          rightTray.classList.remove('full-del');
          leftTray.classList.remove('visible', 'ready');
          if (delTxt) delTxt.textContent = 'Xóa';
          activeOpenWrap = wrap;
          FM.sound.tap();
          return;
        }

        // 3. Long swipe Left -> Right: Open Category Edit directly!
        if (typeof handlers.onEditCategory === 'function' && currentDx >= LEFT_ACTION_THRESHOLD) {
          closeWrap(wrap);
          FM.sound.tap();
          handlers.onEditCategory(itemId, itemType);
          return;
        }

        // 4. Short swipe either way: Spring back closed
        closeWrap(wrap);
      };

      content.addEventListener('pointerup', finish);
      content.addEventListener('pointercancel', finish);

      wrap.querySelectorAll('[data-swact="edit"]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          FM.sound.tap();
          closeWrap(wrap);
          handlers.onEdit?.(itemId, itemType);
        });
      });

      wrap.querySelectorAll('[data-swact="delete"]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          closeWrap(wrap);
          animateDelete(wrap, () => handlers.onDelete?.(itemId, itemType));
        });
      });

      wrap.querySelectorAll('[data-txphoto]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          FM.sound.tap();
          FM.pages.transactions?.openPhotoForTx?.(Number(btn.dataset.txphoto));
        });
      });
    });
  }

  FM.swipeRow = { render, bindAll, closeWrap };
})(window.FM = window.FM || {});
