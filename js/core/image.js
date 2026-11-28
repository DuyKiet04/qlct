/* =========================================================
   FinMaster Core — Canvas Image Compressor (<50/100/200KB)
   ========================================================= */
(function (FM) {
  function approxBytes(dataUrl) {
    const idx = dataUrl.indexOf(',');
    const base64 = idx >= 0 ? dataUrl.slice(idx + 1) : dataUrl;
    return Math.ceil((base64.length * 3) / 4);
  }

  function compressSource(drawSource, srcW, srcH, maxKB = 100, origKB = 0) {
    const maxBytes = maxKB * 1024;
    const maxDim = maxKB <= 50 ? 640 : maxKB <= 100 ? 900 : 1280;
    let w = srcW || 1;
    let h = srcH || 1;
    if (w > maxDim || h > maxDim) {
      const ratio = Math.min(maxDim / w, maxDim / h);
      w = Math.max(1, Math.round(w * ratio));
      h = Math.max(1, Math.round(h * ratio));
    }

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');

    const attemptResize = (curW, curH) => {
      canvas.width = curW;
      canvas.height = curH;
      ctx.clearRect(0, 0, curW, curH);
      ctx.drawImage(drawSource, 0, 0, curW, curH);
      let q = 0.88;
      let result = canvas.toDataURL('image/jpeg', q);
      while (approxBytes(result) > maxBytes && q > 0.18) {
        q -= 0.08;
        result = canvas.toDataURL('image/jpeg', q);
      }
      if (approxBytes(result) > maxBytes && curW > 240) {
        return attemptResize(Math.round(curW * 0.72), Math.round(curH * 0.72));
      }
      const sizeBytes = approxBytes(result);
      const compKB = Math.max(1, Math.round(sizeBytes / 1024));
      return {
        dataUrl: result,
        origKB: origKB || compKB,
        compKB,
        sizeBytes
      };
    };

    return attemptResize(w, h);
  }

  function compressFile(file, maxKB = 100) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(reader.error);
      reader.onload = (ev) => {
        const origDataUrl = ev.target.result;
        const origKB = Math.max(1, Math.round(file.size / 1024));
        const img = new Image();
        img.onerror = () => reject(new Error('Không thể đọc hình ảnh'));
        img.onload = () => resolve(compressSource(img, img.width, img.height, maxKB, origKB));
        img.src = origDataUrl;
      };
      reader.readAsDataURL(file);
    });
  }

  function compressCanvas(sourceCanvas, maxKB = 100) {
    return compressSource(sourceCanvas, sourceCanvas.width, sourceCanvas.height, maxKB, 0);
  }

  async function saveImage(compressed, kind = 'receipt') {
    return FM.db.add('images', {
      dataUrl: compressed.dataUrl,
      sizeBytes: compressed.sizeBytes,
      kind,
      createdAt: new Date().toISOString()
    });
  }

  FM.image = { compressFile, compressCanvas, saveImage, approxBytes };
})(window.FM = window.FM || {});
