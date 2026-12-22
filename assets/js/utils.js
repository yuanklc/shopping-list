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

// action (optional): { label, onClick, durationMs } renders a button in the
// toast (e.g. 復原 after delete) and keeps it up longer.
function showToast(message, type = 'info', action = null) {
  const container = document.getElementById('toast-container');
  const el = document.createElement('div');
  const colorClass = type === 'success' ? 'bg-emerald-700 text-white' : type === 'error' ? 'bg-red-700 text-white' : 'bg-stone-900 text-white';
  el.className = `px-4 py-2.5 rounded-xl text-xs font-medium shadow-lg pointer-events-auto transition-all duration-300 flex items-center gap-3 ${colorClass}`;
  const text = document.createElement('span');
  text.textContent = message;
  el.appendChild(text);
  let dismissed = false;
  const dismiss = () => {
    if (dismissed) return;
    dismissed = true;
    el.style.opacity = '0';
    el.style.transform = 'translateY(6px)';
    setTimeout(() => el.remove(), 300);
  };
  if (action && action.label && typeof action.onClick === 'function') {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = action.label;
    btn.className = 'px-2 py-0.5 rounded-lg bg-white/20 hover:bg-white/35 font-semibold shrink-0 cursor-pointer';
    btn.addEventListener('click', () => {
      dismiss();
      action.onClick();
    });
    el.appendChild(btn);
  }
  container.appendChild(el);
  setTimeout(dismiss, action?.durationMs || 2800);
}
