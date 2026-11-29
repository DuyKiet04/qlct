/* =========================================================
   10. Full-Screen Google Maps Spending Map + Location Analytics
   ========================================================= */
(function (FM) {
  let mapInst = null;
  let tileLayer = null;
  let radiusLayer = null;
  let routeLayer = null;
  let markersLayer = null;
  let searchLayer = null;
  let userMarker = null;
  let userPos = null;

  let catFilter = 'all';
  let searchQ = '';
  let timeRange = 'all'; // 'all' | 'month' | 'week' | 'today'
  let workOnly = false;
  let boundsOnly = false;
  let mapType = 'auto'; // 'auto' | 'street' | 'dark' | 'satellite' | 'terrain'
  let pinMode = 'cluster'; // 'cluster' | 'heat' | 'photos' | 'route'
  let heatMetric = 'amount'; // 'amount' | 'count'
  let radiusKm = 0; // 0 | 0.5 | 1 | 3
  let radiusFilterOnly = false;
  let onlyPhotos = false;
  let dockState = 1; // 0: peek (86px), 1: mid (46%), 2: full (82%)
  let dockTab = 'stats'; // 'stats' | 'list'
  let zoneGroup = 'area'; // 'area' | 'spot'
  let mapPrefsHydrated = false;

  // Transient UI states
  let layerMenuOpen = false;
  let searchFocused = false;
  let searchOnlineHit = null;
  let searchOnlineLoading = false;
  let searchOnlineStatus = '';
  let pickMode = false;
  let pickTargetTxs = null;
  let pickAddress = 'Kéo bản đồ để chọn vị trí';
  let pickCoords = null;
  let selectedPlace = null;
  let highlightKey = null;
  let highlightCoords = null;
  let focusedZoneKey = null;
  let routeDayIdx = 0;
  let routeStopIdx = 0;
  let routePlaying = false;

  // Runtime timers & network counters
  let tileErrCount = 0;
  let tileLoadCount = 0;
  let searchDebounceTimer = null;
  let pickGeoTimer = null;
  let pickGeocodeSeq = 0;
  let geocodeSeq = 0;
  let routePlayTimer = null;
  let longPressTimer = null;
  let keydownHandler = null;
  let _snapToDock = null;

  const RANGE_LABELS = { all: 'Tất cả TG', month: 'Tháng này', week: '7 ngày', today: 'Hôm nay' };
  const RANGE_ORDER = ['all', 'month', 'week', 'today'];
  const MAP_TYPE_META = [
    { id: 'auto', label: 'Tự động', icon: 'fa-circle-half-stroke' },
    { id: 'street', label: 'Đường phố', icon: 'fa-road' },
    { id: 'dark', label: 'Tối', icon: 'fa-moon' },
    { id: 'satellite', label: 'Vệ tinh', icon: 'fa-satellite' },
    { id: 'terrain', label: 'Địa hình', icon: 'fa-mountain-sun' }
  ];
  const PIN_MODE_META = [
    { id: 'cluster', label: 'Cụm', icon: 'fa-layer-group' },
    { id: 'heat', label: 'Heatmap', icon: 'fa-fire' },
    { id: 'photos', label: 'Ảnh', icon: 'fa-images' },
    { id: 'route', label: 'Hành trình', icon: 'fa-route' }
  ];
  const RADIUS_STEPS = [0, 0.5, 1, 3];

  function esc(val) {
    return String(val ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function hydrateMapPrefs() {
    if (mapPrefsHydrated) return;
    const p = FM.state.prefs;
    if (!p) return;
    mapPrefsHydrated = true;
    timeRange = p.mapTimeRange || 'all';
    workOnly = !!p.mapWorkOnly;
    boundsOnly = !!p.mapBoundsOnly;
    mapType = p.mapType || 'auto';
    pinMode = p.mapPinMode || 'cluster';
    heatMetric = p.mapHeatMetric === 'count' ? 'count' : 'amount';
    radiusKm = RADIUS_STEPS.includes(Number(p.mapRadiusKm)) ? Number(p.mapRadiusKm) : 0;
    radiusFilterOnly = !!p.mapRadiusFilterOnly;
    onlyPhotos = !!p.mapOnlyPhotos;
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
      mapHeatMetric: heatMetric,
      mapRadiusKm: radiusKm,
      mapRadiusFilterOnly: radiusFilterOnly,
      mapOnlyPhotos: onlyPhotos,
      mapDockTab: dockTab,
      mapZoneGroup: zoneGroup,
      mapDockState: dockState
    });
  }

  function cleanupRuntime() {
    if (searchDebounceTimer) { clearTimeout(searchDebounceTimer); searchDebounceTimer = null; }
    if (pickGeoTimer) { clearTimeout(pickGeoTimer); pickGeoTimer = null; }
    if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
    stopRoutePlayback(false);
    if (keydownHandler) {
      window.removeEventListener('keydown', keydownHandler);
      keydownHandler = null;
    }
    if (mapInst) {
      try { mapInst.remove(); } catch (_) {}
      mapInst = null;
    }
    tileLayer = null;
    radiusLayer = null;
    routeLayer = null;
    markersLayer = null;
    searchLayer = null;
    userMarker = null;
  }

  function extractAreaName(loc) {
    const raw = String(loc || '').trim();
    if (!raw) return 'Chưa rõ khu vực';
    const parts = raw.split(',').map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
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

  function isRealCoord(lat, lng) {
    const la = Number(lat);
    const ln = Number(lng);
    return Number.isFinite(la) && Number.isFinite(ln) && !(la === 0 && ln === 0) && Math.abs(la) <= 90 && Math.abs(ln) <= 180;
  }

  function stableHashOffset(t) {
    const seedStr = `${t.location || ''}|${t.id || 0}`;
    let h = 2166136261;
    for (let i = 0; i < seedStr.length; i++) {
      h ^= seedStr.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    const u = (h >>> 0) % 25;
    const v = ((h >>> 8) >>> 0) % 25;
    return {
      lat: 10.7769 + ((u % 5) - 2) * 0.011,
      lng: 106.7009 + ((Math.floor(v / 5) % 5) - 2) * 0.011
    };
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

  function hasActiveFilters() {
    return catFilter !== 'all' || timeRange !== 'all' || workOnly || boundsOnly || !!searchQ.trim() || (pinMode === 'photos' && onlyPhotos) || (radiusFilterOnly && radiusKm > 0);
  }

  function getGeoTxs(applyViewport = false, applyRadius = true) {
    let list = FM.store.filteredTransactionsByWallet(FM.state.transactions)
      .filter((t) => t.type === 'expense' && (t.location || isRealCoord(t.lat, t.lng)));
    if (timeRange !== 'all') list = list.filter((t) => inTimeRange(t.date));
    if (workOnly) list = list.filter((t) => !!FM.util.isWorkTx?.(t) || !!t.isWork);
    if (catFilter !== 'all') list = list.filter((t) => Number(t.categoryId) === Number(catFilter));
    if (pinMode === 'photos' && onlyPhotos) {
      list = list.filter((t) => !!(t.imageId && FM.state.imagesMap[t.imageId]));
    }
    if (searchQ.trim()) {
      const q = searchQ.trim().toLowerCase();
      list = list.filter((t) => (t.location || '').toLowerCase().includes(q) || (t.note || '').toLowerCase().includes(q));
    }

    let mapped = list.map((t) => {
      const exact = isRealCoord(t.lat, t.lng);
      const fallback = exact ? null : stableHashOffset(t);
      const lat = exact ? Number(t.lat) : fallback.lat;
      const lng = exact ? Number(t.lng) : fallback.lng;
      const distKm = userPos ? haversineKm(userPos.lat, userPos.lng, lat, lng) : null;
      return { ...t, lat, lng, hasExactCoords: exact, distKm };
    });

    if (applyRadius && radiusFilterOnly && radiusKm > 0 && userPos) {
      mapped = mapped.filter((t) => t.distKm !== null && t.distKm <= radiusKm);
    }

    if (applyViewport && boundsOnly && mapInst?.getBounds) {
      try {
        const b = mapInst.getBounds();
        if (b?.contains) return mapped.filter((t) => b.contains([t.lat, t.lng]));
      } catch (_) {}
    }
    return mapped;
  }

  function computeNearbyStats() {
    if (!userPos || radiusKm <= 0) return null;
    const base = getGeoTxs(false, false);
    const inside = base.filter((t) => t.distKm !== null && t.distKm <= radiusKm);
    const total = inside.reduce((s, t) => s + (Number(t.amount) || 0), 0);
    return { count: inside.length, total };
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
          key,
          name: label,
          fullSample: t.location || label,
          total: 0,
          count: 0,
          workCount: 0,
          photoCount: 0,
          approxCount: 0,
          latSum: 0,
          lngSum: 0,
          cats: {},
          items: []
        };
      }
      const g = groups[key];
      g.total += t.amount;
      g.count += 1;
      if (t.isWork || FM.util.isWorkTx?.(t)) g.workCount += 1;
      if (t.imageId && FM.state.imagesMap[t.imageId]) g.photoCount += 1;
      if (!t.hasExactCoords) g.approxCount += 1;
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
      const k = `${Math.round(t.lat / precision)}_${Math.round(t.lng / precision)}`;
      if (!groups[k]) {
        groups[k] = {
          key: k,
          items: [],
          latSum: 0,
          lngSum: 0,
          total: 0,
          workCount: 0,
          approxCount: 0,
          photoCount: 0
        };
      }
      const g = groups[k];
      g.items.push(t);
      g.latSum += t.lat;
      g.lngSum += t.lng;
      g.total += t.amount;
      if (t.isWork || FM.util.isWorkTx?.(t)) g.workCount += 1;
      if (!t.hasExactCoords) g.approxCount += 1;
      if (t.imageId && FM.state.imagesMap[t.imageId]) g.photoCount += 1;
    });
    return Object.values(groups).map((g) => ({
      ...g,
      lat: g.latSum / g.items.length,
      lng: g.lngSum / g.items.length
    }));
  }

  function buildRouteDays(geoTxs) {
    const tripMap = {};
    try {
      (FM.store.getTripSummaries?.() || []).forEach((tr) => {
        if (tr?.date) tripMap[tr.date] = tr;
      });
    } catch (_) {}

    const byDate = {};
    geoTxs.forEach((t) => {
      if (!t.date) return;
      if (!byDate[t.date]) byDate[t.date] = [];
      byDate[t.date].push(t);
    });

    const days = Object.entries(byDate).map(([date, list]) => {
      const stops = [...list].sort((a, b) => {
        const tc = String(a.time || '').localeCompare(String(b.time || ''));
        return tc !== 0 ? tc : Number(a.id || 0) - Number(b.id || 0);
      });
      let routeKm = 0;
      for (let i = 1; i < stops.length; i++) {
        routeKm += haversineKm(stops[i - 1].lat, stops[i - 1].lng, stops[i].lat, stops[i].lng);
      }
      const totalExp = stops.reduce((s, x) => s + (Number(x.amount) || 0), 0);
      const firstSpot = extractSpotName(stops[0]?.location);
      const lastSpot = extractSpotName(stops[stops.length - 1]?.location);
      const trip = tripMap[date] || null;
      const title = trip?.title || (stops.length > 1 && firstSpot !== lastSpot ? `${firstSpot} → ${lastSpot}` : firstSpot);
      return { date, title, stops, routeKm, totalExp, isTrip: Boolean(trip?.isTripOrWork) };
    });

    return days.sort((a, b) => b.date.localeCompare(a.date));
  }

  /* ── Layout & Viewport Compensation Math ── */
  function getDockPixelHeight() {
    const root = document.querySelector('.map-fullscreen');
    const h = root?.clientHeight || window.innerHeight || 680;
    const dock = document.getElementById('map-dock');
    if (dock && dock.classList.contains('dragging') && dock.offsetHeight) {
      return dock.offsetHeight;
    }
    return dockState === 2 ? Math.round(h * 0.82) : dockState === 1 ? Math.round(h * 0.46) : 86;
  }

  function getLayoutMetrics() {
    const root = document.querySelector('.map-fullscreen');
    const H = root?.clientHeight || window.innerHeight || 680;
    const topEl = document.querySelector('.map-top-overlay');
    const bannerEl = document.getElementById('map-floating-card');
    const topPad = Math.max(92, (topEl?.offsetHeight || 84) + 18);
    const dockH = getDockPixelHeight();
    const bannerH = bannerEl?.firstElementChild ? (bannerEl.offsetHeight + 8) : 0;
    const rawBottom = dockH + bannerH;
    const padBottom = Math.min(Math.max(54, rawBottom), Math.max(80, H - topPad - 120));
    const visCenterY = topPad + Math.max(60, H - topPad - rawBottom) / 2;
    return { H, topPad, dockH, bannerH, padBottom, visCenterY };
  }

  function syncFloatingLayout() {
    const root = document.querySelector('.map-fullscreen');
    if (!root) return;
    const m = getLayoutMetrics();
    root.style.setProperty('--map-dock-px', `${Math.round(m.dockH)}px`);
    root.style.setProperty('--map-banner-px', `${Math.round(m.bannerH)}px`);
    root.style.setProperty('--map-vis-cy', `${Math.round(m.visCenterY)}px`);
    root.classList.toggle('is-dock-full', dockState === 2);
    root.classList.toggle('is-picking', pickMode);
  }

  function ensureMapVisible(maxDockState = 1) {
    if (dockState > maxDockState && _snapToDock) {
      _snapToDock(maxDockState, false);
    }
  }

  function getVisibleCenterLatLng() {
    if (!mapInst?.containerPointToLatLng) return null;
    const mapEl = document.getElementById('leaflet-map');
    const w = mapEl?.clientWidth || window.innerWidth || 360;
    const { visCenterY } = getLayoutMetrics();
    return mapInst.containerPointToLatLng([w / 2, visCenterY]);
  }

  function flyToSmart(lat, lng, zoom = 15) {
    if (!mapInst || !Number.isFinite(lat) || !Number.isFinite(lng)) return;
    if (dockState === 2) ensureMapVisible(1);
    const m = getLayoutMetrics();
    const targetZoom = zoom ?? (mapInst.getZoom?.() || 15);
    if (mapInst.project && mapInst.unproject && mapInst.flyTo) {
      try {
        const pt = mapInst.project([lat, lng], targetZoom);
        // Shift center south in pixel space so target pin renders inside the open gap above dock
        const offsetY = (m.padBottom - m.topPad) / 2;
        const shiftedCenter = mapInst.unproject([pt.x, pt.y + offsetY], targetZoom);
        mapInst.flyTo(shiftedCenter, targetZoom, { duration: 0.65, easeLinearity: 0.35 });
        return;
      } catch (_) {}
    }
    mapInst.setView([lat, lng], targetZoom, { animate: true });
  }

  function fitBoundsSmart(latlngs, maxZoom = 16) {
    if (!mapInst || !window.L || !latlngs?.length) return;
    if (dockState === 2) ensureMapVisible(1);
    const m = getLayoutMetrics();
    const bounds = window.L.latLngBounds(latlngs);
    mapInst.fitBounds(bounds, {
      paddingTopLeft: [26, m.topPad],
      paddingBottomRight: [26, m.padBottom + 10],
      maxZoom,
      animate: true
    });
  }

  /* ── Floating Place / Route / Crosshair / Radius UI Builders ── */
  function buildPlaceFromCluster(cluster, extra = {}) {
    const items = cluster.items || [];
    const sortedItems = [...items].sort((a, b) => Number(b.amount) - Number(a.amount));
    const sample = sortedItems[0];
    const cats = {};
    let photoItems = [];
    let workCount = 0;
    let approxCount = 0;
    items.forEach((t) => {
      const cid = Number(t.categoryId);
      cats[cid] = (cats[cid] || 0) + (Number(t.amount) || 0);
      if (t.isWork || FM.util.isWorkTx?.(t)) workCount += 1;
      if (!t.hasExactCoords) approxCount += 1;
      if (t.imageId && FM.state.imagesMap[t.imageId]) photoItems.push(t);
    });
    const topCid = Object.entries(cats).sort((a, b) => b[1] - a[1])[0]?.[0];
    const topCat = FM.util.getCategory(Number(topCid ?? sample?.categoryId ?? 0));
    const total = cluster.total ?? items.reduce((s, x) => s + (Number(x.amount) || 0), 0);
    const spotLabel = cluster.name || extractSpotName(sample?.location) || 'Điểm chi tiêu';
    return {
      key: cluster.key || `${Number(cluster.lat).toFixed(4)}_${Number(cluster.lng).toFixed(4)}`,
      title: items.length === 1 ? (sample?.note || spotLabel) : spotLabel,
      subtitle: sample?.location || `${Number(cluster.lat).toFixed(4)}, ${Number(cluster.lng).toFixed(4)}`,
      lat: Number(cluster.lat),
      lng: Number(cluster.lng),
      total,
      count: items.length,
      workCount,
      approxCount,
      photoItems,
      topCat,
      distKm: userPos ? haversineKm(userPos.lat, userPos.lng, cluster.lat, cluster.lng) : null,
      items: sortedItems,
      zoneIdx: extra.zoneIdx ?? null
    };
  }

  function renderFloatingBannerHTML(geoTxs) {
    const wrap = document.getElementById('map-floating-card');
    if (!wrap) return;

    let html = '';
    let fullWidth = false;

    if (pickMode) {
      fullWidth = true;
      const isAttach = Array.isArray(pickTargetTxs) && pickTargetTxs.length > 0;
      html = `
        <div class="map-pick-pill">
          <div class="flex items-c just-b g-8">
            <div style="min-width:0;flex:1;">
              <div class="t-2xs fw-8 c-brand uppercase">${isAttach ? `Gắn GPS thật cho ${pickTargetTxs.length} giao dịch` : 'Chọn vị trí trên bản đồ'}</div>
              <div class="t-xs fw-7 ellipsis mt-2">${esc(pickAddress)}</div>
              ${pickCoords ? `<div class="t-2xs c-3 num">${pickCoords.lat.toFixed(5)}, ${pickCoords.lng.toFixed(5)}</div>` : ''}
            </div>
            <div class="flex items-c g-6" style="flex-shrink:0;">
              <button type="button" class="btn btn-soft btn-xs" id="map-pick-cancel">Hủy</button>
              <button type="button" class="btn btn-brand btn-xs" id="map-pick-confirm">
                <i class="fa-solid fa-check"></i> ${isAttach ? 'Lưu GPS' : 'Ghi ngay'}
              </button>
            </div>
          </div>
        </div>
      `;
    } else if (searchOnlineHit) {
      fullWidth = false;
      html = `
        <div class="map-place-card">
          <div class="flex items-c just-b g-6">
            <div class="flex items-c g-6" style="min-width:0;flex:1;">
              <span class="ico-box ico-box-sm" style="background:var(--info-bg);color:var(--info);"><i class="fa-solid fa-location-dot"></i></span>
              <div style="min-width:0;flex:1;">
                <div class="t-xs fw-8 ellipsis">${esc(searchOnlineHit.shortName)}</div>
                <div class="t-2xs c-3 ellipsis">${esc(searchOnlineHit.label)}</div>
              </div>
            </div>
            <button type="button" class="hdr-icon-btn" id="map-hit-close" style="width:24px;height:24px;font-size:10px;"><i class="fa-solid fa-xmark"></i></button>
          </div>
          <div class="flex g-6 mt-8">
            <button type="button" class="btn btn-brand btn-xs f1" id="map-hit-add"><i class="fa-solid fa-plus"></i> Ghi chi tiêu</button>
            <button type="button" class="btn btn-soft btn-xs" id="map-hit-pick"><i class="fa-solid fa-crosshairs"></i> Thả ghim</button>
          </div>
        </div>
      `;
    } else if (selectedPlace) {
      const p = selectedPlace;
      const gmapUrl = `https://www.google.com/maps?q=${p.lat},${p.lng}`;
      const thumbSrc = p.photoItems?.[0]?.imageId ? FM.state.imagesMap[p.photoItems[0].imageId] : null;
      html = `
        <div class="map-place-card">
          <div class="flex items-c just-b g-6">
            <div class="flex items-c g-6" style="min-width:0;flex:1;">
              ${thumbSrc
                ? `<img src="${thumbSrc}" alt="Ảnh" style="width:32px;height:32px;border-radius:9px;object-fit:cover;flex-shrink:0;border:1px solid var(--border);">`
                : `<span class="ico-box ico-box-sm" style="background:${p.topCat.iconBg || 'var(--surf-2)'};color:${p.topCat.iconColor || 'var(--brand)'};">${FM.util.renderIcon(p.topCat.emoji, p.topCat.iconColor)}</span>`
              }
              <div style="min-width:0;flex:1;">
                <div class="t-xs fw-8 ellipsis">${esc(p.title)}</div>
                <div class="t-2xs c-3 ellipsis">${esc(p.subtitle)}</div>
              </div>
            </div>
            <div class="flex items-c g-4" style="flex-shrink:0;">
              <span class="t-xs fw-8 num c-exp">-${FM.util.fmtShort(p.total, true)}</span>
              <button type="button" class="hdr-icon-btn" id="map-place-close" style="width:24px;height:24px;font-size:10px;"><i class="fa-solid fa-xmark"></i></button>
            </div>
          </div>
          <div class="flex items-c g-4 mt-6" style="flex-wrap:wrap;">
            <span class="badge badge-exp">${p.count} lần</span>
            ${p.distKm !== null ? `<span class="badge badge-info"><i class="fa-solid fa-location-arrow"></i> ${fmtDist(p.distKm)}</span>` : ''}
            ${p.workCount > 0 ? `<span class="badge badge-brand">Làm (${p.workCount})</span>` : ''}
            ${p.approxCount > 0 ? `<span class="badge badge-warn">~ Ước lượng</span>` : ''}
          </div>
          <div class="flex g-5 mt-8">
            <button type="button" class="btn btn-soft btn-xs f1" id="map-place-detail">
              <i class="fa-solid fa-list-ul"></i> ${p.count > 1 ? `Xem ${p.count} GD` : 'Chi tiết'}
            </button>
            <button type="button" class="btn btn-brand btn-xs" id="map-place-add">
              <i class="fa-solid fa-plus"></i> Ghi thêm
            </button>
            ${p.approxCount > 0 ? `
              <button type="button" class="btn btn-soft btn-xs" id="map-place-fixgps" title="Cập nhật tọa độ thật">
                <i class="fa-solid fa-location-crosshairs c-warn"></i>
              </button>
            ` : ''}
            <a href="${gmapUrl}" target="_blank" rel="noopener" class="btn btn-soft btn-xs" title="Mở Google Maps">
              <i class="fa-solid fa-diamond-turn-right"></i>
            </a>
          </div>
        </div>
      `;
    } else if (pinMode === 'route') {
      const days = buildRouteDays(getGeoTxs(false, true));
      if (days.length) {
        if (routeDayIdx >= days.length) routeDayIdx = 0;
        const day = days[routeDayIdx];
        if (routeStopIdx >= day.stops.length) routeStopIdx = 0;
        const stop = day.stops[routeStopIdx];
        const stopName = extractSpotName(stop?.location || stop?.note);
        html = `
          <div class="map-route-bar">
            <div class="flex items-c just-b g-6">
              <div class="flex items-c g-4" style="min-width:0;flex:1;">
                <button type="button" class="hdr-icon-btn" id="map-route-prev" style="width:24px;height:24px;font-size:10px;" ${routeDayIdx >= days.length - 1 ? 'disabled' : ''} title="Ngày cũ hơn">
                  <i class="fa-solid fa-chevron-left"></i>
                </button>
                <div style="min-width:0;flex:1;">
                  <div class="t-xs fw-8 ellipsis">${esc(day.title)}</div>
                  <div class="t-2xs c-3 num">${FM.util.fmtDateShort(day.date)} · ${day.stops.length} điểm · ~${fmtDist(day.routeKm)} · <b class="c-exp">${FM.util.fmtShort(day.totalExp, true)}</b></div>
                </div>
                <button type="button" class="hdr-icon-btn" id="map-route-next" style="width:24px;height:24px;font-size:10px;" ${routeDayIdx <= 0 ? 'disabled' : ''} title="Ngày mới hơn">
                  <i class="fa-solid fa-chevron-right"></i>
                </button>
              </div>
              <div class="flex items-c g-4" style="flex-shrink:0;">
                <button type="button" class="btn ${routePlaying ? 'btn-brand' : 'btn-soft'} btn-xs" id="map-route-play">
                  <i class="fa-solid ${routePlaying ? 'fa-pause' : 'fa-play'}"></i> ${routePlaying ? 'Dừng' : 'Phát'}
                </button>
                <button type="button" class="hdr-icon-btn" id="map-route-exit" style="width:24px;height:24px;font-size:10px;" title="Thoát Hành trình">
                  <i class="fa-solid fa-xmark"></i>
                </button>
              </div>
            </div>
            ${stop ? `
              <div class="flex items-c just-b g-6 mt-6">
                <button type="button" class="map-route-step-chip f1" id="map-route-stop-chip" style="justify-content:flex-start;min-width:0;">
                  <span>#${routeStopIdx + 1}/${day.stops.length}</span>
                  <span class="ellipsis">${stop.time ? esc(stop.time) + ' · ' : ''}${esc(stopName)}</span>
                </button>
                <span class="t-xs fw-8 num c-exp" style="flex-shrink:0;">-${FM.util.fmtShort(stop.amount, true)}</span>
              </div>
            ` : ''}
          </div>
        `;
      } else {
        html = `
          <div class="map-route-bar flex items-c just-b g-8">
            <span class="t-xs fw-7 c-2">Chưa có điểm chi trong bộ lọc để vẽ hành trình</span>
            <button type="button" class="btn btn-soft btn-xs" id="map-route-exit">Đóng</button>
          </div>
        `;
      }
    } else if (radiusKm > 0 && userPos) {
      const nb = computeNearbyStats();
      html = `
        <div class="map-radius-strip">
          <div class="t-2xs fw-7" style="min-width:0;">
            <i class="fa-solid fa-circle-dot c-info"></i> Quanh ${radiusKm < 1 ? `${radiusKm * 1000}m` : `${radiusKm}km`}:
            <b>${nb?.count || 0} lần</b> · <span class="c-exp fw-8 num">${FM.util.fmtShort(nb?.total || 0, true)}</span>
          </div>
          <div class="flex items-c g-4" style="flex-shrink:0;">
            <button type="button" class="pill ${radiusFilterOnly ? 'active' : ''}" id="map-radius-only" style="padding:2px 7px;font-size:9.5px;">Lọc</button>
            <button type="button" class="hdr-icon-btn" id="map-radius-off" style="width:22px;height:22px;font-size:9.5px;"><i class="fa-solid fa-xmark"></i></button>
          </div>
        </div>
      `;
    }

    wrap.classList.toggle('full-w', fullWidth);
    wrap.innerHTML = html;
    bindFloatingBannerActions(geoTxs);
    requestAnimationFrame(syncFloatingLayout);
  }

  function bindFloatingBannerActions() {
    document.getElementById('map-pick-cancel')?.addEventListener('click', () => {
      FM.sound.tap();
      exitPickMode();
    });
    document.getElementById('map-pick-confirm')?.addEventListener('click', async () => {
      FM.sound.tap();
      const c = pickCoords || getVisibleCenterLatLng() || mapInst?.getCenter?.();
      if (!c) return;
      const lat = Number(c.lat);
      const lng = Number(c.lng);
      const loc = (pickAddress && !pickAddress.startsWith('Đang') && !pickAddress.startsWith('Kéo'))
        ? pickAddress
        : (await FM.util.reverseGeocode(lat, lng)) || `${lat.toFixed(4)}, ${lng.toFixed(4)}`;

      if (Array.isArray(pickTargetTxs) && pickTargetTxs.length > 0) {
        const list = [...pickTargetTxs];
        exitPickMode();
        FM.micro.toast(`Đang gắn tọa độ cho ${list.length} giao dịch...`);
        for (const tx of list) {
          await FM.store.attachLocationToTransaction(tx.id, { lat, lng, location: loc });
        }
        FM.sound.success();
        FM.micro.toast('Đã cập nhật GPS thật');
        syncDockAndPins();
        return;
      }

      exitPickMode();
      FM.pages.addTransaction.open({ lat, lng, location: loc });
    });

    document.getElementById('map-hit-close')?.addEventListener('click', () => {
      FM.sound.tap();
      searchOnlineHit = null;
      renderSearchMarker();
      renderFloatingBannerHTML(getGeoTxs(true));
    });
    document.getElementById('map-hit-add')?.addEventListener('click', () => {
      if (!searchOnlineHit) return;
      FM.sound.tap();
      FM.pages.addTransaction.open({
        lat: searchOnlineHit.lat,
        lng: searchOnlineHit.lng,
        location: searchOnlineHit.shortName || searchOnlineHit.label
      });
    });
    document.getElementById('map-hit-pick')?.addEventListener('click', () => {
      if (!searchOnlineHit) return;
      FM.sound.tap();
      const target = { ...searchOnlineHit };
      searchOnlineHit = null;
      renderSearchMarker();
      enterPickMode({ lat: target.lat, lng: target.lng, label: target.label });
    });

    document.getElementById('map-place-close')?.addEventListener('click', () => {
      FM.sound.tap();
      selectedPlace = null;
      highlightKey = null;
      highlightCoords = null;
      focusedZoneKey = null;
      syncDockAndPins();
    });
    document.getElementById('map-place-detail')?.addEventListener('click', () => {
      if (!selectedPlace) return;
      FM.sound.tap();
      if (selectedPlace.items.length === 1 && !selectedPlace.photoItems?.length) {
        FM.pages.transactions.openDetail(selectedPlace.items[0].id);
      } else {
        openClusterSheet(selectedPlace);
      }
    });
    document.getElementById('map-place-add')?.addEventListener('click', () => {
      if (!selectedPlace) return;
      FM.sound.tap();
      FM.pages.addTransaction.open({
        lat: selectedPlace.lat,
        lng: selectedPlace.lng,
        location: selectedPlace.subtitle || selectedPlace.title
      });
    });
    document.getElementById('map-place-fixgps')?.addEventListener('click', () => {
      const place = selectedPlace;
      if (!place) return;
      FM.sound.tap();
      const approxList = place.items.filter((t) => !t.hasExactCoords);
      const center = { lat: place.lat, lng: place.lng, label: place.subtitle };
      selectedPlace = null;
      highlightKey = null;
      highlightCoords = null;
      focusedZoneKey = null;
      enterPickMode({ ...center, targetTxs: approxList.length ? approxList : place.items });
    });

    document.getElementById('map-route-prev')?.addEventListener('click', () => {
      FM.sound.tap();
      stopRoutePlayback(false);
      routeDayIdx += 1;
      routeStopIdx = 0;
      syncDockAndPins({ fitRoute: true });
    });
    document.getElementById('map-route-next')?.addEventListener('click', () => {
      FM.sound.tap();
      stopRoutePlayback(false);
      routeDayIdx = Math.max(0, routeDayIdx - 1);
      routeStopIdx = 0;
      syncDockAndPins({ fitRoute: true });
    });
    document.getElementById('map-route-play')?.addEventListener('click', () => {
      FM.sound.tap();
      if (routePlaying) stopRoutePlayback(true);
      else startRoutePlayback();
    });
    document.getElementById('map-route-exit')?.addEventListener('click', () => {
      FM.sound.tap();
      stopRoutePlayback(false);
      pinMode = 'cluster';
      syncDockAndPins();
    });
    document.getElementById('map-route-stop-chip')?.addEventListener('click', () => {
      const days = buildRouteDays(getGeoTxs(false, true));
      const stop = days[routeDayIdx]?.stops?.[routeStopIdx];
      if (stop) FM.pages.transactions.openDetail(stop.id);
    });

    document.getElementById('map-radius-only')?.addEventListener('click', () => {
      FM.sound.tap();
      radiusFilterOnly = !radiusFilterOnly;
      syncDockAndPins();
    });
    document.getElementById('map-radius-off')?.addEventListener('click', () => {
      FM.sound.tap();
      radiusKm = 0;
      radiusFilterOnly = false;
      syncDockAndPins();
    });
  }

  /* ── Layer Popover & Search Dropdown ── */
  function renderLayerPopoverHTML() {
    if (!layerMenuOpen) return '';
    return `
      <div class="map-layer-popover" id="map-layer-popover">
        <div class="t-2xs fw-8 c-3 mb-4 uppercase">Nền bản đồ</div>
        <div class="map-layer-grid" style="grid-template-columns:repeat(3,minmax(0,1fr));">
          ${MAP_TYPE_META.map((m) => `
            <button type="button" class="map-layer-tile ${mapType === m.id ? 'active' : ''}" data-mtype="${m.id}">
              <i class="fa-solid ${m.icon}"></i>
              <span>${m.label}</span>
            </button>
          `).join('')}
        </div>

        <div class="t-2xs fw-8 c-3 mt-10 mb-4 uppercase">Chế độ hiển thị</div>
        <div class="map-layer-grid">
          ${PIN_MODE_META.map((p) => `
            <button type="button" class="map-layer-tile ${pinMode === p.id ? 'active' : ''}" data-pmode="${p.id}">
              <i class="fa-solid ${p.icon}"></i>
              <span>${p.label}</span>
            </button>
          `).join('')}
        </div>

        <div class="t-2xs fw-8 c-3 mt-10 mb-4 uppercase">Tùy chọn nâng cao</div>
        <div class="map-layer-chips">
          <button type="button" class="pill ${pinMode === 'heat' && heatMetric === 'amount' ? 'active' : ''}" data-hmetric="amount" style="font-size:10px;padding:4px 8px;">Heat: Số tiền</button>
          <button type="button" class="pill ${pinMode === 'heat' && heatMetric === 'count' ? 'active' : ''}" data-hmetric="count" style="font-size:10px;padding:4px 8px;">Heat: Lượt ghé</button>
          <button type="button" class="pill ${pinMode === 'photos' && onlyPhotos ? 'active' : ''}" id="map-only-photo-btn" style="font-size:10px;padding:4px 8px;">Chỉ ảnh</button>
        </div>

        <div class="t-2xs fw-8 c-3 mt-8 mb-4 uppercase">Bán kính quanh bạn</div>
        <div class="map-layer-chips">
          ${RADIUS_STEPS.map((r) => `
            <button type="button" class="pill ${radiusKm === r ? 'active' : ''}" data-rad="${r}" style="font-size:10px;padding:4px 8px;">
              ${r === 0 ? 'Tắt' : r < 1 ? `${r * 1000}m` : `${r}km`}
            </button>
          `).join('')}
        </div>
      </div>
    `;
  }

  function renderLayerPopover() {
    const slot = document.getElementById('map-popover-slot');
    if (!slot) return;
    slot.innerHTML = renderLayerPopoverHTML();
    document.getElementById('map-layers-btn')?.classList.toggle('active', layerMenuOpen);
    if (!layerMenuOpen) return;

    slot.querySelectorAll('[data-mtype]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        mapType = btn.dataset.mtype;
        saveMapPrefs();
        applyGoogleTileLayer();
        renderLayerPopover();
      });
    });

    slot.querySelectorAll('[data-pmode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        const nextMode = btn.dataset.pmode;
        if (nextMode !== 'route') stopRoutePlayback(false);
        pinMode = nextMode;
        selectedPlace = null;
        highlightKey = null;
        if (pinMode === 'route') ensureMapVisible(0);
        layerMenuOpen = false;
        renderLayerPopover();
        syncDockAndPins({ fitRoute: pinMode === 'route' });
      });
    });

    slot.querySelectorAll('[data-hmetric]').forEach((btn) => {
      btn.addEventListener('click', () => {
        FM.sound.tap();
        heatMetric = btn.dataset.hmetric;
        pinMode = 'heat';
        selectedPlace = null;
        renderLayerPopover();
        syncDockAndPins();
      });
    });

    document.getElementById('map-only-photo-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      onlyPhotos = !onlyPhotos;
      if (onlyPhotos) pinMode = 'photos';
      renderLayerPopover();
      syncDockAndPins();
    });

    slot.querySelectorAll('[data-rad]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        FM.sound.tap();
        const nextR = Number(btn.dataset.rad) || 0;
        radiusKm = nextR;
        if (nextR === 0) radiusFilterOnly = false;
        else if (!userPos) await locateUser({ silent: false, fly: true });
        else if (userPos) flyToSmart(userPos.lat, userPos.lng, nextR >= 3 ? 13 : nextR >= 1 ? 14 : 15);
        renderLayerPopover();
        syncDockAndPins();
      });
    });
  }

  function renderSearchDropdown() {
    const dd = document.getElementById('map-search-dd');
    if (!dd) return;
    if (!searchFocused) {
      dd.classList.add('hidden');
      dd.innerHTML = '';
      return;
    }

    const q = searchQ.trim();
    const qLow = q.toLowerCase();
    const saved = FM.util.getSavedLocations?.() || [];
    const savedMatches = q
      ? saved.filter((l) => l.name.toLowerCase().includes(qLow)).slice(0, 4)
      : saved.slice(0, 5);

    const txHits = q
      ? getGeoTxs(false, false).filter((t) => (t.location || '').toLowerCase().includes(qLow) || (t.note || '').toLowerCase().includes(qLow)).slice(0, 3)
      : [];

    let html = '';
    if (savedMatches.length) {
      html += `<div class="map-search-sec">${q ? 'Địa điểm quen khớp từ khóa' : 'Địa điểm hay chi'}</div>`;
      html += savedMatches.map((s, idx) => `
        <button type="button" class="map-search-item" data-ssaved="${idx}">
          <span class="map-search-ico"><i class="fa-solid fa-star"></i></span>
          <div style="min-width:0;flex:1;">
            <div class="t-xs fw-7 ellipsis">${esc(extractSpotName(s.name))}</div>
            <div class="t-2xs c-3 ellipsis">${esc(s.name)} · ${s.count} lần</div>
          </div>
          <i class="fa-solid fa-arrow-up-right-from-square t-2xs c-3"></i>
        </button>
      `).join('');
    }

    if (txHits.length) {
      html += `<div class="map-search-sec">Giao dịch gần đây</div>`;
      html += txHits.map((t) => {
        const cat = FM.util.getCategory(t.categoryId);
        return `
          <button type="button" class="map-search-item" data-stx="${t.id}">
            <span class="map-search-ico">${FM.util.renderIcon(cat.emoji, cat.iconColor)}</span>
            <div style="min-width:0;flex:1;">
              <div class="t-xs fw-7 ellipsis">${esc(t.note || extractSpotName(t.location))}</div>
              <div class="t-2xs c-3 ellipsis">${esc(t.location || '')}</div>
            </div>
            <span class="t-xs fw-8 num c-exp">-${FM.util.fmtShort(t.amount, true)}</span>
          </button>
        `;
      }).join('');
    }

    if (q.length >= 2) {
      html += `<div class="map-search-sec">Tìm trên bản đồ</div>`;
      html += `
        <button type="button" class="map-search-item" id="map-search-online-btn">
          <span class="map-search-ico" style="background:var(--info-bg);color:var(--info);">
            <i class="fa-solid ${searchOnlineLoading ? 'fa-spinner fa-spin' : 'fa-magnifying-glass-location'}"></i>
          </span>
          <div style="min-width:0;flex:1;">
            <div class="t-xs fw-7 ellipsis">${searchOnlineLoading ? `Đang tìm “${esc(q)}”...` : `Tìm địa điểm “${esc(q)}”`}</div>
            <div class="t-2xs c-3 ellipsis">${searchOnlineStatus || 'Bay đến đường, quán, quận trên Google Map'}</div>
          </div>
        </button>
      `;
    }

    if (!html) {
      dd.classList.add('hidden');
      dd.innerHTML = '';
      return;
    }

    dd.innerHTML = html;
    dd.classList.remove('hidden');

    dd.querySelectorAll('[data-ssaved]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const item = savedMatches[Number(btn.dataset.ssaved)];
        if (!item) return;
        FM.sound.tap();
        searchFocused = false;
        searchQ = extractSpotName(item.name);
        const inp = document.getElementById('map-search-inp');
        if (inp) inp.value = searchQ;
        document.getElementById('map-search-clear')?.classList.toggle('hidden', !searchQ);
        renderSearchDropdown();
        flyToSmart(item.lat, item.lng, 16);
        syncDockAndPins();
      });
    });

    dd.querySelectorAll('[data-stx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tx = txHits.find((x) => String(x.id) === btn.dataset.stx);
        if (!tx) return;
        FM.sound.tap();
        searchFocused = false;
        renderSearchDropdown();
        ensureMapVisible(0);
        selectedPlace = buildPlaceFromCluster({ lat: tx.lat, lng: tx.lng, items: [tx] });
        highlightKey = selectedPlace.key;
        flyToSmart(tx.lat, tx.lng, 16);
        syncDockAndPins();
      });
    });

    document.getElementById('map-search-online-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      runOnlineGeocode(q);
    });
  }

  async function runOnlineGeocode(query) {
    const q = String(query || '').trim();
    if (q.length < 2) return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      searchOnlineStatus = 'Đang ngoại tuyến — không tìm online được';
      renderSearchDropdown();
      return;
    }
    const seq = ++geocodeSeq;
    searchOnlineLoading = true;
    searchOnlineStatus = 'Đang tìm tọa độ...';
    renderSearchDropdown();

    try {
      const hit = await FM.util.geocodeAddressOnline?.(q);
      if (seq !== geocodeSeq) return;
      searchOnlineLoading = false;
      if (hit && isRealCoord(hit.lat, hit.lng)) {
        searchOnlineHit = {
          shortName: extractSpotName(hit.location || q),
          label: hit.location || q,
          lat: Number(hit.lat),
          lng: Number(hit.lng)
        };
        searchOnlineStatus = searchOnlineHit.shortName;
        searchFocused = false;
        selectedPlace = null;
        ensureMapVisible(0);
        renderSearchDropdown();
        renderSearchMarker();
        flyToSmart(searchOnlineHit.lat, searchOnlineHit.lng, 16);
        renderFloatingBannerHTML(getGeoTxs(true));
      } else {
        searchOnlineStatus = 'Không tìm thấy vị trí phù hợp tại Việt Nam';
        renderSearchDropdown();
      }
    } catch (_) {
      if (seq !== geocodeSeq) return;
      searchOnlineLoading = false;
      searchOnlineStatus = 'Lỗi mạng khi tìm địa chỉ';
      renderSearchDropdown();
    }
  }

  /* ── Crosshair Pick Mode & Long Press ── */
  function enterPickMode(opts = {}) {
    pickMode = true;
    pickTargetTxs = Array.isArray(opts.targetTxs) ? opts.targetTxs : null;
    layerMenuOpen = false;
    selectedPlace = null;
    searchFocused = false;
    renderLayerPopover();
    renderSearchDropdown();
    ensureMapVisible(0);
    if (isRealCoord(opts.lat, opts.lng)) {
      flyToSmart(Number(opts.lat), Number(opts.lng), 16);
      pickCoords = { lat: Number(opts.lat), lng: Number(opts.lng) };
      pickAddress = opts.label || `${Number(opts.lat).toFixed(4)}, ${Number(opts.lng).toFixed(4)}`;
    } else {
      pickCoords = getVisibleCenterLatLng() || mapInst?.getCenter?.() || { lat: 10.7769, lng: 106.7009 };
      pickAddress = 'Đang định vị tâm bản đồ...';
    }
    document.getElementById('map-pick-btn')?.classList.add('active');
    document.getElementById('map-crosshair')?.classList.remove('hidden');
    renderFloatingBannerHTML(getGeoTxs(true));
    schedulePickReverseGeocode();
  }

  function exitPickMode() {
    pickMode = false;
    pickTargetTxs = null;
    if (pickGeoTimer) { clearTimeout(pickGeoTimer); pickGeoTimer = null; }
    document.getElementById('map-pick-btn')?.classList.remove('active');
    document.getElementById('map-crosshair')?.classList.add('hidden');
    syncDockAndPins();
  }

  function schedulePickReverseGeocode() {
    if (!pickMode) return;
    if (pickGeoTimer) clearTimeout(pickGeoTimer);
    pickGeoTimer = setTimeout(async () => {
      if (!pickMode) return;
      const c = getVisibleCenterLatLng() || mapInst?.getCenter?.();
      if (!c) return;
      pickCoords = { lat: Number(c.lat), lng: Number(c.lng) };
      const seq = ++pickGeocodeSeq;
      const addr = await FM.util.reverseGeocode(pickCoords.lat, pickCoords.lng).catch(() => '');
      if (!pickMode || seq !== pickGeocodeSeq) return;
      pickAddress = addr || `${pickCoords.lat.toFixed(5)}, ${pickCoords.lng.toFixed(5)}`;
      renderFloatingBannerHTML(getGeoTxs(true));
    }, 360);
  }

  /* ── Dock Body & Tabs ── */
  function renderDockBodyHTML(geoTxs, stats) {
    if (!geoTxs.length) {
      return `
        <div class="empty-box">
          <div class="empty-ico"><i class="fa-solid fa-map-pin"></i></div>
          <div class="t-xs fw-7">Không có giao dịch tại vùng lọc này</div>
          ${hasActiveFilters() ? `
            <button type="button" class="btn btn-soft btn-xs mt-8" id="map-reset-filters">
              <i class="fa-solid fa-rotate-left"></i> Đặt lại bộ lọc
            </button>
          ` : ''}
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
          <div class="t-xs fw-8 ellipsis mt-2" style="color:var(--exp)">${stats.topZone ? esc(stats.topZone.name) : '—'}</div>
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
          <div class="t-2xs c-3">${esc(stats.topCats[0]?.cat.name || 'Chi tiêu')}</div>
        </div>
      </div>

      ${stats.zones.map((z, idx) => {
        const wPct = Math.max(8, Math.round((z.total / maxZoneAmt) * 100));
        const catMix = z.catEntries.slice(0, 3).map((e) => `${e.cat.name} ${Math.round((e.amt / z.total) * 100)}%`).join(' · ');
        const isSel = focusedZoneKey === z.key || (selectedPlace && selectedPlace.zoneIdx === idx);
        return `
          <div class="map-loc-card ${isSel ? 'active' : ''}" data-zidx="${idx}">
            <div class="flex items-c just-b g-6">
              <div class="flex items-c g-6" style="min-width:0;flex:1;">
                <span class="map-loc-rank ${idx < 2 ? 'top' : ''}">${idx + 1}</span>
                <div style="min-width:0;flex:1;">
                  <div class="t-xs fw-7 ellipsis">${esc(z.name)}</div>
                  <div class="t-2xs c-3 flex items-c g-4" style="flex-wrap:wrap;">
                    <span>${z.count} lần · ${z.share}%</span>
                    ${z.distKm !== null ? `<span>· <i class="fa-solid fa-location-arrow c-info"></i> ${fmtDist(z.distKm)}</span>` : ''}
                    ${z.workCount ? `<span class="c-brand fw-7">· ${z.workCount} làm</span>` : ''}
                    ${z.approxCount ? `<span class="c-warn fw-7">· ~${z.approxCount} ước lượng</span>` : ''}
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
            <div class="t-2xs c-3 ellipsis">${esc(catMix)}</div>
          </div>
        `;
      }).join('')}

      ${stats.topCats.length ? `
        <div class="card mt-6" style="padding:9px 10px;">
          <div class="t-2xs fw-7 c-3 mb-6">CƠ CẤU DANH MỤC TẠI VÙNG NÀY</div>
          <div class="flex col g-5">
            ${stats.topCats.map((c) => `
              <div class="flex items-c just-b g-6">
                <span class="t-xs fw-6 flex items-c g-5" style="min-width:92px;">${FM.util.renderIcon(c.cat.emoji, c.cat.iconColor)} ${esc(c.cat.name)}</span>
                <div class="map-loc-bar f1"><div class="map-loc-bar-fill" style="width:${c.pct}%;background:${c.cat.iconColor}"></div></div>
                <span class="t-2xs fw-7 num" style="min-width:62px;text-align:right;">${FM.util.fmtShort(c.amt, true)} (${c.pct}%)</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}
    `;
  }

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

        <!-- Center Interactive Crosshair for Touch Pin-Drop -->
        <div class="map-crosshair hidden" id="map-crosshair">
          <div class="map-crosshair-pin"><i class="fa-solid fa-plus"></i></div>
          <div class="map-crosshair-shadow"></div>
        </div>

        <!-- Floating Top Search, Autocomplete Dropdown & Filter Strip -->
        <div class="map-top-overlay">
          <div class="map-glass-bar">
            <button class="hdr-icon-btn" id="map-back-btn" style="width:28px;height:28px;" title="Về Tổng quan">
              <i class="fa-solid fa-arrow-left"></i>
            </button>
            <i class="fa-solid fa-magnifying-glass t-xs c-3"></i>
            <input type="search" id="map-search-inp" class="f1" placeholder="Tìm đường, quán, khu vực..." value="${esc(searchQ)}" autocomplete="off" style="border:none;outline:none;background:transparent;font-size:11.5px;">
            <button type="button" class="map-search-clear ${searchQ ? '' : 'hidden'}" id="map-search-clear" title="Xóa tìm kiếm">
              <i class="fa-solid fa-xmark"></i>
            </button>
            <button class="hdr-icon-btn" id="map-add-btn" style="width:28px;height:28px;background:var(--brand-tint);color:var(--brand);" title="Ghi chi tiêu tại tâm bản đồ">
              <i class="fa-solid fa-plus"></i>
            </button>
            <button class="hdr-icon-btn" id="map-menu-btn" style="width:28px;height:28px;" title="Menu">
              <i class="fa-solid fa-bars"></i>
            </button>
          </div>
          <div class="map-search-dd hidden" id="map-search-dd"></div>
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
                ${FM.util.renderIcon(c.emoji, Number(catFilter) === c.id ? '#fff' : c.iconColor)} ${esc(c.name)}
              </button>
            `).join('')}
          </div>
        </div>

        <!-- Compact Top-Right Layer / Pick / Route Stack + Popover -->
        <div class="map-float-tools">
          <button class="map-tool-btn ${layerMenuOpen ? 'active' : ''}" id="map-layers-btn" title="Lớp & Kiểu bản đồ">
            <i class="fa-solid fa-layer-group"></i>
          </button>
          <button class="map-tool-btn ${pickMode ? 'active' : ''}" id="map-pick-btn" title="Thả ghim chọn vị trí">
            <i class="fa-solid fa-map-pin"></i>
          </button>
          <button class="map-tool-btn ${pinMode === 'route' ? 'active' : ''}" id="map-route-btn" title="Hành trình chi tiêu">
            <i class="fa-solid fa-route"></i>
          </button>
        </div>
        <div id="map-popover-slot"></div>

        <!-- Contextual Place Card / Route Playback / Crosshair Pill -->
        <div class="map-floating-card-wrap" id="map-floating-card"></div>

        <!-- Dock-Tracking Bottom-Right Nav Stack (GPS + Fit) -->
        <div class="map-dock-actions">
          <button class="map-tool-btn ${userPos ? 'active' : ''}" id="map-gps-btn" title="Vị trí của tôi">
            <i class="fa-solid fa-location-crosshairs"></i>
          </button>
          <button class="map-tool-btn" id="map-fit-btn" title="Xem toàn bộ điểm chi">
            <i class="fa-solid fa-expand"></i>
          </button>
        </div>

        <!-- Draggable 3-Detent Bottom Analytics & Transactions Sheet -->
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

  /* ── Tiles, Dark Sync & Smart Offline Grid ── */
  function dismissTileSkeleton() {
    document.getElementById('map-tile-skeleton')?.classList.add('is-done');
  }

  function hideOfflineFallback() {
    const box = document.getElementById('map-offline-fallback');
    if (box && !box.classList.contains('hidden')) {
      box.classList.add('hidden');
      box.innerHTML = '';
    }
  }

  function syncTileThemeClass() {
    const el = document.getElementById('leaflet-map');
    if (!el) return;
    el.classList.toggle('map-is-auto', mapType === 'auto');
    el.classList.toggle('map-is-dark', mapType === 'dark');
  }

  function applyGoogleTileLayer() {
    if (!mapInst || !window.L) return;
    if (tileLayer) mapInst.removeLayer(tileLayer);
    syncTileThemeClass();
    tileErrCount = 0;
    tileLoadCount = 0;

    const lyrs = mapType === 'satellite' ? 'y' : mapType === 'terrain' ? 'p' : 'm';
    tileLayer = window.L.tileLayer(`https://mt{s}.google.com/vt/lyrs=${lyrs}&hl=vi&x={x}&y={y}&z={z}`, {
      subdomains: ['0', '1', '2', '3'],
      maxZoom: 20,
      attribution: '© Google Maps'
    });
    tileLayer.on('tileload', () => {
      tileLoadCount += 1;
      tileErrCount = 0;
      dismissTileSkeleton();
      hideOfflineFallback();
    });
    tileLayer.on('load', () => {
      dismissTileSkeleton();
      if (tileLoadCount > 0) hideOfflineFallback();
    });
    tileLayer.on('tileerror', () => {
      tileErrCount += 1;
      const offlineNow = typeof navigator !== 'undefined' && navigator.onLine === false;
      if (offlineNow || (tileLoadCount === 0 && tileErrCount >= 4)) {
        dismissTileSkeleton();
        renderOfflineFallback(getGeoTxs(false, true));
      }
    });
    tileLayer.addTo(mapInst);
  }

  function renderOfflineFallback(geoTxs) {
    const box = document.getElementById('map-offline-fallback');
    if (!box) return;
    box.classList.remove('hidden');
    const clusters = clusterByGrid(geoTxs, 0.015);
    const maxTot = clusters.reduce((m, c) => Math.max(m, c.total), 1);

    let minLat = Infinity, maxLat = -Infinity, minLng = Infinity, maxLng = -Infinity;
    clusters.forEach((c) => {
      if (c.lat < minLat) minLat = c.lat;
      if (c.lat > maxLat) maxLat = c.lat;
      if (c.lng < minLng) minLng = c.lng;
      if (c.lng > maxLng) maxLng = c.lng;
    });
    const latSpan = Math.max(0.012, maxLat - minLat);
    const lngSpan = Math.max(0.012, maxLng - minLng);

    const banner = `
      <div class="map-offline-banner">
        <i class="fa-solid fa-wifi c-warn"></i>
        <span>Ngoại tuyến — Vị trí tương đối</span>
        <button type="button" class="btn btn-brand btn-xs" id="map-retry-tiles" style="padding:2px 8px;">Thử lại</button>
      </div>
    `;

    const pinsHtml = clusters.map((cl, idx) => {
      const normX = clusters.length === 1 ? 0.5 : (cl.lng - minLng) / lngSpan;
      const normY = clusters.length === 1 ? 0.5 : (cl.lat - minLat) / latSpan;
      const x = 16 + normX * 68;
      const y = 70 - normY * 42;
      const cat = FM.util.getCategory(cl.items[0].categoryId);
      if (pinMode === 'heat') {
        const size = Math.round(44 + (cl.total / maxTot) * 48);
        return `
          <button type="button" class="map-heat-blob" style="position:absolute;left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;width:${size}px;height:${size}px;background:radial-gradient(circle,rgba(225,29,72,0.5) 0%,rgba(225,29,72,0) 75%);" data-offidx="${idx}">
            <span class="map-heat-lbl num">${FM.util.fmtShort(cl.total, true)}</span>
          </button>
        `;
      }
      return `
        <button type="button" class="map-cluster-pin ${cl.items.length > 1 ? 'multi' : ''}" style="position:absolute;left:${x.toFixed(1)}%;top:${y.toFixed(1)}%;" data-offidx="${idx}">
          ${cl.items.length > 1 ? `<span>${cl.items.length}</span>` : FM.util.renderIcon(cat.emoji)}
          <span class="num">${FM.util.fmtShort(cl.total, true)}</span>
        </button>
      `;
    }).join('');

    box.innerHTML = banner + pinsHtml;
    document.getElementById('map-retry-tiles')?.addEventListener('click', () => {
      FM.sound.tap();
      hideOfflineFallback();
      applyGoogleTileLayer();
    });
    box.querySelectorAll('[data-offidx]').forEach((btn) => {
      btn.addEventListener('click', () => openClusterSheet(clusters[Number(btn.dataset.offidx)]));
    });
  }

  /* ── Radius Ring & Search Drop Marker ── */
  function renderRadiusOverlay() {
    if (!radiusLayer || !window.L) return;
    radiusLayer.clearLayers();
    if (!userPos || radiusKm <= 0) return;
    window.L.circle([userPos.lat, userPos.lng], {
      radius: radiusKm * 1000,
      color: '#2563EB',
      weight: 1.5,
      dashArray: '5 5',
      fillColor: '#3B82F6',
      fillOpacity: 0.1
    }).addTo(radiusLayer);
  }

  function renderSearchMarker() {
    if (!searchLayer || !window.L) return;
    searchLayer.clearLayers();
    if (!searchOnlineHit || !isRealCoord(searchOnlineHit.lat, searchOnlineHit.lng)) return;
    const html = '<div class="map-search-pin"><i class="fa-solid fa-magnifying-glass"></i></div>';
    const m = window.L.marker([searchOnlineHit.lat, searchOnlineHit.lng], {
      icon: window.L.divIcon({ className: '', html, iconSize: [0, 0] }),
      zIndexOffset: 650
    });
    m.on('click', () => {
      FM.sound.tap();
      flyToSmart(searchOnlineHit.lat, searchOnlineHit.lng, 16);
      renderFloatingBannerHTML(getGeoTxs(true));
    });
    searchLayer.addLayer(m);
  }

  /* ── Route Playback Controller ── */
  function stopRoutePlayback(shouldRender = true) {
    if (routePlayTimer) {
      clearInterval(routePlayTimer);
      routePlayTimer = null;
    }
    const wasPlaying = routePlaying;
    routePlaying = false;
    if (shouldRender && wasPlaying) {
      renderMapPins(getGeoTxs(boundsOnly));
      renderFloatingBannerHTML(getGeoTxs(true));
    }
  }

  function startRoutePlayback() {
    const days = buildRouteDays(getGeoTxs(false, true));
    const day = days[routeDayIdx];
    if (!day || !day.stops.length) return;
    stopRoutePlayback(false);
    routePlaying = true;
    ensureMapVisible(0);

    const focusCurrentStop = () => {
      if (!document.getElementById('leaflet-map')) {
        stopRoutePlayback(false);
        return;
      }
      const curDay = buildRouteDays(getGeoTxs(false, true))[routeDayIdx];
      if (!curDay || !curDay.stops.length) {
        stopRoutePlayback(true);
        return;
      }
      const stop = curDay.stops[routeStopIdx];
      if (stop) {
        flyToSmart(stop.lat, stop.lng, 16);
        renderMapPins(getGeoTxs(boundsOnly));
        renderFloatingBannerHTML(getGeoTxs(true));
      }
    };

    focusCurrentStop();
    routePlayTimer = setInterval(() => {
      if (!document.getElementById('leaflet-map')) {
        stopRoutePlayback(false);
        return;
      }
      const curDay = buildRouteDays(getGeoTxs(false, true))[routeDayIdx];
      if (!curDay || !curDay.stops.length) {
        stopRoutePlayback(true);
        return;
      }
      if (routeStopIdx >= curDay.stops.length - 1) {
        stopRoutePlayback(true);
        FM.micro.toast('Đã phát hết hành trình');
        return;
      }
      routeStopIdx += 1;
      focusCurrentStop();
    }, 1700);
  }

  /* ── Render Map Markers & Visualizations ── */
  function selectClusterPlace(cluster, zoomIfMulti = true) {
    const zoom = mapInst?.getZoom ? mapInst.getZoom() : 13;
    if (zoomIfMulti && cluster.items.length > 1 && zoom < 14) {
      flyToSmart(cluster.lat, cluster.lng, Math.min(16, zoom + 2));
      return;
    }
    ensureMapVisible(0);
    focusedZoneKey = null;
    highlightCoords = { lat: cluster.lat, lng: cluster.lng };
    selectedPlace = buildPlaceFromCluster(cluster);
    highlightKey = selectedPlace.key;
    flyToSmart(cluster.lat, cluster.lng, Math.max(zoom, 15));
    syncDockAndPins();
  }

  function renderMapPins(geoTxs, opts = {}) {
    if (!mapInst || !markersLayer || !window.L) return;
    markersLayer.clearLayers();
    routeLayer?.clearLayers();
    const zoom = mapInst.getZoom ? mapInst.getZoom() : 13;

    if (pinMode === 'route') {
      const routeSource = getGeoTxs(false, true);
      const days = buildRouteDays(routeSource);
      if (!days.length) return;
      if (opts.autoPickMulti && routeDayIdx === 0) {
        const multiIdx = days.findIndex((d) => d.stops.length >= 2);
        if (multiIdx >= 0) routeDayIdx = multiIdx;
      }
      if (routeDayIdx >= days.length) routeDayIdx = 0;
      const day = days[routeDayIdx];
      if (routeStopIdx >= day.stops.length) routeStopIdx = 0;

      const coords = day.stops.map((s) => [s.lat, s.lng]);
      if (coords.length >= 2 && routeLayer) {
        window.L.polyline(coords, { color: '#2563EB', weight: 8, opacity: 0.16 }).addTo(routeLayer);
        window.L.polyline(coords, { color: '#2563EB', weight: 3.5, opacity: 0.9, dashArray: '7 7' }).addTo(routeLayer);
      }
      day.stops.forEach((s, idx) => {
        const isActive = idx === routeStopIdx;
        const stagger = Math.min(idx * 25, 220);
        const html = `
          <div class="map-route-stop map-pin-anim ${isActive ? 'is-active is-selected' : ''}" style="--stagger:${stagger}ms">
            <span class="map-route-num">${idx + 1}</span>
            <span class="num">${FM.util.fmtShort(s.amount, true)}</span>
          </div>
        `;
        const m = window.L.marker([s.lat, s.lng], {
          icon: window.L.divIcon({ className: '', html, iconSize: [0, 0] }),
          zIndexOffset: isActive ? 500 : 100 + idx
        });
        m.on('click', () => {
          FM.sound.tap();
          stopRoutePlayback(false);
          routeStopIdx = idx;
          flyToSmart(s.lat, s.lng, 16);
          renderMapPins(geoTxs);
          renderFloatingBannerHTML(getGeoTxs(true));
        });
        markersLayer.addLayer(m);
      });

      if (opts.fitRoute && coords.length) {
        if (coords.length === 1) flyToSmart(coords[0][0], coords[0][1], 15);
        else fitBoundsSmart(coords, 16);
      }
      return;
    }

    if (pinMode === 'heat') {
      const clusters = clusterByGrid(geoTxs, zoom >= 15 ? 0.004 : 0.012);
      const metricVal = (cl) => (heatMetric === 'count' ? cl.items.length : cl.total);
      const maxVal = clusters.reduce((m, c) => Math.max(m, metricVal(c)), 1);
      clusters.forEach((cl, idx) => {
        const ratio = metricVal(cl) / maxVal;
        const size = Math.round(44 + ratio * 52);
        const col = ratio > 0.65
          ? 'rgba(225, 29, 72, 0.56) 0%, rgba(225, 29, 72, 0.20) 55%, rgba(225, 29, 72, 0) 100%'
          : ratio > 0.3
            ? 'rgba(245, 158, 11, 0.54) 0%, rgba(245, 158, 11, 0.18) 55%, rgba(245, 158, 11, 0) 100%'
            : 'rgba(13, 148, 136, 0.48) 0%, rgba(13, 148, 136, 0.16) 55%, rgba(13, 148, 136, 0) 100%';
        const lbl = heatMetric === 'count' ? `${cl.items.length} lần` : FM.util.fmtShort(cl.total, true);
        const stagger = Math.min(idx * 16, 180);
        const html = `
          <div class="map-heat-blob map-pin-anim ${ratio > 0.65 ? 'is-hot' : ''}" style="--stagger:${stagger}ms;width:${size}px;height:${size}px;background:radial-gradient(circle,${col});">
            <span class="map-heat-lbl num">${lbl}</span>
          </div>
        `;
        const marker = window.L.marker([cl.lat, cl.lng], { icon: window.L.divIcon({ className: '', html, iconSize: [0, 0] }) });
        marker.on('click', () => {
          FM.sound.tap();
          selectClusterPlace(cl, false);
        });
        markersLayer.addLayer(marker);
      });
      return;
    }

    if (pinMode === 'photos') {
      const withPhoto = [];
      const noPhoto = [];
      geoTxs.forEach((t) => {
        if (t.imageId && FM.state.imagesMap[t.imageId]) withPhoto.push(t);
        else noPhoto.push(t);
      });

      const photoPrecision = zoom >= 16 ? 0.0008 : zoom >= 14 ? 0.0025 : 0.008;
      const photoStacks = clusterByGrid(withPhoto, photoPrecision);

      if (!onlyPhotos) {
        const mutedClusters = clusterByGrid(noPhoto, zoom >= 15 ? 0.0025 : 0.01);
        mutedClusters.forEach((cl) => {
          const cat = FM.util.getCategory(cl.items[0].categoryId);
          const html = `<div class="map-cluster-pin is-muted">${FM.util.renderIcon(cat.emoji)} <span class="num">${FM.util.fmtShort(cl.total, true)}</span></div>`;
          const m = window.L.marker([cl.lat, cl.lng], { icon: window.L.divIcon({ className: '', html, iconSize: [0, 0] }) });
          m.on('click', () => { FM.sound.tap(); selectClusterPlace(cl, false); });
          markersLayer.addLayer(m);
        });
      }

      photoStacks.forEach((st, idx) => {
        const cover = [...st.items].sort((a, b) => Number(b.amount) - Number(a.amount))[0];
        const imgSrc = FM.state.imagesMap[cover.imageId];
        const extra = st.items.length - 1;
        const isSel = highlightKey && highlightKey === st.key;
        const stagger = Math.min(idx * 22, 220);
        const html = `
          <div class="map-photo-pin map-pin-anim ${extra > 0 ? 'is-stack' : ''} ${isSel ? 'is-selected' : ''}" style="--stagger:${stagger}ms">
            <img src="${imgSrc}" alt="${esc(cover.note || 'Ảnh')}">
            ${extra > 0 ? `<span class="map-photo-pin-cnt">+${extra}</span>` : ''}
            <span class="map-photo-amt num">${FM.util.fmtShort(st.total, true)}</span>
          </div>
        `;
        const m = window.L.marker([st.lat, st.lng], {
          icon: window.L.divIcon({ className: '', html, iconSize: [0, 0] }),
          zIndexOffset: isSel ? 500 : 200
        });
        m.on('click', () => {
          FM.sound.tap();
          if (st.items.length === 1) FM.micro.openPhotoShowcase({ src: imgSrc, tx: cover });
          else openClusterSheet(st);
        });
        markersLayer.addLayer(m);
      });
      return;
    }

    const precision = zoom >= 15 ? 0.0025 : zoom >= 13 ? 0.008 : 0.022;
    const clusters = clusterByGrid(geoTxs, precision);
    const avgTot = clusters.length ? clusters.reduce((s, c) => s + c.total, 0) / clusters.length : 0;

    clusters.forEach((cl, idx) => {
      const isMulti = cl.items.length > 1;
      const firstCat = FM.util.getCategory(cl.items[0].categoryId);
      const isBig = cl.total >= avgTot * 1.65 && cl.total > 0;
      const isApprox = cl.approxCount === cl.items.length;
      const isSel = (highlightKey && highlightKey === cl.key) ||
        (highlightCoords && Math.abs(highlightCoords.lat - cl.lat) < 0.0025 && Math.abs(highlightCoords.lng - cl.lng) < 0.0025) ||
        (selectedPlace && Math.abs(selectedPlace.lat - cl.lat) < 0.0005 && Math.abs(selectedPlace.lng - cl.lng) < 0.0005);
      const stagger = Math.min(idx * 15, 200);
      const styleExtras = !isMulti && firstCat.iconColor
        ? `style="--stagger:${stagger}ms;border-color:${firstCat.iconColor};"`
        : `style="--stagger:${stagger}ms;"`;
      const html = `
        <div class="map-cluster-pin map-pin-anim ${isMulti ? 'multi' : ''} ${isBig ? 'is-big' : ''} ${isApprox ? 'is-approx' : ''} ${isSel ? 'is-selected' : ''}" ${styleExtras}>
          ${isMulti ? `<i class="fa-solid fa-layer-group"></i> ${cl.items.length}` : FM.util.renderIcon(firstCat.emoji, firstCat.iconColor || '#fff')}
          ${cl.workCount > 0 ? '<span class="map-pin-work-dot" title="Đi làm"></span>' : ''}
          <span class="num">${FM.util.fmtShort(cl.total, true)}</span>
        </div>
      `;
      const icon = window.L.divIcon({ className: '', html, iconSize: [0, 0] });
      const marker = window.L.marker([cl.lat, cl.lng], { icon, zIndexOffset: isSel ? 500 : (isBig ? 150 : 50) });
      marker.on('click', () => {
        FM.sound.tap();
        selectClusterPlace(cl, true);
      });
      markersLayer.addLayer(marker);
    });
  }

  function openClusterSheet(cluster) {
    const items = cluster.items || [];
    const sample = items[0];
    const gmapUrl = `https://www.google.com/maps?q=${cluster.lat},${cluster.lng}`;
    const photoTxs = items.filter((t) => t.imageId && FM.state.imagesMap[t.imageId]);
    const approxItems = items.filter((t) => !t.hasExactCoords);

    const photoStripHtml = photoTxs.length ? `
      <div class="card mb-8">
        <div class="t-2xs fw-7 c-3 mb-6 uppercase">Ảnh tại khu vực (${photoTxs.length})</div>
        <div class="map-photo-gallery">
          ${photoTxs.slice(0, 6).map((t) => `
            <button type="button" class="map-photo-thumb" data-csphoto="${t.id}">
              <img src="${FM.state.imagesMap[t.imageId]}" alt="Ảnh chi tiêu">
              <span class="num">${FM.util.fmtShort(t.amount, true)}</span>
            </button>
          `).join('')}
        </div>
      </div>
    ` : '';

    const html = `
      <div class="card mb-8 flex items-c just-b g-6">
        <div>
          <div class="t-2xs c-3">${items.length} giao dịch${approxItems.length ? ` · ${approxItems.length} ước lượng` : ''}</div>
          <div class="t-lg fw-8 num c-exp">${FM.util.fmt(cluster.total)}</div>
        </div>
        <div class="flex items-c g-5">
          <button type="button" class="btn btn-brand btn-xs" id="map-sheet-add"><i class="fa-solid fa-plus"></i> Ghi thêm</button>
          <a href="${gmapUrl}" target="_blank" rel="noopener" class="btn btn-soft btn-xs">
            <i class="fa-solid fa-diamond-turn-right"></i> Google Maps
          </a>
        </div>
      </div>
      ${photoStripHtml}
      <div id="map-cluster-rows">${items.map((t) => FM.pages.transactions.renderRow(t)).join('')}</div>
    `;
    FM.sheet.open({
      title: cluster.title || cluster.name || sample?.location || 'Chi tiết khu vực',
      mode: 'medium',
      html,
      onMount: (body) => {
        body.querySelector('#map-sheet-add')?.addEventListener('click', () => {
          FM.sheet.close();
          FM.pages.addTransaction.open({
            lat: cluster.lat,
            lng: cluster.lng,
            location: cluster.subtitle || sample?.location || cluster.name || ''
          });
        });
        body.querySelectorAll('[data-csphoto]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const tx = photoTxs.find((x) => String(x.id) === btn.dataset.csphoto);
            if (!tx) return;
            FM.sound.tap();
            FM.micro.openPhotoShowcase({ src: FM.state.imagesMap[tx.imageId], tx });
          });
        });
        FM.swipeRow.bindAll(body.querySelector('#map-cluster-rows'), {
          onTap: (id) => { FM.sheet.close(); FM.pages.transactions.openDetail(id); },
          onEdit: (id) => { FM.sheet.close(); FM.pages.addTransaction.open({ editId: id }); },
          onEditCategory: (id) => { FM.sheet.close(); FM.pages.transactions.openCategoryForTx(id); },
          onDelete: async (id) => { await FM.store.deleteTransaction(id); FM.sheet.close(); FM.router.refresh(); }
        });
      }
    });
  }

  /* ── Sync Everything Cleanly ── */
  function syncDockAndPins(opts = {}) {
    saveMapPrefs();
    const allFiltered = getGeoTxs(false, true);
    const visibleTxs = getGeoTxs(true, true);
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
      const prevScroll = listEl.scrollTop || 0;
      const applyLive = (el) => {
        el.innerHTML = renderDockBodyHTML(visibleTxs, stats);
        bindDockListInteractions(stats);
        if (!opts.skeleton && prevScroll > 0) el.scrollTop = prevScroll;
      };
      if (opts.skeleton && FM.skeleton?.swap) {
        const skelHtml = FM.skeleton.rows(dockTab === 'list' ? 3 : 2, dockTab === 'list' ? 'tx' : 'mapLoc');
        FM.skeleton.swap(listEl, skelHtml, applyLive, { delay: 155 });
      } else {
        applyLive(listEl);
      }
    }

    renderRadiusOverlay();
    renderSearchMarker();

    if (mapInst && markersLayer) {
      renderMapPins(boundsOnly ? visibleTxs : allFiltered, opts);
    } else {
      renderOfflineFallback(boundsOnly ? visibleTxs : allFiltered);
    }

    renderFloatingBannerHTML(visibleTxs);
    document.getElementById('map-layers-btn')?.classList.toggle('active', layerMenuOpen);
    document.getElementById('map-pick-btn')?.classList.toggle('active', pickMode);
    document.getElementById('map-route-btn')?.classList.toggle('active', pinMode === 'route');
    document.getElementById('map-gps-btn')?.classList.toggle('active', !!userPos);
    document.getElementById('map-range-btn')?.classList.toggle('active', timeRange !== 'all');
    const rLbl = document.getElementById('map-range-lbl');
    if (rLbl) rLbl.textContent = RANGE_LABELS[timeRange];
    document.getElementById('map-work-btn')?.classList.toggle('active', workOnly);
    document.getElementById('map-bounds-btn')?.classList.toggle('active', boundsOnly);
    document.querySelectorAll('[data-mcat]').forEach((b) => b.classList.toggle('active', b.dataset.mcat === String(catFilter)));
    requestAnimationFrame(syncFloatingLayout);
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

    document.getElementById('map-reset-filters')?.addEventListener('click', () => {
      FM.sound.tap();
      catFilter = 'all';
      timeRange = 'all';
      workOnly = false;
      boundsOnly = false;
      onlyPhotos = false;
      radiusFilterOnly = false;
      searchQ = '';
      searchOnlineHit = null;
      const inp = document.getElementById('map-search-inp');
      if (inp) inp.value = '';
      document.getElementById('map-search-clear')?.classList.add('hidden');
      syncDockAndPins({ skeleton: true });
    });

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
        const idx = Number(card.dataset.zidx);
        const zone = stats.zones[idx];
        if (!zone) return;
        FM.sound.tap();
        if (mapInst) {
          ensureMapVisible(1);
          focusedZoneKey = zone.key;
          highlightKey = zone.key;
          highlightCoords = { lat: zone.lat, lng: zone.lng };
          selectedPlace = null;
          flyToSmart(zone.lat, zone.lng, 15);
          FM.micro.toast(`${zone.name} · ${FM.util.fmtShort(zone.total)}`);
          syncDockAndPins();
        } else {
          openClusterSheet(zone);
        }
      });
    });
  }

  function bindDockDrag() {
    const root = document.querySelector('.map-fullscreen');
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
      root?.classList.remove('is-dock-dragging');
      dock.style.height = dockState === 2 ? '82%' : dockState === 1 ? '46%' : `${detents[0]}px`;
      const chev = document.getElementById('map-dock-chev');
      if (chev) chev.className = `fa-solid fa-chevron-${dockState === 2 ? 'down' : 'up'} t-2xs c-3`;
      saveMapPrefs();
      syncFloatingLayout();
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
      root?.classList.add('is-dock-dragging');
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
      root?.style.setProperty('--map-dock-px', `${Math.round(curH)}px`);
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

  /* ── GPS & Add Helpers ── */
  function placeUserDot() {
    if (!mapInst || !window.L || !userPos) return;
    if (userMarker && mapInst.removeLayer) mapInst.removeLayer(userMarker);
    userMarker = window.L.marker([userPos.lat, userPos.lng], {
      icon: window.L.divIcon({ className: '', html: '<div class="map-user-dot"></div>', iconSize: [0, 0] }),
      zIndexOffset: 700
    }).addTo(mapInst);
  }

  async function locateUser({ silent = false, fly = true } = {}) {
    if (!mapInst) return false;
    let pos = null;
    if (FM.util.captureCurrentLocation) {
      pos = await FM.util.captureCurrentLocation({ timeout: 6500, force: !silent });
    } else if (navigator.geolocation) {
      pos = await new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
          (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
          () => resolve(null),
          { timeout: 6500 }
        );
      });
    }
    if (!pos || !isRealCoord(pos.lat, pos.lng)) {
      if (!silent) FM.micro.toast('Không lấy được GPS');
      return false;
    }
    userPos = { lat: Number(pos.lat), lng: Number(pos.lng) };
    placeUserDot();
    if (fly) flyToSmart(userPos.lat, userPos.lng, radiusKm >= 3 ? 13 : radiusKm >= 1 ? 14 : 15);
    if (!silent) FM.sound.success();
    syncDockAndPins();
    return true;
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
    cleanupRuntime();

    // Seed GPS from recent cached fix if available so distance badges show immediately
    const cachedFix = FM.util.getCachedGpsFix?.(300000);
    if (cachedFix && isRealCoord(cachedFix.lat, cachedFix.lng)) {
      userPos = { lat: Number(cachedFix.lat), lng: Number(cachedFix.lng) };
    }

    document.getElementById('map-back-btn')?.addEventListener('click', () => {
      cleanupRuntime();
      FM.router.go('dashboard');
    });
    document.getElementById('map-menu-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      FM.nav.openDrawer();
    });
    bindDockDrag();
    bindDockTabs();

    document.getElementById('map-add-btn')?.addEventListener('click', () => openAddAtCenter());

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

    // Search input + autocomplete + debounced online geocode
    const searchInp = document.getElementById('map-search-inp');
    const searchClear = document.getElementById('map-search-clear');
    searchInp?.addEventListener('focus', () => {
      searchFocused = true;
      layerMenuOpen = false;
      renderLayerPopover();
      renderSearchDropdown();
    });
    searchInp?.addEventListener('input', (e) => {
      searchQ = e.target.value;
      searchOnlineStatus = '';
      searchClear?.classList.toggle('hidden', !searchQ);
      renderSearchDropdown();
      if (searchDebounceTimer) clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => syncDockAndPins(), 200);
    });
    searchInp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && searchQ.trim().length >= 2) {
        e.preventDefault();
        runOnlineGeocode(searchQ);
      }
    });
    searchClear?.addEventListener('click', () => {
      FM.sound.tap();
      searchQ = '';
      searchOnlineHit = null;
      searchOnlineStatus = '';
      if (searchInp) searchInp.value = '';
      searchClear.classList.add('hidden');
      renderSearchMarker();
      renderSearchDropdown();
      syncDockAndPins();
    });

    document.getElementById('map-layers-btn')?.addEventListener('click', (e) => {
      e.stopPropagation();
      FM.sound.tap();
      layerMenuOpen = !layerMenuOpen;
      if (layerMenuOpen) {
        searchFocused = false;
        renderSearchDropdown();
      }
      renderLayerPopover();
    });

    document.getElementById('map-pick-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      if (pickMode) exitPickMode();
      else enterPickMode();
    });

    document.getElementById('map-route-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      layerMenuOpen = false;
      renderLayerPopover();
      if (pinMode === 'route') {
        stopRoutePlayback(false);
        pinMode = 'cluster';
        syncDockAndPins();
      } else {
        stopRoutePlayback(false);
        pinMode = 'route';
        routeDayIdx = 0;
        routeStopIdx = 0;
        selectedPlace = null;
        highlightKey = null;
        ensureMapVisible(0);
        syncDockAndPins({ autoPickMulti: true, fitRoute: true });
      }
    });

    document.getElementById('map-gps-btn')?.addEventListener('click', () => {
      FM.sound.tap();
      locateUser({ silent: false, fly: true });
    });

    document.getElementById('map-fit-btn')?.addEventListener('click', () => {
      if (!mapInst || !window.L) return;
      const geo = getGeoTxs(false, true);
      if (pinMode === 'route') {
        const day = buildRouteDays(geo)[routeDayIdx];
        if (day?.stops?.length) {
          FM.sound.tap();
          fitBoundsSmart(day.stops.map((s) => [s.lat, s.lng]), 16);
          return;
        }
      }
      if (!geo.length) return;
      FM.sound.tap();
      fitBoundsSmart(geo.map((g) => [g.lat, g.lng]), 16);
    });

    // Outside click inside .map-fullscreen closes layer popover / search dropdown cleanly without leaking globals
    document.querySelector('.map-fullscreen')?.addEventListener('pointerdown', (e) => {
      if (layerMenuOpen && !e.target.closest('#map-layer-popover') && !e.target.closest('#map-layers-btn')) {
        layerMenuOpen = false;
        renderLayerPopover();
      }
      if (searchFocused && !e.target.closest('.map-top-overlay')) {
        searchFocused = false;
        renderSearchDropdown();
      }
    });

    keydownHandler = (e) => {
      if (e.key !== 'Escape') return;
      if (layerMenuOpen) { layerMenuOpen = false; renderLayerPopover(); }
      else if (searchFocused) { searchFocused = false; renderSearchDropdown(); }
      else if (pickMode) exitPickMode();
      else if (selectedPlace || highlightCoords) {
        selectedPlace = null;
        highlightKey = null;
        highlightCoords = null;
        focusedZoneKey = null;
        syncDockAndPins();
      }
    };
    window.addEventListener('keydown', keydownHandler);

    const initialGeo = getGeoTxs(true, true);
    bindDockListInteractions(computeLocationStats(initialGeo));
    syncFloatingLayout();

    if (window.L) {
      try {
        const allPts = getGeoTxs(false, false);
        const center = allPts.length ? [allPts[0].lat, allPts[0].lng] : (userPos ? [userPos.lat, userPos.lng] : [10.7769, 106.7009]);
        mapInst = window.L.map('leaflet-map', { zoomControl: false }).setView(center, 13);
        applyGoogleTileLayer();
        radiusLayer = window.L.layerGroup().addTo(mapInst);
        routeLayer = window.L.layerGroup().addTo(mapInst);
        markersLayer = window.L.layerGroup().addTo(mapInst);
        searchLayer = window.L.layerGroup().addTo(mapInst);
        if (userPos) placeUserDot();

        // Center nicely around visible region on open when points exist
        if (allPts.length > 1) {
          fitBoundsSmart(allPts.map((g) => [g.lat, g.lng]), 15);
        } else if (allPts.length === 1) {
          flyToSmart(allPts[0].lat, allPts[0].lng, 15);
        }

        renderRadiusOverlay();
        renderSearchMarker();
        renderMapPins(boundsOnly ? initialGeo : getGeoTxs(false, true), { autoPickMulti: true });
        renderFloatingBannerHTML(initialGeo);

        const crosshairEl = document.getElementById('map-crosshair');
        mapInst.on('movestart', () => {
          if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
          if (pickMode) crosshairEl?.classList.add('is-lifting');
        });
        mapInst.on('zoomend', () => {
          renderMapPins(getGeoTxs(boundsOnly, true));
          if (boundsOnly) syncDockAndPins();
        });
        mapInst.on('moveend', () => {
          if (pickMode) {
            crosshairEl?.classList.remove('is-lifting');
            schedulePickReverseGeocode();
          }
          if (boundsOnly) syncDockAndPins();
        });
        mapInst.on('click', () => {
          if (layerMenuOpen) { layerMenuOpen = false; renderLayerPopover(); }
          if (searchFocused) { searchFocused = false; renderSearchDropdown(); }
        });
        mapInst.on('contextmenu', (e) => {
          if (e?.latlng) addAtCoordinates(e.latlng.lat, e.latlng.lng);
        });

        // Mobile touch long-press to pin & add transaction
        const mapEl = document.getElementById('leaflet-map');
        let lpX = 0, lpY = 0;
        mapEl?.addEventListener('touchstart', (e) => {
          if (e.touches.length !== 1 || e.target.closest('.map-cluster-pin, .map-photo-pin, .map-heat-blob, .map-route-stop')) return;
          const t = e.touches[0];
          lpX = t.clientX;
          lpY = t.clientY;
          if (longPressTimer) clearTimeout(longPressTimer);
          longPressTimer = setTimeout(() => {
            longPressTimer = null;
            const rect = mapEl.getBoundingClientRect();
            const ll = mapInst?.containerPointToLatLng?.([lpX - rect.left, lpY - rect.top]);
            if (ll) addAtCoordinates(ll.lat, ll.lng);
          }, 560);
        }, { passive: true });
        mapEl?.addEventListener('touchmove', (e) => {
          if (!longPressTimer || !e.touches[0]) return;
          if (Math.hypot(e.touches[0].clientX - lpX, e.touches[0].clientY - lpY) > 10) {
            clearTimeout(longPressTimer);
            longPressTimer = null;
          }
        }, { passive: true });
        mapEl?.addEventListener('touchend', () => {
          if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
        }, { passive: true });
        mapEl?.addEventListener('touchcancel', () => {
          if (longPressTimer) { clearTimeout(longPressTimer); longPressTimer = null; }
        }, { passive: true });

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
    if (pickMode && pickCoords) {
      exitPickMode();
      addAtCoordinates(pickCoords.lat, pickCoords.lng);
      return;
    }
    const c = getVisibleCenterLatLng() || mapInst?.getCenter?.();
    const lat = c?.lat ?? userPos?.lat ?? 10.7769;
    const lng = c?.lng ?? userPos?.lng ?? 106.7009;
    addAtCoordinates(lat, lng);
  }

  FM.pages.map = { render, mount, computeLocationStats, openAddAtCenter };
})(window.FM = window.FM || {});
