/* =========================================================
   FinMaster Core — Central State, Icon Renderer & Operations
   ========================================================= */
(function (FM) {
  const DAYS_VI = ['CN', 'Thứ 2', 'Thứ 3', 'Thứ 4', 'Thứ 5', 'Thứ 6', 'Thứ 7'];
  const DAYS_SHORT = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
  const geoCache = {};
  const LS_SETTINGS = 'fm_settings_v2';
  const LS_PREFS = 'fm_prefs_v1';

  const THEMES = {
    ios26:   { id: 'ios26',   name: 'Apple iOS 26',     sub: 'Liquid Glass',    accent: '#FF6B00', lightBg: '#F2F2F7', darkBg: '#000000' },
    google:  { id: 'google',  name: 'Google Material 3', sub: 'Material You',    accent: '#1A73E8', lightBg: '#F3F6FC', darkBg: '#0E1117' },
    revolut: { id: 'revolut', name: 'Revolut Ultra',    sub: 'Metal Fintech',   accent: '#0075EB', lightBg: '#F4F5F8', darkBg: '#080A0F' },
    stripe:  { id: 'stripe',  name: 'Stripe Atlas',     sub: 'Midnight Indigo', accent: '#635BFF', lightBg: '#F6F9FC', darkBg: '#071324' },
    spotify: { id: 'spotify', name: 'Spotify Pulse',    sub: 'Carbon Mint',     accent: '#1DB954', lightBg: '#F2F8F4', darkBg: '#121212' },
    samsung: { id: 'samsung', name: 'Samsung One UI',   sub: 'AMOLED Horizon',  accent: '#0381FE', lightBg: '#F1F2F6', darkBg: '#010101' }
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
    calYear: new Date().getFullYear(),
    calMonth: new Date().getMonth(),
    calSelectedDate: null,
    statsPeriod: 'month',
    statsChartTab: 'line',
    txView: 'timeline',
    txType: 'all',
    txMonth: '',
    txWalletId: 'all',
    budgetScope: 'all',
    debtsTab: 'all',
    journalTab: 'all',
    journalMood: 'all',
    mapTimeRange: 'all',
    mapWorkOnly: false,
    mapBoundsOnly: false,
    mapType: 'street',
    mapPinMode: 'cluster',
    mapDockTab: 'stats',
    mapZoneGroup: 'area',
    mapDockState: 1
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
    journal: [],
    recurring: [],
    imagesMap: {},
    settings: {
      username: initLsSettings.username || 'Bạn',
      avatarImageId: initLsSettings.avatarImageId || null,
      avatarData: null,
      theme: THEMES[initLsSettings.theme] ? initLsSettings.theme : (THEMES[localStorage.getItem('fm_theme')] ? localStorage.getItem('fm_theme') : 'ios26'),
      darkMode: initLsSettings.darkMode !== undefined ? !!initLsSettings.darkMode : (localStorage.getItem('fm_dark') === '1'),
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
    const [txs, wallets, cats, budgets, goals, debts, journal, recurring, images, settingsRows] = await Promise.all([
      FM.db.getAll('transactions'),
      FM.db.getAll('wallets'),
      FM.db.getAll('categories'),
      FM.db.getAll('budgets'),
      FM.db.getAll('goals'),
      FM.db.getAll('debts'),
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
    state.settings = {
      username: pickSetting('username', 'Minh Khôi'),
      avatarImageId: avatarImgId,
      avatarData: avatarImgId ? state.imagesMap[avatarImgId] : pickSetting('avatarData', null),
      theme: resolvedTheme,
      darkMode: !!rawDark,
      soundEnabled: !!pickSetting('soundEnabled', true),
      hapticEnabled: pickSetting('hapticEnabled', true) !== false,
      hideBalance: !!pickSetting('hideBalance', false),
      compressKB: Number(pickSetting('compressKB', 100)) || 100,
      pin: pickSetting('pin', null),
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
    document.documentElement.setAttribute('data-theme', t);
    document.documentElement.setAttribute('data-dark', state.settings.darkMode ? '1' : '0');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.settings.darkMode ? tMeta.darkBg : tMeta.lightBg);
    try {
      localStorage.setItem('fm_theme', t);
      localStorage.setItem('fm_dark', state.settings.darkMode ? '1' : '0');
      const { avatarData, ...persistable } = state.settings;
      writeLocalJson(LS_SETTINGS, persistable);
    } catch (_) {}
  }

  async function setSetting(key, value) {
    state.settings[key] = value;
    try {
      const { avatarData, ...persistable } = state.settings;
      writeLocalJson(LS_SETTINGS, persistable);
    } catch (_) {}
    if (key === 'theme' || key === 'darkMode') applyVisualSettings();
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
      if (record.type === 'income') await applyWalletDelta(record.walletId, +record.amount);
      else if (record.type === 'expense') await applyWalletDelta(record.walletId, -record.amount);
      else if (record.type === 'transfer') {
        await applyWalletDelta(record.walletId, -record.amount);
        await applyWalletDelta(record.toWalletId, +record.amount);
      }
    }
    await reloadAll();
    checkBudgetAlerts();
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

  async function applyDueRecurring() {
    const nowYM = todayISO().slice(0, 7);
    let added = 0;
    for (const r of state.recurring) {
      if (r.frequency === 'monthly' && r.lastApplied !== nowYM) {
        await saveTransaction({
          type: r.type, amount: r.amount, categoryId: r.categoryId, walletId: r.walletId,
          date: `${nowYM}-01`, time: '08:00', note: r.note || 'Định kỳ',
          location: 'Tự động', isWork: !!r.isWork, recurringId: r.id
        });
        r.lastApplied = nowYM;
        await FM.db.put('recurring', r);
        added++;
      }
    }
    if (added > 0) await reloadAll();
  }

  function computeBudgetSpent(budget) {
    const now = new Date();
    const ym = budget.month || todayISO().slice(0, 7);
    return state.transactions.filter((t) => {
      if (t.type !== 'expense') return false;
      if (budget.scope === 'weekly') {
        const diff = (now - new Date(t.date)) / 86400000;
        return diff >= 0 && diff < 7;
      }
      if (!t.date || !t.date.startsWith(ym)) return false;
      if (budget.scope === 'work') return !!t.isWork;
      if (budget.scope === 'category' || budget.scope === 'trip') return Number(t.categoryId) === Number(budget.categoryId);
      return true;
    }).reduce((sum, t) => sum + Number(t.amount), 0);
  }

  function getAlerts() {
    const alerts = [];
    state.budgets.forEach((b) => {
      const spent = computeBudgetSpent(b);
      const pct = b.amount > 0 ? Math.round((spent / b.amount) * 100) : 0;
      if (pct >= 100) alerts.push({ level: 'danger', title: `Vượt ${pct}% ngân sách: ${b.name}`, detail: `${fmt(spent)} / ${fmt(b.amount)}` });
      else if (pct >= 80) alerts.push({ level: 'warn', title: `Đạt ${pct}% ngân sách: ${b.name}`, detail: `${fmt(spent)} / ${fmt(b.amount)}` });
    });
    const today = todayISO();
    state.debts.forEach((d) => {
      const rem = d.amount - (d.paidAmount || 0);
      if (rem > 0 && d.dueDate && d.dueDate <= today) {
        alerts.push({
          level: 'danger',
          title: `${d.direction === 'borrowed' ? 'Đến hạn trả' : 'Đến hạn thu'}: ${d.person}`,
          detail: `Còn ${fmt(rem)}`
        });
      }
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

  FM.THEMES = THEMES;
  FM.state = state;
  FM.util = {
    todayISO, nowTime, fmt, fmtShort, fmtDateShort, fmtFullViDate, fmtShowcaseDate,
    reverseGeocode, greetingByHour, renderIcon, getCategory, getWallet
  };
  FM.store = {
    reloadAll, applyVisualSettings, setSetting, savePrefs, saveTransaction, deleteTransaction,
    applyDueRecurring, computeBudgetSpent, getAlerts, totalAssets, filteredTransactionsByWallet
  };
})(window.FM = window.FM || {});
