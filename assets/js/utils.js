function escapeHtml(str) {
  return String(str || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

// For values interpolated inside inline handler string literals, e.g. onclick="fn('${escapeJsString(id)}')"
function escapeJsString(str) {
  return String(str || '')
    .replace(/\\/g, '\\\\')
    .replace(/'/g, '\\u0027')
    .replace(/"/g, '\\u0022')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

// Only http(s) and inline image data URLs may be used as <img src>
function safeImageUrl(url) {
  const u = String(url || '').trim();
  if (/^https?:\/\//i.test(u) || /^data:image\//i.test(u)) return u;
  return '';
}

function safeHttpUrl(url) {
  const u = String(url || '').trim();
  return /^https?:\/\//i.test(u) ? u : '';
}

function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  const colorClass = type === 'success' ? 'bg-emerald-700 text-white' : type === 'error' ? 'bg-red-700 text-white' : 'bg-stone-900 text-white';
  el.className = `px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg pointer-events-auto transition-all duration-300 ${colorClass}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 300);
  }, 2800);
}
