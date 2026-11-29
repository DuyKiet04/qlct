/* =========================================================
   FinMaster Core — Vietnamese Bank SMS & Push Alert Parser
   Works 100% offline to parse MB, VCB, TCB, TPBank, BIDV,
   ACB, MoMo, ZaloPay, VNPay messages into transaction fields.
   ========================================================= */
(function (FM) {
  function stripAccents(str) {
    return String(str || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/đ/g, 'd')
      .replace(/Đ/g, 'D')
      .replace(/₫/g, 'd');
  }

  const BANK_HINTS = [
    { re: /\b(mb\s*bank|mbbank|mb\b|tk\s*\d+xx)/i, label: 'MB Bank', type: 'bank' },
    { re: /\b(vietcombank|vcb\s*digibank|\bvcb\b)/i, label: 'Vietcombank', type: 'bank' },
    { re: /\b(techcombank|\btcb\b)/i, label: 'Techcombank', type: 'bank' },
    { re: /\b(tpbank|tp\s*bank)/i, label: 'TPBank', type: 'bank' },
    { re: /\b(bidv|smartbanking)/i, label: 'BIDV', type: 'bank' },
    { re: /\b(vietinbank|ipay)/i, label: 'VietinBank', type: 'bank' },
    { re: /\b(acb\b|acb\s*one)/i, label: 'ACB', type: 'bank' },
    { re: /\b(vpbank|cake|timo)/i, label: 'VPBank', type: 'bank' },
    { re: /\b(momo|vi\s*momo)\b/i, label: 'MoMo', type: 'ewallet' },
    { re: /\b(zalopay|zalo\s*pay)\b/i, label: 'ZaloPay', type: 'ewallet' },
    { re: /\b(vnpay)\b/i, label: 'VNPAY', type: 'ewallet' }
  ];

  const CAT_RULES = [
    { name: 'Cà phê', re: /\b(highlands|phuc long|coffee|ca phe|starbucks|katinat|tra sua|mixue|gong cha|matcha)\b/i },
    { name: 'Di chuyển', re: /\b(grab|xanh sm|be\b|taxi|petrolimex|xang|gui xe|vetc|epass)\b/i },
    { name: 'Ăn uống', re: /\b(com|pho|bun|banh mi|nha hang|kfc|jollibee|lotteria|gogi|lau|nuong|an uong|quan)\b/i },
    { name: 'Hóa đơn', re: /\b(evn|dien luc|tien dien|tien nuoc|internet|fpt|viettel|vnpt|cuoc|wifi)\b/i },
    { name: 'Mua sắm', re: /\b(shopee|lazada|tiki|tiktok|winmart|coop|bach hoa xanh|circle k|gs25|aeon|uniqlo|sieu thi)\b/i },
    { name: 'Sức khỏe', re: /\b(pharmacity|long chau|an khang|nha thuoc|benh vien|phong kham)\b/i },
    { name: 'Giải trí', re: /\b(cgv|lotte cinema|galaxy|netflix|spotify|ve xem phim)\b/i },
    { name: 'Lương', re: /\b(luong|salary|payroll|tra luong|thanh toan luong)\b/i, type: 'income' }
  ];

  function detectWallet(text, norm) {
    const wallets = FM.state?.wallets || [];
    for (const w of wallets) {
      const wn = stripAccents(w.name).toLowerCase().trim();
      if (!wn) continue;
      const tokens = wn.split(/\s+/).filter((t) => t.length >= 2);
      if (tokens.some((tok) => norm.includes(tok))) return { walletId: w.id, bankLabel: w.name };
    }
    for (const bh of BANK_HINTS) {
      if (bh.re.test(norm)) {
        const byType = wallets.find((w) => w.type === bh.type) || wallets[0];
        return { walletId: byType?.id || null, bankLabel: bh.label };
      }
    }
    return { walletId: wallets[0]?.id || null, bankLabel: '' };
  }

  function extractDateTime(raw) {
    const out = { date: FM.util?.todayISO?.() || '', time: FM.util?.nowTime?.() || '' };
    const dm = raw.match(/\b(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/);
    if (dm) {
      const d = Number(dm[1]);
      const m = Number(dm[2]);
      let y = dm[3] ? Number(dm[3]) : new Date().getFullYear();
      if (y < 100) y += 2000;
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31 && y >= 2020 && y <= 2035) {
        out.date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      }
    }
    const tm = raw.match(/\b(\d{1,2}):(\d{2})(?::\d{2})?\b/);
    if (tm) {
      const h = Number(tm[1]);
      const mi = Number(tm[2]);
      if (h >= 0 && h <= 23 && mi >= 0 && mi <= 59) {
        out.time = `${String(h).padStart(2, '0')}:${String(mi).padStart(2, '0')}`;
      }
    }
    return out;
  }

  function extractAmountAndType(raw, norm) {
    // Strip explicit unsigned current-balance segments (e.g. "SD: 18,375,000VND" / "so du cuoi 5,000,000 VND")
    const cleaned = norm
      .replace(/(?:sd|so du(?:\s*(?:tk|cuoi|hien tai|sau gd|moi))?|kha dung|avail(?:able)?)\s*(?::|=|la|cuoi|hien tai|sau gd)\s*[\d.,\s]+\s*(?:vnd|vnđ|đ|d)?/gi, ' ')
      .replace(/\b\d{1,2}[\/-]\d{1,2}(?:[\/-]\d{2,4})?\b/g, ' ')
      .replace(/\b\d{1,2}:\d{2}(?::\d{2})?\b/g, ' ')
      .replace(/\btk\s*\d[\dxX*]+/gi, ' ');

    const signedRe = /([+-])\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,10})\s*(vnd|vnđ|dong|d|đ)?/i;
    const sm = cleaned.match(signedRe);
    if (sm) {
      const val = Number(sm[2].replace(/[^\d]/g, ''));
      if (isFinite(val) && val >= 1000 && val <= 999000000) {
        return { amount: val, type: sm[1] === '+' ? 'income' : 'expense' };
      }
    }

    const unsignedRe = /(?:so tien|gd|thanh toan|nhan duoc|giam|tang|chuyen|rut)?\s*[:=]?\s*(\d{1,3}(?:[.,]\d{3})+|\d{4,10})\s*(vnd|vnđ|dong|d|đ)?/gi;
    let best = 0;
    let m;
    while ((m = unsignedRe.exec(cleaned))) {
      const token = m[1].replace(/[^\d]/g, '');
      if (token.length >= 10 && !/[.,]/.test(m[1])) continue;
      const v = Number(token);
      if (!isFinite(v) || v < 1000 || v > 999000000) continue;
      if (/[.,]\d{3}/.test(m[1]) || m[2]) {
        best = v;
        break;
      }
      if (!best) best = v;
    }

    const isIncCue = /\b(nhan duoc|vua nhan|chuyen den|cong\s*\d|tang\s*\d|salary|luong)\b/i.test(norm);
    return { amount: best, type: isIncCue ? 'income' : 'expense' };
  }

  function extractNote(raw, bankLabel) {
    const ndMatch = raw.match(/(?:ND|Nội dung|Noi dung|Mo ta|Mô tả|Ref|Ghi chu)\s*[:|-]\s*([^\n|]+)/i);
    if (ndMatch && ndMatch[1]) {
      return ndMatch[1]
        .replace(/Ma\s*GD[:\s]*[A-Z0-9-]+/gi, '')
        .replace(/FT\d{6,}/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 80);
    }
    const choMatch = raw.match(/(?:cho|từ|tai|tại)\s+([^\n.,|]{2,45})/i);
    if (choMatch && choMatch[1]) return choMatch[1].trim();
    return bankLabel ? `GD ${bankLabel}` : '';
  }

  function guessCategory(norm, txType) {
    const cats = FM.state?.categories || [];
    for (const r of CAT_RULES) {
      if (r.type && r.type !== txType) continue;
      if (r.re.test(norm)) {
        const hit = cats.find((c) => c.type === txType && stripAccents(c.name).toLowerCase().includes(stripAccents(r.name).toLowerCase()));
        if (hit) return hit.id;
      }
    }
    const fallback = cats.find((c) => c.type === txType) || cats[0];
    return fallback?.id || null;
  }

  function parse(text) {
    const raw = String(text || '').trim();
    if (!raw) return { ok: false, amount: 0 };
    const norm = stripAccents(raw).toLowerCase().replace(/\s+/g, ' ');
    const { amount, type } = extractAmountAndType(raw, norm);
    const { walletId, bankLabel } = detectWallet(raw, norm);
    const { date, time } = extractDateTime(raw);
    const note = extractNote(raw, bankLabel);
    const categoryId = guessCategory(norm, type);
    return {
      ok: amount > 0,
      amount,
      type,
      walletId,
      categoryId,
      date,
      time,
      note,
      bankLabel
    };
  }

  FM.bankParser = { parse };
})(window.FM = window.FM || {});
