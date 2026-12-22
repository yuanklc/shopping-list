function init() {
  loadExchangeRate();
  loadItemsFromStorage();
  loadGroupNotesFromStorage();
  renderCategoryPills();
  renderCards();
}

document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  ['item-modal', 'item-detail-modal', 'notes-modal', 'map-modal', 'share-modal', 'clear-confirm-modal'].forEach((id) => {
    document.getElementById(id)?.classList.add('hidden');
  });
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('sw.js').catch((e) => console.warn('SW register failed:', e));
  });
}

window.addEventListener('DOMContentLoaded', init);
