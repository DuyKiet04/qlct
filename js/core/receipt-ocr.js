/* =========================================================
   FinMaster Core — Auto Receipt Scanner (Tesseract.js OCR)
   Silently extracts amount, merchant, category, date & time
   when a receipt is detected; ignores non-receipt photos.
   ========================================================= */
(function (FM) {
  const TESSERACT_CDN = 'https://cdn.jsdelivr.net/npm/tesseract.js@5/dist/tesseract.min.js';
  const SCAN_TIMEOUT_MS = 20000;

  let _workerPromise = null;
  let _cdnLoadPromise = null;

  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/₫/g, 'd');
  }

  function normLine(str) {
    return stripAccents(str).toLowerCase().replace(/\s+/g, ' ').trim();
  }

  const TOTAL_STRONG_RE = /\b(t[o0]ng\s*c[o0]ng|t[o0]ng\s*tien|t[o0]ng\s*thanh\s*t[o0]an|khach\s*phai\s*tra|phai\s*tra|thanh\s*t[o0]an|thanh\s*tien|t[o0]ng\s*hd|t[o0]ng\s*hoa\s*don|s[o0]\s*tien|grand\s*total|amount\s*due|net\s*total|net\s*amount|total\s*due|sub\s*total|subtotal|t[o0]tal|t\.?\s*c[o0]ng)\b/i;
  const TOTAL_PREFERRED_RE = /\b(t[o0]ng\s*c[o0]ng|t[o0]ng\s*thanh\s*t[o0]an|khach\s*phai\s*tra|phai\s*tra|thanh\s*t[o0]an|thanh\s*tien|grand\s*total|amount\s*due|net\s*total|t[o0]tal)\b/i;
  const IGNORE_MONEY_LINE_RE = /\b(mst|ma\s*so\s*thue|tax\s*code|hotline|dien\s*thoai|sdt|tel|fax|ma\s*hd|so\s*hd|bill\s*no|invoice\s*no|ref|ma\s*gd|wifi|pass|mat\s*khau|ban\s*:|table|pos\s*id|tien\s*khach\s*dua|khach\s*dua|tien\s*thoi|tien\s*thua|change|tien\s*mat\s*dua)\b/i;
  const RECEIPT_CUE_RE = /\b(hoa\s*don|bien\s*lai|phieu\s*tinh\s*tien|phieu\s*thanh\s*toan|cam\s*on\s*quy\s*khach|hen\s*gap\s*lai|thank\s*you|invoice|receipt|thu\s*ngan|cashier|mst|don\s*gia|so\s*luong|thanh\s*tien|tong\s*cong|chuyen\s*khoan|giao\s*dich\s*thanh\s*cong|vnd|d\/c|dia\s*chi|vat|giam\s*gia|chiet\s*khau)\b/i;

  const KNOWN_MERCHANTS = [
    { re: /highlands/i, name: 'Highlands Coffee' },
    { re: /phuc\s*long/i, name: 'Phúc Long' },
    { re: /coffee\s*house/i, name: 'The Coffee House' },
    { re: /katinat/i, name: 'Katinat' },
    { re: /starbucks/i, name: 'Starbucks' },
    { re: /trung\s*nguyen/i, name: 'Trung Nguyên' },
    { re: /mixue/i, name: 'Mixue' },
    { re: /gong\s*cha/i, name: 'Gong Cha' },
    { re: /cheese\s*coffee/i, name: 'Cheese Coffee' },
    { re: /circle\s*k/i, name: 'Circle K' },
    { re: /\bgs\s*25\b/i, name: 'GS25' },
    { re: /7[-\s]*eleven/i, name: '7-Eleven' },
    { re: /ministop/i, name: 'Ministop' },
    { re: /family\s*mart/i, name: 'FamilyMart' },
    { re: /w[il]nmart|vinmart/i, name: 'WinMart' },
    { re: /co\.?op\s*mart/i, name: 'Co.opmart' },
    { re: /bach\s*hoa\s*xanh/i, name: 'Bách Hóa Xanh' },
    { re: /\baeon\b/i, name: 'AEON' },
    { re: /lotte\s*mart/i, name: 'Lotte Mart' },
    { re: /\bemart\b/i, name: 'Emart' },
    { re: /\bkfc\b/i, name: 'KFC' },
    { re: /jollibee/i, name: 'Jollibee' },
    { re: /lotteria/i, name: 'Lotteria' },
    { re: /mcdonald/i, name: "McDonald's" },
    { re: /pizza\s*4p/i, name: "Pizza 4P's" },
    { re: /gogi/i, name: 'GoGi House' },
    { re: /haidilao/i, name: 'Haidilao' },
    { re: /pharmacity/i, name: 'Pharmacity' },
    { re: /long\s*chau/i, name: 'Nhà thuốc Long Châu' },
    { re: /an\s*khang/i, name: 'Nhà thuốc An Khang' },
    { re: /guardian/i, name: 'Guardian' },
    { re: /hasaki/i, name: 'Hasaki' },
    { re: /uniqlo/i, name: 'Uniqlo' },
    { re: /\bgrab\b/i, name: 'Grab' },
    { re: /petrolimex/i, name: 'Petrolimex' },
    { re: /vietcombank|\bvcb\b/i, name: 'Vietcombank' },
    { re: /\bmbbank\b|mb\s*bank/i, name: 'MB Bank' },
    { re: /techcombank/i, name: 'Techcombank' },
    { re: /\bmomo\b/i, name: 'Ví MoMo' },
    { re: /zalopay/i, name: 'ZaloPay' },
    { re: /vnpay/i, name: 'VNPAY' }
  ];

  const CATEGORY_RULES = [
    { catName: 'Cà phê', re: /\b(ca\s*phe|coffee|highlands|phuc\s*long|starbucks|katinat|trung\s*nguyen|espresso|latte|americano|cold\s*brew|cappuccino|tra\s*sua|mixue|gong\s*cha|koi\s*the|matcha)\b/i },
    { catName: 'Di chuyển', re: /\b(grab|xanh\s*sm|be\s*group|taxi|petrolimex|xang|a95|e5|do\s*xang|gui\s*xe|giu\s*xe|bai\s*xe|parking|ve\s*xe|thu\s*phi|cao\s*toc)\b/i },
    { catName: 'Sức khỏe', re: /\b(nha\s*thuoc|pharmacity|long\s*chau|an\s*khang|thuoc|pharmacy|benh\s*vien|phong\s*kham|clinic|kham\s*benh|vitamin)\b/i },
    { catName: 'Hóa đơn', re: /\b(tien\s*dien|dien\s*luc|evn|tien\s*nuoc|cap\s*nuoc|internet|wifi|fpt\s*telecom|viettel|vnpt|cuoc\s*thue\s*bao|hoa\s*don\s*dien)\b/i },
    { catName: 'Giải trí', re: /\b(cgv|lotte\s*cinema|bhd\s*star|galaxy\s*cinema|rap\s*chieu|ve\s*xem\s*phim|karaoke|billiards|bi-a)\b/i },
    { catName: 'Du lịch', re: /\b(hotel|khach\s*san|resort|homestay|agoda|booking|vietjet|vietnam\s*airlines|bamboo|ve\s*may\s*bay)\b/i },
    { catName: 'Mua sắm', re: /\b(circle\s*k|gs\s*25|winmart|vinmart|ministop|7[-\s]*eleven|familymart|bach\s*hoa\s*xanh|coopmart|co\.opmart|aeon|lotte\s*mart|emart|sieu\s*thi|uniqlo|guardian|hasaki|hoa\s*my\s*pham|quan\s*ao|giay\s*dep)\b/i },
    { catName: 'Ăn uống', re: /\b(com|pho|bun|hu\s*tieu|banh\s*mi|lau|nuong|nha\s*hang|quan\s*an|kfc|jollibee|lotteria|mcdonald|pizza|gogi|haidilao|bistro|buffet|mon\s*an|thuc\s*an|nuoc\s*suoi|tra\s*chanh)\b/i }
  ];

  function extractMoneyCandidates(line, rawLine) {
    const results = [];
    // Mask dates and times so 28/11/2026 or 14:05 aren't mistaken for amounts
    const cleaned = String(line || '')
      .replace(/\b\d{1,2}[\/-]\d{1,2}[\/-]\d{2,4}\b/g, ' ')
      .replace(/\b\d{4}[\/-]\d{1,2}[\/-]\d{1,2}\b/g, ' ')
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ');

    // Match 58.000, 1,250,000, 120 000, or explicit currency like 65000d / 65000 vnd / 58.000₫
    const moneyRe = /(?:^|[^\d])([+-]?\s*(?:\d{1,3}(?:[.,\s]\d{3})+|\d{4,9}))(?:\s*(vnd|vnđ|dong|d|đ)(?=\s|$|[^a-z0-9_]))?/gi;
    let m;
    while ((m = moneyRe.exec(cleaned))) {
      const token = m[1].replace(/[^\d]/g, '');
      const fullSeg = m[0];
      const hasSeparator = /[.,]\d{3}/.test(m[1]) || /\s\d{3}/.test(m[1]);
      const hasCurrencyUnit = Boolean(m[2]) || /\d\s*[₫đd](?=\s|$|[^a-z0-9_])/i.test(rawLine);
      if (!token) continue;

      // Reject phone numbers, long barcodes, tax IDs, years
      if (token.length >= 10 || (token.startsWith('0') && token.length >= 8)) continue;
      const val = Number(token);
      if (!isFinite(val) || val < 1000 || val > 500000000) continue;
      if (!hasSeparator && !hasCurrencyUnit && val >= 1990 && val <= 2035) continue;
      if (!hasSeparator && !hasCurrencyUnit && val % 100 !== 0) continue;

      let score = 0;
      if (hasSeparator) score += 2;
      if (hasCurrencyUnit) score += 2;
      if (val % 500 === 0) score += 1;
      if (fullSeg.includes('.00') && !/[.,]\d{3}/.test(m[1])) continue;
      results.push({ value: val, formatted: hasSeparator || hasCurrencyUnit, score });
    }

    // Match compact "58k" / "58K" when currency cue exists
    const kRe = /\b(\d{1,4})\s*k\b/gi;
    let km;
    while ((km = kRe.exec(cleaned))) {
      const val = Number(km[1]) * 1000;
      if (val >= 1000 && val <= 999000) results.push({ value: val, formatted: true, score: 2 });
    }

    return results;
  }

  function extractDateTime(lines) {
    let foundDate = '';
    let foundTime = '';
    for (const raw of lines) {
      if (!foundDate) {
        let m = raw.match(/\b(\d{1,2})[\/-](\d{1,2})[\/-](\d{2,4})\b/);
        if (m) {
          let d = Number(m[1]), mo = Number(m[2]), y = Number(m[3]);
          if (y < 100) y += 2000;
          if (y >= 2020 && y <= 2032 && mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
            foundDate = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
          }
        } else {
          m = raw.match(/\b(20\d{2})[\/-](\d{1,2})[\/-](\d{1,2})\b/);
          if (m) {
            const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
            if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
              foundDate = `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
            }
          }
        }
      }
      if (!foundTime) {
        const tm = raw.match(/\b([01]?\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?\b/);
        if (tm) {
          foundTime = `${String(Number(tm[1])).padStart(2, '0')}:${tm[2]}`;
        }
      }
    }
    return { date: foundDate, time: foundTime };
  }

  function extractMerchant(rawLines, fullNorm) {
    for (const b of KNOWN_MERCHANTS) {
      if (b.re.test(fullNorm)) return b.name;
    }
    const skipHeader = /^(hoa\s*don|bien\s*lai|phieu\s*(tinh\s*tien|thanh\s*toan)|receipt|invoice|mst|ma\s*so\s*thue|dia\s*chi|d\/c|dc|sdt|dt|tel|hotline|ngay|gio|thu\s*ngan|so\s*hd)/i;
    for (let i = 0; i < Math.min(5, rawLines.length); i++) {
      const line = rawLines[i].trim();
      const norm = normLine(line);
      if (line.length < 3 || line.length > 36) continue;
      if (skipHeader.test(norm)) continue;
      if (/\d{7,}/.test(line)) continue;
      if (/^[\d\W]+$/.test(line)) continue;
      const letters = (norm.match(/[a-z]/g) || []).length;
      if (letters >= 3) return line.replace(/[*=_~#]+/g, '').trim();
    }
    return '';
  }

  function guessCategoryId(fullNorm, type) {
    const cats = FM.state?.categories || [];
    const targetType = type || 'expense';
    for (const rule of CATEGORY_RULES) {
      if (rule.re.test(fullNorm)) {
        const found = cats.find((c) => c.type === targetType && c.name === rule.catName);
        if (found) return found.id;
      }
    }
    return null;
  }

  function parseReceiptText(rawText, confidence = 80) {
    const text = String(rawText || '').trim();
    const empty = { isReceipt: false, amount: 0, type: 'expense', categoryId: null, note: '', date: '', time: '', merchant: '' };
    if (!text) return empty;

    const rawLines = text.split(/\r?\n/).map((l) => l.trim()).filter((l) => l.length >= 2);
    if (rawLines.length < 2) return empty;

    const fullNorm = normLine(text);
    const cues = fullNorm.match(new RegExp(RECEIPT_CUE_RE.source, 'gi')) || [];
    const hasMerchant = KNOWN_MERCHANTS.some((b) => b.re.test(fullNorm));
    const { date, time } = extractDateTime(rawLines);

    let receiptScore = cues.length * 2 + (hasMerchant ? 2 : 0) + (date ? 1 : 0) + (time ? 1 : 0);

    const totalHits = [];
    const fallbackMoney = [];

    for (let i = 0; i < rawLines.length; i++) {
      const rawLine = rawLines[i];
      const nLine = normLine(rawLine);
      if (IGNORE_MONEY_LINE_RE.test(nLine)) continue;

      const isTotalLine = TOTAL_STRONG_RE.test(nLine);
      const isPreferred = TOTAL_PREFERRED_RE.test(nLine);
      let cands = extractMoneyCandidates(nLine, rawLine);

      // POS printers often put amount on the next line under "TỔNG CỘNG"
      if (isTotalLine && cands.length === 0 && i + 1 < rawLines.length) {
        const nextNorm = normLine(rawLines[i + 1]);
        if (!IGNORE_MONEY_LINE_RE.test(nextNorm)) {
          cands = extractMoneyCandidates(nextNorm, rawLines[i + 1]);
        }
      }

      if (cands.length > 0) {
        const bestOnLine = cands.reduce((a, b) => (b.value > a.value ? b : a), cands[0]);
        if (isTotalLine) {
          totalHits.push({
            value: bestOnLine.value,
            priority: isPreferred ? 2 : 1,
            order: i
          });
        } else if (bestOnLine.formatted) {
          fallbackMoney.push(bestOnLine);
        }
      }
    }

    if (fallbackMoney.length >= 2) receiptScore += 2;
    else if (fallbackMoney.length === 1) receiptScore += 1;

    let amount = 0;
    let matchedTotalKeyword = false;
    if (totalHits.length > 0) {
      matchedTotalKeyword = true;
      totalHits.sort((a, b) => (b.priority - a.priority) || (b.order - a.order));
      amount = totalHits[0].value;
    } else if (receiptScore >= 3 && fallbackMoney.length > 0) {
      fallbackMoney.sort((a, b) => (b.score - a.score) || (b.value - a.value));
      amount = fallbackMoney[0].value;
    }

    // Strict gate ("nếu có thì quét ko có thì thôi"): never guess on non-receipt photos
    const validConfidence = Number(confidence) >= 28 || matchedTotalKeyword || receiptScore >= 4;
    if (!validConfidence || !amount || (!matchedTotalKeyword && receiptScore < 3)) {
      return empty;
    }

    const isIncomeReceipt = /\b(nhan\s*tien|chuyen\s*khoan\s*den|tien\s*vao|cong\s*tien)\b/i.test(fullNorm);
    const type = isIncomeReceipt ? 'income' : 'expense';
    const merchant = extractMerchant(rawLines, fullNorm);
    const categoryId = guessCategoryId(fullNorm, type);

    return {
      isReceipt: true,
      amount,
      type,
      categoryId,
      note: merchant || '',
      date,
      time,
      merchant
    };
  }

  function loadTesseractCDN() {
    if (typeof window.Tesseract !== 'undefined') return Promise.resolve(window.Tesseract);
    if (typeof document === 'undefined' || navigator.onLine === false) return Promise.resolve(null);
    if (_cdnLoadPromise) return _cdnLoadPromise;
    _cdnLoadPromise = new Promise((resolve) => {
      const s = document.createElement('script');
      s.src = TESSERACT_CDN;
      s.async = true;
      const timer = setTimeout(() => resolve(window.Tesseract || null), 5000);
      s.onload = () => { clearTimeout(timer); resolve(window.Tesseract || null); };
      s.onerror = () => { clearTimeout(timer); resolve(null); };
      document.head?.appendChild(s);
    });
    return _cdnLoadPromise;
  }

  async function getWorker() {
    const Tess = await loadTesseractCDN();
    if (!Tess?.createWorker) return null;
    if (!_workerPromise) {
      _workerPromise = (async () => {
        try {
          return await Tess.createWorker('vie+eng', 1, { logger: () => {} });
        } catch (_) {
          try {
            return await Tess.createWorker('eng', 1, { logger: () => {} });
          } catch (_) {
            return null;
          }
        }
      })();
    }
    return _workerPromise;
  }

  function preprocessForOCR(imageSource) {
    return new Promise((resolve) => {
      const runOnImg = (img, w, h) => {
        try {
          const canvas = document.createElement('canvas');
          const targetW = Math.max(640, Math.min(1280, w || 900));
          const ratio = (h || 1) / Math.max(1, w || 1);
          const cw = Math.round(targetW);
          const ch = Math.max(1, Math.round(targetW * ratio));
          canvas.width = cw;
          canvas.height = ch;
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, cw, ch);

          // High-contrast grayscale improves thermal receipt recognition
          if (typeof ctx.getImageData === 'function') {
            const imgData = ctx.getImageData(0, 0, cw, ch);
            const d = imgData.data;
            for (let i = 0; i < d.length; i += 4) {
              const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
              const boosted = Math.max(0, Math.min(255, (lum - 128) * 1.45 + 132));
              d[i] = d[i + 1] = d[i + 2] = boosted;
            }
            ctx.putImageData(imgData, 0, 0);
          }
          resolve(canvas);
        } catch (_) {
          resolve(imageSource);
        }
      };

      if (!imageSource) return resolve(null);
      if (typeof imageSource !== 'string' && imageSource.width) {
        return runOnImg(imageSource, imageSource.width, imageSource.height);
      }
      if (typeof Blob !== 'undefined' && imageSource instanceof Blob && typeof URL?.createObjectURL === 'function') {
        const objUrl = URL.createObjectURL(imageSource);
        if (typeof Image === 'undefined') { URL.revokeObjectURL(objUrl); return resolve(null); }
        const bImg = new Image();
        bImg.onload = () => { URL.revokeObjectURL(objUrl); runOnImg(bImg, bImg.naturalWidth || bImg.width, bImg.naturalHeight || bImg.height); };
        bImg.onerror = () => { URL.revokeObjectURL(objUrl); resolve(null); };
        bImg.src = objUrl;
        return;
      }
      if (typeof Image === 'undefined') return resolve(imageSource);
      const img = new Image();
      img.onload = () => runOnImg(img, img.naturalWidth || img.width, img.naturalHeight || img.height);
      img.onerror = () => resolve(imageSource);
      img.src = imageSource;
    });
  }

  async function scanReceipt(imageSource) {
    const empty = { isReceipt: false, amount: 0, type: 'expense', categoryId: null, note: '', date: '', time: '', merchant: '' };
    if (!imageSource) return empty;
    let raceTimer = null;
    try {
      const scanTask = (async () => {
        const worker = await getWorker();
        if (!worker?.recognize) return empty;
        const prepared = await preprocessForOCR(imageSource);
        if (!prepared) return empty;
        const out = await worker.recognize(prepared);
        const text = out?.data?.text || '';
        const conf = out?.data?.confidence ?? 0;
        return parseReceiptText(text, conf);
      })();
      const timeoutTask = new Promise((resolve) => { raceTimer = setTimeout(() => resolve(empty), SCAN_TIMEOUT_MS); });
      return await Promise.race([scanTask, timeoutTask]);
    } catch (_) {
      return empty;
    } finally {
      clearTimeout(raceTimer);
    }
  }

  FM.ocr = {
    scanReceipt,
    parseReceiptText,
    stripAccents
  };
})(window.FM = window.FM || {});
