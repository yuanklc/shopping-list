
// Geocode one item via Nominatim. Query combines brand + branch (a bare
// branch/brand name matches other branches or HQ), restricted to JP/TW,
// and among candidates picks the one closest to the active base location.
// Result is marked coordSource='auto' so the UI can show it was guessed
// and offer re-locate; existing coordinates are never overwritten here.
async function geocodeItem(item) {
  // Try progressively looser queries: Chinese names often return nothing
  // from Nominatim, Japanese brand+branch works best.
  const brandJa = (item.brand?.ja || '').trim();
  const branchJa = (item.branch?.ja || '').trim();
  const brandZh = (item.brand?.zh || '').trim();
  const branchZh = (item.branch?.zh || '').trim();
  const queries = [
    item.mapsQuery,
    [brandJa, branchJa].filter(Boolean).join(' '),
    branchJa,
    [brandZh, branchZh].filter(Boolean).join(' '),
    branchZh,
    brandJa,
    brandZh,
  ].map((q) => (q || '').trim()).filter(Boolean);
  const uniqueQueries = [...new Set(queries)];
  if (uniqueQueries.length === 0) return false;
  const base = getActiveBaseCoords();
  const distTo = (lat, lng) => {
    const R = 6371;
    const dLat = ((lat - base.lat) * Math.PI) / 180;
    const dLng = ((lng - base.lng) * Math.PI) / 180;
    const a = Math.sin(dLat / 2) ** 2 +
      Math.cos((base.lat * Math.PI) / 180) * Math.cos((lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(a));
  };
  for (const query of uniqueQueries) {
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=jp,tw&q=${encodeURIComponent(query)}`,
        { headers: { 'Accept-Language': 'zh-TW,ja,en' } }
      );
      if (!res.ok) continue;
      const data = await res.json();
      if (!Array.isArray(data) || data.length === 0) continue;
      const candidates = data
        .map((d) => ({ lat: parseFloat(d.lat), lng: parseFloat(d.lon) }))
        .filter((c) => !isNaN(c.lat) && !isNaN(c.lng))
        .sort((a, b) => distTo(a.lat, a.lng) - distTo(b.lat, b.lng));
      if (candidates.length === 0) continue;
      item.lat = candidates[0].lat;
      item.lng = candidates[0].lng;
      item.coordSource = 'auto';
      item.coordQuery = query;
      if (window.cloudSaveItem) window.cloudSaveItem(item);
      return true;
    } catch (e) {
      console.warn('Geocode failed for:', query, e);
    }
    // Nominatim usage policy: max 1 request/second
    await new Promise((r) => setTimeout(r, 1100));
  }
  return false;
}

// Clear coordinates and geocode again (for wrong auto-located pins).
async function relocateItem(id) {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  item.lat = null;
  item.lng = null;
  delete item.coordSource;
  delete item.coordQuery;
  showToast('正在重新定位...', 'info');
  const ok = await geocodeItem(item);
  saveItemsToStorage();
  renderCards();
  if (typeof renderItemDetail === 'function') renderItemDetail(item);
  showToast(ok ? '已重新定位，請確認地圖位置是否正確' : '定位失敗，可在編輯頁手動填座標', ok ? 'success' : 'error');
}

async function openGroupMapModal(groupId) {
  const group = groupNotes.find((g) => g.id === groupId);
  if (!group) return;

  const linkedItems = (group.itemIds || [])
    .map((id) => items.find((i) => i.id === id))
    .filter(Boolean);

  const iframe = document.getElementById('map-iframe');
  const multiContainer = document.getElementById('multi-map-container');
  const legend = document.getElementById('multi-map-legend');

  iframe.classList.add('hidden');
  iframe.src = '';
  multiContainer.classList.remove('hidden');

  document.getElementById('map-modal-title').textContent = `${group.title}（共 ${linkedItems.length} 個地點）`;
  document.getElementById('map-modal-subtitle').textContent = '正在定位所有地點座標...';
  document.getElementById('map-modal').classList.remove('hidden');

  // 自動幫沒有經緯度的卡片補座標（品牌+分店查詢、限日台、挑離基準站最近者）
  let updatedAny = false;
  for (const it of linkedItems) {
    const hasCoord = it.lat != null && it.lng != null && !isNaN(Number(it.lat)) && !isNaN(Number(it.lng));
    if (hasCoord) continue;
    if (await geocodeItem(it)) updatedAny = true;
  }
  if (updatedAny) {
    saveItemsToStorage();
    renderCards();
    if (!document.getElementById('notes-modal')?.classList.contains('hidden')) {
      renderNotesList();
    }
  }

  const coordItems = linkedItems.filter(
    (it) => it.lat != null && it.lng != null && !isNaN(Number(it.lat)) && !isNaN(Number(it.lng))
  );

  document.getElementById('map-modal-subtitle').textContent = `已定位座標：${coordItems.length} / ${linkedItems.length} 筆`;

  if (legend) {
    legend.classList.remove('hidden');
    legend.innerHTML = linkedItems.map((it, idx) => {
      const hasCoord = it.lat != null && it.lng != null && !isNaN(Number(it.lat)) && !isNaN(Number(it.lng));
      return `<span class="inline-flex items-center gap-1 mr-3 mb-1"><span class="inline-flex items-center justify-center w-4 h-4 rounded-full ${hasCoord ? 'bg-emerald-600' : 'bg-stone-300'} text-white text-[10px] font-bold">${idx + 1}</span><span>${escapeHtml(it.brand?.zh || it.item?.zh || '未命名')}</span></span>`;
    }).join('');
  }

  // Build Google Maps multi-stop route URL
  const routeQueries = linkedItems
    .map((it) => it.mapsQuery || it.branch?.ja || it.branch?.zh || it.brand?.zh || '')
    .filter(Boolean);
  const extLink = document.getElementById('map-external-link');
  if (routeQueries.length >= 2) {
    const origin = encodeURIComponent(routeQueries[0]);
    const destination = encodeURIComponent(routeQueries[routeQueries.length - 1]);
    const waypoints = routeQueries.slice(1, -1).map(encodeURIComponent).join('|');
    extLink.href = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}${waypoints ? `&waypoints=${waypoints}` : ''}`;
  } else if (routeQueries.length === 1) {
    extLink.href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(routeQueries[0])}`;
  } else {
    extLink.href = 'https://www.google.com/maps';
  }

  setTimeout(() => {
    if (typeof L === 'undefined') {
      showToast('地圖元件載入失敗，請直接點擊右上角「開啟 Google Maps」', 'error');
      return;
    }
    if (leafletMap) {
      leafletMap.remove();
      leafletMap = null;
    }
    const defaultCenter = coordItems.length > 0 ? [Number(coordItems[0].lat), Number(coordItems[0].lng)] : [35.6896, 139.7006];
    leafletMap = L.map('multi-map-container').setView(defaultCenter, 13);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(leafletMap);

    const bounds = [];
    linkedItems.forEach((it, idx) => {
      if (it.lat == null || it.lng == null || isNaN(Number(it.lat)) || isNaN(Number(it.lng))) return;
      const lat = Number(it.lat);
      const lng = Number(it.lng);
      bounds.push([lat, lng]);
      const icon = L.divIcon({
        className: 'custom-pin',
        html: `<div style="background:#059669;color:#fff;width:26px;height:26px;border-radius:9999px;display:flex;align-items:center;justify-content:center;font-size:12px;font-weight:bold;border:2px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.3);">${idx + 1}</div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 13],
      });
      L.marker([lat, lng], { icon })
        .addTo(leafletMap)
        .bindPopup(`<div style="font-size:12px;"><strong>${idx + 1}. ${escapeHtml(it.brand?.zh || '')}</strong><br/>${escapeHtml(it.item?.zh || '')}<br/><span style="color:#666;">${escapeHtml(it.branch?.zh || '')}</span></div>`);
    });

    if (bounds.length >= 2) {
      leafletMap.fitBounds(bounds, { padding: [40, 40] });
    } else if (bounds.length === 1) {
      leafletMap.setView(bounds[0], 15);
    }
    leafletMap.invalidateSize();
  }, 100);
}

function openMapModal(id) {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  const query = item.mapsQuery || item.branch?.ja || item.branch?.zh || item.branch?.en || '';
  const iframe = document.getElementById('map-iframe');
  const multiContainer = document.getElementById('multi-map-container');
  const legend = document.getElementById('multi-map-legend');

  multiContainer.classList.add('hidden');
  if (legend) legend.classList.add('hidden');
  if (leafletMap) {
    leafletMap.remove();
    leafletMap = null;
  }
  iframe.classList.remove('hidden');

  document.getElementById('map-modal-title').textContent = `${item.brand?.zh || ''}｜${item.branch?.zh || '分店位置'}`;
  document.getElementById('map-modal-subtitle').textContent = item.branch?.ja || item.branch?.en || '';
  iframe.src = `https://maps.google.com/maps?q=${encodeURIComponent(query)}&t=&z=15&ie=UTF8&iwloc=&output=embed`;
  document.getElementById('map-external-link').href = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
  document.getElementById('map-modal').classList.remove('hidden');
}

function closeMapModal() {
  document.getElementById('map-modal').classList.add('hidden');
  document.getElementById('map-iframe').src = '';
  if (leafletMap) {
    leafletMap.remove();
    leafletMap = null;
  }
}
