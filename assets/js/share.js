function openClearConfirmModal() {
  document.getElementById('clear-confirm-modal')?.classList.remove('hidden');
}

function closeClearConfirmModal() {
  document.getElementById('clear-confirm-modal')?.classList.add('hidden');
}

function confirmClearAllItems() {
  items = [];
  window.items = items;
  selectedIds.clear();
  updateSelectionBar();
  saveItemsToStorage();
  renderCards();
  closeClearConfirmModal();
  showToast('已清空目前畫面與本機暫存', 'info');
}

// Share Modal Controls
function openShareModal() {
  document.getElementById('share-modal').classList.remove('hidden');
}
function closeShareModal() {
  document.getElementById('share-modal').classList.add('hidden');
}
function joinOrCreateRoom() {
  const cleaned = document.getElementById('room-code-input').value.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  if (!cleaned) return showToast('請輸入英數字組成的房間代碼', 'error');
  document.getElementById('room-code-input').value = cleaned;
  if (!window.cloudState?.configured) {
    return showToast('Firebase 尚未設定，目前是本機模式，無法加入共享房間', 'error');
  }
  const ok = window.switchCloudRoom && window.switchCloudRoom(cleaned);
  if (ok) showToast(`正在連線共享房間：${cleaned}`, 'success');
  else showToast('雲端尚未連線完成，請稍後再試', 'error');
}
function createRandomRoom() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  const rand = new Uint32Array(8);
  crypto.getRandomValues(rand);
  for (let i = 0; i < 8; i++) code += chars.charAt(rand[i] % chars.length);
  document.getElementById('room-code-input').value = code;
  joinOrCreateRoom();
}
function leaveRoomToPrivate() {
  document.getElementById('room-code-input').value = '';
  if (window.cloudState?.configured && window.switchCloudRoom) {
    window.switchCloudRoom(null);
    showToast('已切回個人模式', 'info');
  } else {
    showToast('目前是本機模式，沒有加入任何房間', 'info');
  }
}
async function importPrivateItemsToRoom() {
  if (!window.cloudState?.connected || !window.cloudState?.roomId) {
    return showToast('請先加入共享房間，再匯入個人資料', 'error');
  }
  if (!window.cloudCopyPrivateToCurrentRoom) return;
  const count = await window.cloudCopyPrivateToCurrentRoom();
  if (count > 0) {
    showToast(`已成功將 ${count} 筆個人資料匯入此房間！`, 'success');
  } else {
    showToast('個人模式目前沒有可匯入的資料', 'info');
  }
}
function copyShareLink() {
  const input = document.getElementById('share-link-input');
  if (!input || !input.value) return;
  input.select();
  input.setSelectionRange(0, 99999);
  try {
    document.execCommand('copy');
    showToast('已複製分享連結！', 'success');
  } catch (e) {
    showToast('複製失敗，請手動選取網址複製', 'error');
  }
}
