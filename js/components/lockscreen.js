/* =========================================================
   FinMaster Component — iPhone Style PIN Lockscreen
   ========================================================= */
(function (FM) {
  let entered = '';

  function renderLock(mode = 'unlock', onDone = null) {
    const root = document.getElementById('pin-root');
    if (!root) return;
    entered = '';
    const title = mode === 'unlock' ? 'FinMaster' : mode === 'set1' ? 'Tạo PIN 4 số' : 'Xác nhận PIN';
    const sub = mode === 'unlock' ? 'Nhập mã 4 số' : 'Tạo PIN bảo mật';

    root.innerHTML = `
      <div id="pin-lock">
        <div class="ico-box" style="width:46px;height:46px;border-radius:14px;background:rgba(255,255,255,0.12);font-size:20px;margin-bottom:8px;">
          <i class="fa-solid fa-lock"></i>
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
          <button class="ios-key ghost" data-k="DEL"><i class="fa-solid fa-delete-left"></i></button>
        </div>
      </div>
    `;

    const dots = root.querySelectorAll('.pin-dot');
    const dotsBox = root.querySelector('#pin-dots');
    const msgEl = root.querySelector('#pin-msg');

    const updateDots = () => dots.forEach((d, i) => d.classList.toggle('filled', i < entered.length));

    root.querySelectorAll('.ios-key[data-k]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const k = btn.dataset.k;
        FM.sound.key();
        if (k === 'DEL') {
          entered = entered.slice(0, -1);
          updateDots();
          return;
        }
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

    root.querySelector('#pin-cancel').addEventListener('click', async () => {
      FM.sound.tap();
      if (mode === 'unlock') {
        if (confirm('Xóa mã PIN để mở khóa khẩn cấp?')) {
          await FM.db.setSetting('pin', null);
          FM.state.settings.pin = null;
          root.innerHTML = '';
          onDone?.();
        }
      } else {
        root.innerHTML = '';
      }
    });
  }

  function startSetup() {
    renderLock('set1', (firstPin) => {
      renderLock('set2', async (secondPin) => {
        if (firstPin === secondPin) {
          await FM.db.setSetting('pin', secondPin);
          FM.state.settings.pin = secondPin;
          document.getElementById('pin-root').innerHTML = '';
          FM.sound.success();
          FM.micro.toast('Đã bật PIN 4 số');
          FM.router.refresh();
        } else {
          FM.sound.error();
          FM.micro.toast('PIN không khớp');
          startSetup();
        }
      });
    });
  }

  FM.lock = { renderLock, startSetup };
})(window.FM = window.FM || {});
