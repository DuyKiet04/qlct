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

  function themeColors() {
    const dark = document.documentElement.getAttribute('data-dark') === '1';
    let brand = '';
    try {
      brand = getComputedStyle(document.documentElement).getPropertyValue('--brand').trim();
    } catch (_) {}
    return {
      text: dark ? '#AEAEB2' : '#8E8E93',
      grid: dark ? 'rgba(255,255,255,0.08)' : 'rgba(60,60,67,0.07)',
      income: dark ? '#30D158' : '#248A3D',
      expense: dark ? '#FF453A' : '#FF3B30',
      brand: brand || '#FF6B00'
    };
  }

  function renderCashflowLine(canvasId, labels, incomeSeries, expenseSeries) {
    const canvas = document.getElementById(canvasId);
    if (!canvas) return;
    destroy(canvasId);
    const tc = themeColors();
    if (!window.Chart) return drawFallbackBar(canvas, labels, expenseSeries, tc.expense);

    const ctx = canvas.getContext('2d');
    const gInc = ctx.createLinearGradient(0, 0, 0, 140);
    gInc.addColorStop(0, 'rgba(52,199,89,0.22)');
    gInc.addColorStop(1, 'rgba(52,199,89,0)');

    const gExp = ctx.createLinearGradient(0, 0, 0, 140);
    gExp.addColorStop(0, 'rgba(255,59,48,0.20)');
    gExp.addColorStop(1, 'rgba(255,59,48,0)');

    instances[canvasId] = new window.Chart(ctx, {
      type: 'line',
      data: {
        labels,
        datasets: [
          { label: 'Thu', data: incomeSeries, borderColor: tc.income, backgroundColor: gInc, borderWidth: 2, tension: 0.36, fill: true, pointRadius: 2 },
          { label: 'Chi', data: expenseSeries, borderColor: tc.expense, backgroundColor: gExp, borderWidth: 2, tension: 0.36, fill: true, pointRadius: 2 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 500 },
        plugins: {
          legend: { labels: { color: tc.text, boxWidth: 7, font: { size: 9.5, weight: '600' } } },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${FM.util.fmt(c.parsed.y)}` } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: tc.text, font: { size: 9 } } },
          y: { grid: { color: tc.grid }, ticks: { color: tc.text, font: { size: 9 }, callback: (v) => FM.util.fmtShort(v) } }
        }
      }
    });
  }

  function renderBarComparison(canvasId, labels, incomeSeries, expenseSeries) {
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
          { label: 'Thu', data: incomeSeries, backgroundColor: tc.income, borderRadius: 5, maxBarThickness: 14 },
          { label: 'Chi', data: expenseSeries, backgroundColor: tc.expense, borderRadius: 5, maxBarThickness: 14 }
        ]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 500 },
        plugins: {
          legend: { labels: { color: tc.text, boxWidth: 7, font: { size: 9.5, weight: '600' } } },
          tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${FM.util.fmt(c.parsed.y)}` } }
        },
        scales: {
          x: { grid: { display: false }, ticks: { color: tc.text, font: { size: 9 } } },
          y: { grid: { color: tc.grid }, ticks: { color: tc.text, font: { size: 9 }, callback: (v) => FM.util.fmtShort(v) } }
        }
      }
    });
  }

  function renderDoughnut(canvasId, labels, values, colors) {
    const canvas = document.getElementById(canvasId);
    if (!canvas || !window.Chart) return;
    destroy(canvasId);
    instances[canvasId] = new window.Chart(canvas.getContext('2d'), {
      type: 'doughnut',
      data: { labels, datasets: [{ data: values, backgroundColor: colors, borderWidth: 1.5, borderColor: 'transparent', hoverOffset: 4 }] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '68%',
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

  FM.charts = { renderCashflowLine, renderBarComparison, renderDoughnut, destroy };
})(window.FM = window.FM || {});
