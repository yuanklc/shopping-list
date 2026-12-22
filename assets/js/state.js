const STORAGE_KEY = 'shopping_catalog_v1';
const GROUP_NOTES_KEY = 'shopping_group_notes_v1';
const RATE_STORAGE_KEY = 'shopping_jpy_rate_v1';
// Uploaded photos are stored as base64 data URLs inside each item.
// Cap one image's data URL so a single item stays far below Firestore's
// 1 MiB document limit and localStorage (~5 MB per origin) lasts longer.
const MAX_IMAGE_DATA_URL_CHARS = 240000;
const WORKER_API_URL = 'https://shopping-ai-proxy.a3404628.workers.dev/';
const CATEGORIES = ['全部', '藥妝', '伴手禮', '美食', '雜貨', '服飾', '其他', '待解析素材'];
const BASE_COORDS = {
  shinjuku: { lat: 35.6896, lng: 139.7006, label: '新宿站' },
  shibuya: { lat: 35.6580, lng: 139.7016, label: '澀谷站' },
  taipei: { lat: 25.0478, lng: 121.5170, label: '台北車站' },
};

let items = [];
let groupNotes = [];
let leafletMap = null;
window.items = items;
let userGpsCoords = null;
let activeCategory = '全部';
let showFavoritesOnly = false;
let showUnboughtOnly = false;
let jpyToTwdRate = 0.215;
let selectedIds = new Set();
let expandedNoteIds = new Set();
let draggedNoteId = null;
let draggedGroupItem = null; // { groupId, itemId }
let touchDragState = null;   // 手機/平板觸控拖移狀態
let currentUploadedBase64 = '';
let currentUploadedMime = '';
let currentImportMode = 'url';

function loadItemsFromStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        items = parsed;
        window.items = items;
        return;
      }
    }
  } catch (e) {}
  items = [];
  window.items = items;
}

// Private list and each shared room keep separate local copies, so joining
// an empty room can never overwrite the private list stored on this device.
function itemsStorageKey() {
  const roomId = window.cloudState?.roomId;
  return roomId ? `shopping_room_${roomId}_v1` : STORAGE_KEY;
}
function groupNotesStorageKey() {
  const roomId = window.cloudState?.roomId;
  return roomId ? `shopping_room_${roomId}_notes_v1` : GROUP_NOTES_KEY;
}

let storageWarnedAt = 0;
function saveToStorage(key, value, label) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (e) {
    console.error('localStorage save failed:', e);
    const now = Date.now();
    if (now - storageWarnedAt > 10000) {
      storageWarnedAt = now;
      showToast(`${label}存不進本機空間（可能圖片太多），請先用「備份」匯出 JSON`, 'error');
    }
    return false;
  }
}

function saveItemsToStorage() {
  return saveToStorage(itemsStorageKey(), items, '清單');
}

function loadGroupNotesFromStorage() {
  try {
    const raw = localStorage.getItem(GROUP_NOTES_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        groupNotes = parsed;
        return;
      }
    }
  } catch (e) {}
  groupNotes = [];
}

function saveGroupNotesToStorage() {
  return saveToStorage(groupNotesStorageKey(), groupNotes, '群組筆記');
}

// Reload the local copy that belongs to the current mode (private / room).
// Called when leaving a room or when cloud is unavailable.
function reloadLocalState() {
  try {
    const rawItems = localStorage.getItem(itemsStorageKey());
    items = rawItems ? (JSON.parse(rawItems) || []) : [];
    if (!Array.isArray(items)) items = [];
  } catch (e) { items = []; }
  window.items = items;
  try {
    const rawNotes = localStorage.getItem(groupNotesStorageKey());
    groupNotes = rawNotes ? (JSON.parse(rawNotes) || []) : [];
    if (!Array.isArray(groupNotes)) groupNotes = [];
  } catch (e) { groupNotes = []; }
  selectedIds.clear();
  updateSelectionBar();
  renderCards();
}

// First cloud connect on a device that already has a local private list:
// an empty cloud snapshot must not wipe it. Upload the local copy once
// (flagged), after which empty snapshots apply normally (real deletions).
function cloudMigrated(kind) {
  try { return localStorage.getItem(`shopping_cloud_migrated_${kind}_v1`) === '1'; } catch (e) { return false; }
}
function markCloudMigrated(kind) {
  try { localStorage.setItem(`shopping_cloud_migrated_${kind}_v1`, '1'); } catch (e) {}
}

window.applyCloudItems = (cloudItems) => {
  const next = Array.isArray(cloudItems) ? cloudItems : [];
  const privateMode = !window.cloudState?.roomId;
  if (privateMode && next.length === 0 && items.length > 0 && !cloudMigrated('items')) {
    markCloudMigrated('items');
    items.forEach((it) => window.cloudSaveItem && window.cloudSaveItem(it));
    showToast(`已把本機 ${items.length} 筆項目上傳到雲端同步`, 'success');
    renderCards();
    return;
  }
  if (privateMode && next.length > 0) markCloudMigrated('items');
  items = next;
  window.items = items;
  saveItemsToStorage();
  renderCards();
};

window.applyCloudGroupNotes = (cloudNotes) => {
  const next = Array.isArray(cloudNotes) ? cloudNotes : [];
  const privateMode = !window.cloudState?.roomId;
  if (privateMode && next.length === 0 && groupNotes.length > 0 && !cloudMigrated('notes')) {
    markCloudMigrated('notes');
    groupNotes.forEach((g) => window.cloudSaveGroupNote && window.cloudSaveGroupNote(g));
    return;
  }
  groupNotes = next;
  saveGroupNotesToStorage();
  if (!document.getElementById('notes-modal')?.classList.contains('hidden')) {
    renderNotesList();
  }
};

// ---- JSON backup (items + group notes of the current mode) ----
function exportBackupJson() {
  const payload = {
    app: 'shopping-list',
    version: 1,
    exportedAt: new Date().toISOString(),
    roomId: window.cloudState?.roomId || null,
    items,
    groupNotes,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shopping-list-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  showToast(`已匯出備份（${items.length} 筆項目、${groupNotes.length} 筆群組筆記）`, 'success');
}

function importBackupJson(event) {
  const file = event.target.files?.[0];
  event.target.value = '';
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(String(reader.result || ''));
      const nextItems = Array.isArray(data) ? data : data.items;
      const nextNotes = Array.isArray(data?.groupNotes) ? data.groupNotes : [];
      if (!Array.isArray(nextItems)) throw new Error('格式不符');
      items = nextItems;
      window.items = items;
      groupNotes = nextNotes;
      saveItemsToStorage();
      saveGroupNotesToStorage();
      if (window.cloudState?.connected) {
        items.forEach((it) => window.cloudSaveItem && window.cloudSaveItem(it));
        groupNotes.forEach((g) => window.cloudSaveGroupNote && window.cloudSaveGroupNote(g));
      }
      selectedIds.clear();
      updateSelectionBar();
      renderCards();
      showToast(`已匯入備份（${items.length} 筆項目、${groupNotes.length} 筆群組筆記）`, 'success');
    } catch (e) {
      console.error('Import backup failed:', e);
      showToast('匯入失敗：不是有效的備份 JSON', 'error');
    }
  };
  reader.readAsText(file);
}
