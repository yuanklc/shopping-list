function saveItem(event) {
  event.preventDefault();
  const id = document.getElementById('edit-item-id').value;
  const distRaw = document.getElementById('form-distance').value.trim();
  const priceRaw = document.getElementById('form-price-jpy').value.trim();
  const latRaw = document.getElementById('form-lat').value.trim();
  const lngRaw = document.getElementById('form-lng').value.trim();
  const imageUrlInput = document.getElementById('form-image-url').value.trim();
  const itemId = id || 'item-' + Date.now();
  const finalImageUrl = currentUploadedBase64
    ? `data:${currentUploadedMime || 'image/jpeg'};base64,${currentUploadedBase64}`
    : imageUrlInput;
  const existing = id ? items.find((i) => i.id === id) : null;

  const newItem = {
    id: itemId,
    status: document.getElementById('edit-item-status').value || 'custom',
    category: document.getElementById('form-category').value,
    favorite: existing ? Boolean(existing.favorite) : false,
    purchased: existing ? Boolean(existing.purchased) : false,
    note: existing ? (existing.note || '') : '',
    noteOrder: existing ? (existing.noteOrder ?? 9999) : 9999,
    priceJpy: priceRaw === '' ? null : parseInt(priceRaw, 10),
    sourceUrl: document.getElementById('input-source-url').value.trim(),
    imageUrl: finalImageUrl || `https://placehold.co/600x400/e7e5e4/44403c?text=${encodeURIComponent(document.getElementById('form-brand-zh').value.trim() || 'Item')}`,
    brand: {
      zh: document.getElementById('form-brand-zh').value.trim(),
      ja: document.getElementById('form-brand-ja').value.trim(),
      en: document.getElementById('form-brand-en').value.trim(),
    },
    item: {
      zh: document.getElementById('form-item-zh').value.trim(),
      ja: document.getElementById('form-item-ja').value.trim(),
      en: document.getElementById('form-item-en').value.trim(),
    },
    description: document.getElementById('form-desc').value.trim(),
    recommend: document.getElementById('form-recommend').value.trim(),
    branch: {
      zh: document.getElementById('form-branch-zh').value.trim(),
      ja: document.getElementById('form-branch-ja').value.trim(),
      en: document.getElementById('form-branch-en').value.trim(),
    },
    distanceKm: distRaw === '' ? null : parseFloat(distRaw),
    lat: latRaw === '' ? null : parseFloat(latRaw),
    lng: lngRaw === '' ? null : parseFloat(lngRaw),
    mapsQuery: document.getElementById('form-maps-query').value.trim(),
  };

  if (id) {
    const idx = items.findIndex((i) => i.id === id);
    if (idx !== -1) {
      if (!finalImageUrl && items[idx].imageUrl) newItem.imageUrl = items[idx].imageUrl;
      items[idx] = newItem;
    }
    showToast(window.cloudState?.connected ? '已更新項目並同步至雲端' : '已更新項目（本機模式，未同步雲端）', 'success');
  } else {
    items.unshift(newItem);
    showToast(window.cloudState?.connected ? '已新增至採購清單並同步至雲端' : '已新增至採購清單（本機模式，未同步雲端）', 'success');
  }

  if (window.cloudSaveItem) window.cloudSaveItem(newItem);
  saveItemsToStorage();
  closeModal();
  renderCards();
}

function deleteItem(id) {
  const idx = items.findIndex((i) => i.id === id);
  if (idx === -1) return;
  const removed = items[idx];
  items.splice(idx, 1);
  selectedIds.delete(id);
  updateSelectionBar();
  if (window.cloudDeleteItem) window.cloudDeleteItem(id);
  saveItemsToStorage();
  renderCards();
  showToast('已刪除該筆項目', 'info', {
    label: '復原',
    durationMs: 6000,
    onClick: () => {
      if (items.some((i) => i.id === removed.id)) return;
      items.splice(Math.min(idx, items.length), 0, removed);
      if (window.cloudSaveItem) window.cloudSaveItem(removed);
      saveItemsToStorage();
      renderCards();
      showToast('已復原該筆項目', 'success');
    },
  });
}

// Add / Edit Modal Controls
function openAddModal() {
  document.getElementById('modal-title').textContent = '新增素材（網址 / 圖片自動新增）';
  document.getElementById('item-form').reset();
  document.getElementById('edit-item-id').value = '';
  document.getElementById('edit-item-status').value = 'custom';
  document.getElementById('form-lat').value = '';
  document.getElementById('form-lng').value = '';
  document.getElementById('input-source-url').value = '';
  document.getElementById('input-raw-text').value = '';
  clearUploadedImage();
  switchImportTab('url');
  document.getElementById('ai-status-text').textContent = '';
  document.getElementById('grounding-sources-box')?.classList.add('hidden');
  renderAiUsage();
  document.getElementById('item-modal').classList.remove('hidden');
}

function editItem(id) {
  const item = items.find((i) => i.id === id);
  if (!item) return;

  document.getElementById('modal-title').textContent = '編輯圖鑑項目';
  document.getElementById('edit-item-id').value = item.id;
  document.getElementById('edit-item-status').value = item.status || 'custom';
  document.getElementById('form-category').value = item.category || '其他';
  document.getElementById('form-price-jpy').value = item.priceJpy ?? '';
  document.getElementById('form-distance').value = item.distanceKm ?? '';
  document.getElementById('form-lat').value = item.lat ?? '';
  document.getElementById('form-lng').value = item.lng ?? '';
  document.getElementById('input-source-url').value = item.sourceUrl || '';
  document.getElementById('form-image-url').value =
    item.imageUrl && !item.imageUrl.startsWith('data:') ? item.imageUrl : '';

  document.getElementById('form-brand-zh').value = item.brand?.zh || '';
  document.getElementById('form-brand-ja').value = item.brand?.ja || '';
  document.getElementById('form-brand-en').value = item.brand?.en || '';

  document.getElementById('form-item-zh').value = item.item?.zh || '';
  document.getElementById('form-item-ja').value = item.item?.ja || '';
  document.getElementById('form-item-en').value = item.item?.en || '';

  document.getElementById('form-desc').value = item.description || '';
  document.getElementById('form-recommend').value = item.recommend || '';

  document.getElementById('form-branch-zh').value = item.branch?.zh || '';
  document.getElementById('form-branch-ja').value = item.branch?.ja || '';
  document.getElementById('form-branch-en').value = item.branch?.en || '';

  document.getElementById('form-maps-query').value = item.mapsQuery || '';

  clearUploadedImage();
  if (item.imageUrl && item.imageUrl.startsWith('data:')) {
    const previewImg = document.getElementById('upload-preview-img');
    if (previewImg) previewImg.src = item.imageUrl;
    document.getElementById('upload-placeholder')?.classList.add('hidden');
    document.getElementById('upload-preview-wrap')?.classList.remove('hidden');
  }

  document.getElementById('ai-status-text').textContent = '';
  document.getElementById('grounding-sources-box')?.classList.add('hidden');
  renderAiUsage();
  document.getElementById('item-modal').classList.remove('hidden');
}

function closeModal() {
  document.getElementById('item-modal').classList.add('hidden');
}

function switchImportTab(mode) {
  currentImportMode = mode;
  ['url', 'text', 'image'].forEach((m) => {
    const tab = document.getElementById(`tab-${m}`);
    const panel = document.getElementById(`panel-${m}`);
    if (m === mode) {
      tab?.classList.add('bg-stone-900', 'text-white');
      tab?.classList.remove('text-stone-600', 'hover:bg-stone-200/70');
      panel?.classList.remove('hidden');
    } else {
      tab?.classList.remove('bg-stone-900', 'text-white');
      tab?.classList.add('text-stone-600', 'hover:bg-stone-200/70');
      panel?.classList.add('hidden');
    }
  });
}

function clearUploadedImage() {
  currentUploadedBase64 = '';
  currentUploadedMime = '';
  const fileInput = document.getElementById('image-file-input');
  if (fileInput) fileInput.value = '';
  const previewImg = document.getElementById('upload-preview-img');
  if (previewImg) previewImg.src = '';
  document.getElementById('upload-placeholder')?.classList.remove('hidden');
  document.getElementById('upload-preview-wrap')?.classList.add('hidden');
}

async function handleImageUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  let targetFile = file;

  if (file.name.toLowerCase().endsWith('.heic') || file.name.toLowerCase().endsWith('.heif')) {
    try {
      showToast('正在轉換 HEIC 圖片...', 'info');
      const converted = await heic2any({ blob: file, toType: 'image/jpeg', quality: 0.85 });
      targetFile = Array.isArray(converted) ? converted[0] : converted;
    } catch (e) {
      showToast('HEIC 轉換失敗，請改用 JPG 或 PNG', 'error');
      return;
    }
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 800;
      let { width, height } = img;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, width, height);
      // Prefer WebP (smaller at same quality, still zero-cost inline data
      // URL); browsers without WebP canvas encoding silently return PNG
      // from toDataURL, so verify the mime and fall back to JPEG.
      const encode = (c, q) => {
        const webp = c.toDataURL('image/webp', q);
        return webp.startsWith('data:image/webp') ? webp : c.toDataURL('image/jpeg', q);
      };
      // Shrink quality, then dimensions, until the data URL fits the cap.
      // base64 inflates bytes by ~33%, and the string is stored verbatim
      // in localStorage and in the item's Firestore document.
      let dataUrl = encode(canvas, 0.82);
      for (const q of [0.72, 0.62, 0.52]) {
        if (dataUrl.length <= MAX_IMAGE_DATA_URL_CHARS) break;
        dataUrl = encode(canvas, q);
      }
      let scale = 0.8;
      while (dataUrl.length > MAX_IMAGE_DATA_URL_CHARS && scale > 0.3) {
        const small = document.createElement('canvas');
        small.width = Math.max(1, Math.round(canvas.width * scale));
        small.height = Math.max(1, Math.round(canvas.height * scale));
        small.getContext('2d').drawImage(canvas, 0, 0, small.width, small.height);
        dataUrl = encode(small, 0.7);
        scale -= 0.15;
      }
      if (dataUrl.length > MAX_IMAGE_DATA_URL_CHARS) {
        showToast('圖片壓縮後仍太大，請改用較小的截圖', 'error');
        return;
      }
      currentUploadedMime = dataUrl.startsWith('data:image/webp') ? 'image/webp' : 'image/jpeg';
      currentUploadedBase64 = dataUrl.split(',')[1] || '';
      const previewImg = document.getElementById('upload-preview-img');
      if (previewImg) previewImg.src = dataUrl;
      document.getElementById('upload-placeholder')?.classList.add('hidden');
      document.getElementById('upload-preview-wrap')?.classList.remove('hidden');
      showToast('圖片已壓縮載入完成', 'success');
    };
    img.src = e.target.result;
  };
  reader.readAsDataURL(targetFile);
}

// Clear Confirm Modal Controls

// Free-tier AI quota is tiny (~5 image / ~20 text parses a day), so count
// every Worker call locally and warn before burning past the estimate.
const AI_USAGE_KEY = 'shopping_ai_usage_v1';
const AI_IMAGE_DAILY_LIMIT = 5;
const AI_TEXT_DAILY_LIMIT = 20;

function todayKey() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function loadAiUsage() {
  try {
    const parsed = JSON.parse(localStorage.getItem(AI_USAGE_KEY) || 'null');
    if (parsed && parsed.date === todayKey()) {
      return { date: parsed.date, image: Number(parsed.image) || 0, text: Number(parsed.text) || 0 };
    }
  } catch (e) {}
  return { date: todayKey(), image: 0, text: 0 };
}

function countAiUsage(isImage) {
  const usage = loadAiUsage();
  if (isImage) usage.image += 1;
  else usage.text += 1;
  try { localStorage.setItem(AI_USAGE_KEY, JSON.stringify(usage)); } catch (e) {}
  renderAiUsage();
  return usage;
}

function renderAiUsage() {
  const el = document.getElementById('ai-usage-text');
  if (!el) return;
  const usage = loadAiUsage();
  el.textContent = `今日 AI 解析：圖片 ${usage.image}／約 ${AI_IMAGE_DAILY_LIMIT}、文字 ${usage.text}／約 ${AI_TEXT_DAILY_LIMIT}（免費額度估算）`;
}

function setStepActive(step) {
  [1, 2, 3].forEach((n) => {
    const el = document.getElementById(`step-${n}`);
    if (!el) return;
    if (n < step) el.className = 'px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700 font-medium';
    else if (n === step) el.className = 'px-2.5 py-1 rounded-full bg-indigo-600 text-white font-semibold';
    else el.className = 'px-2.5 py-1 rounded-full bg-stone-100 text-stone-400';
  });
}

async function runAiAutoParse() {
  const urlVal = document.getElementById('input-source-url').value.trim();
  const textVal = document.getElementById('input-raw-text').value.trim();
  const statusEl = document.getElementById('ai-status-text');
  const sourcesBox = document.getElementById('grounding-sources-box');
  const sourcesList = document.getElementById('grounding-sources-list');
  const btn = document.getElementById('ai-parse-btn');

  if (!urlVal && !textVal && !currentUploadedBase64) {
    showToast('請先貼上網址、貼文內文或上傳圖片再進行解析', 'error');
    return;
  }

  const isImageParse = Boolean(currentUploadedBase64);
  const usageBefore = loadAiUsage();
  if ((isImageParse && usageBefore.image >= AI_IMAGE_DAILY_LIMIT) ||
      (!isImageParse && usageBefore.text >= AI_TEXT_DAILY_LIMIT)) {
    const kind = isImageParse ? '圖片' : '文字';
    const limit = isImageParse ? AI_IMAGE_DAILY_LIMIT : AI_TEXT_DAILY_LIMIT;
    if (!confirm(`今日${kind}解析已達約 ${limit} 次的免費額度估算，再解析可能會失敗或產生費用。要繼續嗎？`)) {
      return;
    }
  }

  btn.disabled = true;
  sourcesBox.classList.add('hidden');
  sourcesList.innerHTML = '';
  setStepActive(1);
  statusEl.textContent = '步驟 1/3：正在讀取圖片與文字素材...';

  const promptText = `你是一個專業的日本與台灣旅遊採購整理助理。請使用 Google Search 連網搜尋查證以下提供的連結、貼文內文或圖片內容，找出真實的品牌、品項、官方日/英名稱、參考日幣價格與分店地址。
來源網址：${urlVal || '無'}
補充文字/關鍵字：${textVal || '無'}

重要規則：
1. 絕對不可編造不存在的品牌、品項或地址。如果僅憑網址（例如 Threads 反爬蟲）且沒有足夠線索導致查無真實商品資訊，請將 "insufficientInfo" 設為 true。
2. 若有查證到真實資訊，請以繁體中文撰寫 description 與 recommend。
3. category 只能是以下之一：藥妝、伴手禮、美食、雜貨、服飾、其他。
4. 請只輸出合法的 JSON 物件（不要包含 Markdown 標記）：
{
  "insufficientInfo": boolean,
  "reason": "",
  "category": "藥妝|伴手禮|美食|雜貨|服飾|其他",
  "brandZh": "", "brandJa": "", "brandEn": "",
  "itemZh": "", "itemJa": "", "itemEn": "",
  "priceJpy": null,
  "description": "", "recommend": "",
  "branchZh": "", "branchJa": "", "branchEn": "",
  "mapsQuery": "", "imageUrl": "",
  "lat": null, "lng": null
}`;

  const parts = [{ text: promptText }];
  if (currentUploadedBase64) {
    parts.push({ inlineData: { mimeType: currentUploadedMime || 'image/jpeg', data: currentUploadedBase64 } });
  }

  try {
    setStepActive(2);
    statusEl.textContent = '步驟 2/3：正在呼叫 Google Search Grounding 連網搜尋查證...';
    let usedFallback = false;
    countAiUsage(isImageParse);
    let response = await fetch(WORKER_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        tools: [{ google_search: {} }],
      }),
    });

    // 若遇到 429 免費搜尋額度上限，自動降級移除 google_search 改用純圖片/文字辨識
    if (response.status === 429) {
      usedFallback = true;
      statusEl.textContent = '步驟 2/3：連網搜尋額度已達上限 (429)，自動改用純圖片／文字辨識...';
      countAiUsage(isImageParse);
      response = await fetch(WORKER_API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
        }),
      });
    }

    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }

    const data = await response.json();
    const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
    const cleaned = rawText.replace(/```json/gi, '').replace(/```/g, '').trim();
    const jsonStart = cleaned.indexOf('{');
    const jsonEnd = cleaned.lastIndexOf('}');
    if (jsonStart === -1 || jsonEnd <= jsonStart) throw new Error('AI 回覆不是 JSON');
    const parsed = JSON.parse(cleaned.slice(jsonStart, jsonEnd + 1));

    if (parsed.insufficientInfo) {
      setStepActive(1);
      statusEl.textContent = `線索不足：${parsed.reason || '無法從目前素材確認真實商品資訊，請補充內文或截圖。'}`;
      showToast('線索不足，請補充貼文內文或上傳截圖', 'error');
      return;
    }

    setStepActive(3);
    if (parsed.category) document.getElementById('form-category').value = parsed.category;
    if (parsed.brandZh) document.getElementById('form-brand-zh').value = parsed.brandZh;
    if (parsed.brandJa) document.getElementById('form-brand-ja').value = parsed.brandJa;
    if (parsed.brandEn) document.getElementById('form-brand-en').value = parsed.brandEn;
    if (parsed.itemZh) document.getElementById('form-item-zh').value = parsed.itemZh;
    if (parsed.itemJa) document.getElementById('form-item-ja').value = parsed.itemJa;
    if (parsed.itemEn) document.getElementById('form-item-en').value = parsed.itemEn;
    if (parsed.priceJpy != null && !isNaN(Number(parsed.priceJpy))) {
      document.getElementById('form-price-jpy').value = parsed.priceJpy;
    }
    if (parsed.description) document.getElementById('form-desc').value = parsed.description;
    if (parsed.recommend) document.getElementById('form-recommend').value = parsed.recommend;
    if (parsed.branchZh) document.getElementById('form-branch-zh').value = parsed.branchZh;
    if (parsed.branchJa) document.getElementById('form-branch-ja').value = parsed.branchJa;
    if (parsed.branchEn) document.getElementById('form-branch-en').value = parsed.branchEn;
    if (parsed.mapsQuery) document.getElementById('form-maps-query').value = parsed.mapsQuery;
    if (parsed.lat != null) document.getElementById('form-lat').value = parsed.lat;
    if (parsed.lng != null) document.getElementById('form-lng').value = parsed.lng;
    if (parsed.imageUrl && !currentUploadedBase64 && safeHttpUrl(parsed.imageUrl)) {
      document.getElementById('form-image-url').value = parsed.imageUrl;
    }

    const chunks = data?.candidates?.[0]?.groundingMetadata?.groundingChunks || [];
    if (chunks.length > 0) {
      sourcesList.innerHTML = chunks
        .filter((c) => safeHttpUrl(c.web?.uri))
        .slice(0, 5)
        .map((c) => `<li><a href="${escapeHtml(c.web.uri)}" target="_blank" rel="noopener noreferrer" class="underline">${escapeHtml(c.web.title || c.web.uri)}</a></li>`)
        .join('');
      if (sourcesList.innerHTML) sourcesBox.classList.remove('hidden');
    }

    if (usedFallback) {
      statusEl.textContent = '已自動改用純圖片／文字辨識完成！請確認欄位（特別是價格與分店）後儲存。';
      showToast('已自動改用純圖片／文字辨識完成！', 'success');
    } else {
      statusEl.textContent = '已完成連網搜尋與解析！請確認下方欄位後點擊「儲存到圖鑑」。';
      showToast('AI 連網搜尋解析完成！', 'success');
    }
  } catch (err) {
    console.error('AI parse error:', err);
    statusEl.textContent = `解析失敗（${err.message || '未知錯誤'}），請稍後重試或手動填寫。`;
    showToast(`解析失敗：${err.message || '未知錯誤'}`, 'error');
  } finally {
    btn.disabled = false;
    renderAiUsage();
  }
}
