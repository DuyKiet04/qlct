/* =========================================================
   FinMaster Core — Backup, iOS Share Sheet & Export (JSON / CSV / Excel / Trip)
   ========================================================= */
(function (FM) {
  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function shareOrDownloadBlob(blob, filename, title = 'FinMaster Backup') {
    try {
      if (typeof File !== 'undefined' && navigator.share && navigator.canShare) {
        const file = new File([blob], filename, { type: blob.type || 'application/octet-stream' });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({ files: [file], title });
          return 'shared';
        }
      }
    } catch (err) {
      if (err && err.name === 'AbortError') return 'cancelled';
    }
    downloadBlob(blob, filename);
    return 'downloaded';
  }

  async function exportJSON(opts = {}) {
    const payload = { app: 'FinMaster', version: FM.APP_VERSION || '3.0.0', exportedAt: new Date().toISOString(), data: {} };
    for (const storeName of FM.db.STORES) {
      payload.data[storeName] = await FM.db.getAll(storeName);
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const filename = `finmaster-backup-${FM.util.todayISO()}.json`;
    const mode = opts.share ? await shareOrDownloadBlob(blob, filename, 'Sao lưu FinMaster JSON') : (downloadBlob(blob, filename), 'downloaded');
    if (mode !== 'cancelled') {
      await FM.store?.setSetting?.('lastBackupAt', new Date().toISOString());
      FM.sound.success();
      FM.micro.toast(mode === 'shared' ? '📤 Đã chia sẻ file sao lưu JSON' : '📤 Đã xuất file sao lưu JSON');
    }
  }

  async function exportCSV(opts = {}) {
    const rows = [['Ngày', 'Giờ', 'Loại', 'Số tiền', 'Danh mục', 'Ví', 'Đi làm', 'Địa điểm', 'Ghi chú']];
    FM.state.transactions.forEach((t) => {
      const cat = FM.util.getCategory(t.categoryId);
      const wal = FM.util.getWallet(t.walletId);
      const typeLabel = t.type === 'income' ? 'Thu nhập' : t.type === 'transfer' ? 'Chuyển ví' : 'Chi tiêu';
      rows.push([
        t.date, t.time || '', typeLabel, t.amount, cat.name, wal.name,
        FM.util.isWorkTx?.(t) ? 'Có' : 'Không', t.location || '', t.note || ''
      ]);
    });
    const csv = '\uFEFF' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const filename = `finmaster-giaodich-${FM.util.todayISO()}.csv`;
    const mode = opts.share ? await shareOrDownloadBlob(blob, filename, 'Xuất giao dịch CSV') : (downloadBlob(blob, filename), 'downloaded');
    if (mode !== 'cancelled') {
      FM.sound.success();
      FM.micro.toast('📊 Đã xuất file CSV');
    }
  }

  function escXml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  async function exportExcel(opts = {}) {
    const txs = FM.state.transactions;
    const rowsXml = txs.map((t) => {
      const cat = FM.util.getCategory(t.categoryId);
      const wal = FM.util.getWallet(t.walletId);
      const typeLabel = t.type === 'income' ? 'Thu nhập' : t.type === 'transfer' ? 'Chuyển ví' : 'Chi tiêu';
      return `<Row>
        <Cell><Data ss:Type="String">${escXml(t.date)}</Data></Cell>
        <Cell><Data ss:Type="String">${escXml(typeLabel)}</Data></Cell>
        <Cell><Data ss:Type="Number">${Number(t.amount) || 0}</Data></Cell>
        <Cell><Data ss:Type="String">${escXml(cat.name)}</Data></Cell>
        <Cell><Data ss:Type="String">${escXml(wal.name)}</Data></Cell>
        <Cell><Data ss:Type="String">${escXml(t.location || '')}</Data></Cell>
        <Cell><Data ss:Type="String">${escXml(t.note || '')}</Data></Cell>
      </Row>`;
    }).join('');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
<?mso-application progid="Excel.Sheet"?>
<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"
 xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">
 <Worksheet ss:Name="GiaoDich">
  <Table>
   <Row>
    <Cell><Data ss:Type="String">Ngày</Data></Cell>
    <Cell><Data ss:Type="String">Loại</Data></Cell>
    <Cell><Data ss:Type="String">Số tiền</Data></Cell>
    <Cell><Data ss:Type="String">Danh mục</Data></Cell>
    <Cell><Data ss:Type="String">Ví</Data></Cell>
    <Cell><Data ss:Type="String">Địa điểm</Data></Cell>
    <Cell><Data ss:Type="String">Ghi chú</Data></Cell>
   </Row>
   ${rowsXml}
  </Table>
 </Worksheet>
</Workbook>`;

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
    const filename = `finmaster-excel-${FM.util.todayISO()}.xls`;
    const mode = opts.share ? await shareOrDownloadBlob(blob, filename, 'Xuất Excel FinMaster') : (downloadBlob(blob, filename), 'downloaded');
    if (mode !== 'cancelled') {
      FM.sound.success();
      FM.micro.toast('📑 Đã xuất bảng tính Excel (.xls)');
    }
  }

  async function exportTripSummary(summary) {
    if (!summary) return;
    const payload = {
      title: summary.title,
      date: summary.date,
      totalExpense: summary.totalExp,
      totalIncome: summary.totalInc,
      locations: summary.locationList || [],
      journals: (summary.journals || []).map((j) => ({ title: j.title, workNote: j.workNote, content: j.content })),
      transactions: (summary.txs || []).map((t) => ({
        date: t.date, time: t.time, type: t.type, amount: t.amount,
        category: FM.util.getCategory(t.categoryId).name,
        wallet: FM.util.getWallet(t.walletId).name,
        location: t.location || '', note: t.note || ''
      }))
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    await shareOrDownloadBlob(blob, `finmaster-trip-${summary.date}.json`, summary.title || 'Báo cáo chuyến đi');
    FM.sound.success();
    FM.micro.toast('🧳 Đã xuất báo cáo ngày/chuyến đi');
  }

  async function importJSON(file) {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const data = parsed.data || parsed;
    if (!data || !Array.isArray(data.transactions)) {
      throw new Error('Cấu trúc file JSON không hợp lệ');
    }
    await FM.db.clearAllData();
    for (const storeName of FM.db.STORES) {
      const items = data[storeName];
      if (Array.isArray(items)) {
        for (const item of items) await FM.db.put(storeName, item);
      }
    }
    await FM.store.reloadAll();
    FM.sound.success();
    FM.micro.confetti();
    FM.micro.toast(`✅ Đã khôi phục ${data.transactions.length} giao dịch`);
    FM.router.refresh();
  }

  FM.backup = { exportJSON, exportCSV, exportExcel, exportTripSummary, importJSON, shareOrDownloadBlob };
})(window.FM = window.FM || {});
