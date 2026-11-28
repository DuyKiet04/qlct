/* =========================================================
   FinMaster Core — Web Audio API Tactile Sound & Haptics
   ========================================================= */
(function (FM) {
  let ctx = null;
  let enabled = true;
  let hapticOn = true;

  function ensureCtx() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) ctx = new AC();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function tone(freq, duration, type = 'sine', vol = 0.06, delay = 0, freqEnd = null) {
    if (!enabled) return;
    const ac = ensureCtx();
    if (!ac) return;
    const now = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (freqEnd) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(vol, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function haptic(ms = 10) {
    if (!hapticOn) return;
    if (navigator.vibrate) {
      try { navigator.vibrate(ms); } catch (_) {}
    }
  }

  const Sound = {
    setEnabled(val) { enabled = !!val; },
    isEnabled() { return enabled; },
    setHaptic(val) { hapticOn = !!val; },
    isHaptic() { return hapticOn; },
    haptic,

    tap() {
      tone(520, 0.045, 'triangle', 0.04, 0, 320);
      haptic(6);
    },
    snap() {
      tone(760, 0.025, 'sine', 0.03, 0, 620);
      haptic(4);
    },
    key() {
      tone(680, 0.038, 'sine', 0.035, 0, 520);
      haptic(5);
    },
    nav() {
      tone(380, 0.07, 'sine', 0.04, 0, 540);
      haptic(8);
    },
    sheetOpen() {
      tone(280, 0.11, 'sine', 0.04, 0, 480);
    },
    sheetClose() {
      tone(420, 0.09, 'sine', 0.035, 0, 220);
    },
    success() {
      tone(523.25, 0.11, 'sine', 0.06, 0);
      tone(659.25, 0.12, 'sine', 0.06, 0.06);
      tone(783.99, 0.18, 'sine', 0.07, 0.12);
      haptic([12, 24, 15]);
    },
    coin() {
      tone(1174, 0.09, 'sine', 0.055, 0);
      tone(1568, 0.22, 'triangle', 0.06, 0.05);
      haptic(14);
    },
    warn() {
      tone(440, 0.12, 'triangle', 0.05, 0);
      tone(349, 0.16, 'triangle', 0.05, 0.1);
      haptic([15, 30, 15]);
    },
    error() {
      tone(220, 0.12, 'sawtooth', 0.035, 0, 160);
      tone(180, 0.14, 'sawtooth', 0.035, 0.11, 130);
      haptic([20, 35, 25]);
    },
    del() {
      tone(460, 0.08, 'sine', 0.045, 0, 180);
      haptic(12);
    }
  };

  window.addEventListener('pointerdown', () => ensureCtx(), { once: true, passive: true });
  FM.sound = Sound;
})(window.FM = window.FM || {});
