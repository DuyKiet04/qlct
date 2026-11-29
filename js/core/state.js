/* =========================================================
   FinMaster Core — Central State, Icon Renderer & Operations
   ========================================================= */
(function (FM) {
  const DAYS_VI = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const DAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const geoCache = {};
  let geoFixCache = null;
  let geoInFlight = null;
  const LS_SETTINGS = 'fm_settings_v2';
  const LS_PREFS = 'fm_prefs_v1';

  const THEMES = {
    ios26:     { id: 'ios26',     name: 'Apple iOS 26',      sub: 'Liquid Glass',    accent: '#FF6B00', lightBg: '#F2F2F7', darkBg: '#000000' },
    google:    { id: 'google',    name: 'Google Material 3', sub: 'Material You',    accent: '#1A73E8', lightBg: '#F3F6FC', darkBg: '#0E1117' },
    revolut:   { id: 'revolut',   name: 'Revolut Ultra',     sub: 'Metal Fintech',   accent: '#0075EB', lightBg: '#F4F5F8', darkBg: '#080A0F' },
    stripe:    { id: 'stripe',    name: 'Stripe Atlas',      sub: 'Midnight Indigo', accent: '#635BFF', lightBg: '#F6F9FC', darkBg: '#071324' },
    spotify:   { id: 'spotify',   name: 'Spotify Pulse',     sub: 'Carbon Mint',     accent: '#1DB954', lightBg: '#F2F8F4', darkBg: '#121212' },
    samsung:   { id: 'samsung',   name: 'Samsung One UI',    sub: 'AMOLED Horizon',  accent: '#0381FE', lightBg: '#F1F2F6', darkBg: '#010101' },
    editorial: { id: 'editorial', name: 'Warm Editorial',    sub: 'Kem Giấy & Đất',  accent: '#D97757', lightBg: '#F5F2EB', darkBg: '#171513' },
    nothing:   { id: 'nothing',   name: 'Nothing Mono',      sub: 'OLED Tối Giản',   accent: '#D71921', lightBg: '#F7F7F7', darkBg: '#000000' },
    matcha:    { id: 'matcha',    name: 'Matcha Zen',        sub: 'Trà Xanh Thư Thái',accent: '#3D6B4F', lightBg: '#F3F6F1', darkBg: '#0D1510' },
    aurora:    { id: 'aurora',    name: 'Aurora Glass',      sub: 'Cực Quang Pha Lê', accent: '#7C5CFF', lightBg: '#EFF2FC', darkBg: '#070915' }
  };

  const CARD_SKINS = {
    default: { id: 'default', name: 'Theo Theme', bg: 'linear-gradient(135deg, #FFF, var(--brand-soft))' },
    carbon:  { id: 'carbon',  name: 'Carbon Đen', bg: 'linear-gradient(135deg, #23242B, #090A0D)' },
    silver:  { id: 'silver',  name: 'Platinum',   bg: 'linear-gradient(135deg, #FFFFFF, #CBD5E1)' },
    gold:    { id: 'gold',    name: 'Gold VIP',   bg: 'linear-gradient(135deg, #F8E8BA, #D4A94B)' },
    aurora:  { id: 'aurora',  name: 'Cực Quang',  bg: 'linear-gradient(135deg, #1E1B4B, #06B6D4)' }
  };

  function readLocalJson(key, fallback = {}) {
    try {
      const raw = localStorage.getItem(key);
      if (!raw) return { ...fallback };
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? { ...fallback, ...parsed } : { ...fallback };
    } catch (_) {
      return { ...fallback };
    }
  }

  function writeLocalJson(key, obj) {
    try { localStorage.setItem(key, JSON.stringify(obj)); } catch (_) {}
  }

  const DEFAULT_PREFS = {
    lastPage: 'dashboard',
    calWorkOnly: false,
    calMondayFirst: true,
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    calSelectedDate: null,
    statsPeriod: 'month',
    statsChartTab: 'line',
    statsCustomFrom: '',
    statsCustomTo: '',
    txView: 'timeline',
    txType: 'all',
    txMonth: '',
    txWalletId: 'all',
    txTag: 'all',
    budgetScope: 'all',
    budgetViewYM: '',
    debtsTab: 'all',
    instTab: 'all',
    instRemindDays: 5,
    instAutoBanner: true,
    instNotifDismissDate: '',
    instOsNotifLog: {},
    journalTab: 'all',
    journalMood: 'all',
    mapTimeRange: 'all',
    mapWorkOnly: false,
    mapBoundsOnly: false,
    mapType: 'street',
    mapPinMode: 'cluster',
    mapDockTab: 'stats',
    mapZoneGroup: 'area',
    mapDockState: 1,
    txTemplates: [],
    salarySplitRules: { savePct: 20, payInstallments: true },
    heroSlide: 0,
    dashWidgets: { templates: true, copilot: true, pace: true, categories: true, cashflow: true, recent: true },
    dashOrder: ['templates', 'copilot', 'pace', 'categories', 'cashflow', 'recent']
  };

  const initPrefs = readLocalJson(LS_PREFS, DEFAULT_PREFS);
  const initLsSettings = readLocalJson(LS_SETTINGS, {});

  const state = {
    transactions: [],
    wallets: [],
    categories: [],
    budgets: [],
    goals: [],
    debts: [],
    installments: [],
    journal: [],
    recurring: [],
    imagesMap: {},
    settings: {
      username: initLsSettings.username || 'Bạn',
      avatarImageId: initLsSettings.avatarImageId || null,
      avatarData: null,
      theme: THEMES[initLsSettings.theme] ? initLsSettings.theme : (THEMES[localStorage.getItem('fm_theme')] ? localStorage.getItem('fm_theme') : 'ios26'),
      darkMode: initLsSettings.darkMode !== undefined ? !!initLsSettings.darkMode : (localStorage.getItem('fm_dark') === '1'),
      darkModeMode: initLsSettings.darkModeMode || localStorage.getItem('fm_dark_mode') || (localStorage.getItem('fm_dark') === '1' ? 'dark' : 'light'),
      cardSkin: CARD_SKINS[initLsSettings.cardSkin] ? initLsSettings.cardSkin : 'default',
      density: initLsSettings.density === 'cozy' ? 'cozy' : 'compact',
      soundEnabled: initLsSettings.soundEnabled !== undefined ? !!initLsSettings.soundEnabled : true,
      hapticEnabled: initLsSettings.hapticEnabled !== undefined ? !!initLsSettings.hapticEnabled : true,
      hideBalance: !!initLsSettings.hideBalance,
      compressKB: initLsSettings.compressKB || 100,
      pin: initLsSettings.pin || null,
      activeWalletId: initLsSettings.activeWalletId !== undefined ? initLsSettings.activeWalletId : 'all'
    },
    prefs: initPrefs,
    currentPage: 'dashboard',
    calYear: Number.isFinite(Number(initPrefs.calYear)) ? Number(initPrefs.calYear) : new Date().getFullYear(),
    calMonth: Number.isFinite(Number(initPrefs.calMonth)) ? Number(initPrefs.calMonth) : new Date().getMonth(),
    calSelectedDate: initPrefs.calSelectedDate || null
  };

  function todayISO() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function nowTime() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function fmt(n, maskable = false) {
    if (maskable && state.settings.hideBalance) return '••••••••';
    return Math.round(Number(n) || 0).toLocaleString('vi-VN') + ' ₫';
  }

  function fmtShort(n, maskable = false) {
    if (maskable && state.settings.hideBalance) return '••••';
    const abs = Math.abs(Number(n) || 0);
    const sign = n < 0 ? '-' : '';
    if (abs >= 1e9) return sign + (abs / 1e9).toFixed(1).replace(/\.0$/, '') + 'B';
    if (abs >= 1e6) return sign + (abs / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (abs >= 1e3) return sign + Math.round(abs / 1e3) + 'K';
    return sign + String(Math.round(abs));
  }

  function fmtDateShort(iso) {
    if (!iso) return '';
    const [y, m, d] = iso.split('-');
    return `${d}/${m}/${y}`;
  }

  function fmtFullViDate(dateObj = new Date()) {
    const dow = DAYS_VI[dateObj.getDay()];
    const d = String(dateObj.getDate()).padStart(2, '0');
    const m = String(dateObj.getMonth() + 1).padStart(2, '0');
    const y = dateObj.getFullYear();
    return `${dow}, ${d}/${m}/${y}`;
  }

  function fmtShowcaseDate(iso, time = '') {
    if (!iso) return time || '';
    const [y, m, d] = iso.split('-').map(Number);
    if (!y || !m || !d) return `${time ? `${time} · ` : ''}${iso}`;
    const dt = new Date(y, m - 1, d);
    const dow = DAYS_SHORT[dt.getDay()];
    const dd = String(d).padStart(2, '0');
    const mm = String(m).padStart(2, '0');
    return `${time ? `${time} · ` : ''}${dow}, ${dd}/${mm}/${y}`;
  }

  function joinAddressParts(parts) {
    const clean = [];
    parts.forEach((raw) => {
      const p = String(raw || '').trim();
      if (!p) return;
      const low = p.toLowerCase();
      if (!clean.some((x) => x.toLowerCase() === low || x.toLowerCase().includes(low))) {
        clean.push(p);
      }
    });
    return clean.join(', ');
  }

  async function fetchWithTimeout(url, opts = {}, ms = 3800) {
    if (typeof fetch !== 'function') return null;
    const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = ctrl ? setTimeout(() => ctrl.abort(), ms) : null;
    try {
      const res = await fetch(url, { ...opts, signal: ctrl?.signal });
      return res.ok ? await res.json() : null;
    } catch (_) {
      return null;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async function reverseGeocode(lat, lng) {
    const nLat = Number(lat);
    const nLng = Number(lng);
    if (!isFinite(nLat) || !isFinite(nLng)) return '';
    const cacheKey = `${nLat.toFixed(4)},${nLng.toFixed(4)}`;
    if (geoCache[cacheKey]) return geoCache[cacheKey];

    // 1. Primary: OpenStreetMap Nominatim (Street + Ward + City in Vietnamese)
    const nom = await fetchWithTimeout(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${nLat}&lon=${nLng}&accept-language=vi&addressdetails=1`,
      { headers: { Accept: 'application/json' } }
    );
    if (nom?.address) {
      const a = nom.address;
      const street = [a.house_number, a.road || a.pedestrian || a.footway || a.residential || a.path].filter(Boolean).join(' ');
      const ward = a.quarter || a.suburb || a.neighbourhood || a.village || a.town || a.city_district || '';
      const city = a.city || a.province || a.state || '';
      const formatted = joinAddressParts([street, ward, city]) || nom.display_name || '';
      if (formatted) {
        geoCache[cacheKey] = formatted;
        return formatted;
      }
    }

    // 2. Fallback: BigDataCloud client-side reverse geocode (CORS friendly)
    const bdc = await fetchWithTimeout(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${nLat}&longitude=${nLng}&localityLanguage=vi`
    );
    if (bdc) {
      const infoList = bdc.localityInfo?.informative || [];
      const roadGuess = infoList.find((x) => /đường|street|phố|ngõ/i.test(x.name || ''))?.name || '';
      const ward = bdc.locality || '';
      const city = bdc.city || bdc.principalSubdivision || '';
      const formatted = joinAddressParts([roadGuess, ward, city]);
      if (formatted) {
        geoCache[cacheKey] = formatted;
        return formatted;
      }
    }

    return `${nLat.toFixed(4)}, ${nLng.toFixed(4)}`;
  }

  function getCachedGpsFix(maxAgeMs = 120000) {
    if (!geoFixCache || !Number.isFinite(geoFixCache.lat) || !Number.isFinite(geoFixCache.lng)) return null;
    if (Date.now() - geoFixCache.at > maxAgeMs) return null;
    return { ...geoFixCache };
  }

  function captureCurrentLocation({ timeout = 6500, maxAgeMs = 120000, force = false } = {}) {
    if (!force) {
      const cached = getCachedGpsFix(maxAgeMs);
      if (cached) return Promise.resolve({ ...cached, fromCache: true });
      if (geoInFlight) return geoInFlight;
    }
    if (typeof navigator === 'undefined' || !navigator.geolocation?.getCurrentPosition) {
      return Promise.resolve(null);
    }
    const p = new Promise((resolve) => {
      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        resolve(val);
      };
      const guardTimer = setTimeout(() => done(null), timeout + 500);
      try {
        navigator.geolocation.getCurrentPosition(
          async (pos) => {
            clearTimeout(guardTimer);
            const lat = Number(pos?.coords?.latitude);
            const lng = Number(pos?.coords?.longitude);
            if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
              done(null);
              return;
            }
            const addr = await reverseGeocode(lat, lng).catch(() => '');
            const fix = {
              lat,
              lng,
              location: addr || `${lat.toFixed(4)}, ${lng.toFixed(4)}`,
              at: Date.now()
            };
            geoFixCache = fix;
            done({ ...fix });
          },
          () => {
            clearTimeout(guardTimer);
            done(null);
          },
          { enableHighAccuracy: true, timeout, maximumAge: force ? 0 : 60000 }
        );
      } catch (_) {
        clearTimeout(guardTimer);
        done(null);
      }
    }).finally(() => {
      if (geoInFlight === p) geoInFlight = null;
    });
    if (!force) geoInFlight = p;
    return p;
  }

  function greetingByHour() {
    const h = new Date().getHours();
    if (h < 12) return 'Chào buổi sáng';
    if (h < 18) return 'Chào buổi chiều';
    return 'Tối an lành';
  }

  function renderIcon(iconVal, color = '') {
    if (!iconVal) return '<i class="fa-solid fa-tag"></i>';
    if (String(iconVal).startsWith('fa-')) {
      return `<i class="fa-solid ${iconVal}" ${color ? `style="color:${color}"` : ''}></i>`;
    }
    return `<span>${iconVal}</span>`;
  }

  function getCategory(id) {
    return state.categories.find((c) => c.id === Number(id)) || {
      id: 0, name: 'Khác', emoji: 'fa-box-open', color: '#EEF2F6', iconColor: '#475569', type: 'expense', isWork: false
    };
  }

  function getWallet(id) {
    return state.wallets.find((w) => w.id === Number(id)) || state.wallets[0] || {
      id: 0, name: 'Tiền mặt', icon: 'fa-money-bill-wave', balance: 0, color: '#D1FAE5', iconColor: '#059669'
    };
  }

  async function reloadAll() {
    const [txs, wallets, cats, budgets, goals, debts, installments, journal, recurring, images, settingsRows] = await Promise.all([
      FM.db.getAll('transactions'),
      FM.db.getAll('wallets'),
      FM.db.getAll('categories'),
      FM.db.getAll('budgets'),
      FM.db.getAll('goals'),
      FM.db.getAll('debts'),
      FM.db.getAll('installments'),
      FM.db.getAll('journal'),
      FM.db.getAll('recurring'),
      FM.db.getAll('images'),
      FM.db.getAll('settings')
    ]);

    state.transactions = txs.sort((a, b) => (b.date + (b.time || '')).localeCompare(a.date + (a.time || '')) || b.id - a.id);
    state.wallets = wallets;
    state.categories = cats;
    state.budgets = budgets;
    state.goals = goals;
    state.debts = debts;
    state.installments = installments;
    state.journal = journal.sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id);
    state.recurring = recurring;
    state.imagesMap = {};
    images.forEach((img) => { state.imagesMap[img.id] = img.dataUrl; });

    const sMap = {};
    settingsRows.forEach((r) => { sMap[r.key] = r.value; });
    const lsMap = readLocalJson(LS_SETTINGS, {});
    const pickSetting = (k, def) => (sMap[k] !== undefined ? sMap[k] : (lsMap[k] !== undefined ? lsMap[k] : def));

    const rawTheme = pickSetting('theme', localStorage.getItem('fm_theme') || 'ios26');
    const resolvedTheme = THEMES[rawTheme] ? rawTheme : 'ios26';
    const rawDark = sMap.darkMode !== undefined ? sMap.darkMode
                  : (lsMap.darkMode !== undefined ? lsMap.darkMode : (localStorage.getItem('fm_dark') === '1'));
    let activeWid = pickSetting('activeWalletId', 'all');
    if (activeWid !== 'all' && !wallets.some((w) => Number(w.id) === Number(activeWid))) {
      activeWid = 'all';
    }

    const avatarImgId = pickSetting('avatarImageId', null);
    const dmMode = pickSetting('darkModeMode', localStorage.getItem('fm_dark_mode') || (rawDark ? 'dark' : 'light'));
    state.settings = {
      username: pickSetting('username', 'Minh Khôi'),
      avatarImageId: avatarImgId,
      avatarData: avatarImgId ? state.imagesMap[avatarImgId] : pickSetting('avatarData', null),
      theme: resolvedTheme,
      darkMode: !!rawDark,
      darkModeMode: dmMode,
      cardSkin: CARD_SKINS[pickSetting('cardSkin', 'default')] ? pickSetting('cardSkin', 'default') : 'default',
      density: pickSetting('density', 'compact') === 'cozy' ? 'cozy' : 'compact',
      soundEnabled: !!pickSetting('soundEnabled', true),
      hapticEnabled: pickSetting('hapticEnabled', true) !== false,
      hideBalance: !!pickSetting('hideBalance', false),
      compressKB: Number(pickSetting('compressKB', 100)) || 100,
      pin: pickSetting('pin', null),
      pinRecoveryCode: pickSetting('pinRecoveryCode', null),
      biometricCredId: pickSetting('biometricCredId', null),
      lastBackupAt: pickSetting('lastBackupAt', ''),
      activeWalletId: activeWid
    };

    const lsPrefs = readLocalJson(LS_PREFS, DEFAULT_PREFS);
    const dbPrefs = sMap.uiPrefs && typeof sMap.uiPrefs === 'object' ? sMap.uiPrefs : {};
    state.prefs = { ...DEFAULT_PREFS, ...lsPrefs, ...dbPrefs };
    if (Number.isFinite(Number(state.prefs.calYear))) state.calYear = Number(state.prefs.calYear);
    if (Number.isFinite(Number(state.prefs.calMonth))) state.calMonth = Number(state.prefs.calMonth);
    state.calSelectedDate = state.prefs.calSelectedDate || state.calSelectedDate || null;
    writeLocalJson(LS_PREFS, state.prefs);

    FM.sound.setEnabled(state.settings.soundEnabled);
    FM.sound.setHaptic?.(state.settings.hapticEnabled);
    applyVisualSettings();
  }

  function applyVisualSettings() {
    const t = THEMES[state.settings.theme] ? state.settings.theme : 'ios26';
    state.settings.theme = t;
    const tMeta = THEMES[t];
    const mode = state.settings.darkModeMode || (state.settings.darkMode ? 'dark' : 'light');
    if (mode === 'auto' && window.matchMedia) {
      state.settings.darkMode = !!window.matchMedia('(prefers-color-scheme: dark)').matches;
    } else if (mode === 'dark') {
      state.settings.darkMode = true;
    } else if (mode === 'light') {
      state.settings.darkMode = false;
    }
    const den = state.settings.density === 'cozy' ? 'cozy' : 'compact';
    state.settings.density = den;

    document.documentElement.setAttribute('data-theme', t);
    document.documentElement.setAttribute('data-dark', state.settings.darkMode ? '1' : '0');
    document.documentElement.setAttribute('data-density', den);

    try {
      const alerts = state.budgets.length || state.debts.length || state.installments.length ? getAlerts() : [];
      const tint = alerts.some((a) => a.level === 'danger') ? 'danger' : alerts.some((a) => a.level === 'warn') ? 'warn' : '';
      if (tint) document.documentElement.setAttribute('data-mood-tint', tint);
      else document.documentElement.removeAttribute('data-mood-tint');
    } catch (_) {}

    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.settings.darkMode ? tMeta.darkBg : tMeta.lightBg);
    try {
      localStorage.setItem('fm_theme', t);
      localStorage.setItem('fm_dark', state.settings.darkMode ? '1' : '0');
      localStorage.setItem('fm_dark_mode', mode);
      localStorage.setItem('fm_density', den);
      const { avatarData, ...persistable } = state.settings;
      writeLocalJson(LS_SETTINGS, persistable);
    } catch (_) {}
  }

  async function setSetting(key, value) {
    state.settings[key] = value;
    if (key === 'darkMode') {
      state.settings.darkModeMode = value ? 'dark' : 'light';
      FM.db.setSetting('darkModeMode', state.settings.darkModeMode).catch?.(() => {});
    }
    try {
      const { avatarData, ...persistable } = state.settings;
      writeLocalJson(LS_SETTINGS, persistable);
    } catch (_) {}
    if (key === 'theme' || key === 'darkMode' || key === 'darkModeMode' || key === 'density' || key === 'cardSkin') {
      applyVisualSettings();
    }
    await FM.db.setSetting(key, value);
  }

  function savePrefs(patch = {}) {
    state.prefs = { ...state.prefs, ...patch };
    writeLocalJson(LS_PREFS, state.prefs);
    FM.db?.setSetting?.('uiPrefs', state.prefs).catch(() => {});
  }

  async function applyWalletDelta(walletId, delta) {
    const w = state.wallets.find((x) => Number(x.id) === Number(walletId));
    if (!w) return;
    w.balance = (Number(w.balance) || 0) + delta;
    await FM.db.put('wallets', w);
  }

  async function saveTransaction(txData, editId = null) {
    let savedId = editId ? Number(editId) : null;
    if (editId) {
      const old = state.transactions.find((t) => t.id === Number(editId));
      if (old) {
        if (old.type === 'income') await applyWalletDelta(old.walletId, -old.amount);
        else if (old.type === 'expense') await applyWalletDelta(old.walletId, +old.amount);
        else if (old.type === 'transfer') {
          await applyWalletDelta(old.walletId, +old.amount);
          await applyWalletDelta(old.toWalletId, -old.amount);
        }
      }
      const updated = { ...old, ...txData, id: Number(editId) };
      await FM.db.put('transactions', updated);
      if (updated.type === 'income') await applyWalletDelta(updated.walletId, +updated.amount);
      else if (updated.type === 'expense') await applyWalletDelta(updated.walletId, -updated.amount);
      else if (updated.type === 'transfer') {
        await applyWalletDelta(updated.walletId, -updated.amount);
        await applyWalletDelta(updated.toWalletId, +updated.amount);
      }
    } else {
      const record = { ...txData, createdAt: new Date().toISOString() };
      const id = await FM.db.add('transactions', record);
      record.id = id;
      savedId = id;
      if (record.type === 'income') await applyWalletDelta(record.walletId, +record.amount);
      else if (record.type === 'expense') await applyWalletDelta(record.walletId, -record.amount);
      else if (record.type === 'transfer') {
        await applyWalletDelta(record.walletId, -record.amount);
        await applyWalletDelta(record.toWalletId, +record.amount);
      }
    }
    await reloadAll();
    checkBudgetAlerts();
    return savedId;
  }

  async function attachLocationToTransaction(txId, gps) {
    if (!txId || !gps || !Number.isFinite(Number(gps.lat)) || !Number.isFinite(Number(gps.lng))) return false;
    const row = await FM.db.get('transactions', Number(txId)) || state.transactions.find((t) => Number(t.id) === Number(txId));
    if (!row) return false;
    await FM.db.put('transactions', {
      ...row,
      lat: Number(gps.lat),
      lng: Number(gps.lng),
      location: gps.location || row.location || `${Number(gps.lat).toFixed(4)}, ${Number(gps.lng).toFixed(4)}`
    });
    await reloadAll();
    return true;
  }

  async function deleteTransaction(id) {
    const old = state.transactions.find((t) => t.id === Number(id));
    if (!old) return;
    if (old.type === 'income') await applyWalletDelta(old.walletId, -old.amount);
    else if (old.type === 'expense') await applyWalletDelta(old.walletId, +old.amount);
    else if (old.type === 'transfer') {
      await applyWalletDelta(old.walletId, +old.amount);
      await applyWalletDelta(old.toWalletId, -old.amount);
    }
    if (old.imageId) await FM.db.remove('images', old.imageId);
    await FM.db.remove('transactions', Number(id));
    await reloadAll();
  }

  function isWorkTx(t) {
    if (!t || t.type === 'transfer') return false;
    return Boolean(t.isWork || getCategory(t.categoryId)?.isWork);
  }

  function getSavedLocations() {
    const map = {};
    state.transactions.forEach((t) => {
      const name = String(t.location || '').trim();
      const lat = t.lat !== undefined && t.lat !== null && t.lat !== '' ? Number(t.lat) : NaN;
      const lng = t.lng !== undefined && t.lng !== null && t.lng !== '' ? Number(t.lng) : NaN;
      if (!name || !Number.isFinite(lat) || !Number.isFinite(lng) || (lat === 0 && lng === 0)) return;
      const k = name.toLowerCase();
      if (!map[k]) map[k] = { name, lat, lng, count: 0 };
      map[k].count += 1;
    });
    return Object.values(map).sort((a, b) => b.count - a.count).slice(0, 10);
  }

  async function geocodeAddressOnline(query) {
    const q = String(query || '').trim();
    if (!q || q.length < 2) return null;
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&countrycodes=vn&limit=3&accept-language=vi`;
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } }, 4000);
    if (Array.isArray(res) && res[0]) {
      const hit = res[0];
      const lat = Number(hit.lat);
      const lng = Number(hit.lon);
      if (Number.isFinite(lat) && Number.isFinite(lng)) {
        return { location: hit.display_name || q, lat, lng };
      }
    }
    return null;
  }

  function getRecurringCycleInfo(r, refDate = new Date()) {
    const y = refDate.getFullYear();
    const m = refDate.getMonth();
    const today = `${y}-${String(m + 1).padStart(2, '0')}-${String(refDate.getDate()).padStart(2, '0')}`;
    const freq = r.frequency || 'monthly';
    if (freq === 'daily') {
      return { freq, cycleKey: today, dueISO: today };
    }
    if (freq === 'weekly') {
      const dow = refDate.getDay();
      const monDiff = dow === 0 ? -6 : 1 - dow;
      const monday = new Date(y, m, refDate.getDate() + monDiff);
      const targetDow = Number.isFinite(Number(r.dayOfWeek)) ? Number(r.dayOfWeek) : 1;
      const offsetFromMon = targetDow === 0 ? 6 : targetDow - 1;
      const targetD = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + offsetFromMon);
      const weekKey = `W-${monday.getFullYear()}-${String(monday.getMonth() + 1).padStart(2, '0')}-${String(monday.getDate()).padStart(2, '0')}`;
      const dueISO = `${targetD.getFullYear()}-${String(targetD.getMonth() + 1).padStart(2, '0')}-${String(targetD.getDate()).padStart(2, '0')}`;
      return { freq, cycleKey: weekKey, dueISO };
    }
    const dayOfMonth = Math.max(1, Math.min(31, Number(r.dayOfMonth) || 1));
    const curYM = today.slice(0, 7);
    const dueISO = makeClampedISO(y, m, dayOfMonth);
    return { freq: 'monthly', cycleKey: curYM, dueISO };
  }

  async function runRecurringNow(r, overrideDate = null) {
    if (!r) return false;
    const today = todayISO();
    const info = getRecurringCycleInfo(r, new Date());
    const dateToUse = overrideDate || today;
    await saveTransaction({
      type: r.type,
      amount: r.amount,
      categoryId: r.categoryId,
      walletId: r.walletId,
      date: dateToUse,
      time: '08:00',
      note: r.note || 'Định kỳ',
      location: 'Tự động',
      isWork: !!r.isWork || !!getCategory(r.categoryId).isWork,
      recurringId: r.id
    });
    r.lastApplied = info.cycleKey;
    await FM.db.put('recurring', r);
    await reloadAll();
    return true;
  }

  async function applyDueRecurring() {
    const today = todayISO();
    let added = 0;
    for (const r of state.recurring) {
      if (r.paused) continue;
      const info = getRecurringCycleInfo(r, new Date());
      if (r.lastApplied !== info.cycleKey && today >= info.dueISO) {
        await saveTransaction({
          type: r.type, amount: r.amount, categoryId: r.categoryId, walletId: r.walletId,
          date: info.dueISO, time: '08:00', note: r.note || 'Định kỳ',
          location: 'Tự động', isWork: !!r.isWork || !!getCategory(r.categoryId).isWork, recurringId: r.id
        });
        r.lastApplied = info.cycleKey;
        await FM.db.put('recurring', r);
        added++;
      }
    }
    if (added > 0) await reloadAll();
  }

  function getRecurringDatesInMonth(year, month0) {
    const out = [];
    const totalDays = new Date(year, month0 + 1, 0).getDate();
    const ym = `${year}-${String(month0 + 1).padStart(2, '0')}`;
    state.recurring.forEach((r) => {
      if (r.paused) return;
      const freq = r.frequency || 'monthly';
      if (freq === 'monthly') {
        const iso = makeClampedISO(year, month0, Number(r.dayOfMonth) || 1);
        out.push({ date: iso, recurring: r, applied: r.lastApplied === ym });
      } else if (freq === 'weekly') {
        const targetDow = Number.isFinite(Number(r.dayOfWeek)) ? Number(r.dayOfWeek) : 1;
        for (let d = 1; d <= totalDays; d++) {
          const dt = new Date(year, month0, d);
          if (dt.getDay() === targetDow) {
            const iso = `${ym}-${String(d).padStart(2, '0')}`;
            const inf = getRecurringCycleInfo(r, dt);
            out.push({ date: iso, recurring: r, applied: r.lastApplied === inf.cycleKey });
          }
        }
      } else if (freq === 'daily') {
        const today = todayISO();
        if (ym === today.slice(0, 7)) {
          out.push({ date: today, recurring: r, applied: r.lastApplied === today });
        }
      }
    });
    return out;
  }

  function getMatchingTransactionsForBudget(budget, opts = {}) {
    const today = todayISO();
    const curYM = today.slice(0, 7);
    const ym = opts.ym || (budget.autoRenew === false ? (budget.month || curYM) : curYM);
    const sourceTxs = opts.useWalletFilter ? filteredTransactionsByWallet(state.transactions) : state.transactions;
    const catMatch = (t) => {
      if (Array.isArray(budget.categoryIds) && budget.categoryIds.length) {
        return budget.categoryIds.map(Number).includes(Number(t.categoryId));
      }
      if (budget.categoryId) return Number(t.categoryId) === Number(budget.categoryId);
      return true;
    };

    const refNow = new Date();
    const dow = refNow.getDay();
    const monDiff = dow === 0 ? -6 : 1 - dow;
    const monDate = new Date(refNow.getFullYear(), refNow.getMonth(), refNow.getDate() + monDiff);
    const sunDate = new Date(monDate.getFullYear(), monDate.getMonth(), monDate.getDate() + 6);
    const weekStart = `${monDate.getFullYear()}-${String(monDate.getMonth() + 1).padStart(2, '0')}-${String(monDate.getDate()).padStart(2, '0')}`;
    const weekEnd = `${sunDate.getFullYear()}-${String(sunDate.getMonth() + 1).padStart(2, '0')}-${String(sunDate.getDate()).padStart(2, '0')}`;

    return sourceTxs.filter((t) => {
      if (t.type !== 'expense') return false;
      if (budget.scope === 'weekly') {
        return !!t.date && t.date >= weekStart && t.date <= weekEnd && catMatch(t);
      }
      if (!t.date || !t.date.startsWith(ym)) return false;
      if (budget.scope === 'work') return isWorkTx(t) && catMatch(t);
      if (budget.scope === 'category' || budget.scope === 'trip') return catMatch(t);
      return catMatch(t);
    });
  }

  function computeBudgetSpent(budget, opts = {}) {
    return getMatchingTransactionsForBudget(budget, opts).reduce((sum, t) => sum + Number(t.amount), 0);
  }

  function getEffectiveBudgetLimit(budget, opts = {}) {
    const baseLimit = Math.max(0, Number(budget?.amount) || 0);
    if (!budget?.rollover || budget.scope === 'weekly' || budget.scope === 'trip') {
      return { baseLimit, rolloverBonus: 0, effectiveLimit: baseLimit };
    }
    const ym = opts.ym || (budget.autoRenew === false ? (budget.month || todayISO().slice(0, 7)) : todayISO().slice(0, 7));
    const [y, m] = ym.split('-').map(Number);
    const prevD = new Date(y, m - 2, 1);
    const prevYM = `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, '0')}`;
    if (budget.createdAt && String(budget.createdAt).slice(0, 7) > prevYM) {
      return { baseLimit, rolloverBonus: 0, effectiveLimit: baseLimit };
    }
    const prevSpent = computeBudgetSpent(budget, { ...opts, ym: prevYM });
    const rolloverBonus = prevSpent > 0 ? Math.max(0, baseLimit - prevSpent) : 0;
    return { baseLimit, rolloverBonus, effectiveLimit: baseLimit + rolloverBonus };
  }

  function makeClampedISO(year, month0, day) {
    const maxD = new Date(year, month0 + 1, 0).getDate();
    const d = Math.max(1, Math.min(maxD, Number(day) || 1));
    return `${year}-${String(month0 + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  function calcInstallmentDue(it, overrideRemindDays = null) {
    const totalMonths = Math.max(1, Number(it?.totalMonths) || 1);
    const paidMonths = Math.max(0, Math.min(totalMonths, Number(it?.paidMonths) || 0));
    const done = paidMonths >= totalMonths;
    if (done) {
      return { done: true, state: 'done', lbl: 'Xong', cls: 'badge-inc', dueISO: '', daysDiff: 999, totalMonths, paidMonths, remMonths: 0 };
    }

    const today = todayISO();
    const curYM = today.slice(0, 7);
    const now = new Date();
    let targetYear = now.getFullYear();
    let targetMonth = now.getMonth();
    if (it.lastPaidYM === curYM) {
      targetMonth += 1;
      if (targetMonth > 11) { targetMonth = 0; targetYear += 1; }
    }

    const dueDay = Math.max(1, Math.min(31, Number(it.dueDay) || 1));
    const dueISO = makeClampedISO(targetYear, targetMonth, dueDay);
    const t0 = new Date(today + 'T00:00:00').getTime();
    const t1 = new Date(dueISO + 'T00:00:00').getTime();
    const daysDiff = Math.round((t1 - t0) / 86400000);
    const lead = Number(overrideRemindDays ?? it.remindDays ?? state.prefs?.instRemindDays ?? 5);
    const remindDays = Number.isFinite(lead) ? Math.max(0, Math.min(14, lead)) : 5;

    let statusState = 'ok';
    let lbl = it.lastPaidYM === curYM ? `Đã đóng T${now.getMonth() + 1}` : `Kỳ ${paidMonths + 1}/${totalMonths}`;
    let cls = it.lastPaidYM === curYM ? 'badge-inc' : 'badge-info';

    if (daysDiff < 0) {
      statusState = 'overdue';
      lbl = `Trễ ${Math.abs(daysDiff)}N`;
      cls = 'badge-exp';
    } else if (daysDiff === 0) {
      statusState = 'soon';
      lbl = 'Hôm nay';
      cls = 'badge-exp';
    } else if (daysDiff <= remindDays) {
      statusState = 'soon';
      lbl = `Còn ${daysDiff}N`;
      cls = 'badge-warn';
    }

    return {
      done: false,
      state: statusState,
      lbl,
      cls,
      dueISO,
      daysDiff,
      remindDays,
      totalMonths,
      paidMonths,
      remMonths: totalMonths - paidMonths
    };
  }

  function getAlerts() {
    const alerts = [];
    const today = todayISO();
    const curYM = today.slice(0, 7);
    state.budgets.forEach((b) => {
      if (b.autoRenew === false && b.month && b.month !== curYM) return;
      const spent = computeBudgetSpent(b);
      const eff = getEffectiveBudgetLimit(b).effectiveLimit;
      const pct = eff > 0 ? Math.round((spent / eff) * 100) : 0;
      const warnThresh = Math.max(50, Math.min(95, Number(b.warnAt) || 80));
      if (pct >= 100) alerts.push({ level: 'danger', title: `Vượt ${pct}% ngân sách: ${b.name}`, detail: `${fmt(spent)} / ${fmt(eff)}`, page: 'budget' });
      else if (pct >= warnThresh) alerts.push({ level: 'warn', title: `Đạt ${pct}% ngân sách: ${b.name}`, detail: `${fmt(spent)} / ${fmt(eff)}`, page: 'budget' });
    });
    state.debts.forEach((d) => {
      const rem = d.amount - (d.paidAmount || 0);
      if (rem > 0 && d.dueDate && d.dueDate <= today) {
        alerts.push({
          level: 'danger',
          title: `${d.direction === 'borrowed' ? 'Đến hạn trả' : 'Đến hạn thu'}: ${d.person}`,
          detail: `Còn ${fmt(rem)}`,
          page: 'debts'
        });
      }
    });
    state.installments.forEach((it) => {
      const due = calcInstallmentDue(it);
      if (due.done || (due.state !== 'overdue' && due.state !== 'soon')) return;
      const whenTxt = due.daysDiff < 0
        ? `Trễ kỳ trả góp (${Math.abs(due.daysDiff)}N)`
        : due.daysDiff === 0
          ? 'Hôm nay đến hạn trả góp'
          : `Sắp đến hạn trả góp (còn ${due.daysDiff}N)`;
      alerts.push({
        level: due.daysDiff <= 0 ? 'danger' : 'warn',
        kind: 'installment',
        installmentId: it.id,
        daysDiff: due.daysDiff,
        dueISO: due.dueISO,
        amount: Number(it.monthlyAmount) || 0,
        title: `${whenTxt}: ${it.title}`,
        detail: `Kỳ ${due.paidMonths + 1}/${due.totalMonths} · ${fmt(it.monthlyAmount)} · Hạn ${fmtDateShort(due.dueISO)}`,
        page: 'installments'
      });
    });
    return alerts;
  }

  function checkBudgetAlerts() {
    const alerts = getAlerts();
    const hit = alerts.find((a) => a.level === 'danger') || alerts.find((a) => a.level === 'warn');
    if (hit) {
      FM.sound.warn();
      FM.micro?.toast(hit.title);
    }
  }

  function totalAssets() {
    if (state.settings.activeWalletId !== 'all') {
      const w = state.wallets.find((x) => x.id === Number(state.settings.activeWalletId));
      if (w) return Number(w.balance) || 0;
    }
    return state.wallets.reduce((sum, w) => sum + (Number(w.balance) || 0), 0);
  }

  function filteredTransactionsByWallet(list = state.transactions) {
    const wid = state.settings.activeWalletId;
    if (!wid || wid === 'all') return list;
    return list.filter((t) => Number(t.walletId) === Number(wid) || Number(t.toWalletId) === Number(wid));
  }

  function fmtBadgeCount(n) {
    const num = Math.max(0, Math.floor(Number(n) || 0));
    if (num <= 0) return '';
    return num > 99 ? '99+' : String(num);
  }

  function renderCountBadge(badge, variant = 'dock') {
    if (!badge || !badge.count || !badge.label) return '';
    const cls = variant === 'drawer' ? 'drw-badge' : 'qd-badge';
    const tone = badge.urgent ? 'is-alert' : 'is-count';
    return `<span class="${cls} ${tone}">${badge.label}</span>`;
  }

  function getPageBadges() {
    const today = todayISO();
    const curYM = today.slice(0, 7);
    const txs = filteredTransactionsByWallet();

    const makeBadge = (count, urgent = false) => ({
      count,
      label: fmtBadgeCount(count),
      urgent: !!urgent && count > 0
    });

    const budgetWarnCount = state.budgets.reduce((acc, b) => {
      if (b.autoRenew === false && b.month && b.month !== curYM) return acc;
      const spent = computeBudgetSpent(b);
      const eff = getEffectiveBudgetLimit(b).effectiveLimit;
      const warnThresh = Math.max(50, Math.min(95, Number(b.warnAt) || 80));
      const pct = eff > 0 ? Math.round((spent / eff) * 100) : 0;
      return acc + (pct >= warnThresh ? 1 : 0);
    }, 0);

    let unpaidDebtCount = 0;
    let dueDebtCount = 0;
    let dueTodayDebtCount = 0;
    state.debts.forEach((d) => {
      const rem = (Number(d.amount) || 0) - (Number(d.paidAmount) || 0);
      if (rem > 0) {
        unpaidDebtCount += 1;
        if (d.dueDate && d.dueDate <= today) dueDebtCount += 1;
        if (d.dueDate === today) dueTodayDebtCount += 1;
      }
    });

    let activeInstCount = 0;
    let dueInstCount = 0;
    let dueTodayInstCount = 0;
    state.installments.forEach((it) => {
      const due = calcInstallmentDue(it);
      if (due.done) return;
      activeInstCount += 1;
      if (due.state === 'overdue' || due.state === 'soon') dueInstCount += 1;
      if (due.daysDiff <= 0) dueTodayInstCount += 1;
    });

    const incompleteGoals = state.goals.filter(
      (g) => (Number(g.targetAmount) || 0) <= 0 || (Number(g.currentAmount) || 0) < Number(g.targetAmount)
    ).length;

    let todayTxCount = 0;
    let mapCount = 0;
    let workMonthCount = 0;
    txs.forEach((t) => {
      if (t.date === today) todayTxCount += 1;
      const lat = t.lat !== undefined && t.lat !== null && t.lat !== '' ? Number(t.lat) : NaN;
      const lng = t.lng !== undefined && t.lng !== null && t.lng !== '' ? Number(t.lng) : NaN;
      if (Number.isFinite(lat) && Number.isFinite(lng) && !(lat === 0 && lng === 0)) mapCount += 1;
      if (String(t.date || '').slice(0, 7) === curYM && isWorkTx(t)) workMonthCount += 1;
    });

    const calCount = todayTxCount + dueTodayInstCount + dueTodayDebtCount;
    const savCount = incompleteGoals > 0 ? incompleteGoals : state.goals.length;

    return {
      wallets: makeBadge(state.wallets.length, false),
      budget: budgetWarnCount > 0 ? makeBadge(budgetWarnCount, true) : makeBadge(state.budgets.length, false),
      savings: makeBadge(savCount, false),
      debts: dueDebtCount > 0 ? makeBadge(dueDebtCount, true) : makeBadge(unpaidDebtCount, false),
      installments: dueInstCount > 0 ? makeBadge(dueInstCount, true) : makeBadge(activeInstCount, false),
      calendar: makeBadge(calCount, dueTodayInstCount > 0 || dueTodayDebtCount > 0),
      map: makeBadge(mapCount, false),
      journal: makeBadge(state.journal.length, false),
      transactions: makeBadge(todayTxCount, false),
      work: makeBadge(workMonthCount, false)
    };
  }

  function getMonthObligations(refYM = todayISO().slice(0, 7)) {
    const today = todayISO();
    const widFilter = state.settings.activeWalletId;
    const matchWallet = (wid) => widFilter === 'all' || !widFilter || Number(wid) === Number(widFilter);

    const items = [];
    let instTotal = 0;
    let debtTotal = 0;
    let recTotal = 0;

    state.installments.forEach((it) => {
      if (!matchWallet(it.walletId)) return;
      const due = calcInstallmentDue(it);
      if (due.done) return;
      if (it.lastPaidYM !== refYM && (due.dueISO.startsWith(refYM) || due.daysDiff < 0)) {
        const amt = Math.max(0, Number(it.monthlyAmount) || 0);
        instTotal += amt;
        items.push({ kind: 'installment', id: it.id, title: it.title, amount: amt, dueISO: due.dueISO, daysDiff: due.daysDiff, walletId: it.walletId });
      }
    });

    const [ry, rm] = refYM.split('-').map(Number);
    const monthEnd = makeClampedISO(ry, rm - 1, 31);
    state.debts.forEach((d) => {
      if (d.direction !== 'borrowed') return;
      const rem = Math.max(0, (Number(d.amount) || 0) - (Number(d.paidAmount) || 0));
      if (rem > 0 && d.dueDate && d.dueDate <= monthEnd) {
        debtTotal += rem;
        items.push({ kind: 'debt', id: d.id, title: d.person, amount: rem, dueISO: d.dueDate });
      }
    });

    const recDates = getRecurringDatesInMonth(ry, rm - 1);
    recDates.forEach((entry) => {
      const r = entry.recurring;
      if (entry.applied || r.type !== 'expense' || !matchWallet(r.walletId)) return;
      if (entry.date >= today || entry.date.startsWith(refYM)) {
        const amt = Math.max(0, Number(r.amount) || 0);
        recTotal += amt;
        items.push({ kind: 'recurring', id: r.id, title: r.note || getCategory(r.categoryId).name, amount: amt, dueISO: entry.date, walletId: r.walletId });
      }
    });

    items.sort((a, b) => String(a.dueISO || '').localeCompare(String(b.dueISO || '')));
    const totalObligations = instTotal + debtTotal + recTotal;
    const assets = totalAssets();
    const trueSafeAssets = assets - totalObligations;
    const now = new Date();
    const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
    const daysLeft = Math.max(1, daysInMonth - now.getDate() + 1);
    const trueSafeDaily = Math.max(0, Math.round(trueSafeAssets / daysLeft));

    // Per-wallet liquidity check for upcoming 10-day obligations
    const walletNeed = {};
    items.forEach((ob) => {
      if (!ob.walletId) return;
      const dDiff = ob.daysDiff !== undefined ? ob.daysDiff : Math.round((new Date(ob.dueISO + 'T00:00:00') - new Date(today + 'T00:00:00')) / 86400000);
      if (dDiff <= 10) walletNeed[ob.walletId] = (walletNeed[ob.walletId] || 0) + ob.amount;
    });
    const shortfalls = [];
    Object.entries(walletNeed).forEach(([wid, needed]) => {
      const w = state.wallets.find((x) => Number(x.id) === Number(wid));
      if (w && w.type !== 'credit' && Number(w.balance) < needed) {
        shortfalls.push({ wallet: w, needed, balance: Number(w.balance), deficit: needed - Number(w.balance) });
      }
    });

    return { totalObligations, instTotal, debtTotal, recTotal, items, trueSafeAssets, trueSafeDaily, shortfalls };
  }

  function getOfflineCopilotInsights() {
    const insights = [];
    const ob = getMonthObligations();
    ob.shortfalls.forEach((sf) => {
      insights.push({
        level: 'danger',
        icon: 'fa-triangle-exclamation',
        title: `Ví ${sf.wallet.name} còn ${fmtShort(sf.balance, true)}`,
        detail: `Cần ${fmtShort(sf.needed, true)} cho nghĩa vụ 10N tới (thiếu ${fmtShort(sf.deficit, true)})`,
        page: 'installments'
      });
    });

    // Weekly category spend vs 4-week baseline
    const nowT = new Date(todayISO() + 'T00:00:00').getTime();
    const curWeekMap = {};
    const prev4WMap = {};
    state.transactions.forEach((t) => {
      if (t.type !== 'expense' || !t.date) return;
      const diffD = Math.round((nowT - new Date(t.date + 'T00:00:00').getTime()) / 86400000);
      if (diffD >= 0 && diffD < 7) {
        curWeekMap[t.categoryId] = (curWeekMap[t.categoryId] || 0) + Number(t.amount);
      } else if (diffD >= 7 && diffD < 35) {
        prev4WMap[t.categoryId] = (prev4WMap[t.categoryId] || 0) + Number(t.amount);
      }
    });
    let topSpike = null;
    Object.entries(curWeekMap).forEach(([cid, curAmt]) => {
      const base4W = (prev4WMap[cid] || 0) / 4;
      if (base4W >= 50000 && curAmt >= 150000 && curAmt >= base4W * 1.35) {
        const pct = Math.round(((curAmt - base4W) / base4W) * 100);
        if (!topSpike || pct > topSpike.pct) topSpike = { cid: Number(cid), pct, curAmt, base4W };
      }
    });
    if (topSpike) {
      const cat = getCategory(topSpike.cid);
      insights.push({
        level: 'warn',
        icon: 'fa-chart-line',
        title: `${cat.name} tuần này +${topSpike.pct}% vs TB 4 tuần`,
        detail: `Đã chi ${fmtShort(topSpike.curAmt, true)} (TB ${fmtShort(topSpike.base4W, true)}/tuần)`,
        page: 'stats'
      });
    }

    // 7-day backup reminder
    const lastBak = state.settings.lastBackupAt;
    if (state.transactions.length >= 5) {
      const daysSince = lastBak ? Math.floor((Date.now() - new Date(lastBak).getTime()) / 86400000) : 99;
      if (daysSince >= 7) {
        insights.push({
          level: 'warn',
          icon: 'fa-cloud-arrow-up',
          title: lastBak ? `Đã ${daysSince} ngày chưa sao lưu dữ liệu` : 'Chưa tạo bản sao lưu JSON dự phòng',
          detail: 'Chạm để mở Cài đặt & xuất file JSON bảo vệ dữ liệu',
          page: 'settings'
        });
      }
    }

    // Savings surplus tip
    const openGoals = state.goals.filter((g) => (Number(g.currentAmount) || 0) < (Number(g.targetAmount) || 0));
    if (ob.trueSafeAssets > 1500000 && openGoals.length) {
      insights.push({
        level: 'tip',
        icon: 'fa-piggy-bank',
        title: `Khả dụng ròng ${fmtShort(ob.trueSafeAssets, true)} sau trả góp`,
        detail: `Có thể trích thêm vào quỹ "${openGoals[0].name}"`,
        page: 'savings'
      });
    }
    return insights;
  }

  function getQuickTemplates() {
    const saved = Array.isArray(state.prefs?.txTemplates) ? state.prefs.txTemplates : [];
    const result = saved.map((t, idx) => ({ ...t, _savedIdx: idx }));
    if (result.length >= 4) return result.slice(0, 6);

    const freqMap = {};
    state.transactions.filter((t) => t.type === 'expense' && t.amount > 0 && t.note).forEach((t) => {
      const key = `${t.categoryId}_${Math.round(t.amount / 1000)}_${t.note.trim().toLowerCase()}`;
      if (!freqMap[key]) freqMap[key] = { ...t, count: 0 };
      freqMap[key].count += 1;
    });
    const autoList = Object.values(freqMap).sort((a, b) => b.count - a.count);
    for (const item of autoList) {
      if (result.length >= 4) break;
      const dup = result.some((x) => x.note?.toLowerCase() === item.note.toLowerCase() && Number(x.amount) === Number(item.amount));
      if (!dup) {
        result.push({
          note: item.note,
          amount: item.amount,
          type: 'expense',
          categoryId: item.categoryId,
          walletId: item.walletId,
          isWork: !!item.isWork,
          auto: true
        });
      }
    }
    return result;
  }

  function saveQuickTemplate(tpl) {
    const cur = Array.isArray(state.prefs?.txTemplates) ? [...state.prefs.txTemplates] : [];
    cur.unshift({
      note: String(tpl.note || '').trim() || getCategory(tpl.categoryId).name,
      amount: Number(tpl.amount) || 0,
      type: tpl.type || 'expense',
      categoryId: Number(tpl.categoryId),
      walletId: Number(tpl.walletId),
      isWork: !!tpl.isWork,
      autoGPS: tpl.autoGPS !== false,
      location: tpl.location || '',
      lat: tpl.lat ?? null,
      lng: tpl.lng ?? null
    });
    savePrefs({ txTemplates: cur.slice(0, 8) });
  }

  function deleteQuickTemplate(idx) {
    const cur = Array.isArray(state.prefs?.txTemplates) ? [...state.prefs.txTemplates] : [];
    if (idx >= 0 && idx < cur.length) {
      cur.splice(idx, 1);
      savePrefs({ txTemplates: cur });
    }
  }

  function getTripSummaries() {
    const byDate = {};
    const ensureDay = (d) => {
      if (!byDate[d]) byDate[d] = { date: d, txs: [], journals: [], photos: [], locations: new Set(), totalExp: 0, totalInc: 0, isTripOrWork: false };
      return byDate[d];
    };
    state.transactions.forEach((t) => {
      if (!t.date) return;
      const cat = getCategory(t.categoryId);
      const hasPhoto = Boolean(t.imageId && state.imagesMap[t.imageId]);
      const isTripCat = /du lịch/i.test(cat.name) || isWorkTx(t) || hasPhoto;
      if (!isTripCat) return;
      const rec = ensureDay(t.date);
      rec.txs.push(t);
      if (t.type === 'expense') rec.totalExp += Number(t.amount) || 0;
      else if (t.type === 'income') rec.totalInc += Number(t.amount) || 0;
      if (/du lịch/i.test(cat.name) || isWorkTx(t)) rec.isTripOrWork = true;
      if (hasPhoto) rec.photos.push({ src: state.imagesMap[t.imageId], caption: t.note || cat.name, tx: t });
      if (t.location) rec.locations.add(String(t.location).split(',')[0].trim());
    });
    state.journal.forEach((j) => {
      if (!j.date) return;
      const hasPhoto = Boolean(j.imageId && state.imagesMap[j.imageId]);
      const rec = ensureDay(j.date);
      rec.journals.push(j);
      if (j.workNote) rec.isTripOrWork = true;
      if (hasPhoto) rec.photos.push({ src: state.imagesMap[j.imageId], caption: j.title || 'Nhật ký' });
    });

    return Object.values(byDate)
      .filter((d) => d.txs.length > 0 && (d.photos.length > 0 || d.journals.length > 0 || d.locations.size > 0))
      .map((d) => ({
        ...d,
        title: d.journals[0]?.title || (Array.from(d.locations)[0] ? `Tại ${Array.from(d.locations)[0]}` : `Ngày ${fmtDateShort(d.date)}`),
        locationList: Array.from(d.locations)
      }))
      .sort((a, b) => b.date.localeCompare(a.date));
  }

  function getSalarySplitSuggestion(amount) {
    const amt = Number(amount) || 0;
    const rules = state.prefs?.salarySplitRules || { savePct: 20, payInstallments: true };
    const savePct = Math.max(0, Math.min(80, Number(rules.savePct) || 0));
    const saveAmount = Math.round((amt * savePct) / 100 / 1000) * 1000;
    const openGoals = state.goals.filter((g) => (Number(g.currentAmount) || 0) < (Number(g.targetAmount) || 0));
    const dueInsts = state.installments.filter((it) => {
      const d = calcInstallmentDue(it);
      return !d.done && (d.state === 'overdue' || d.state === 'soon');
    });
    return {
      savePct,
      saveAmount,
      topGoal: openGoals[0] || state.goals[0] || null,
      dueInstallments: rules.payInstallments ? dueInsts : []
    };
  }

  async function deleteWalletSafe(walletId, targetWalletId = null) {
    const wid = Number(walletId);
    const tid = targetWalletId ? Number(targetWalletId) : null;
    if (tid && tid !== wid) {
      for (const t of state.transactions) {
        let changed = false;
        const copy = { ...t };
        if (Number(copy.walletId) === wid) { copy.walletId = tid; changed = true; }
        if (Number(copy.toWalletId) === wid) { copy.toWalletId = tid; changed = true; }
        if (changed) await FM.db.put('transactions', copy);
      }
      for (const it of state.installments) {
        if (Number(it.walletId) === wid) {
          await FM.db.put('installments', { ...it, walletId: tid });
        }
      }
      for (const r of state.recurring) {
        if (Number(r.walletId) === wid) {
          await FM.db.put('recurring', { ...r, walletId: tid });
        }
      }
    }
    await FM.db.remove('wallets', wid);
    if (String(state.settings.activeWalletId) === String(wid)) {
      await setSetting('activeWalletId', 'all');
    }
    await reloadAll();
  }

  async function deleteCategorySafe(catId, targetCatId = null) {
    const cid = Number(catId);
    const tid = targetCatId ? Number(targetCatId) : null;
    if (tid && tid !== cid) {
      for (const t of state.transactions) {
        if (Number(t.categoryId) === cid) {
          await FM.db.put('transactions', { ...t, categoryId: tid });
        }
      }
      for (const b of state.budgets) {
        if (Number(b.categoryId) === cid) {
          await FM.db.put('budgets', { ...b, categoryId: tid });
        }
      }
      for (const r of state.recurring) {
        if (Number(r.categoryId) === cid) {
          await FM.db.put('recurring', { ...r, categoryId: tid });
        }
      }
    }
    await FM.db.remove('categories', cid);
    await reloadAll();
  }

  FM.THEMES = THEMES;
  FM.CARD_SKINS = CARD_SKINS;
  FM.state = state;
  FM.util = {
    todayISO, nowTime, fmt, fmtShort, fmtDateShort, fmtFullViDate, fmtShowcaseDate,
    reverseGeocode, captureCurrentLocation, getCachedGpsFix, geocodeAddressOnline, getSavedLocations, isWorkTx,
    greetingByHour, renderIcon, getCategory, getWallet,
    makeClampedISO, calcInstallmentDue, fmtBadgeCount, renderCountBadge
  };
  FM.store = {
    reloadAll, applyVisualSettings, setSetting, savePrefs, saveTransaction, deleteTransaction, attachLocationToTransaction,
    applyDueRecurring, runRecurringNow, getRecurringDatesInMonth,
    computeBudgetSpent, getMatchingTransactionsForBudget, getEffectiveBudgetLimit, getAlerts, getPageBadges,
    getMonthObligations, getOfflineCopilotInsights, getQuickTemplates, saveQuickTemplate, deleteQuickTemplate,
    getTripSummaries, getSalarySplitSuggestion, deleteWalletSafe, deleteCategorySafe,
    totalAssets, filteredTransactionsByWallet
  };
})(window.FM = window.FM || {});
