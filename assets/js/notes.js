let editingGroupNoteId = null;

function resetNoteEditor() {
  editingGroupNoteId = null;
  const titleInput = document.getElementById('group-note-title-input');
  const contentInput = document.getElementById('batch-note-input');
  if (titleInput) titleInput.value = '';
  if (contentInput) contentInput.value = '';
  const heading = document.getElementById('notes-editor-heading');
  if (heading) heading.innerHTML = '將已勾選的 <span id="notes-selected-count">0</span> 張卡片建立為一筆群組筆記：';
  const saveBtn = document.getElementById('notes-save-btn');
  if (saveBtn) saveBtn.textContent = '建立群組筆記';
  document.getElementById('notes-cancel-edit-btn')?.classList.add('hidden');
}

function openNotesDrawer() {
  resetNoteEditor();
  document.getElementById('notes-editor-section')?.classList.add('hidden');
  renderNotesList();
  document.getElementById('notes-modal')?.classList.remove('hidden');
}

function openNotesModalForSelected() {
  resetNoteEditor();
  const countEl = document.getElementById('notes-selected-count');
  if (countEl) countEl.textContent = selectedIds.size;
  document.getElementById('notes-editor-section')?.classList.toggle('hidden', selectedIds.size === 0);
  renderNotesList();
  document.getElementById('notes-modal')?.classList.remove('hidden');
}

function editGroupNote(groupId) {
  const group = groupNotes.find((g) => g.id === groupId);
  if (!group) return;
  editingGroupNoteId = groupId;
  document.getElementById('group-note-title-input').value = group.title || '';
  document.getElementById('batch-note-input').value = group.content || '';
  const heading = document.getElementById('notes-editor-heading');
  if (heading) heading.textContent = '編輯群組筆記（標題與說明，地點清單不變）：';
  const saveBtn = document.getElementById('notes-save-btn');
  if (saveBtn) saveBtn.textContent = '儲存修改';
  document.getElementById('notes-cancel-edit-btn')?.classList.remove('hidden');
  document.getElementById('notes-editor-section')?.classList.remove('hidden');
  document.getElementById('group-note-title-input')?.focus();
}

function cancelEditGroupNote() {
  resetNoteEditor();
  document.getElementById('notes-editor-section')?.classList.add('hidden');
}

function togglePinGroupNote(groupId) {
  const group = groupNotes.find((g) => g.id === groupId);
  if (!group) return;
  group.pinned = !group.pinned;
  saveGroupNotesToStorage();
  if (window.cloudSaveGroupNote) window.cloudSaveGroupNote(group);
  renderNotesList();
  showToast(group.pinned ? '已置頂該筆筆記' : '已取消置頂', 'info');
}

function copyGroupNoteText(groupId) {
  const group = groupNotes.find((g) => g.id === groupId);
  if (!group) return;
  const linkedItems = (group.itemIds || [])
    .map((id) => items.find((i) => i.id === id))
    .filter(Boolean);
  const lines = [`【${group.title}】`];
  if (group.content) lines.push(group.content);
  linkedItems.forEach((it, idx) => {
    const status = it.purchased ? '[已買]' : '[未買]';
    const price = it.priceJpy ? ` ¥${Number(it.priceJpy).toLocaleString()}` : '';
    const branch = it.branch?.zh ? `｜分店：${it.branch.zh}` : '';
    lines.push(`${idx + 1}. ${status} ${it.brand?.zh || ''} - ${it.item?.zh || ''}${price}${branch}`);
  });
  const text = lines.join('\n');
  const done = () => showToast('已複製行程文字', 'success');
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(done).catch(() => showToast('複製失敗，請手動複製', 'error'));
    return;
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand('copy');
    done();
  } catch (e) {
    showToast('複製失敗，請手動複製', 'error');
  }
  document.body.removeChild(textarea);
}

function closeNotesModal() {
  document.getElementById('notes-modal')?.classList.add('hidden');
}

function exportPlainTextList() {
  if (items.length === 0) {
    showToast('目前沒有可匯出的項目', 'info');
    return;
  }
  const lines = items.map((it, idx) => {
    const status = it.purchased ? '[已買]' : '[未買]';
    const price = it.priceJpy ? ` ¥${Number(it.priceJpy).toLocaleString()}` : '';
    const branch = it.branch?.zh ? `｜分店：${it.branch.zh}` : '';
    return `${idx + 1}. ${status} ${it.brand?.zh || ''} - ${it.item?.zh || ''}${price}${branch}`;
  });
  const text = lines.join('\n');
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  textarea.select();
  try {
    document.execCommand('copy');
    showToast('已複製純文字採購清單！', 'success');
  } catch (e) {
    showToast('複製失敗，請手動匯出', 'error');
  }
  document.body.removeChild(textarea);
}

function loadExchangeRate() {
  try {
    const saved = localStorage.getItem(RATE_STORAGE_KEY);
    if (saved && !isNaN(Number(saved)) && Number(saved) > 0) {
      jpyToTwdRate = Number(saved);
    }
  } catch (e) {}
  const input = document.getElementById('jpy-rate-input');
  if (input) input.value = jpyToTwdRate;
}

function onExchangeRateChange() {
  const val = parseFloat(document.getElementById('jpy-rate-input').value);
  if (!isNaN(val) && val > 0) {
    jpyToTwdRate = val;
    try { localStorage.setItem(RATE_STORAGE_KEY, String(val)); } catch (e) {}
    renderCards();
    showToast(`已更新匯率為 1 JPY = ${val} TWD`, 'info');
  }
}

function saveGroupNote() {
  const titleInput = document.getElementById('group-note-title-input');
  const contentInput = document.getElementById('batch-note-input');
  const title = titleInput.value.trim();
  const content = contentInput.value.trim();
  const itemIds = Array.from(selectedIds);

  if (!title) {
    showToast('請輸入群組筆記標題', 'error');
    return;
  }

  if (editingGroupNoteId) {
    const group = groupNotes.find((g) => g.id === editingGroupNoteId);
    if (group) {
      group.title = title;
      group.content = content;
      saveGroupNotesToStorage();
      if (window.cloudSaveGroupNote) window.cloudSaveGroupNote(group);
      showToast(`已儲存筆記「${title}」的修改`, 'success');
    }
    resetNoteEditor();
    document.getElementById('notes-editor-section')?.classList.add('hidden');
    renderNotesList();
    return;
  }

  if (itemIds.length === 0) {
    showToast('請先勾選至少一張卡片', 'error');
    return;
  }

  const newGroup = {
    id: 'gnote-' + Date.now(),
    title,
    content,
    itemIds: [...itemIds],
    pinned: false,
    createdAt: Date.now(),
  };

  groupNotes.unshift(newGroup);
  saveGroupNotesToStorage();
  if (window.cloudSaveGroupNote) window.cloudSaveGroupNote(newGroup);

  resetNoteEditor();
  selectedIds.clear();
  updateSelectionBar();
  document.getElementById('notes-editor-section')?.classList.add('hidden');
  renderNotesList();
  renderCards();
  showToast(`已建立群組筆記「${title}」（共 ${itemIds.length} 個地點）`, 'success');
}

// Add currently selected cards to an existing group note (dedupe).
function addSelectedToGroupNote(groupId) {
  const group = groupNotes.find((g) => g.id === groupId);
  if (!group) return;
  if (!Array.isArray(group.itemIds)) group.itemIds = [];
  const existing = new Set(group.itemIds);
  const toAdd = Array.from(selectedIds).filter((id) => !existing.has(id));
  if (toAdd.length === 0) {
    showToast('勾選的卡片已都在此筆記中', 'info');
    return; // keep selection so another note can be chosen
  }
  group.itemIds.push(...toAdd);
  saveGroupNotesToStorage();
  if (window.cloudSaveGroupNote) window.cloudSaveGroupNote(group);
  selectedIds.clear();
  updateSelectionBar();
  if (!editingGroupNoteId) {
    document.getElementById('notes-editor-section')?.classList.add('hidden');
  }
  renderNotesList();
  renderCards();
  showToast(`已加入 ${toAdd.length} 張卡片到「${group.title}」`, 'success');
}

function deleteGroupNote(groupId) {
  if (editingGroupNoteId === groupId) cancelEditGroupNote();
  const targetGroup = groupNotes.find((g) => g.id === groupId);
  if (targetGroup && Array.isArray(targetGroup.itemIds)) {
    const tag = `[${targetGroup.title}]${targetGroup.content ? ' ' + targetGroup.content : ''}`;
    targetGroup.itemIds.forEach((id) => {
      const item = items.find((i) => i.id === id);
      if (item && item.note) {
        item.note = item.note
          .split('\n')
          .filter((line) => line.trim() !== tag.trim() && line.trim() !== `[${targetGroup.title}]`)
          .join('\n')
          .trim();
        if (window.cloudSaveItem) window.cloudSaveItem(item);
      }
    });
    saveItemsToStorage();
  }

  groupNotes = groupNotes.filter((g) => g.id !== groupId);
  saveGroupNotesToStorage();
  if (window.cloudDeleteGroupNote) window.cloudDeleteGroupNote(groupId);
  renderNotesList();
  renderCards();
  showToast('已刪除該筆群組筆記並清除卡片標籤', 'info');
}

function removeItemFromGroupNote(groupId, itemId) {
  const group = groupNotes.find((g) => g.id === groupId);
  if (!group) return;
  const item = items.find((i) => i.id === itemId);
  if (item && item.note) {
    const tag = `[${group.title}]${group.content ? ' ' + group.content : ''}`;
    item.note = item.note
      .split('\n')
      .filter((line) => line.trim() !== tag.trim() && line.trim() !== `[${group.title}]`)
      .join('\n')
      .trim();
    if (window.cloudSaveItem) window.cloudSaveItem(item);
    saveItemsToStorage();
  }
  group.itemIds = group.itemIds.filter((id) => id !== itemId);
  saveGroupNotesToStorage();
  if (window.cloudSaveGroupNote) window.cloudSaveGroupNote(group);
  renderNotesList();
  renderCards();
}

function clearItemNote(id) {
  const item = items.find((i) => i.id === id);
  if (!item) return;
  item.note = '';
  if (window.cloudSaveItem) window.cloudSaveItem(item);
  saveItemsToStorage();
  renderCards();
  showToast('已清除該卡片的筆記文字', 'info');
}

// 群組筆記內地點排序移動（按鈕 / 拖移共用）
function moveGroupNoteItem(groupId, itemId, direction) {
  const group = groupNotes.find((g) => g.id === groupId);
  if (!group) return;
  const idx = group.itemIds.indexOf(itemId);
  const targetIdx = idx + direction;
  if (idx === -1 || targetIdx < 0 || targetIdx >= group.itemIds.length) return;
  const [moved] = group.itemIds.splice(idx, 1);
  group.itemIds.splice(targetIdx, 0, moved);
  saveGroupNotesToStorage();
  if (window.cloudSaveGroupNote) window.cloudSaveGroupNote(group);
  renderNotesList();
}

// 電腦版 HTML5 Drag & Drop
function handleGroupItemDragStart(event, groupId, itemId) {
  draggedGroupItem = { groupId, itemId };
  event.dataTransfer.effectAllowed = 'move';
  event.currentTarget.classList.add('opacity-50', 'scale-[0.99]');
}

function handleGroupItemDragEnd(event) {
  event.currentTarget.classList.remove('opacity-50', 'scale-[0.99]');
  draggedGroupItem = null;
}

function handleGroupItemDragOver(event, groupId) {
  if (!draggedGroupItem || draggedGroupItem.groupId !== groupId) return;
  event.preventDefault();
  event.dataTransfer.dropEffect = 'move';
}

function handleGroupItemDrop(event, groupId, targetItemId) {
  event.preventDefault();
  if (!draggedGroupItem || draggedGroupItem.groupId !== groupId) return;
  const fromItemId = draggedGroupItem.itemId;
  if (fromItemId === targetItemId) return;
  reorderGroupItem(groupId, fromItemId, targetItemId);
}

function reorderGroupItem(groupId, fromItemId, targetItemId) {
  const group = groupNotes.find((g) => g.id === groupId);
  if (!group) return;
  const fromIdx = group.itemIds.indexOf(fromItemId);
  const toIdx = group.itemIds.indexOf(targetItemId);
  if (fromIdx === -1 || toIdx === -1) return;
  const [moved] = group.itemIds.splice(fromIdx, 1);
  group.itemIds.splice(toIdx, 0, moved);
  saveGroupNotesToStorage();
  if (window.cloudSaveGroupNote) window.cloudSaveGroupNote(group);
  renderNotesList();
  showToast('已更新群組內地點順序', 'info');
}

// 行動裝置 Touch 觸控拖移
function handleGroupItemTouchStart(event, groupId, itemId) {
  const row = event.currentTarget.closest('[data-group-item]');
  if (!row) return;
  touchDragState = {
    groupId,
    itemId,
    row,
    lastTargetId: null,
  };
  row.classList.add('ring-2', 'ring-amber-400', 'bg-amber-50', 'scale-[1.01]', 'shadow-md', 'z-10');
}

function handleGroupItemTouchMove(event) {
  if (!touchDragState) return;
  const touch = event.touches[0];
  if (!touch) return;
  event.preventDefault(); // 防止頁面跟隨捲動
  const el = document.elementFromPoint(touch.clientX, touch.clientY);
  const targetRow = el ? el.closest(`[data-group-id="${touchDragState.groupId}"]`) : null;
  document.querySelectorAll(`[data-group-id="${touchDragState.groupId}"]`).forEach((r) => {
    if (r !== touchDragState.row) r.classList.remove('border-t-2', 'border-amber-500');
  });
  if (targetRow && targetRow !== touchDragState.row) {
    const targetId = targetRow.getAttribute('data-item-id');
    touchDragState.lastTargetId = targetId;
    targetRow.classList.add('border-t-2', 'border-amber-500');
  } else {
    touchDragState.lastTargetId = null;
  }
}

function handleGroupItemTouchEnd() {
  if (!touchDragState) return;
  const { groupId, itemId, row, lastTargetId } = touchDragState;
  row.classList.remove('ring-2', 'ring-amber-400', 'bg-amber-50', 'scale-[1.01]', 'shadow-md', 'z-10');
  document.querySelectorAll(`[data-group-id="${groupId}"]`).forEach((r) => {
    r.classList.remove('border-t-2', 'border-amber-500');
  });
  touchDragState = null;
  if (lastTargetId && lastTargetId !== itemId) {
    reorderGroupItem(groupId, itemId, lastTargetId);
  }
}

// Embedded Map Preview Modal (Single Item Google Maps & Multi-Pin Leaflet Map)
function renderNotesList() {
  const container = document.getElementById('notes-list-container');
  if (!container) return;

  const addHint = document.getElementById('notes-add-hint');
  if (addHint) {
    addHint.textContent = selectedIds.size > 0
      ? `已勾選 ${selectedIds.size} 張卡片：可加入下方任一既有筆記，或在上方建立新筆記。`
      : '勾選卡片後可加入既有筆記，或建立新筆記。';
  }

  if (!groupNotes || groupNotes.length === 0) {
    container.innerHTML = `<div class="py-10 text-center text-xs text-stone-400">尚未建立任何群組筆記。<br/>勾選多張圖鑑卡片後點擊「加入個人筆記」，即可建立並在同一張地圖上預覽所有地點！</div>`;
    return;
  }

  const query = (document.getElementById('notes-search-input')?.value || '').trim().toLowerCase();
  const visibleNotes = [...groupNotes]
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || (b.createdAt || 0) - (a.createdAt || 0))
    .filter((g) => {
      if (!query) return true;
      const itemNames = (g.itemIds || [])
        .map((id) => items.find((i) => i.id === id))
        .filter(Boolean)
        .map((it) => `${it.brand?.zh || ''} ${it.item?.zh || ''}`)
        .join(' ');
      return `${g.title || ''} ${g.content || ''} ${itemNames}`.toLowerCase().includes(query);
    });

  if (visibleNotes.length === 0) {
    container.innerHTML = `<div class="py-10 text-center text-xs text-stone-400">找不到符合「${escapeHtml(query)}」的筆記。</div>`;
    return;
  }

  container.innerHTML = visibleNotes.map((g) => {
    const linkedItems = (g.itemIds || [])
      .map((id) => items.find((i) => i.id === id))
      .filter(Boolean);
    const coordCount = linkedItems.filter(
      (it) => it.lat != null && it.lng != null && !isNaN(Number(it.lat)) && !isNaN(Number(it.lng))
    ).length;
    const boughtCount = linkedItems.filter((it) => it.purchased).length;
    const subtotalJpy = linkedItems.reduce((sum, it) => sum + (Number(it.priceJpy) || 0), 0);

    return `
      <div class="rounded-xl border border-stone-200 bg-white overflow-hidden shadow-sm">
        <div class="px-4 py-3 bg-amber-50/70 border-b border-stone-100 flex flex-wrap items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-sm font-bold text-stone-900 truncate">${g.pinned ? '<span class="text-amber-500" title="已置頂">📌</span> ' : ''}${escapeHtml(g.title)}</div>
            ${g.content ? `<div class="text-xs text-stone-600 mt-0.5">${escapeHtml(g.content)}</div>` : ''}
            <div class="text-[11px] text-stone-500 mt-0.5">已買 ${boughtCount}/${linkedItems.length}${subtotalJpy > 0 ? `・小計 ¥${subtotalJpy.toLocaleString()}` : ''}</div>
          </div>
          <div class="flex flex-wrap items-center gap-1.5 shrink-0">
            ${selectedIds.size > 0 ? `
            <button
              type="button"
              onclick="addSelectedToGroupNote('${escapeJsString(g.id)}')"
              class="px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white text-[11px] font-semibold transition cursor-pointer"
            >
              加入勾選的 ${selectedIds.size} 張
            </button>` : ''}
            <button
              type="button"
              onclick="togglePinGroupNote('${escapeJsString(g.id)}')"
              class="px-2 py-1 rounded-lg ${g.pinned ? 'bg-amber-100 border border-amber-300 text-amber-800' : 'bg-white border border-stone-200 text-stone-500 hover:bg-amber-50'} text-[11px] font-medium transition cursor-pointer"
              title="${g.pinned ? '取消置頂' : '置頂'}"
            >
              ${g.pinned ? '取消置頂' : '置頂'}
            </button>
            <button
              type="button"
              onclick="editGroupNote('${escapeJsString(g.id)}')"
              class="px-2 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-600 text-[11px] font-medium transition cursor-pointer"
            >
              編輯
            </button>
            <button
              type="button"
              onclick="copyGroupNoteText('${escapeJsString(g.id)}')"
              class="px-2 py-1 rounded-lg bg-white border border-stone-200 hover:bg-stone-100 text-stone-600 text-[11px] font-medium transition cursor-pointer"
            >
              複製行程
            </button>
            <button
              type="button"
              onclick="openGroupMapModal('${escapeJsString(g.id)}')"
              class="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-[11px] font-semibold transition cursor-pointer"
            >
              地圖預覽 (${coordCount}/${linkedItems.length})
            </button>
            <button
              type="button"
              onclick="deleteGroupNote('${escapeJsString(g.id)}')"
              class="px-2 py-1 rounded-lg bg-white border border-stone-200 hover:bg-red-50 hover:text-red-600 text-stone-500 text-[11px] font-medium transition cursor-pointer"
            >
              刪除
            </button>
          </div>
        </div>
        <div class="p-3 space-y-1.5 bg-white/80">
          ${linkedItems.map((it, idx) => `
            <div
              draggable="true"
              data-group-item="true"
              data-group-id="${escapeJsString(g.id)}"
              data-item-id="${escapeJsString(it.id)}"
              ondragstart="handleGroupItemDragStart(event, '${escapeJsString(g.id)}', '${escapeJsString(it.id)}')"
              ondragend="handleGroupItemDragEnd(event)"
              ondragover="handleGroupItemDragOver(event, '${escapeJsString(g.id)}')"
              ondrop="handleGroupItemDrop(event, '${escapeJsString(g.id)}', '${escapeJsString(it.id)}')"
              class="flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg bg-stone-50 border border-stone-200/80 text-xs transition"
            >
              <div class="flex items-center gap-2 min-w-0">
                <span
                  class="touch-none cursor-grab active:cursor-grabbing text-stone-400 hover:text-stone-700 select-none px-0.5"
                  title="拖移排序"
                  ontouchstart="handleGroupItemTouchStart(event, '${escapeJsString(g.id)}', '${escapeJsString(it.id)}')"
                  ontouchmove="handleGroupItemTouchMove(event)"
                  ontouchend="handleGroupItemTouchEnd()"
                >⋮⋮</span>
                <span class="inline-flex items-center justify-center w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] font-bold shrink-0">${idx + 1}</span>
                <div class="min-w-0 truncate">
                  <span class="font-semibold text-stone-800">${escapeHtml(it.brand?.zh || '')}</span>
                  <span class="text-stone-500"> ${escapeHtml(it.item?.zh || '未命名品項')}</span>
                </div>
              </div>
              <div class="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onclick="moveGroupNoteItem('${escapeJsString(g.id)}', '${escapeJsString(it.id)}', -1)"
                  ${idx === 0 ? 'disabled' : ''}
                  class="px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-500 hover:text-stone-900 disabled:opacity-30 cursor-pointer"
                  title="上移"
                >▲</button>
                <button
                  type="button"
                  onclick="moveGroupNoteItem('${escapeJsString(g.id)}', '${escapeJsString(it.id)}', 1)"
                  ${idx === linkedItems.length - 1 ? 'disabled' : ''}
                  class="px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-500 hover:text-stone-900 disabled:opacity-30 cursor-pointer"
                  title="下移"
                >▼</button>
                <button
                  type="button"
                  onclick="removeItemFromGroupNote('${escapeJsString(g.id)}', '${escapeJsString(it.id)}')"
                  class="px-1.5 py-0.5 rounded bg-white border border-stone-200 text-stone-400 hover:text-red-600 hover:border-red-200 cursor-pointer"
                  title="移出群組"
                >×</button>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }).join('');
}
