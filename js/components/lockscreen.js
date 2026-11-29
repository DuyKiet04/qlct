/* =========================================================
   FinMaster Component — iPhone Style PIN, Face ID (WebAuthn) & Recovery Code
   ========================================================= */
(function (FM) {
  let entered = '';

  function bufToB64Url(buf) {
    const bytes = new Uint8Array(buf);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function b64UrlToBuf(str) {
    const pad = '='.repeat((4 - (str.length % 4)) % 4);
    const b64 = (str + pad).replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes.buffer;
  }

  function genRecoveryCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let out = 'FM-';
    for (let i = 0; i < 6; i++) out += chars[Math.floor(Math.random() * chars.length)];
    return out;
  }

  function isBiometricSupported() {
    return typeof PublicKeyCredential !== 'undefined'
      && typeof navigator !== 'undefined'
      && !!navigator.credentials?.create
      && (typeof window !== 'undefined' && window.isSecureContext !== false);
  }

  async function setupBiometric() {
    if (!isBiometricSupported()) {
      FM.micro?.toast?.('Thiết bị / kết nối HTTPS chưa hỗ trợ Face ID web');
      return false;
    }
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const userId = new Uint8Array(16);
      crypto.getRandomValues(userId);
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge,
          rp: { name: 'FinMaster' },
          user: {
            id: userId,
            name: FM.state.settings.username || 'finmaster-user',
            displayName: FM.state.settings.username || 'FinMaster User'
          },
          pubKeyCredParams: [
            { type: 'public-key', alg: -7 },
            { type: 'public-key', alg: -257 }
          ],
          authenticatorSelection: {
            authenticatorAttachment: 'platform',
            userVerification: 'required'
          },
          timeout: 45000
        }
      });
      if (cred?.rawId) {
        const credId = bufToB64Url(cred.rawId);
        await FM.store.setSetting('biometricCredId', credId);
        FM.sound.success();
        FM.micro?.toast?.('Đã kích hoạt Face ID / Touch ID');
        return true;
      }
    } catch (_) {
      FM.sound.error();
      FM.micro?.toast?.('Không thể kích hoạt sinh trắc học');
    }
    return false;
  }

  async function unlockBiometric() {
    const credId = FM.state.settings.biometricCredId;
    if (!credId || !isBiometricSupported()) return false;
    try {
      const challenge = new Uint8Array(32);
      crypto.getRandomValues(challenge);
      const assertion = await navigator.credentials.get({
        publicKey: {
          challenge,
          allowCredentials: [{ type: 'public-key', id: b64UrlToBuf(credId), transports: ['internal'] }],
          userVerification: 'required',
          timeout: 45000
        }
      });
      return Boolean(assertion);
    } catch (_) {
      return false;
    }
  }

  function renderLock(mode = 'unlock', onDone = null) {
    const root = document.getElementById('pin-root');
    if (!root) return;
    entered = '';
    const hasBio = mode === 'unlock' && !!FM.state.settings.biometricCredId && isBiometricSupported();
    const title = mode === 'unlock' ? 'FinMaster' : mode === 'set1' ? 'Tạo PIN 4 số' : 'Xác nhận PIN';
    const sub = mode === 'unlock' ? (hasBio ? 'Nhập PIN hoặc Face ID' : 'Nhập mã 4 số') : 'Tạo PIN bảo mật';

    root.innerHTML = `
      <div id="pin-lock">
        <div class="ico-box" style="width:46px;height:46px;border-radius:14px;background:rgba(255,255,255,0.12);font-size:20px;margin-bottom:8px;">
          <i class="fa-solid ${hasBio ? 'fa-face-smile' : 'fa-lock'}"></i>
        </div>
        <div class="t-lg fw-8">${title}</div>
        <div class="t-xs mt-2" style="opacity:0.65;">${sub}</div>
        <div class="pin-dots" id="pin-dots">
          <div class="pin-dot"></div><div class="pin-dot"></div>
          <div class="pin-dot"></div><div class="pin-dot"></div>
        </div>
        <div class="t-xs" id="pin-msg" style="min-height:14px;color:#FDA4AF;"></div>
        <div class="ios-pad">
          ${[
            ['1', ''], ['2', 'ABC'], ['3', 'DEF'],
            ['4', 'GHI'], ['5', 'JKL'], ['6', 'MNO'],
            ['7', 'PQRS'], ['8', 'TUV'], ['9', 'WXYZ']
          ].map(([n, subTxt]) => `<button class="ios-key" data-k="${n}">${n}${subTxt ? `<span>${subTxt}</span>` : ''}</button>`).join('')}
          <button class="ios-key ghost" id="pin-cancel">${mode === 'unlock' ? 'Quên?' : 'Hủy'}</button>
          <button class="ios-key" data-k="0">0</button>
          <button class="ios-key ghost" id="pin-right">${hasBio && !entered.length ? '<i class="fa-solid fa-face-smile"></i>' : '<i class="fa-solid fa-delete-left"></i>'}</button>
        </div>
      </div>
    `;

    const dots = root.querySelectorAll('.pin-dot');
    const dotsBox = root.querySelector('#pin-dots');
    const msgEl = root.querySelector('#pin-msg');
    const rightBtn = root.querySelector('#pin-right');

    const updateDots = () => {
      dots.forEach((d, i) => d.classList.toggle('filled', i < entered.length));
      if (rightBtn) {
        rightBtn.innerHTML = (hasBio && entered.length === 0)
          ? '<i class="fa-solid fa-face-smile"></i>'
          : '<i class="fa-solid fa-delete-left"></i>';
      }
    };

    const tryBio = async () => {
      const ok = await unlockBiometric();
      if (ok) {
        FM.sound.success();
        root.innerHTML = '';
        onDone?.();
      }
    };

    root.querySelectorAll('.ios-key[data-k]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.k;
        FM.sound.key();
        if (entered.length >= 4) return;
        entered += k;
        updateDots();
        if (entered.length === 4) {
          setTimeout(() => {
            if (mode === 'unlock') {
              if (entered === FM.state.settings.pin) {
                FM.sound.success();
                root.innerHTML = '';
                onDone?.();
              } else {
                FM.sound.error();
                dotsBox.classList.add('shake');
                msgEl.textContent = 'PIN không chính xác';
                entered = '';
                setTimeout(() => {
                  dotsBox.classList.remove('shake');
                  updateDots();
                }, 360);
              }
            } else {
              onDone?.(entered);
            }
          }, 110);
        }
      });
    });

    rightBtn?.addEventListener('click', () => {
      if (hasBio && entered.length === 0) {
        FM.sound.tap();
        tryBio();
        return;
      }
      FM.sound.key();
      entered = entered.slice(0, -1);
      updateDots();
    });

    root.querySelector('#pin-cancel').addEventListener('click', async () => {
      FM.sound.tap();
      if (mode !== 'unlock') {
        root.innerHTML = '';
        return;
      }
      const savedCode = FM.state.settings.pinRecoveryCode;
      if (savedCode) {
        const ans = prompt('Nhập mã khôi phục PIN (FM-XXXXXX) hoặc nhập "XOA" để đặt lại toàn bộ dữ liệu:');
        if (!ans) return;
        const clean = ans.trim().toUpperCase();
        if (clean === savedCode.toUpperCase()) {
          await FM.store.setSetting('pin', null);
          await FM.store.setSetting('biometricCredId', null);
          FM.sound.success();
          FM.micro?.toast?.('Đã gỡ mã PIN bằng mã khôi phục');
          root.innerHTML = '';
          onDone?.();
          return;
        }
        if (clean === 'XOA') {
          await FM.db.clearAllData();
          try {
            localStorage.removeItem('fm_settings_v2');
            localStorage.removeItem('fm_prefs_v1');
          } catch (_) {}
          await FM.db.seedBaseOnly();
          await FM.db.setSetting('seeded', true);
          await FM.store.reloadAll();
          root.innerHTML = '';
          onDone?.();
          return;
        }
        FM.sound.error();
        if (msgEl) msgEl.textContent = 'Mã khôi phục không đúng';
      } else {
        const wipeAns = prompt('Nhập "XOA" để đặt lại toàn bộ dữ liệu & gỡ khóa PIN:');
        if (wipeAns && wipeAns.trim().toUpperCase() === 'XOA') {
          await FM.db.clearAllData();
          await FM.db.seedBaseOnly();
          await FM.db.setSetting('seeded', true);
          await FM.store.reloadAll();
          root.innerHTML = '';
          onDone?.();
        }
      }
    });

    if (hasBio) setTimeout(tryBio, 260);
  }

  function startSetup() {
    renderLock('set1', (firstPin) => {
      renderLock('set2', async (secondPin) => {
        if (firstPin === secondPin) {
          const recCode = genRecoveryCode();
          await FM.store.setSetting('pin', secondPin);
          await FM.store.setSetting('pinRecoveryCode', recCode);
          document.getElementById('pin-root').innerHTML = '';
          FM.sound.success();
          FM.sheet?.open?.({
            title: 'Đã bật PIN 4 số',
            mode: 'compact',
            html: `
              <div class="card text-c mb-8">
                <div class="t-xs c-2 mb-4">Hãy lưu lại <b>Mã khôi phục PIN</b> dự phòng (cần khi quên PIN):</div>
                <div class="t-xl fw-8 num" style="letter-spacing:0.08em;color:var(--brand);">${recCode}</div>
              </div>
              <div class="t-2xs c-3">Bạn cũng có thể bật Face ID / Touch ID hoặc xem lại mã này trong mục Cài đặt.</div>
            `,
            footerHtml: `<button type="button" class="btn btn-primary btn-full" id="pin-done-copy"><i class="fa-regular fa-copy"></i> Đã lưu mã</button>`,
            onMount: (_b, footer) => {
              footer.querySelector('#pin-done-copy')?.addEventListener('click', () => {
                navigator.clipboard?.writeText?.(recCode).catch?.(() => {});
                FM.sound.tap();
                FM.sheet.close();
                FM.micro?.toast?.(`Mã khôi phục: ${recCode}`);
                FM.router.refresh();
              });
            }
          }) || FM.router.refresh();
        } else {
          FM.sound.error();
          FM.micro.toast('PIN không khớp');
          startSetup();
        }
      });
    });
  }

  FM.lock = { renderLock, startSetup, isBiometricSupported, setupBiometric, unlockBiometric, genRecoveryCode };
})(window.FM = window.FM || {});
