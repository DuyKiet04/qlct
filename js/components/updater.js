/* =========================================================
   FinMaster Auto-Updater — Service Worker Version & Reload UI
   ========================================================= */
(function (FM) {
  const APP_VERSION = '3.1.5';
  const CHECK_INTERVAL_MS = 15 * 60 * 1000;
  const RESUME_THROTTLE_MS = 30 * 1000;

  let swReg = null;
  let waitingWorker = null;
  let detectedVersion = null;
  let dismissedThisSession = false;
  let reloading = false;
  let checkInFlight = null;
  let lastCheckAt = 0;

  function triggerReload() {
    if (reloading) return;
    reloading = true;
    try { FM.store?.savePrefs?.({}); } catch (_) {}
    window.location.reload();
  }

  function dismissBanner() {
    dismissedThisSession = true;
    const el = document.getElementById('fm-upd-banner');
    if (!el) return;
    el.classList.add('is-hiding');
    setTimeout(() => { el.remove?.(); }, 230);
  }

  function applyUpdate() {
    const applyBtn = document.getElementById('upd-apply-btn');
    if (applyBtn) {
      applyBtn.disabled = true;
      applyBtn.innerHTML = '<i class="fa-solid fa-spinner fa-spin"></i> Đang tải';
    }
    if (waitingWorker) {
      navigator.serviceWorker?.addEventListener?.('controllerchange', triggerReload, { once: true });
      try {
        waitingWorker.postMessage({ type: 'SKIP_WAITING' });
      } catch (_) {
        triggerReload();
        return;
      }
      setTimeout(triggerReload, 1400);
      return;
    }
    triggerReload();
  }

  function showUpdateBanner(opts = {}) {
    if (opts.worker) waitingWorker = opts.worker;
    if (opts.version) detectedVersion = opts.version;
    if (dismissedThisSession && !opts.force) return;
    dismissedThisSession = false;

    const host = document.getElementById('app-viewport');
    if (!host) return;
    document.getElementById('fm-upd-banner')?.remove?.();

    const verLabel = detectedVersion && detectedVersion !== APP_VERSION ? `v${detectedVersion}` : 'Mới';
    const banner = document.createElement('div');
    banner.id = 'fm-upd-banner';
    banner.className = 'fm-upd-banner';
    banner.setAttribute('role', 'alert');
    banner.innerHTML = `
      <div class="fm-upd-ico"><i class="fa-solid fa-arrow-up-from-bracket"></i></div>
      <div class="f1" style="min-width:0">
        <div class="flex items-c g-5">
          <span class="t-xs fw-8 ellipsis">Đã có bản cập nhật mới</span>
          <span class="badge badge-brand">${verLabel}</span>
        </div>
        <div class="t-2xs c-2 ellipsis">Cập nhật để nhận sửa lỗi & tính năng mới</div>
      </div>
      <button type="button" class="btn btn-primary btn-xs" id="upd-apply-btn">Cập nhật</button>
      <button type="button" class="hdr-icon-btn" id="upd-close-btn" style="width:24px;height:24px;font-size:10px;" title="Để sau" aria-label="Đóng">
        <i class="fa-solid fa-xmark"></i>
      </button>
    `;
    host.appendChild(banner);

    banner.querySelector('#upd-apply-btn')?.addEventListener('click', () => {
      FM.sound?.tap?.();
      applyUpdate();
    });
    banner.querySelector('#upd-close-btn')?.addEventListener('click', () => {
      FM.sound?.tap?.();
      dismissBanner();
    });
  }

  function askWorkerVersion(worker) {
    if (!worker || typeof worker.postMessage !== 'function') return Promise.resolve(null);
    return new Promise((resolve) => {
      if (typeof MessageChannel === 'undefined') {
        try { worker.postMessage({ type: 'GET_VERSION' }); } catch (_) {}
        resolve(null);
        return;
      }
      const timer = setTimeout(() => resolve(null), 700);
      try {
        const ch = new MessageChannel();
        ch.port1.onmessage = (e) => {
          clearTimeout(timer);
          resolve(e.data?.version || null);
        };
        worker.postMessage({ type: 'GET_VERSION' }, [ch.port2]);
      } catch (_) {
        clearTimeout(timer);
        resolve(null);
      }
    });
  }

  function watchInstallingWorker(worker, forceToast) {
    if (!worker) return;
    worker.addEventListener?.('statechange', async () => {
      if (worker.state === 'installed' && navigator.serviceWorker?.controller) {
        const ver = await askWorkerVersion(worker);
        showUpdateBanner({ worker, version: ver, force: true });
        if (forceToast) FM.micro?.toast?.('Đã tìm thấy bản cập nhật mới');
      }
    });
  }

  function bindRegistration(reg) {
    if (!reg) return;
    swReg = reg;
    if (reg.waiting && navigator.serviceWorker?.controller) {
      askWorkerVersion(reg.waiting).then((ver) => showUpdateBanner({ worker: reg.waiting, version: ver }));
    }
    reg.addEventListener?.('updatefound', () => {
      watchInstallingWorker(reg.installing, false);
    });
  }

  async function checkForUpdate({ manual = false } = {}) {
    if (checkInFlight) return checkInFlight;
    lastCheckAt = Date.now();

    checkInFlight = (async () => {
      const canSW = 'serviceWorker' in navigator && location.protocol?.startsWith('http');
      if (!canSW) {
        if (manual) FM.micro?.toast?.(`Phiên bản hiện tại: v${APP_VERSION}`);
        return { status: 'local', version: APP_VERSION };
      }

      try {
        const reg = swReg || await navigator.serviceWorker.getRegistration?.('./sw.js') || await navigator.serviceWorker.getRegistration?.();
        if (!reg) {
          if (manual) FM.micro?.toast?.(`Bạn đang dùng bản mới nhất (v${APP_VERSION})`);
          return { status: 'up-to-date', version: APP_VERSION };
        }
        swReg = reg;
        await reg.update?.();

        if (reg.waiting) {
          const ver = await askWorkerVersion(reg.waiting);
          showUpdateBanner({ worker: reg.waiting, version: ver, force: true });
          return { status: 'available', version: ver || detectedVersion };
        }

        if (reg.installing) {
          watchInstallingWorker(reg.installing, manual);
          if (manual) FM.micro?.toast?.('Đang tải bản cập nhật...');
          return { status: 'downloading', version: detectedVersion };
        }

        const activeVer = await askWorkerVersion(navigator.serviceWorker.controller || reg.active);
        if (activeVer && activeVer !== APP_VERSION) {
          showUpdateBanner({ version: activeVer, force: true });
          return { status: 'available', version: activeVer };
        }

        if (manual) FM.micro?.toast?.(`Bạn đang dùng bản mới nhất (v${APP_VERSION})`);
        return { status: 'up-to-date', version: APP_VERSION };
      } catch (_) {
        if (manual) FM.micro?.toast?.(`Không thể kiểm tra · v${APP_VERSION}`);
        return { status: 'offline', version: APP_VERSION };
      } finally {
        checkInFlight = null;
      }
    })();

    return checkInFlight;
  }

  function handleSWMessage(event) {
    const data = event?.data;
    if (!data || typeof data !== 'object') return;
    if ((data.type === 'SW_ACTIVATED' || data.type === 'SW_VERSION') && data.version && data.version !== APP_VERSION) {
      showUpdateBanner({ version: data.version, force: data.type === 'SW_ACTIVATED' });
    }
  }

  function init() {
    if (!('serviceWorker' in navigator) || !location.protocol?.startsWith('http')) return;
    navigator.serviceWorker.addEventListener?.('message', handleSWMessage);

    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).then((reg) => {
      bindRegistration(reg);
      if (navigator.serviceWorker.controller) {
        askWorkerVersion(navigator.serviceWorker.controller).then((ver) => {
          if (ver && ver !== APP_VERSION) showUpdateBanner({ version: ver });
        });
      }
    }).catch(() => {});

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && Date.now() - lastCheckAt > RESUME_THROTTLE_MS) {
        checkForUpdate({ manual: false });
      }
    });
    window.addEventListener('online', () => checkForUpdate({ manual: false }));
    setInterval(() => checkForUpdate({ manual: false }), CHECK_INTERVAL_MS);
  }

  FM.APP_VERSION = APP_VERSION;
  FM.updater = {
    VERSION: APP_VERSION,
    init,
    checkForUpdate,
    applyUpdate,
    showUpdateBanner,
    dismissBanner,
    getState: () => ({
      version: APP_VERSION,
      hasWaiting: Boolean(waitingWorker),
      detectedVersion
    })
  };
})(window.FM = window.FM || {});
