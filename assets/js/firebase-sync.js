import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-app.js";
import { getAuth, signInAnonymously, signInWithCustomToken } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-auth.js";
import { getFirestore, doc, setDoc, deleteDoc, onSnapshot, collection } from "https://www.gstatic.com/firebasejs/11.6.1/firebase-firestore.js";

// Data layout is unchanged from the original app, so existing Firestore
// documents stay reachable: artifacts/{appId}/users/{uid}/items|groupNotes
// and artifacts/{appId}/public/data/rooms_{roomCode}[_notes].
const appId = typeof __app_id !== 'undefined' && __app_id
  ? __app_id
  : (window.FIREBASE_APP_ID || 'default-app-id');
let db = null;
let auth = null;
let currentUserId = null;
let currentRoomId = null;
let pendingRoomId = undefined; // room requested before auth finished
let activeUnsubscribe = null;
let activeNotesUnsubscribe = null;

// status: 'unconfigured' | 'connecting' | 'connected' | 'error'
window.cloudState = { status: 'unconfigured', configured: false, connected: false, roomId: null };

function setCloudState(patch) {
  Object.assign(window.cloudState, patch);
  window.cloudState.connected = window.cloudState.status === 'connected';
  window.cloudState.roomId = currentRoomId;
}

function getActiveCollectionRef() {
  if (!db || !currentUserId) return null;
  if (currentRoomId) {
    return collection(db, 'artifacts', appId, 'public', 'data', `rooms_${currentRoomId}`);
  }
  return collection(db, 'artifacts', appId, 'users', currentUserId, 'items');
}

function getActiveDocRef(itemId) {
  if (!db || !currentUserId) return null;
  if (currentRoomId) {
    return doc(db, 'artifacts', appId, 'public', 'data', `rooms_${currentRoomId}`, itemId);
  }
  return doc(db, 'artifacts', appId, 'users', currentUserId, 'items', itemId);
}

function getActiveGroupNotesCollectionRef() {
  if (!db || !currentUserId) return null;
  if (currentRoomId) {
    return collection(db, 'artifacts', appId, 'public', 'data', `rooms_${currentRoomId}_notes`);
  }
  return collection(db, 'artifacts', appId, 'users', currentUserId, 'groupNotes');
}

function getActiveGroupNoteDocRef(noteId) {
  if (!db || !currentUserId) return null;
  if (currentRoomId) {
    return doc(db, 'artifacts', appId, 'public', 'data', `rooms_${currentRoomId}_notes`, noteId);
  }
  return doc(db, 'artifacts', appId, 'users', currentUserId, 'groupNotes', noteId);
}

async function cloudWrite(label, fn) {
  try {
    await fn();
    return true;
  } catch (e) {
    console.error(`${label} failed:`, e);
    if (window.showToast) showToast(`${label}失敗，資料目前只存在本機`, 'error');
    return false;
  }
}

window.cloudSaveItem = async (item) => {
  const ref = getActiveDocRef(item.id);
  if (!ref) return false;
  return cloudWrite('雲端儲存', () => setDoc(ref, item));
};

window.cloudDeleteItem = async (id) => {
  const ref = getActiveDocRef(id);
  if (!ref) return false;
  return cloudWrite('雲端刪除', () => deleteDoc(ref));
};

window.cloudSaveGroupNote = async (groupNote) => {
  const ref = getActiveGroupNoteDocRef(groupNote.id);
  if (!ref) return false;
  return cloudWrite('雲端儲存筆記', () => setDoc(ref, groupNote));
};

window.cloudDeleteGroupNote = async (noteId) => {
  const ref = getActiveGroupNoteDocRef(noteId);
  if (!ref) return false;
  return cloudWrite('雲端刪除筆記', () => deleteDoc(ref));
};

// Remember the last shared room on this device so reopening the page
// rejoins it instead of silently dropping back to personal mode.
const LAST_ROOM_KEY = 'shopping_last_room_v1';
function rememberRoom(roomCode) {
  try {
    if (roomCode) localStorage.setItem(LAST_ROOM_KEY, roomCode);
    else localStorage.removeItem(LAST_ROOM_KEY);
  } catch (e) {}
}
function storedRoom() {
  try { return localStorage.getItem(LAST_ROOM_KEY) || null; } catch (e) { return null; }
}

window.cloudCopyPrivateToCurrentRoom = async () => {
  if (!db || !currentUserId || !currentRoomId) return 0;
  const privateItems = Array.isArray(window.lastPrivateItems) ? window.lastPrivateItems : [];
  const privateNotes = Array.isArray(window.lastPrivateGroupNotes) ? window.lastPrivateGroupNotes : [];
  let count = 0;
  for (const item of privateItems) {
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', `rooms_${currentRoomId}`, item.id), item);
      count++;
    } catch (e) {
      console.error('Copy to room failed:', e);
    }
  }
  for (const note of privateNotes) {
    try {
      await setDoc(doc(db, 'artifacts', appId, 'public', 'data', `rooms_${currentRoomId}_notes`, note.id), note);
    } catch (e) {
      console.error('Copy group note to room failed:', e);
    }
  }
  return count;
};

function subscribeActiveCollection() {
  if (activeUnsubscribe) {
    activeUnsubscribe();
    activeUnsubscribe = null;
  }
  if (activeNotesUnsubscribe) {
    activeNotesUnsubscribe();
    activeNotesUnsubscribe = null;
  }
  const colRef = getActiveCollectionRef();
  const notesColRef = getActiveGroupNotesCollectionRef();
  if (!colRef) return;

  const statusEl = document.getElementById('sync-status-text');
  const roomLabel = document.getElementById('share-room-label');
  const roomBadge = document.getElementById('current-room-badge');
  const leaveBtn = document.getElementById('leave-room-btn');
  const shareBox = document.getElementById('share-link-box');
  const shareInput = document.getElementById('share-link-input');

  if (currentRoomId) {
    if (statusEl) statusEl.textContent = `採購清單・中日英對照圖鑑｜多人同步中（房間：${currentRoomId}）`;
    if (roomLabel) roomLabel.textContent = `房間：${currentRoomId}`;
    if (roomBadge) {
      roomBadge.textContent = `多人共享：${currentRoomId}`;
      roomBadge.className = 'px-2 py-0.5 rounded-full bg-sky-100 text-sky-800 font-semibold';
    }
    if (leaveBtn) leaveBtn.classList.remove('hidden');
    if (shareBox && shareInput) {
      shareInput.value = `${window.location.origin}${window.location.pathname}?room=${encodeURIComponent(currentRoomId)}`;
      shareBox.classList.remove('hidden');
    }
  } else {
    if (statusEl) statusEl.textContent = '採購清單・中日英對照圖鑑｜已開啟跨裝置雲端同步（個人模式）';
    if (roomLabel) roomLabel.textContent = '分享';
    if (roomBadge) {
      roomBadge.textContent = '個人模式';
      roomBadge.className = 'px-2 py-0.5 rounded-full bg-stone-200 text-stone-700 font-semibold';
    }
    if (leaveBtn) leaveBtn.classList.add('hidden');
    if (shareBox) shareBox.classList.add('hidden');
  }

  const subscribedRoomId = currentRoomId;
  activeUnsubscribe = onSnapshot(
    colRef,
    (snapshot) => {
      if (subscribedRoomId !== currentRoomId) return; // stale subscription
      const cloudItems = [];
      snapshot.forEach((d) => cloudItems.push(d.data()));
      if (!currentRoomId) {
        window.lastPrivateItems = cloudItems;
      }
      window.applyCloudItems(cloudItems);
    },
    (err) => {
      console.error('Snapshot error:', err);
      setCloudState({ status: 'error' });
      if (statusEl) statusEl.textContent = '採購清單・中日英對照圖鑑｜雲端同步中斷，目前顯示本機資料';
      if (window.showToast) showToast('雲端同步中斷，請檢查網路或 Firestore 權限', 'error');
    }
  );

  if (notesColRef) {
    activeNotesUnsubscribe = onSnapshot(
      notesColRef,
      (snapshot) => {
        if (subscribedRoomId !== currentRoomId) return;
        const cloudNotes = [];
        snapshot.forEach((d) => cloudNotes.push(d.data()));
        cloudNotes.sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
        if (!currentRoomId) {
          window.lastPrivateGroupNotes = cloudNotes;
        }
        if (window.applyCloudGroupNotes) {
          window.applyCloudGroupNotes(cloudNotes);
        }
      },
      (err) => {
        console.error('Group notes snapshot error:', err);
      }
    );
  }
}

// Returns true when the switch was accepted (connected now, or queued
// until auth finishes). Returns false when cloud is unavailable, so the
// UI never claims a room connection that does not exist.
window.switchCloudRoom = (roomCode) => {
  if (!window.cloudState.configured) return false;
  const nextRoomId = roomCode ? String(roomCode).trim().toUpperCase() : null;
  rememberRoom(nextRoomId);
  if (window.cloudState.status === 'connecting') {
    pendingRoomId = nextRoomId;
    return true;
  }
  if (window.cloudState.status !== 'connected') return false;
  currentRoomId = nextRoomId;
  setCloudState({});
  const url = new URL(window.location.href);
  if (currentRoomId) {
    url.searchParams.set('room', currentRoomId);
  } else {
    url.searchParams.delete('room');
  }
  window.history.replaceState({}, '', url.toString());
  // Show this mode's local copy immediately; the cloud snapshot replaces it.
  // Private and room copies are stored under separate keys, so an empty
  // room cannot wipe the private list.
  if (window.reloadLocalState) reloadLocalState();
  subscribeActiveCollection();
  return true;
};

async function initCloudSync() {
  const statusEl = document.getElementById('sync-status-text');
  const userIdEl = document.getElementById('display-user-id');

  const injected = typeof __firebase_config !== 'undefined' ? __firebase_config : null;
  const rawConfig = injected || window.FIREBASE_CONFIG || null;

  if (!rawConfig) {
    setCloudState({ status: 'unconfigured', configured: false });
    if (statusEl) statusEl.textContent = '採購清單・中日英對照圖鑑｜本機模式（Firebase 尚未設定，資料只存在這台裝置）';
    if (userIdEl) userIdEl.textContent = '本機模式';
    return;
  }

  setCloudState({ status: 'connecting', configured: true });
  if (statusEl) statusEl.textContent = '採購清單・中日英對照圖鑑｜正在連線雲端同步...';

  try {
    const firebaseConfig = typeof rawConfig === 'string' ? JSON.parse(rawConfig) : rawConfig;

    const app = initializeApp(firebaseConfig);
    auth = getAuth(app);
    db = getFirestore(app);

    if (typeof __initial_auth_token !== 'undefined' && __initial_auth_token) {
      await signInWithCustomToken(auth, __initial_auth_token);
    } else {
      await signInAnonymously(auth);
    }

    currentUserId = auth.currentUser?.uid || null;
    if (!currentUserId) throw new Error('登入後沒有 uid');
    if (userIdEl) userIdEl.textContent = currentUserId;

    const params = new URLSearchParams(window.location.search);
    const urlRoom = params.get('room');
    // Priority: a switch queued while connecting, then ?room=, then the
    // room remembered on this device.
    const roomParam = pendingRoomId !== undefined ? pendingRoomId : (urlRoom || storedRoom());
    pendingRoomId = undefined;
    if (roomParam) {
      currentRoomId = String(roomParam).trim().toUpperCase();
      rememberRoom(currentRoomId);
      const roomInput = document.getElementById('room-code-input');
      if (roomInput) roomInput.value = currentRoomId;
      if (!urlRoom) {
        const url = new URL(window.location.href);
        url.searchParams.set('room', currentRoomId);
        window.history.replaceState({}, '', url.toString());
      }
      setCloudState({});
      if (window.reloadLocalState) reloadLocalState();
    }

    setCloudState({ status: 'connected' });
    subscribeActiveCollection();
  } catch (err) {
    console.error('initCloudSync failed:', err);
    setCloudState({ status: 'error' });
    if (statusEl) statusEl.textContent = '採購清單・中日英對照圖鑑｜雲端連線失敗，目前為本機模式';
    if (userIdEl) userIdEl.textContent = '連線失敗（本機模式）';
  }
}

initCloudSync();
