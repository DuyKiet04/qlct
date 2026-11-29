/* =========================================================
   FinMaster Core — IndexedDB Engine (Offline-first)
   ========================================================= */
(function (FM) {
  const DB_NAME = 'FinMasterDB';
  const DB_VER = 5;
  const STORES = [
    'transactions',
    'wallets',
    'categories',
    'budgets',
    'goals',
    'debts',
    'installments',
    'journal',
    'recurring',
    'images',
    'settings'
  ];

  let _db = null;

  function ensureStores(db) {
    STORES.forEach((name) => {
      if (!db.objectStoreNames.contains(name)) {
        if (name === 'settings') {
          db.createObjectStore(name, { keyPath: 'key' });
        } else {
          const store = db.createObjectStore(name, { keyPath: 'id', autoIncrement: true });
          if (name === 'transactions') {
            store.createIndex('date', 'date', { unique: false });
            store.createIndex('walletId', 'walletId', { unique: false });
            store.createIndex('categoryId', 'categoryId', { unique: false });
          }
          if (name === 'journal') {
            store.createIndex('date', 'date', { unique: false });
          }
          if (name === 'installments') {
            store.createIndex('dueDay', 'dueDay', { unique: false });
          }
        }
      }
    });
  }

  function bindDbLifecycle(db) {
    _db = db;
    _db.onclose = () => { _db = null; };
    _db.onversionchange = () => {
      try { _db.close(); } catch (_) {}
      _db = null;
    };
    return _db;
  }

  function openWithVersion(ver) {
    return new Promise((resolve, reject) => {
      const req = ver !== undefined ? indexedDB.open(DB_NAME, ver) : indexedDB.open(DB_NAME);
      req.onupgradeneeded = (e) => ensureStores(e.target.result);
      req.onsuccess = (e) => resolve(e.target.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('Database bị khóa bởi tab khác'));
    });
  }

  async function open() {
    if (_db) return _db;
    try {
      const db = await openWithVersion(DB_VER);
      const missing = STORES.filter((s) => !db.objectStoreNames.contains(s));
      if (missing.length === 0) return bindDbLifecycle(db);
      const nextVer = (Number(db.version) || DB_VER) + 1;
      try { db.close(); } catch (_) {}
      const upgraded = await openWithVersion(nextVer);
      return bindDbLifecycle(upgraded);
    } catch (err) {
      const msg = String(err?.message || err || '');
      const isVersionErr = err?.name === 'VersionError' || /less than the existing version/i.test(msg);
      if (!isVersionErr) throw err;

      // Self-heal when browser already holds FinMasterDB at a higher schema version
      const curDb = await openWithVersion(undefined);
      const missing = STORES.filter((s) => !curDb.objectStoreNames.contains(s));
      if (missing.length === 0) return bindDbLifecycle(curDb);
      const nextVer = (Number(curDb.version) || DB_VER) + 1;
      try { curDb.close(); } catch (_) {}
      const upgraded = await openWithVersion(nextVer);
      return bindDbLifecycle(upgraded);
    }
  }

  async function txStore(storeName, mode = 'readonly') {
    let db = await open();
    try {
      return db.transaction(storeName, mode).objectStore(storeName);
    } catch (_) {
      _db = null;
      db = await open();
      return db.transaction(storeName, mode).objectStore(storeName);
    }
  }

  async function getAll(storeName) {
    const store = await txStore(storeName, 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async function get(storeName, key) {
    const store = await txStore(storeName, 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function add(storeName, item) {
    const store = await txStore(storeName, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.add(item);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function put(storeName, item) {
    const store = await txStore(storeName, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.put(item);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function remove(storeName, key) {
    const store = await txStore(storeName, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.delete(key);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function clear(storeName) {
    const store = await txStore(storeName, 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async function clearAllData() {
    for (const s of STORES) await clear(s);
  }

  async function getSetting(key, fallback = null) {
    const row = await get('settings', key);
    return row ? row.value : fallback;
  }

  async function setSetting(key, value) {
    await put('settings', { key, value: value === undefined ? null : value });
  }

  async function estimateUsage() {
    const result = { totalBytes: 0, imageBytes: 0, counts: {}, quotaBytes: 50 * 1024 * 1024 };
    for (const name of STORES) {
      const rows = await getAll(name);
      result.counts[name] = rows.length;
      const bytes = new Blob([JSON.stringify(rows)]).size;
      result.totalBytes += bytes;
      if (name === 'images') result.imageBytes = bytes;
    }
    if (navigator.storage && navigator.storage.estimate) {
      try {
        const est = await navigator.storage.estimate();
        if (est.quota) result.quotaBytes = Math.min(est.quota, 250 * 1024 * 1024);
      } catch (_) {}
    }
    return result;
  }

  function isoOffset(daysOffset) {
    const d = new Date();
    d.setDate(d.getDate() + daysOffset);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function prevMonthDate(dayNum) {
    const d = new Date();
    d.setMonth(d.getMonth() - 1);
    const maxD = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(dayNum, maxD));
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  const DEFAULT_CATEGORIES = [
    { name: 'Ăn uống',          emoji: 'fa-utensils',     color: '#FFE4E6', iconColor: '#E11D48', type: 'expense', isWork: true },
    { name: 'Cà phê',           emoji: 'fa-mug-hot',      color: '#FEF3C7', iconColor: '#D97706', type: 'expense', isWork: true },
    { name: 'Di chuyển',        emoji: 'fa-motorcycle',   color: '#DBEAFE', iconColor: '#2563EB', type: 'expense', isWork: true },
    { name: 'Mua sắm',          emoji: 'fa-bag-shopping', color: '#EDE9FE', iconColor: '#7C3AED', type: 'expense', isWork: false },
    { name: 'Hóa đơn',          emoji: 'fa-bolt',         color: '#FEF3C7', iconColor: '#B45309', type: 'expense', isWork: false },
    { name: 'Sức khỏe',         emoji: 'fa-heart-pulse',  color: '#D1FAE5', iconColor: '#059669', type: 'expense', isWork: false },
    { name: 'Giải trí',         emoji: 'fa-film',         color: '#E0E7FF', iconColor: '#4F46E5', type: 'expense', isWork: false },
    { name: 'Du lịch',          emoji: 'fa-plane',        color: '#E0F2FE', iconColor: '#0284C7', type: 'expense', isWork: false },
    { name: 'Lương',            emoji: 'fa-sack-dollar',  color: '#D1FAE5', iconColor: '#059669', type: 'income',  isWork: false },
    { name: 'Thưởng & Phụ cấp', emoji: 'fa-gift',         color: '#EDE9FE', iconColor: '#7C3AED', type: 'income',  isWork: true },
    { name: 'Đầu tư',           emoji: 'fa-chart-line',   color: '#CCFBF1', iconColor: '#0D9488', type: 'income',  isWork: false },
    { name: 'Khác',             emoji: 'fa-box-open',     color: '#EEF2F6', iconColor: '#475569', type: 'expense', isWork: false }
  ];

  const DEFAULT_WALLETS = [
    { name: 'Tiền mặt',     type: 'cash',    balance: 3250000,  icon: 'fa-money-bill-wave', color: '#D1FAE5', iconColor: '#059669' },
    { name: 'Ngân hàng MB', type: 'bank',    balance: 18500000, icon: 'fa-building-columns',color: '#DBEAFE', iconColor: '#2563EB' },
    { name: 'Ví MoMo',      type: 'ewallet', balance: 2450000,  icon: 'fa-mobile-screen',   color: '#FFE4E6', iconColor: '#E11D48' }
  ];

  async function seedBaseOnly() {
    const existingCats = await getAll('categories');
    if (existingCats.length === 0) {
      for (const c of DEFAULT_CATEGORIES) await add('categories', c);
    }
    const existingWallets = await getAll('wallets');
    if (existingWallets.length === 0) {
      for (const w of DEFAULT_WALLETS) {
        await add('wallets', { ...w, createdAt: new Date().toISOString() });
      }
    }
  }

  async function seedDemoData() {
    await seedBaseOnly();
    const cats = await getAll('categories');
    const wallets = await getAll('wallets');
    const catByName = (n) => (cats.find((c) => c.name === n) || cats[0]).id;
    const wCash = (wallets.find((w) => w.type === 'cash') || wallets[0]).id;
    const wBank = (wallets.find((w) => w.type === 'bank') || wallets[0]).id;
    const wMomo = (wallets.find((w) => w.type === 'ewallet') || wallets[0]).id;

    const sampleTxs = [
      {
        type: 'income', amount: 22000000, categoryId: catByName('Lương'), walletId: wBank,
        date: isoOffset(-6), time: '09:05', note: 'Lương tháng', location: 'Đường Lê Duẩn, P. Bến Nghé, TP.HCM',
        lat: 10.7798, lng: 106.7009, isWork: false
      },
      {
        type: 'expense', amount: 65000, categoryId: catByName('Ăn uống'), walletId: wCash,
        date: isoOffset(0), time: '12:15', note: 'Cơm trưa văn phòng', location: 'Đường Nguyễn Huệ, P. Bến Nghé, TP.HCM',
        lat: 10.7752, lng: 106.7021, isWork: true
      },
      {
        type: 'expense', amount: 49000, categoryId: catByName('Cà phê'), walletId: wMomo,
        date: isoOffset(0), time: '08:40', note: 'Cold Brew sáng', location: 'Đường Lê Lợi, P. Bến Thành, TP.HCM',
        lat: 10.7731, lng: 106.6989, isWork: true
      },
      {
        type: 'expense', amount: 120000, categoryId: catByName('Di chuyển'), walletId: wMomo,
        date: isoOffset(-1), time: '18:20', note: 'Grab gặp khách', location: 'Đường Võ Văn Tần, P. 6, Q.3, TP.HCM',
        lat: 10.7844, lng: 106.6845, isWork: true
      },
      {
        type: 'expense', amount: 420000, categoryId: catByName('Mua sắm'), walletId: wBank,
        date: isoOffset(-2), time: '20:10', note: 'Áo sơ mi', location: 'Đường Đồng Khởi, P. Bến Nghé, TP.HCM',
        lat: 10.7779, lng: 106.7027, isWork: false
      },
      {
        type: 'expense', amount: 880000, categoryId: catByName('Hóa đơn'), walletId: wBank,
        date: isoOffset(-3), time: '10:00', note: 'Điện & Internet', location: 'Đường Điện Biên Phủ, P. 22, Bình Thạnh, TP.HCM',
        lat: 10.8038, lng: 106.7145, isWork: false
      },
      {
        type: 'expense', amount: 260000, categoryId: catByName('Ăn uống'), walletId: wMomo,
        date: isoOffset(-4), time: '19:45', note: 'Lẩu cùng team', location: 'Đường Phan Xích Long, P. 2, Phú Nhuận, TP.HCM',
        lat: 10.7992, lng: 106.6802, isWork: true
      },
      {
        type: 'expense', amount: 185000, categoryId: catByName('Giải trí'), walletId: wMomo,
        date: isoOffset(-5), time: '21:00', note: 'CGV Landmark 81', location: '208 Nguyễn Hữu Cảnh, P. 22, Bình Thạnh, TP.HCM',
        lat: 10.7950, lng: 106.7218, isWork: false
      },
      {
        type: 'expense', amount: 3400000, categoryId: catByName('Ăn uống'), walletId: wBank,
        date: prevMonthDate(10), time: '12:30', note: 'Ăn uống tháng trước', location: 'Đường Pasteur, P. Bến Nghé, TP.HCM',
        lat: 10.7760, lng: 106.7010, isWork: false
      }
    ];

    for (const tx of sampleTxs) {
      await add('transactions', { ...tx, createdAt: new Date().toISOString() });
    }

    const nowYM = isoOffset(0).slice(0, 7);
    await add('budgets', { name: 'Ăn uống', scope: 'category', categoryId: catByName('Ăn uống'), amount: 3500000, month: nowYM, createdAt: new Date().toISOString() });
    await add('budgets', { name: 'Đi làm', scope: 'work', categoryId: null, amount: 1800000, month: nowYM, createdAt: new Date().toISOString() });
    await add('budgets', { name: 'Tuần này', scope: 'weekly', categoryId: null, amount: 1500000, month: nowYM, createdAt: new Date().toISOString() });
    await add('budgets', { name: 'Đà Lạt', scope: 'trip', categoryId: catByName('Du lịch'), amount: 4500000, month: nowYM, createdAt: new Date().toISOString() });

    await add('goals', { name: 'Quỹ dự phòng', icon: 'fa-shield-halved', targetAmount: 50000000, currentAmount: 18500000, monthlyContribution: 3500000, color: '#D1FAE5', createdAt: new Date().toISOString() });
    await add('goals', { name: 'MacBook Pro', icon: 'fa-laptop', targetAmount: 42000000, currentAmount: 14000000, monthlyContribution: 4000000, color: '#DBEAFE', createdAt: new Date().toISOString() });
    await add('goals', { name: 'iPhone 17 Pro', icon: 'fa-mobile-screen-button', targetAmount: 32000000, currentAmount: 21500000, monthlyContribution: 3500000, color: '#EDE9FE', createdAt: new Date().toISOString() });

    await add('debts', {
      direction: 'lent', person: 'Minh Tuấn', amount: 2000000, paidAmount: 500000,
      dueDate: isoOffset(5), note: 'Đặt cọc team',
      payments: [{ amount: 500000, date: isoOffset(-3), note: 'CK đợt 1' }],
      createdAt: new Date().toISOString()
    });
    await add('debts', {
      direction: 'borrowed', person: 'Trả góp thẻ', amount: 4500000, paidAmount: 1500000,
      dueDate: isoOffset(12), note: 'Tai nghe',
      payments: [{ amount: 1500000, date: isoOffset(-15), note: 'Kỳ 1/3' }],
      createdAt: new Date().toISOString()
    });

    const curDay = new Date().getDate();
    const soonDay = Math.min(28, curDay + 2);
    await add('installments', {
      title: 'iPhone 17 Pro',
      provider: 'Thẻ tín dụng 0%',
      icon: 'fa-mobile-screen-button',
      walletId: wBank,
      categoryId: catByName('Mua sắm'),
      itemPrice: 32000000,
      downPayment: 8000000,
      totalMonths: 12,
      paidMonths: 4,
      monthlyAmount: 2050000,
      conversionFee: 600000,
      dueDay: soonDay,
      startDate: prevMonthDate(soonDay),
      lastPaidYM: '',
      note: 'Trả góp 0% 12T qua thẻ MB',
      payments: [
        { term: 4, amount: 2050000, date: prevMonthDate(soonDay), note: 'Kỳ 4/12' }
      ],
      createdAt: new Date().toISOString()
    });
    await add('installments', {
      title: 'Tai nghe AirPods Max',
      provider: 'MoMo Ví Trả Sau',
      icon: 'fa-headphones',
      walletId: wMomo,
      categoryId: catByName('Mua sắm'),
      itemPrice: 12000000,
      downPayment: 0,
      totalMonths: 6,
      paidMonths: 2,
      monthlyAmount: 2120000,
      conversionFee: 0,
      dueDay: Math.max(1, Math.min(28, curDay + 8)),
      startDate: prevMonthDate(10),
      lastPaidYM: nowYM,
      note: 'Góp 6 kỳ qua MoMo',
      payments: [
        { term: 2, amount: 2120000, date: isoOffset(-5), note: 'Kỳ 2/6' }
      ],
      createdAt: new Date().toISOString()
    });

    await add('journal', {
      date: isoOffset(0), title: 'Hoàn thiện Sprint UI',
      content: 'Tập trung tối ưu FinMaster, trưa ăn cùng team.',
      workNote: 'Deploy UI mới & bản đồ',
      mood: 'fa-face-smile-beam', createdAt: new Date().toISOString()
    });

    await add('recurring', {
      type: 'expense', amount: 880000, categoryId: catByName('Hóa đơn'),
      walletId: wBank, frequency: 'monthly', note: 'Internet & Điện',
      isWork: false, lastApplied: nowYM, createdAt: new Date().toISOString()
    });

    await setSetting('username', 'Minh Khôi');
    await setSetting('seeded', true);
  }

  FM.db = {
    STORES, open, getAll, get, add, put, remove, clear, clearAllData,
    getSetting, setSetting, estimateUsage, seedBaseOnly, seedDemoData,
    DEFAULT_CATEGORIES, DEFAULT_WALLETS
  };
})(window.FM = window.FM || {});
