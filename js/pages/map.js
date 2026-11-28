/* =========================================================
   10. Full-Screen Google Maps Spending Map + Location Analytics
   ========================================================= */
(function (FM) {
  let mapInst = null;
  let tileLayer = null;
  let markersLayer = null;
  let userMarker = null;
  let userPos = null;

  let catFilter = 'all';
  let searchQ = '';
  let timeRange = 'all'; // 'all' | 'month' | 'week' | 'today'
  let workOnly = false;
  let boundsOnly = false;
  let mapType = 'street'; // 'street' (lyrs=m) | 'satellite' (lyrs=y)
  let pinMode = 'cluster'; // 'cluster' | 'heat' | 'photos'
  let dockState = 1; // 0: peek (88px), 1: mid (46%), 2: full (82%)
  let dockTab = 'stats'; // 'stats' | 'list'
  let zoneGroup = 'area'; // 'area' | 'spot'
  let mapPrefsHydrated = false;

  function hydrateMapPrefs() {
    if (mapPrefsHydrated) return;
    const p = FM.state.prefs;
    if (!p) return;
    mapPrefsHydrated = true;
    timeRange = p.mapTimeRange || 'all';
    workOnly = !!p.mapWorkOnly;
    boundsOnly = !!p.mapBoundsOnly;
    mapType = p.mapType || 'street';
    pinMode = p.mapPinMode || 'cluster';
    dockTab = p.mapDockTab || 'stats';
    zoneGroup = p.mapZoneGroup || 'area';
    dockState = p.mapDockState !== undefined ? Number(p.mapDockState) : 1;
  }

  function saveMapPrefs() {
    FM.store?.savePrefs?.({
      mapTimeRange: timeRange,
      mapWorkOnly: workOnly,
      mapBoundsOnly: boundsOnly,
      mapType,
      mapPinMode: pinMode,
      mapDockTab: dockTab,
      mapZoneGroup: zoneGroup,
      mapDockState: dockState
    });
  }

  const RANGE_LABELS = { all: 'Tất cả TG', month: 'Tháng này', week: '7 ngày', today: 'Hôm nay' };
  const RANGE_ORDER = ['all', 'month', 'week', 'today'];

  function extractAreaName(loc) {
    const raw = String(loc || '').trim();
    if (!raw) return 'Chưa rõ khu vực';
    const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      // Find Ward / District / Quarter segment
      const areaPart = parts.find((p) => /^(P\.|Phường|Q\.|Quận|H\.|Huyện|TP\.|Khu phố|Thủ Đức)/i.test(p));
      if (areaPart) return areaPart;
      return parts[1];
    }
    return parts[0];
  }

  function extractSpotName(loc) {
    const raw = String(loc || '').trim();
    if (!raw) return 'Chưa gắn địa điểm';
    return raw.split(',')[0].trim() || raw;
  }

  function haversineKm(lat1, lng1, lat2, lng2) {
    const R = 6371;
    const dLat = ((lat2 - lat1) * Math.PI) / 180;
    const dLng = ((lng2 - lng1) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  }

  function fmtDist(km) {
    if (!isFinite(km)) return '';
    return km < 1 ? `${Math.round(km * 1000)}m` : `${km.toFixed(1)}km`;
  }

  function inTimeRange(isoDate) {
    if (timeRange === 'all' || !isoDate) return true;
    const today = FM.util.todayISO();
    if (timeRange === 'today') return isoDate === today;
    if (timeRange === 'month') return isoDate.slice(0, 7) === today.slice(0, 7);
    if (timeRange === 'week') {
      const tMs = new Date(today).getTime();
      const dMs = new Date(isoDate).getTime();
      return tMs - dMs >= 0 && tMs - dMs <= 6 * 86400000;
    }
    return true;
  }

  function getGeoTxs(applyViewport = false) {
    let list = FM.store.filteredTransactionsByWallet(FM.state.transactions)
      .filter((t) => t.type === 'expense' && (t.location || (t.lat && t.lng)));
    if (timeRange !== 'all') list = list.filter((t) => inTimeRange(t.date));
    if (workOnly) list = list.filter((t) => !!t.isWork);
    if (catFilter !== 'all') list = list.filter((t) => Number(t.categoryId) === Number(catFilter));
    if (searchQ.trim()) {
      const q = searchQ.trim().toLowerCase();
      list = list.filter((t) => (t.location || '').toLowerCase().includes(q) || (t.note || '').toLowerCase().includes(q));
    }
    const mapped = list.map((t, idx) => ({
      ...t,
      lat: Number(t.lat) || (10.7769 + ((idx % 5) - 2) * 0.011),
      lng: Number(t.lng) || (106.7009 + ((idx % 4) - 1.5) * 0.012)
    }));

    if (applyViewport && boundsOnly && mapInst?.getBounds) {
      try {
        const b = mapInst.getBounds();
        if (b?.contains) return mapped.filter((t) => b.contains([t.lat, t.lng]));
      } catch (_) {}
    }
    return mapped;
  }

  function computeLocationStats(geoTxs, mode = zoneGroup) {
    const groups = {};
    let grandTotal = 0;
    const catTotals = {};

    geoTxs.forEach((t) => {
      grandTotal += t.amount;
      const cid = Number(t.categoryId);
      catTotals[cid] = (catTotals[cid] || 0) + t.amount;

      const label = mode === 'area' ? extractAreaName(t.location) : extractSpotName(t.location);
      const key = label.toLowerCase();
      if (!groups[key]) {
        groups[key] = {
          name: label,
          fullSample: t.location || label,
          total: 0,
          count: 0,
          workCount: 0,
          photoCount: 0,
          latSum: 0,
          lngSum: 0,
          cats: {},
          items: []
        };
      }
      const g = groups[key];
      g.total += t.amount;
      g.count += 1;
      if (t.isWork) g.workCount += 1;
      if (t.imageId) g.photoCount += 1;
      g.latSum += t.lat;
      g.lngSum += t.lng;
      g.cats[cid] = (g.cats[cid] || 0) + t.amount;
      g.items.push(t);
    });

    const zones = Object.values(groups)
      .map((g) => {
        const lat = g.latSum / g.count;
        const lng = g.lngSum / g.count;
        const catEntries = Object.entries(g.cats)
          .map(([cid, amt]) => ({ cat: FM.util.getCategory(Number(cid)), amt }))
          .sort((a, b) => b.amt - a.amt);
        const topCat = catEntries[0]?.cat || FM.util.getCategory(0);
        const share = grandTotal > 0 ? Math.round((g.total / grandTotal) * 100) : 0;
        const distKm = userPos ? haversineKm(userPos.lat, userPos.lng, lat, lng) : null;
        return { ...g, lat, lng, topCat, catEntries, share, distKm };
      })
      .sort((a, b) => b.total - a.total);

    const topCats = Object.entries(catTotals)
      .map(([cid, amt]) => ({
        cat: FM.util.getCategory(Number(cid)),
        amt,
        pct: grandTotal > 0 ? Math.round((amt / grandTotal) * 100) : 0
      }))
      .sort((a, b) => b.amt - a.amt)
      .slice(0, 4);

    return {
      grandTotal,
      txCount: geoTxs.length,
      zoneCount: zones.length,
      avgPerTx: geoTxs.length ? Math.round(grandTotal / geoTxs.length) : 0,
      topZone: zones[0] || null,
      zones,
      topCats
    };
  }

  function clusterByGrid(items, precision = 0.015) {
    const groups = {};
    items.forEach((t) => {
      const key = `${Math.round(t.lat / precision)}_${Math.round(t.lng / precision)}`;
      if (!groups[key]) groups[key] = { items: [], latSum: 0, lngSum: 0, total: 0 };
      groups[key].items.push(t);
      groups[key].latSum += t.lat;
      groups[key].lngSum += t.lng;
      groups[key].total += t.amount;
    });
    return Object.values(groups).map((g) => ({
      lat: g.latSum / g.items.length,
      lng: g.lngSum / g.items.length,
      total: g.total,
      items: g.items
    }));
  }

  function renderDockBodyHTML(geoTxs, stats) {
    if (!geoTxs.length) {
      return `
        <div class="empty-box">
          <div class="empty-ico"><i class="fa-solid fa-map-pin"></i></div>
          <div class="t-xs fw-7">Không có giao dịch tại vùng lọc này</div>
        </div>
      `;
    }
    if (dockTab === 'list') {
      return geoTxs.map((t) => FM.pages.transactions.renderRow(t)).join('');
    }

    const maxZoneAmt = stats.topZone?.total || 1;
    return `
      <div class="grid-3 mb-8">
        <div class="kpi-tile">
          <div class="t-2xs c-3">Điểm nóng</div>
          <div class="t-xs fw-8 ellipsis mt-2" style="color:var(--exp)">${stats.topZone ? stats.topZone.name : '—'}</div>
          <div class="t-2xs fw-7 num c-2">${stats.topZone ? FM.util.fmtShort(stats.topZone.total, true) : '0'}</div>
        </div>
        <div class="kpi-tile">
          <div class="t-2xs c-3">${zoneGroup === 'area' ? 'Khu vực' : 'Địa điểm'}</div>
          <div class="t-base fw-8 num mt-2">${stats.zoneCount}</div>
          <div class="t-2xs c-3">${stats.txCount} giao dịch</div>
        </div>
        <div class="kpi-tile">
          <div class="t-2xs c-3">TB / lần</div>
          <div class="t-base fw-8 num mt-2">${FM.util.fmtShort(stats.avgPerTx, true)}</div>
          <div class="t-2xs c-3">${stats.topCats[0]?.cat.name || 'Chi tiêu'}</div>
        </div>
      </div>

      ${stats.zones.map((z, idx) => {
        const wPct = Math.max(8, Math.round((z.total / maxZoneAmt) * 100));
        const catMix = z.catEntries.slice(0, 3).map((e) => `${e.cat.name} ${Math.round((e.amt / z.total) * 100)}%`).join(' · ');
        return `
          <div class="map-loc-card" data-zidx="${idx}">
            <div class="flex items-c just-b g-6">
              <div class="flex items-c g-6" style="min-width:0;flex:1;">
                <span class="map-loc-rank ${idx < 2 ? 'top' : ''}">${idx + 1}</span>
                <div style="min-width:0;flex:1;">
                  <div class="t-xs fw-7 ellipsis">${z.name}</div>
                  <div class="t-2xs c-3 flex items-c g-4">
                    <span>${z.count} lần · ${z.share}%</span>
                    ${z.distKm !== null ? `<span>· <i class="fa-solid fa-location-arrow c-info"></i> ${fmtDist(z.distKm)}</span>` : ''}
                    ${z.workCount ? `<span class="c-brand fw-7">· ${z.workCount} làm</span>` : ''}
                  </div>
                </div>
              </div>
              <div class="flex items-c g-6">
                <div class="text-r">
                  <div class="t-xs fw-8 num c-exp">-${FM.util.fmt(z.total, true)}</div>
                </div>
                <button type="button" class="hdr-icon-btn" style="width:24px;height:24px;font-size:10px;" data-zopen="${idx}" title="Xem giao dịch">
                  <i class="fa-solid fa-chevron-right"></i>
                </button>
              </div>
            </div>
            <div class="map-loc-bar">
              <div class="map-loc-bar-fill" style="width:${wPct}%;background:${z.topCat.iconColor || 'var(--exp)'}"></div>
            </div>
            <div class="t-2xs c-3 ellipsis">${catMix}</div>
          </div>
        `;
      }).join('')}

      ${stats.topCats.length ? `
        <div class="card mt-6" style="padding:9px 10px;">
          <div class="t-2xs fw-7 c-3 mb-6">CƠ CẤU DANH MỤC TẠI VÙNG NÀY</div>
          <div class="flex col g-5">
            ${stats.topCats.map((c) => `
              <div class="flex items-c just-b g-6">
                <span class="t-xs fw-6 flex items-c g-5" style="min-width:92px;">${FM.util.renderIcon(c.cat.emoji, c.cat.iconColor)} ${c.cat.name}</span>
                <div class="map-loc-bar f1"><div class="map-loc-bar-fill" style="width:${c.pct}%;background:${c.cat.iconColor}"></div></div>
                <span class="t-2xs fw-7 num" style="min-width:62px;text-align:right;">${FM.util.fmtShort(c.amt, true)} (${c.pct}%)</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;
  }

  function render() {
    hydrateMapPrefs();
    const geoTxs = getGeoTxs(true);
    const stats = computeLocationStats(geoTxs);
    const expCats = FM.state.categories.filter((c) => c.type === 'expense').slice(0, 7);

    return `
      <div class="map-fullscreen">
        <div id="leaflet-map"></div>
        ${FM.skeleton ? FM.skeleton.mapTileOverlayHTML() : ''}
        <div class="map-offline-canvas hidden" id="map-offline-fallback"></div>

        <!-- Floating Top Google Maps Search & Smart Filters -->
        <div class="map-top-overlay">
          <div class="map-glass-bar">
            <button class="hdr-icon-btn" id="map-back-btn" style="width:28px;height:28px;" title="Về Tổng quan">
              <i class="fa-solid fa-arrow-left"></i>
            </button>
            <i class="fa-solid fa-magnifying-glass t-xs c-3"></i>
            <input type="search" id="map-search-inp" class="f1" placeholder="Tìm đường, khu vực..." value="${searchQ}" style="border:none;outline:none;background:transparent;font-size:11.5px;">
            <button class="hdr-icon-btn" id="map-add-btn" style="width:28px;height:28px;background:var(--brand-tint);color:var(--brand);" title="Ghi chi tiêu tại vị trí bản đồ">
              <i class="fa-solid fa-plus"></i>
            </button>
            <button class="hdr-icon-btn" id="map-menu-btn" style="width:28px;height:28px;" title="Menu">
              <i class="fa-solid fa-bars"></i>
            </button>
          </div>
          <div class="scroll-x g-4">
            <button class="pill ${timeRange !== 'all' ? 'active' : ''}" id="map-range-btn">
              <i class="fa-regular fa-calendar"></i> <span id="map-range-lbl">${RANGE_LABELS[timeRange]}</span>
            </button>
            <button class="pill ${workOnly ? 'active' : ''}" id="map-work-btn">
              <i class="fa-solid fa-briefcase"></i> Làm
            </button>
            <button class="pill ${boundsOnly ? 'active' : ''}" id="map-bounds-btn">
              <i class="fa-solid fa-crop-simple"></i> Vùng xem
            </button>
            <button class="pill ${catFilter === 'all' ? 'active' : ''}" data-mcat="all">Tất cả (<span id="map-all-cnt">${geoTxs.length}</span>)</button>
            ${expCats.map((c) => `
              <button class="pill ${Number(catFilter) === c.id ? 'active' : ''}" data-mcat="${c.id}">
                ${FM.util.renderIcon(c.emoji, Number(catFilter) === c.id ? '#fff' : c.iconColor)} ${c.name}
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Floating Right Controls (Stats, Heatmap, Photo Pins, Satellite, GPS, Fit) -->
        <div class="map-float-tools">
          <button class="map-tool-btn ${dockTab === 'stats' && dockState > 0 ? 'active' : ''}" id="map-stats-btn" title="Thống kê vị trí">
            <i class="fa-solid fa-chart-pie"></i>
          </button>
          <button class="map-tool-btn ${pinMode === 'heat' ? 'active' : ''}" id="map-heat-btn" title="Heatmap chi tiêu">
            <i class="fa-solid fa-fire"></i>
          </button>
          <button class="map-tool-btn ${pinMode === 'photos' ? 'active' : ''}" id="map-photo-btn" title="Hiện ảnh tại vị trí">
            <i class="fa-solid fa-images"></i>
          </button>
          <button class="map-tool-btn ${mapType === 'satellite' ? 'active' : ''}" id="map-layer-btn" title="Google Vệ tinh / Đường phố">
            <i class="fa-solid fa-satellite"></i>
          </button>
          <button class="map-tool-btn" id="map-gps-btn" title="Vị trí của tôi">
            <i class="fa-solid fa-location-crosshairs"></i>
          </button>
          <button class="map-tool-btn" id="map-fit-btn" title="Xem toàn bộ điểm chi">
            <i class="fa-solid fa-expand"></i>
          </button>
        </div>

        <!-- Google Maps Draggable 3-Detent Bottom Analytics & Transactions Sheet -->
        <div class="map-bottom-dock" id="map-dock" style="height:${dockState === 2 ? '82%' : dockState === 1 ? '46%' : '86px'};">
          <div class="map-dock-handle" id="map-dock-toggle">
            <div class="ubs-pill" style="margin-bottom:5px;"></div>
            <div class="flex items-c just-b">
              <div class="t-xs fw-7" id="map-dock-sub"><i class="fa-solid fa-location-dot c-exp"></i> ${stats.zoneCount} khu vực · ${geoTxs.length} lần</div>
              <div class="flex items-c g-6">
                <span class="t-xs fw-8 num c-exp" id="map-dock-total">${FM.util.fmt(stats.grandTotal, true)}</span>
                <i class="fa-solid fa-chevron-${dockState === 2 ? 'down' : 'up'} t-2xs c-3" id="map-dock-chev"></i>
              </div>
            </div>
          </div>
          <div class="map-dock-tabs">
            ${renderDockTabsHTML(geoTxs.length)}
          </div>
          <div class="map-dock-list" id="map-dock-list">
            ${renderDockBodyHTML(geoTxs, stats)}
          </div>
        </div>
      </div>
    `;
  }

  function dismissTileSkeleton() {
    document.getElementById('map-tile-skeleton')?.classList.add('is-done');
  }

  function applyGoogleTileLayer() {
    if (!mapInst || !window.L) return;
    if (tileLayer) mapInst.removeLayer(tileLayer);
    const lyrs = mapType === 'satellite' ? 'y' : 'm';
    tileLayer = window.L.tileLayer(`https://mt{s}.google.com/vt/lyrs=${lyrs}&hl=vi&x={x}&y={y}&z={z}`, {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '© Google Maps'
    });
    tileLayer.on('load', dismissTileSkeleton);
    tileLayer.on('tileerror', () => {
      dismissTileSkeleton();
      renderOfflineFallback(getGeoTxs(false));
    });
    tileLayer.addTo(mapInst);
  }

  function renderMapPins(geoTxs) {
    if (!mapInst || !markersLayer) return;
    markersLayer.clearLayers();
    const zoom = mapInst.getZoom ? mapInst.getZoom() : 13;

    if (pinMode === 'heat') {
      const clusters = clusterByGrid(geoTxs, zoom >= 15 ? 0.004 : 0.012);
      const maxTot = clusters.reduce((m, c) => Math.max(m, c.total), 1);
      clusters.forEach((cl) => {
        const ratio = cl.total / maxTot;
        const size = Math.round(44 + ratio * 52);
        const col = ratio > 0.65
          ? 'rgba(225, 29, 72, 0.56) 0%, rgba(225, 29, 72, 0.20) 55%, rgba(225, 29, 72, 0) 100%'
          : ratio > 0.3
            ? 'rgba(245, 158, 11, 0.54) 0%, rgba(245, 158, 11, 0.18) 55%, rgba(245, 158, 11, 0) 100%'
            : 'rgba(13, 148, 136, 0.48) 0%, rgba(13, 148, 136, 0.16) 55%, rgba(13, 148, 136, 0) 100%';
        const html = `
          <div class="map-heat-blob" style="width:${size}px;height:${size}px;background:radial-gradient(circle,${col});">
            <span class="map-heat-lbl num">${FM.util.fmtShort(cl.total, true)}</span>
          </div>
        `;
        const marker = window.L.marker([cl.lat, cl.lng], { icon: window.L.divIcon({ className: '', html, iconSize: [0, 0] }) });
        marker.on('click', () => { FM.sound.tap(); openClusterSheet(cl); });
        markersLayer.addLayer(marker);
      });
      return;
    }

    if (pinMode === 'photos') {
      geoTxs.forEach((t) => {
        const imgSrc = t.imageId && FM.state.imagesMap[t.imageId];
        if (imgSrc) {
          const html = `
            <div class="map-photo-pin">
              <img src="${imgSrc}" alt="${t.note || 'Ảnh'}">
              <span class="num">${FM.util.fmtShort(t.amount, true)}</span>
            </div>
          `;
          const m = window.L.marker([t.lat, t.lng], { icon: window.L.divIcon({ className: '', html, iconSize: [0, 0] }) });
          m.on('click', () => { FM.sound.tap(); FM.micro.openPhotoShowcase({ src: imgSrc, tx: t }); });
          markersLayer.addLayer(m);
        } else {
          const cat = FM.util.getCategory(t.categoryId);
          const html = `<div class="map-cluster-pin">${FM.util.renderIcon(cat.emoji)} <span class="num">${FM.util.fmtShort(t.amount, true)}</span></div>`;
          const m = window.L.marker([t.lat, t.lng], { icon: window.L.divIcon({ className: '', html, iconSize: [0, 0] }) });
          m.on('click', () => { FM.sound.tap(); FM.pages.transactions.openDetail(t.id); });
          markersLayer.addLayer(m);
        }
      });
      return;
    }

    const precision = zoom >= 15 ? 0.0025 : zoom >= 13 ? 0.008 : 0.022;
    const clusters = clusterByGrid(geoTxs, precision);
    clusters.forEach((cl) => {
      const isMulti = cl.items.length > 1;
      const firstCat = FM.util.getCategory(cl.items[0].categoryId);
      const html = `
        <div class="map-cluster-pin ${isMulti ? 'multi' : ''}">
          ${isMulti ? `<i class="fa-solid fa-layer-group"></i> ${cl.items.length}` : FM.util.renderIcon(firstCat.emoji)}
          <span class="num">${FM.util.fmtShort(cl.total, true)}</span>
        </div>
      `;
      const icon = window.L.divIcon({ className: '', html, iconSize: [0, 0] });
      const marker = window.L.marker([cl.lat, cl.lng], { icon });
      marker.on('click', () => {
        FM.sound.tap();
        if (isMulti && zoom < 15) {
          mapInst.setView([cl.lat, cl.lng], Math.min(16, zoom + 2), { animate: true });
        } else {
          openClusterSheet(cl);
        }
      });
      markersLayer.addLayer(marker);
    });
  }

  function openClusterSheet(cluster) {
    const sample = cluster.items?.[0];
    const gmapUrl = `https://www.google.com/maps?q=${cluster.lat},${cluster.lng}`;
    const html = `
      <div class="card mb-8 flex items-c just-b">
        <div>
          <div class="t-2xs c-3">${cluster.items.length} giao dịch</div>
          <div class="t-lg fw-8 num c-exp">${FM.util.fmt(cluster.total)}</div>
        </div>
        <a href="${gmapUrl}" target="_blank" rel="noopener" class="btn btn-soft btn-xs">
          <i class="fa-solid fa-diamond-turn-right"></i> Mở Google Maps
        </a>
      </div>
      <div id="map-cluster-rows">${cluster.items.map((t) => FM.pages.transactions.renderRow(t)).join('')}</div>
    `;
    FM.sheet.open({
      title: cluster.name || sample?.location || 'Chi tiết khu vực',
      mode: 'medium',
      html,
      onMount: (body) => {
        FM.swipeRow.bindAll(body.querySelector('#map-cluster-rows'), {
          onTap: (id) => { FM.sheet.close(); FM.pages.transactions.openDetail(id); },
          onEdit: (id) => { FM.sheet.close(); FM.pages.addTransaction.open({ editId: id }); },
          onEditCategory: (id) => { FM.sheet.close(); FM.pages.transactions.openCategoryForTx(id); },
          onDelete: async (id) => { await FM.store.deleteTransaction(id); FM.sheet.close(); FM.router.refresh(); }
        });
      }
    });
  }

  function renderOfflineFallback(geoTxs) {
    const box = document.getElementById('map-offline-fallback');
    if (!box) return;
    box.classList.remove('hidden');
    const clusters = clusterByGrid(geoTxs, 0.015);
    const maxTot = clusters.reduce((m, c) => Math.max(m, c.total), 1);
    box.innerHTML = clusters.map((cl, idx) => {
      const x = 18 + ((idx * 37) % 66);
      const y = 24 + ((idx * 23) % 44);
      const cat = FM.util.getCategory(cl.items[0].categoryId);
      if (pinMode === 'heat') {
        const size = Math.round(44 + (cl.total / maxTot) * 48);
        return `
          <button type="button" class="map-heat-blob" style="position:absolute;left:${x}%;top:${y}%;width:${size}px;height:${size}px;background:radial-gradient(circle,rgba(225,29,72,0.5) 0%,rgba(225,29,72,0) 75%);" data-offidx="${idx}">
            <span class="map-heat-lbl num">${FM.util.fmtShort(cl.total, true)}</span>
          </button>
        `;
      }
      return `
        <button type="button" class="map-cluster-pin ${cl.items.length > 1 ? 'multi' : ''}" style="position:absolute;left:${x}%;top:${y}%;" data-offidx="${idx}">
          ${cl.items.length > 1 ? `<span>${cl.items.length}</span>` : FM.util.renderIcon(cat.emoji)}
          <span class="num">${FM.util.fmtShort(cl.total, true)}</span>
        </button>
      `;
    }).join('');
    box.querySelectorAll('[data-offidx]').forEach((btn) => {
      btn.addEventListener('click', () => openClusterSheet(clusters[Number(btn.dataset.offidx)]));
    });
  }

  let _snapToDock = null;

  function renderDockTabsHTML(geoCount) {
    return `
      <div class="tx-seg-ctrl tx-seg-sm" data-segkey="map-dock-tab" style="grid-template-columns:repeat(2,minmax(0,1fr));width:auto;max-width:68%;">
        <button type="button" class="tx-seg-btn ${dockTab === 'stats' ? 'active' : ''}" data-mtab="stats">
          <i class="fa-solid fa-chart-pie"></i> Thống kê
        </button>
        <button type="button" class="tx-seg-btn ${dockTab === 'list' ? 'active' : ''}" data-mtab="list">
          <i class="fa-solid fa-list"></i> Giao dịch (<span id="map-tab-cnt">${geoCount}</span>)
        </button>
      </div>
      ${dockTab === 'stats' ? `
        <button type="button" class="pill" id="map-zgroup-btn" style="padding:3px 8px;font-size:9.5px;flex-shrink:0;">
          ${zoneGroup === 'area' ? 'Theo khu vực' : 'Theo điểm'} <i class="fa-solid fa-arrows-rotate"></i>
        </button>
      ` : ''}
    `;
  }

  function syncDockAndPins(opts = {}) {
    saveMapPrefs();
    const allFiltered = getGeoTxs(false);
    const visibleTxs = getGeoTxs(true);
    const stats = computeLocationStats(visibleTxs);

    const sub = document.getElementById('map-dock-sub');
    const tot = document.getElementById('map-dock-total');
    const listEl = document.getElementById('map-dock-list');
    const tabsWrap = document.querySelector('.map-dock-tabs');
    const allCnt = document.getElementById('map-all-cnt');
    if (allCnt) allCnt.textContent = String(visibleTxs.length);
    if (sub) sub.innerHTML = `<i class="fa-solid fa-location-dot c-exp"></i> ${stats.zoneCount} khu vực · ${visibleTxs.length} lần`;
    if (tot) tot.textContent = FM.util.fmt(stats.grandTotal, true);

    if (tabsWrap) {
      tabsWrap.innerHTML = renderDockTabsHTML(visibleTxs.length);
      bindDockTabs();
    }

    if (listEl) {
      const applyLive = (el) => {
        el.innerHTML = renderDockBodyHTML(visibleTxs, stats);
        bindDockListInteractions(stats);
      };
      if (opts.skeleton && FM.skeleton?.swap) {
        const skelHtml = FM.skeleton.rows(dockTab === 'list' ? 3 : 2, dockTab === 'list' ? 'tx' : 'mapLoc');
        FM.skeleton.swap(listEl, skelHtml, applyLive, { delay: 155 });
      } else {
        applyLive(listEl);
      }
    }

    if (mapInst && markersLayer) {
      renderMapPins(boundsOnly ? visibleTxs : allFiltered);
    } else {
      renderOfflineFallback(boundsOnly ? visibleTxs : allFiltered);
    }

    document.getElementById('map-stats-btn')?.classList.toggle('active', dockTab === 'stats' && dockState > 0);
    document.getElementById('map-heat-btn')?.classList.toggle('active', pinMode === 'heat');
    document.getElementById('map-photo-btn')?.classList.toggle('active', pinMode === 'photos');
    document.getElementById('map-range-btn')?.classList.toggle('active', timeRange !== 'all');
    const rLbl = document.getElementById('map-range-lbl');
    if (rLbl) rLbl.textContent = RANGE_LABELS[timeRange];
    document.getElementById('map-work-btn')?.classList.toggle('active', workOnly);
    document.getElementById('map-bounds-btn')?.classList.toggle('active', boundsOnly);
    document.querySelectorAll('[data-mcat]').forEach((b) => b.classList.toggle('active', b.dataset.mcat === String(catFilter)));
  }

  function bindDockTabs() {
    FM.micro?.bindLiquidSegs?.(document.querySelector('.map-dock-tabs'));
    document.querySelectorAll('[data-mtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        dockTab = btn.dataset.mtab;
        if (dockState === 0 && _snapToDock) _snapToDock(1, false);
        syncDockAndPins({ skeleton: true });
      });
    });
    document.getElementById('map-zgroup-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      zoneGroup = zoneGroup === 'area' ? 'spot' : 'area';
      syncDockAndPins({ skeleton: true });
    });
  }

  function bindDockListInteractions(stats) {
    const listEl = document.getElementById('map-dock-list');
    if (!listEl) return;
    if (dockTab === 'list') {
      FM.swipeRow.bindAll(listEl, {
        onTap: (id) => FM.pages.transactions.openDetail(id),
        onEdit: (id) => FM.pages.addTransaction.open({ editId: id }),
        onEditCategory: (id) => FM.pages.transactions.openCategoryForTx(id),
        onDelete: async (id) => { await FM.store.deleteTransaction(id); FM.micro.toast('Đã xóa'); FM.router.refresh(); }
      });
      return;
    }

    listEl.querySelectorAll('[data-zopen]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        FM.sound.tap();
        const zone = stats.zones[Number(btn.dataset.zopen)];
        if (zone) openClusterSheet(zone);
      });
    });

    listEl.querySelectorAll('[data-zidx]').forEach((card) => {
      card.addEventListener('click', () => {
        const zone = stats.zones[Number(card.dataset.zidx)];
        if (!zone) return;
        FM.sound.tap();
        if (mapInst?.setView) {
          mapInst.setView([zone.lat, zone.lng], 15, { animate: true });
          FM.micro.toast(`${zone.name} · ${FM.util.fmtShort(zone.total)}`);
        } else {
          openClusterSheet(zone);
        }
      });
    });
  }

  function bindDockDrag() {
    const dock = document.getElementById('map-dock');
    const handle = document.getElementById('map-dock-toggle');
    const listEl = document.getElementById('map-dock-list');
    if (!dock || !handle) return;

    const getDetents = () => {
      const h = dock.parentElement?.clientHeight || window.innerHeight || 680;
      return [86, Math.round(h * 0.46), Math.round(h * 0.82)];
    };

    const snapTo = (idx, withSound = true) => {
      dockState = Math.max(0, Math.min(2, idx));
      const detents = getDetents();
      dock.classList.remove('dragging');
      dock.style.height = dockState === 2 ? '82%' : dockState === 1 ? '46%' : `${detents[0]}px`;
      const chev = document.getElementById('map-dock-chev');
      if (chev) chev.className = `fa-solid fa-chevron-${dockState === 2 ? 'down' : 'up'} t-2xs c-3`;
      document.getElementById('map-stats-btn')?.classList.toggle('active', dockTab === 'stats' && dockState > 0);
      saveMapPrefs();
      if (withSound) FM.sound.tap();
    };
    _snapToDock = snapTo;

    let dragging = false;
    let moved = false;
    let startY = 0;
    let startH = 86;
    let curH = 86;
    let startTime = 0;
    let startState = dockState;

    const clientY = (e) => e.clientY ?? e.touches?.[0]?.clientY ?? 0;

    const beginDrag = (y) => {
      const detents = getDetents();
      dragging = true;
      moved = false;
      startY = y;
      startState = dockState;
      startH = dock.offsetHeight || detents[dockState];
      curH = startH;
      startTime = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      dock.classList.add('dragging');
      window.addEventListener('pointermove', onWinMove);
      window.addEventListener('pointerup', onWinEnd);
      window.addEventListener('pointercancel', onWinEnd);
    };

    const updateDrag = (y) => {
      if (!dragging) return;
      const dy = y - startY;
      if (Math.abs(dy) > 5) moved = true;
      const detents = getDetents();
      const minH = detents[0];
      const maxH = detents[2];
      let nextH = startH - dy;
      if (nextH < minH) nextH = minH + (nextH - minH) * 0.25;
      else if (nextH > maxH) nextH = maxH + (nextH - maxH) * 0.22;
      curH = Math.max(52, nextH);
      dock.style.height = `${Math.round(curH)}px`;
    };

    const endDrag = () => {
      window.removeEventListener('pointermove', onWinMove);
      window.removeEventListener('pointerup', onWinEnd);
      window.removeEventListener('pointercancel', onWinEnd);
      if (!dragging) return;
      dragging = false;

      if (!moved) {
        snapTo((dockState + 1) % 3);
        return;
      }

      const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      const dt = Math.max(1, now - startTime);
      const vy = (curH - startH) / dt;
      const detents = getDetents();

      let target = startState;
      if (vy > 0.32) {
        target = curH > (detents[1] + detents[2]) * 0.5 ? 2 : Math.min(2, startState + 1);
      } else if (vy < -0.32) {
        target = curH < (detents[0] + detents[1]) * 0.5 ? 0 : Math.max(0, startState - 1);
      } else {
        let bestDist = Infinity;
        detents.forEach((d, i) => {
          const dist = Math.abs(d - curH);
          if (dist < bestDist) { bestDist = dist; target = i; }
        });
      }
      snapTo(target);
    };

    const onWinMove = (e) => updateDrag(clientY(e));
    const onWinEnd = () => endDrag();

    handle.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      beginDrag(clientY(e));
    });

    let listTouchY = -1;
    let listTouchX = 0;
    listEl?.addEventListener('touchstart', (e) => {
      e.stopPropagation();
      listTouchY = e.touches[0].clientY;
      listTouchX = e.touches[0].clientX;
    }, { passive: true });
    listEl?.addEventListener('touchmove', (e) => {
      if (listTouchY < 0) return;
      const ty = e.touches[0].clientY;
      const tx = e.touches[0].clientX;
      const dy = ty - listTouchY;
      const dx = tx - listTouchX;
      if (!dragging && Math.abs(dy) > 8 && Math.abs(dy) > Math.abs(dx)) {
        if ((dy > 0 && listEl.scrollTop <= 0) || (dy < 0 && dockState === 0)) {
          beginDrag(listTouchY);
        } else {
          listTouchY = -1;
        }
      }
      if (dragging) updateDrag(ty);
    }, { passive: true });
    listEl?.addEventListener('touchend', () => {
      if (dragging) endDrag();
      listTouchY = -1;
    }, { passive: true });
    listEl?.addEventListener('touchcancel', () => {
      if (dragging) endDrag();
      listTouchY = -1;
    }, { passive: true });
  }

  async function addAtCoordinates(lat, lng) {
    FM.sound.tap();
    FM.micro.toast('Đang lấy địa chỉ...');
    const addr = await FM.util.reverseGeocode(lat, lng);
    FM.pages.addTransaction.open({
      lat,
      lng,
      location: addr || `${lat.toFixed(4)}, ${lng.toFixed(4)}`
    });
  }

  function mount() {
    document.getElementById('map-back-btn')?.addEventListener('click', () => FM.router.go('dashboard'));
    document.getElementById('map-menu-btn')?.addEventListener('click', () => { FM.sound.tap(); FM.nav.openDrawer(); });
    bindDockDrag();
    bindDockTabs();

    document.getElementById('map-add-btn')?.addEventListener('click', () => {
      openAddAtCenter();
    });

    document.getElementById('map-range-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      const idx = RANGE_ORDER.indexOf(timeRange);
      timeRange = RANGE_ORDER[(idx + 1) % RANGE_ORDER.length];
      syncDockAndPins();
    });

    document.getElementById('map-work-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      workOnly = !workOnly;
      syncDockAndPins();
    });

    document.getElementById('map-bounds-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      boundsOnly = !boundsOnly;
      FM.micro.toast(boundsOnly ? 'Thống kê vùng đang xem' : 'Thống kê toàn bản đồ');
      syncDockAndPins();
    });

    document.querySelectorAll('[data-mcat]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        catFilter = btn.dataset.mcat;
        syncDockAndPins();
      });
    });

    document.getElementById('map-search-inp')?.addEventListener('input', (e) => {
      searchQ = e.target.value;
      syncDockAndPins();
    });

    document.getElementById('map-stats-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      if (dockTab !== 'stats') {
        dockTab = 'stats';
        if (dockState === 0 && _snapToDock) _snapToDock(1, false);
      } else if (_snapToDock) {
        _snapToDock(dockState === 0 ? 1 : 0, false);
      }
      syncDockAndPins();
    });

    document.getElementById('map-heat-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      pinMode = pinMode === 'heat' ? 'cluster' : 'heat';
      FM.micro.toast(pinMode === 'heat' ? 'Bật Heatmap chi tiêu' : 'Tắt Heatmap');
      syncDockAndPins();
    });

    document.getElementById('map-photo-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      pinMode = pinMode === 'photos' ? 'cluster' : 'photos';
      FM.micro.toast(pinMode === 'photos' ? 'Hiện ảnh trên bản đồ' : 'Hiện cụm chi tiêu');
      syncDockAndPins();
    });

    document.getElementById('map-layer-btn')?.addEventListener('click', (e) => {
      FM.sound.tap();
      mapType = mapType === 'street' ? 'satellite' : 'street';
      e.currentTarget.classList.toggle('active', mapType === 'satellite');
      saveMapPrefs();
      applyGoogleTileLayer();
      FM.micro.toast(mapType === 'satellite' ? 'Google Vệ tinh' : 'Google Đường phố');
    });

    document.getElementById('map-gps-btn')?.addEventListener('click', () => {
      if (!navigator.geolocation || !mapInst) {
        FM.micro.toast('Không lấy được GPS');
        return;
      }
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          userPos = { lat: pos.coords.latitude, lng: pos.coords.longitude };
          if (userMarker && mapInst.removeLayer) mapInst.removeLayer(userMarker);
          if (window.L) {
            userMarker = window.L.marker([userPos.lat, userPos.lng], {
              icon: window.L.divIcon({ className: '', html: '<div class="map-user-dot"></div>', iconSize: [0, 0] })
            }).addTo(mapInst);
          }
          mapInst.setView([userPos.lat, userPos.lng], 15, { animate: true });
          FM.sound.success();
          syncDockAndPins();
        },
        () => FM.micro.toast('Không lấy được GPS')
      );
    });

    document.getElementById('map-fit-btn')?.addEventListener('click', () => {
      const geo = getGeoTxs(false);
      if (!mapInst || !geo.length || !window.L) return;
      FM.sound.tap();
      const bounds = window.L.latLngBounds(geo.map((g) => [g.lat, g.lng]));
      mapInst.fitBounds(bounds, { padding: [50, 50] });
    });

    const initialGeo = getGeoTxs(true);
    bindDockListInteractions(computeLocationStats(initialGeo));

    if (window.L) {
      try {
        if (mapInst) { mapInst.remove(); mapInst = null; userMarker = null; }
        const center = initialGeo.length ? [initialGeo[0].lat, initialGeo[0].lng] : [10.7769, 106.7009];
        mapInst = window.L.map('leaflet-map', { zoomControl: false }).setView(center, 13);
        applyGoogleTileLayer();
        markersLayer = window.L.layerGroup().addTo(mapInst);
        renderMapPins(getGeoTxs(false));
        mapInst.on('zoomend', () => {
          renderMapPins(getGeoTxs(boundsOnly));
          if (boundsOnly) syncDockAndPins();
        });
        mapInst.on('moveend', () => {
          if (boundsOnly) syncDockAndPins();
        });
        mapInst.on('contextmenu', (e) => {
          if (e?.latlng) addAtCoordinates(e.latlng.lat, e.latlng.lng);
        });
        setTimeout(dismissTileSkeleton, 850);
      } catch (_) {
        dismissTileSkeleton();
        renderOfflineFallback(initialGeo);
      }
    } else {
      dismissTileSkeleton();
      renderOfflineFallback(initialGeo);
    }
  }

  function openAddAtCenter() {
    const c = mapInst?.getCenter?.();
    const lat = c?.lat ?? userPos?.lat ?? 10.7769;
    const lng = c?.lng ?? userPos?.lng ?? 106.7009;
    addAtCoordinates(lat, lng);
  }

  FM.pages.map = { render, mount, computeLocationStats, openAddAtCenter };
})(window.FM = window.FM || {});
