// Japan tax-free helper: group unpurchased priced items by store and show
// how far each store is from the ¥5,000 threshold (estimated from list prices).
function renderTaxFreeSummary() {
  const container = document.getElementById('taxfree-summary');
  if (!container) return;
  const THRESHOLD = 5000;
  const totals = new Map();
  items.forEach((it) => {
    if (it.purchased) return;
    const price = Number(it.priceJpy) || 0;
    if (price <= 0) return;
    const store = it.branch?.zh || it.brand?.zh || '未指定店家';
    totals.set(store, (totals.get(store) || 0) + price);
  });
  if (totals.size === 0) {
    container.innerHTML = '';
    container.classList.add('hidden');
    return;
  }
  const wasOpen = container.querySelector('details')?.open;
  const rows = [...totals.entries()]
    .sort((a, b) => b[1] - a[1])
    .map(([store, total]) => {
      const status = total >= THRESHOLD
        ? '<span class="text-emerald-700 font-semibold">已達免稅門檻</span>'
        : `<span class="text-amber-700 font-semibold">還差 ¥${(THRESHOLD - total).toLocaleString()}</span>`;
      return `<li class="flex items-center justify-between gap-3 py-1">
        <span class="truncate">${escapeHtml(store)}</span>
        <span class="shrink-0">¥${total.toLocaleString()}・${status}</span>
      </li>`;
    })
    .join('');
  container.classList.remove('hidden');
  container.innerHTML = `
    <details ${wasOpen ? 'open' : ''} class="rounded-xl border border-amber-200/80 bg-amber-50/60 px-3.5 py-2 text-xs text-stone-700">
      <summary class="cursor-pointer font-semibold text-amber-900">免稅門檻試算（單店滿 ¥5,000，以標價估算）</summary>
      <ul class="mt-1 divide-y divide-amber-100">${rows}</ul>
    </details>`;
}

function renderCards() {
  const grid = document.getElementById('cards-grid');
  const emptyState = document.getElementById('empty-state');
  const visibleCountEl = document.getElementById('visible-count');
  const budgetSummaryEl = document.getElementById('budget-summary');
  const favCountEl = document.getElementById('fav-count');
  const unboughtCountEl = document.getElementById('unbought-count');
  const pendingCountEl = document.getElementById('pending-count');
  const customCountEl = document.getElementById('custom-count');
  const purchasedCountEl = document.getElementById('purchased-count');
  const clearSearchBtn = document.getElementById('clear-search-btn');

  if (!grid) return;

  const searchInput = document.getElementById('search-input');
  const query = (searchInput?.value || '').trim().toLowerCase();
  if (clearSearchBtn) clearSearchBtn.classList.toggle('hidden', query.length === 0);

  const distFilter = document.getElementById('distance-filter')?.value || 'all';
  const sortMode = document.getElementById('sort-select')?.value || 'default';

  // Global counters
  const favTotal = items.filter((i) => i.favorite).length;
  const unboughtTotal = items.filter((i) => !i.purchased).length;
  const pendingTotal = items.filter((i) => i.status === 'pending').length;
  const customTotal = items.filter((i) => i.status !== 'pending').length;
  const purchasedTotal = items.filter((i) => i.purchased).length;

  if (favCountEl) favCountEl.textContent = favTotal;
  if (unboughtCountEl) unboughtCountEl.textContent = unboughtTotal;
  if (pendingCountEl) pendingCountEl.textContent = pendingTotal;
  if (customCountEl) customCountEl.textContent = customTotal;
  if (purchasedCountEl) purchasedCountEl.textContent = purchasedTotal;

  // Filter items
  let filtered = items.filter((item) => {
    if (activeCategory !== '全部') {
      if (activeCategory === '待解析素材') {
        if (item.status !== 'pending') return false;
      } else if (item.category !== activeCategory) {
        return false;
      }
    }
    if (showFavoritesOnly && !item.favorite) return false;
    if (showUnboughtOnly && item.purchased) return false;

    if (query) {
      const haystack = [
        item.brand?.zh, item.brand?.ja, item.brand?.en,
        item.item?.zh, item.item?.ja, item.item?.en,
        item.branch?.zh, item.branch?.ja, item.branch?.en,
        item.description, item.recommend, item.note, item.category,
      ].filter(Boolean).join(' ').toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    if (distFilter !== 'all') {
      const d = getAdjustedDistance(item);
      if (distFilter === 'unspecified') {
        if (d !== null) return false;
      } else {
        const limit = parseFloat(distFilter);
        if (d === null || d > limit) return false;
      }
    }
    return true;
  });

  // Sort items
  if (sortMode === 'distance') {
    filtered.sort((a, b) => {
      const da = getAdjustedDistance(a);
      const db = getAdjustedDistance(b);
      if (da === null && db === null) return 0;
      if (da === null) return 1;
      if (db === null) return -1;
      return da - db;
    });
  } else {
    filtered.sort((a, b) => Number(Boolean(a.purchased)) - Number(Boolean(b.purchased)));
  }

  if (visibleCountEl) visibleCountEl.textContent = filtered.length;

  // Budget summary for visible items
  const totalJpy = filtered.reduce((sum, it) => sum + (Number(it.priceJpy) || 0), 0);
  const totalTwd = Math.round(totalJpy * jpyToTwdRate);
  if (budgetSummaryEl) {
    budgetSummaryEl.textContent = `預算小計：¥${totalJpy.toLocaleString()}（約 NT$${totalTwd.toLocaleString()}）`;
  }
  renderTaxFreeSummary();

  if (filtered.length === 0) {
    grid.innerHTML = '';
    if (emptyState) emptyState.classList.remove('hidden');
    return;
  }
  if (emptyState) emptyState.classList.add('hidden');

  grid.innerHTML = filtered.map((item) => {
    const d = getAdjustedDistance(item);
    const isSelected = selectedIds.has(item.id);
    const priceJpy = item.priceJpy != null && !isNaN(Number(item.priceJpy)) ? Number(item.priceJpy) : null;
    const priceTwd = priceJpy != null ? Math.round(priceJpy * jpyToTwdRate) : null;
    const fallbackImg = `https://placehold.co/600x400/e7e5e4/44403c?text=${encodeURIComponent(item.brand?.zh || 'Item').replace(/'/g, '%27')}`;
    const imgSrc = safeImageUrl(item.imageUrl) || fallbackImg;
    const categoryBadge = item.status === 'pending'
      ? '<span class="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-semibold">待解析</span>'
      : `<span class="px-2 py-0.5 rounded-full bg-stone-100 text-stone-600 text-[10px] font-semibold">${escapeHtml(item.category || '其他')}</span>`;

    return `
      <article onclick="handleCardClick(event, '${escapeJsString(item.id)}')" title="點按查看詳情" class="catalog-card cursor-pointer rounded-2xl bg-white border ${isSelected ? 'border-amber-400 ring-2 ring-amber-200' : 'border-stone-200/80'} overflow-hidden flex flex-col ${item.purchased ? 'opacity-70' : ''}">
        <div class="relative aspect-[16/10] bg-stone-100 overflow-hidden">
          <img
            src="${escapeHtml(imgSrc)}"
            alt="${escapeHtml(item.item?.zh || item.brand?.zh || '商品圖片')}"
            onerror="this.onerror=null;this.src='${fallbackImg}';"
            loading="lazy" decoding="async" class="w-full h-full object-cover"
          />
          <div class="absolute top-2.5 left-2.5 flex items-center gap-1.5">
            <label class="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-white/90 backdrop-blur border border-stone-200 shadow-sm cursor-pointer" title="勾選加入群組筆記">
              <input type="checkbox" ${isSelected ? 'checked' : ''} onchange="toggleSelectCard('${escapeJsString(item.id)}')" class="accent-amber-500 w-3.5 h-3.5 cursor-pointer" />
            </label>
            ${categoryBadge}
            ${d !== null ? `<span class="px-2 py-0.5 rounded-full bg-stone-900/75 text-white text-[10px] font-medium backdrop-blur">${d} km</span>` : ''}
          </div>
          <button
            type="button"
            onclick="toggleFavorite('${escapeJsString(item.id)}')"
            class="absolute top-2.5 right-2.5 w-8 h-8 rounded-full bg-white/90 backdrop-blur border border-stone-200 flex items-center justify-center shadow-sm hover:bg-rose-50 transition cursor-pointer"
            title="加入最愛"
          >
            <svg xmlns="http://www.w3.org/2000/svg" class="w-4 h-4 ${item.favorite ? 'text-rose-500 fill-rose-500' : 'text-stone-400'}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path stroke-linecap="round" stroke-linejoin="round" d="M4.318 6.318a4.5 4.5 0 000 6.364L12 20.364l7.682-7.682a4.5 4.5 0 00-6.364-6.364L12 7.636l-1.318-1.318a4.5 4.5 0 00-6.364 0z" />
            </svg>
          </button>
        </div>

        <div class="p-4 flex-1 flex flex-col gap-2.5">
          <div>
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="text-[11px] font-semibold text-stone-500 truncate">
                  ${escapeHtml(item.brand?.zh || '')}
                </div>
                <h3 class="text-sm font-bold text-stone-900 leading-snug ${item.purchased ? 'line-through text-stone-500' : ''}">
                  ${escapeHtml(item.item?.zh || '未命名品項')}
                </h3>
              </div>
              ${priceJpy !== null ? `
                <div class="text-right shrink-0">
                  <div class="text-xs font-bold text-amber-800">¥${priceJpy.toLocaleString()}</div>
                  <div class="text-[10px] text-stone-400">約 NT$${priceTwd.toLocaleString()}</div>
                </div>
              ` : ''}
            </div>
          </div>

          ${(item.branch?.zh || item.branch?.ja || item.mapsQuery) ? `
            <div class="mt-auto pt-2 border-t border-stone-100 flex items-center justify-between gap-2">
              <div class="min-w-0 text-[11px] text-stone-500 truncate">
                <span class="font-semibold text-stone-700">分店：</span>${escapeHtml(item.branch?.zh || item.branch?.ja || item.mapsQuery)}
              </div>
              <button
                type="button"
                onclick="openMapModal('${escapeJsString(item.id)}')"
                class="px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-[11px] font-semibold shrink-0 transition cursor-pointer"
              >
                地圖
              </button>
            </div>
          ` : ''}
        </div>

        <div class="px-4 py-2.5 bg-stone-50/80 border-t border-stone-100 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onclick="togglePurchased('${escapeJsString(item.id)}')"
            class="px-2.5 py-1 rounded-lg font-medium transition cursor-pointer ${item.purchased ? 'bg-stone-200 text-stone-700' : 'bg-white border border-stone-200 text-stone-600 hover:bg-emerald-50 hover:text-emerald-700 hover:border-emerald-200'}"
          >
            ${item.purchased ? '已購買' : '標記已買'}
          </button>
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              onclick="editItem('${escapeJsString(item.id)}')"
              class="px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-600 font-medium transition cursor-pointer"
            >
              編輯
            </button>
            <button
              type="button"
              onclick="deleteItem('${escapeJsString(item.id)}')"
              class="px-2.5 py-1 rounded-lg bg-white border border-stone-200 hover:bg-red-50 hover:text-red-600 hover:border-red-200 text-stone-500 font-medium transition cursor-pointer"
            >
              刪除
            </button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

// ---- Card summary -> read-only detail modal ----
// Edit entry stays only on the card's 編輯 button; detail has no edit button.
function handleCardClick(event, id) {
  if (event.target.closest('button, input, label, a, select, textarea')) return;
  openItemDetail(id);
}

function detailRow(label, valueHtml) {
  if (!valueHtml) return '';
  return `<div class="flex gap-3 text-xs leading-relaxed">
    <div class="w-16 shrink-0 font-semibold text-stone-500">${label}</div>
    <div class="min-w-0 text-stone-800 whitespace-pre-line">${valueHtml}</div>
  </div>`;
}

function renderItemDetail(item) {
  const container = document.getElementById('item-detail-content');
  if (!container || !item) return;
  const d = getAdjustedDistance(item);
  const priceJpy = item.priceJpy != null && !isNaN(Number(item.priceJpy)) ? Number(item.priceJpy) : null;
  const priceTwd = priceJpy != null ? Math.round(priceJpy * jpyToTwdRate) : null;
  const fallbackImg = `https://placehold.co/600x400/e7e5e4/44403c?text=${encodeURIComponent(item.brand?.zh || 'Item').replace(/'/g, '%27')}`;
  const imgSrc = safeImageUrl(item.imageUrl) || fallbackImg;
  const joinNames = (obj) => [obj?.zh, obj?.ja, obj?.en].filter(Boolean).map(escapeHtml).join(' / ');
  const sourceUrl = safeHttpUrl(item.sourceUrl);
  const hasMap = Boolean(item.branch?.zh || item.branch?.ja || item.branch?.en || item.mapsQuery);

  container.innerHTML = `
    <div class="relative aspect-[16/10] bg-stone-100 overflow-hidden rounded-xl">
      <img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(item.item?.zh || item.brand?.zh || '商品圖片')}"
        onerror="this.onerror=null;this.src='${fallbackImg}';" class="w-full h-full object-cover" />
    </div>
    <div>
      <div class="text-xs font-semibold text-stone-500">${joinNames(item.brand)}</div>
      <h3 class="text-base font-bold text-stone-900 leading-snug ${item.purchased ? 'line-through text-stone-500' : ''}">${escapeHtml(item.item?.zh || '未命名品項')}</h3>
      ${(item.item?.ja || item.item?.en) ? `<div class="text-xs text-stone-400 mt-0.5">${[item.item?.ja, item.item?.en].filter(Boolean).map(escapeHtml).join(' / ')}</div>` : ''}
    </div>
    <div class="space-y-2">
      ${detailRow('分類', escapeHtml(item.status === 'pending' ? '待解析' : (item.category || '其他')))}
      ${detailRow('價格', priceJpy !== null ? `¥${priceJpy.toLocaleString()}（約 NT$${priceTwd.toLocaleString()}）` : '')}
      ${detailRow('狀態', item.purchased ? '已購買' : '未購買')}
      ${detailRow('說明', escapeHtml(item.description || ''))}
      ${detailRow('推薦', escapeHtml(item.recommend || ''))}
      ${detailRow('筆記', escapeHtml(item.note || ''))}
      ${detailRow('分店', joinNames(item.branch))}
      ${detailRow('距離', d !== null ? `${d} km${item.coordSource === 'auto' ? '（自動定位，可能不準）' : ''}` : '')}
      ${detailRow('來源', sourceUrl ? `<a href="${escapeHtml(sourceUrl)}" target="_blank" rel="noopener noreferrer" class="text-indigo-600 underline break-all">來源連結</a>` : '')}
    </div>
    <div class="flex items-center gap-2 pt-1">
      <button type="button" onclick="togglePurchasedFromDetail('${escapeJsString(item.id)}')"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold transition cursor-pointer ${item.purchased ? 'bg-stone-200 text-stone-700' : 'bg-emerald-600 hover:bg-emerald-700 text-white'}">
        ${item.purchased ? '取消已買' : '標記已買'}
      </button>
      <button type="button" onclick="relocateItem('${escapeJsString(item.id)}')"
        class="px-3 py-1.5 rounded-xl text-xs font-semibold bg-white border border-stone-200 hover:bg-stone-100 text-stone-600 transition cursor-pointer">
        重新定位
      </button>
      ${hasMap ? `<button type="button" onclick="openMapModal('${escapeJsString(item.id)}')"
        class="px-3 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold transition cursor-pointer">地圖</button>` : ''}
    </div>`;
}

function openItemDetail(id) {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  renderItemDetail(item);
  document.getElementById('item-detail-modal')?.classList.remove('hidden');
}

function closeItemDetail() {
  document.getElementById('item-detail-modal')?.classList.add('hidden');
}

function togglePurchasedFromDetail(id) {
  togglePurchased(id); // persists + re-renders cards
  const item = items.find((i) => i.id === id);
  if (item) renderItemDetail(item);
}

function renderCategoryPills() {
  const container = document.getElementById('category-pills');
  if (!container) return;
  container.innerHTML = CATEGORIES.map((cat) => {
    const isActive = cat === activeCategory;
    const cls = isActive
      ? 'px-3 py-1 rounded-full text-xs font-semibold bg-stone-900 text-white shrink-0 transition cursor-pointer'
      : 'px-3 py-1 rounded-full text-xs font-medium bg-white border border-stone-200 text-stone-600 hover:bg-stone-100 shrink-0 transition cursor-pointer';
    return `<button type="button" onclick="selectCategory('${escapeJsString(cat)}')" class="${cls}">${escapeHtml(cat)}</button>`;
  }).join('');
}

function selectCategory(cat) {
  activeCategory = cat;
  renderCategoryPills();
  renderCards();
}

function toggleMobileFilters() {
  const wrapper = document.getElementById('filters-wrapper');
  const chevron = document.getElementById('filter-chevron');
  if (!wrapper) return;
  wrapper.classList.toggle('hidden');
  if (chevron) chevron.classList.toggle('rotate-180');
}

function toggleFavoritesFilter() {
  showFavoritesOnly = !showFavoritesOnly;
  const btn = document.getElementById('fav-filter-btn');
  if (btn) {
    btn.classList.toggle('bg-rose-50', showFavoritesOnly);
    btn.classList.toggle('border-rose-300', showFavoritesOnly);
    btn.classList.toggle('text-rose-700', showFavoritesOnly);
  }
  renderCards();
}

function toggleUnboughtFilter() {
  showUnboughtOnly = !showUnboughtOnly;
  const btn = document.getElementById('unbought-filter-btn');
  if (btn) {
    btn.classList.toggle('bg-emerald-50', showUnboughtOnly);
    btn.classList.toggle('border-emerald-300', showUnboughtOnly);
    btn.classList.toggle('text-emerald-800', showUnboughtOnly);
  }
  renderCards();
}

function clearSearch() {
  const input = document.getElementById('search-input');
  if (input) input.value = '';
  renderCards();
}

function clearAllFilters() {
  activeCategory = '全部';
  showFavoritesOnly = false;
  showUnboughtOnly = false;
  const searchInput = document.getElementById('search-input');
  if (searchInput) searchInput.value = '';
  const distSelect = document.getElementById('distance-filter');
  if (distSelect) distSelect.value = 'all';
  renderCategoryPills();
  renderCards();
}

function getActiveBaseCoords() {
  const val = document.getElementById('base-location-select')?.value || 'shinjuku';
  if (val === 'gps' && userGpsCoords) return userGpsCoords;
  return BASE_COORDS[val] || BASE_COORDS.shinjuku;
}

function onBaseLocationChange() {
  const val = document.getElementById('base-location-select')?.value;
  if (val === 'gps' && navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        userGpsCoords = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: '目前位置' };
        renderCards();
        showToast('已取得目前 GPS 位置', 'success');
      },
      () => {
        showToast('無法取得 GPS 位置，已改回基準站計算', 'error');
        document.getElementById('base-location-select').value = 'shinjuku';
        renderCards();
      }
    );
    return;
  }
  renderCards();
}

function getAdjustedDistance(item) {
  if (item.lat != null && item.lng != null && !isNaN(Number(item.lat)) && !isNaN(Number(item.lng))) {
    const base = getActiveBaseCoords();
    const R = 6371;
    const dLat = ((Number(item.lat) - base.lat) * Math.PI) / 180;
    const dLng = ((Number(item.lng) - base.lng) * Math.PI) / 180;
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos((base.lat * Math.PI) / 180) *
        Math.cos((Number(item.lat) * Math.PI) / 180) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Math.round(R * c * 10) / 10;
  }
  if (item.distanceKm != null && !isNaN(Number(item.distanceKm))) {
    return Number(item.distanceKm);
  }
  return null;
}

function toggleFavorite(id) {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  item.favorite = !item.favorite;
  if (window.cloudSaveItem) window.cloudSaveItem(item);
  saveItemsToStorage();
  renderCards();
}

function togglePurchased(id) {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  item.purchased = !item.purchased;
  if (window.cloudSaveItem) window.cloudSaveItem(item);
  saveItemsToStorage();
  renderCards();
}

function toggleSelectCard(id) {
  if (selectedIds.has(id)) selectedIds.delete(id);
  else selectedIds.add(id);
  updateSelectionBar();
}

function updateSelectionBar() {
  const bar = document.getElementById('selection-bar');
  const countEl = document.getElementById('selected-count');
  if (countEl) countEl.textContent = selectedIds.size;
  if (bar) bar.classList.toggle('hidden', selectedIds.size === 0);
}

function clearSelection() {
  selectedIds.clear();
  updateSelectionBar();
  renderCards();
}
