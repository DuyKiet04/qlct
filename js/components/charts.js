/* =========================================================
   FinMaster Pro Component — Chart.js Wrapper
   ========================================================= */
(function (FM) {
  const instances = {};

  function destroy(canvasId) {
    if (instances[canvasId]) {
      instances[canvasId].destroy();
      delete instances[canvasId];
    }
  }

  function hexToRgba(colorStr, alpha = 0.25) {
    const s = String(colorStr || '').trim();
    if (!s) return `rgba(255, 107, 0, ${alpha})`;
    if (s.startsWith('#')) {
      let hex = s.slice(1);
      if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
      if (hex.length === 6) {
        const r = parseInt(hex.slice(0, 2), 16);
        const g = parseInt(hex.slice(2, 4), 16);
        const b = parseInt(hex.slice(4, 6), 16);
        if (Number.isFinite(r) && Number.isFinite(g) && Number.isFinite(b)) {
          return `rgba(${r}, ${g}, ${b}, ${alpha})`;
        }
      }
    }
    const rgbMatch = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    if (rgbMatch) return `rgba(${rgbMatch[1]}, ${rgbMatch[2]}, ${rgbMatch[3]}, ${alpha})`;
    return s;
  }

  function themeColors() {
    const dark = document.documentElement.getAttribute('data-dark') === '1';
    let brand = '', inc = '', exp = '', text = '';
    try {
      const cs = getComputedStyle(document.documentElement);
      brand = cs.getPropertyValue('--brand').trim();
      inc = cs.getPropertyValue('--inc').trim();
      exp = cs.getPropertyValue('--exp').trim();
      text = cs.getPropertyValue('--text-3').trim();
    } catch (_) {}
    return {
      text: text || (dark ? '#AEAEB2' : '#8E8E93'),
      grid: dark ? 'rgba(255,255,255,0.08)' : 'rgba(60,60,67,0.07)',
      income: inc || (dark ? '#30D158' : '#248A3D'),
      expense: exp || (dark ? '#FF453A' : '#FF3B30'),
      brand: brand || '#FF6B00'
    };
  }

  function renderCashflowLine(canvasId, labels, incomeSeries, expenseSeries, opts = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    destroy(canvasId);
    const tc = themeColors();
    if (!window.Chart) return drawFallbackBar(canvas, labels, expenseSeries, tc.expense);

    const ctx = canvas.getContext('2d');
    const gInc = ctx.createLinearGradient(0, 0, 0, 145);
    gInc.addColorStop(0, hexToRgba(tc.income, 0.28));
    gInc.addColorStop(1, hexToRgba(tc.income, 0.01));

    const gExp = ctx.createLinearGradient(0, 0, 0, 145);
    gExp.addColorStop(0, hexToRgba(tc.expense, 0.26));
    gExp.addColorStop(1, hexToRgba(tc.expense, 0.01));

    instances[canvasId] = new window.Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          {
            label: opts.incLabel || 'Thu',
            data: incomeSeries,
            borderColor: tc.income,
            backgroundColor: gInc,
            borderWidth: 2.2,
            tension: 0.38,
            fill: true,
            pointRadius: labels.length > 20 ? 1.5 : 2.5,
            pointHoverRadius: 5
          },
          {
            label: opts.expLabel || 'Chi',
            data: expenseSeries,
            borderColor: tc.expense,
            backgroundColor: gExp,
            borderWidth: 2.2,
            tension: 0.38,
            fill: true,
            pointRadius: labels.length > 20 ? 1.5 : 2.5,
            pointHoverRadius: 5
          }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        animation: { duration: 460 },
        plugins: {
          legend: { labels: { color: tc.text, boxWidth: 7, font: { size: 9.5, weight: '600' } } },
          tooltip: {
            callbacks: {
              label: (c) => `${c.dataset.label}: ${FM.util.fmt(c.parsed.y)}`
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: tc.text, font: { size: 9 }, maxTicksLimit: 8, maxRotation: 0 }
          },
          y: {
            grid: { color: tc.grid },
            ticks: { color: tc.text, font: { size: 9 }, callback: (v) => FM.util.fmtShort(v) }
          }
        }
      }
    });
  }

  function renderBarComparison(canvasId, labels, incomeSeries, expenseSeries, opts = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    destroy(canvasId);
    const tc = themeColors();
    if (!window.Chart) return drawFallbackBar(canvas, labels, expenseSeries, tc.expense);

    instances[canvasId] = new window.Chart(canvas.getContext('2d'), {
      type: 'bar',
      data: {
        labels,
        datasets: [
          { label: opts.incLabel || 'Thu', data: incomeSeries, backgroundColor: tc.income, borderRadius: 5, maxBarThickness: 14 },
          { label: opts.expLabel || 'Chi', data: expenseSeries, backgroundColor: tc.expense, borderRadius: 5, maxBarThickness: 14 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        animation: { duration: 480 },
        plugins: {
          legend: { labels: { color: tc.text, boxWidth: 7, font: { size: 9.5, weight: '600' } } },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${FM.util.fmt(c.parsed.y)}` } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: tc.text, font: { size: 9 }, maxRotation: 0 } },
          y: { grid: { color: tc.grid }, ticks: { color: tc.text, font: { size: 9 }, callback: (v) => FM.util.fmtShort(v) } }
        }
      }
    });
  }

  function renderDoughnut(canvasId, labels, values, colors, opts = {}) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !window.Chart) return;
    destroy(canvasId);
    instances[canvasId] = new window.Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: {
        labels,
        datasets: [{ data: values, backgroundColor: colors, borderWidth: 1.5, borderColor: 'transparent', hoverOffset: 6 }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
        animation: { duration: 460 },
        onClick: (_evt, els) => {
          if (typeof opts.onSelectIndex === 'function') {
            opts.onSelectIndex(els && els[0] ? els[0].index : -1);
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: { callbacks: { label: (c) => `${c.label}: ${FM.util.fmt(c.parsed)}` } }
        }
      }
    });
  }

  function drawFallbackBar(canvas, labels, values, color) {
    const ctx = canvas.getContext('2d');
    const w = canvas.width = canvas.parentElement.clientWidth || 300;
    const h = canvas.height = 120;
    ctx.clearRect(0, 0, w, h);
    const max = Math.max(...values, 1);
    const step = w / Math.max(labels.length, 1);
    values.forEach((v, i) => {
      const bh = (v / max) * (h - 20);
      ctx.fillStyle = color;
      ctx.fillRect(i * step + step * 0.25, h - 12 - bh, step * 0.5, bh);
    });
  }

  FM.charts = { renderCashflowLine, renderBarComparison, renderDoughnut, destroy, themeColors };
})(window.FM = window.FM || {});
