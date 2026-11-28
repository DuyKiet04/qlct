/* =========================================================
   FinMaster Core — Backup & Export (JSON / CSV / Excel)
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

  async function exportJSON() {
    const payload = { app: 'FinMaster', version: 1, exportedAt: new Date().toISOString(), data: {} };
    for (const storeName of FM.db.STORES) {
      payload.data[storeName] = await FM.db.getAll(storeName);
    }
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `finmaster-backup-${FM.util.todayISO()}.json`);
    FM.sound.success();
    FM.micro.toast('📤 Đã xuất file sao lưu JSON');
  }

  function exportCSV() {
    const rows = [['Ngày', 'Giờ', 'Loại', 'Số tiền', 'Danh mục', 'Ví', 'Đi làm', 'Địa điểm', 'Ghi chú']];
    FM.state.transactions.forEach((t) => {
      const cat = FM.util.getCategory(t.categoryId);
      const wal = FM.util.getWallet(t.walletId);
      const typeLabel = t.type === 'income' ? 'Thu nhập' : t.type === 'transfer' ? 'Chuyển ví' : 'Chi tiêu';
      rows.push([
        t.date, t.time || '', typeLabel, t.amount, cat.name, wal.name,
        t.isWork ? 'Có' : 'Không', t.location || '', t.note || ''
      ]);
    });
    const csv = '\uFEFF' + rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `finmaster-giaodich-${FM.util.todayISO()}.csv`);
    FM.sound.success();
    FM.micro.toast('📊 Đã xuất file CSV');
  }

  function escXml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function exportExcel() {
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

    downloadBlob(new Blob([xml], { type: 'application/vnd.ms-excel' }), `finmaster-excel-${FM.util.todayISO()}.xls`);
    FM.sound.success();
    FM.micro.toast('📑 Đã xuất bảng tính Excel (.xls)');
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

  FM.backup = { exportJSON, exportCSV, exportExcel, importJSON };
})(window.FM = window.FM || {});
