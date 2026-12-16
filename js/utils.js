export function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function formatUSD(num) {
  const val = Number(num) || 0;
  return val.toLocaleString('en-US', { style: 'currency', currency: 'USD' });
}

export function isoToUSDate(isoDate) {
  if (!isoDate) return '';
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(isoDate)) return isoDate;
  if (isoDate.includes('-')) {
    const [y, m, d] = isoDate.split('-');
    return `${m}/${d}/${y}`;
  }
  return isoDate;
}

export function usDateToIso(usStr) {
  const m = String(usStr || '').trim().match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (!m) return '';
  const mm = m[1].padStart(2, '0');
  const dd = m[2].padStart(2, '0');
  const yyyy = m[3];
  return `${yyyy}-${mm}-${dd}`;
}

export function applyUSPhoneMask(inputEl) {
  const digits = inputEl.value.replace(/\D/g, '').slice(0, 10);
  if (digits.length === 0) inputEl.value = '';
  else if (digits.length <= 3) inputEl.value = `(${digits}`;
  else if (digits.length <= 6) inputEl.value = `(${digits.slice(0, 3)}) ${digits.slice(3)}`;
  else inputEl.value = `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`;
}

export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || '').trim());
}

export function isValidUSPhone(phone) {
  return String(phone || '').replace(/\D/g, '').length === 10;
}

export function showToast(msg, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;
  const el = document.createElement('div');
  const colors = type === 'error'
    ? 'bg-red-600 text-white'
    : (type === 'success' ? 'bg-emerald-700 text-white' : 'bg-slate-900 text-white');
  el.className = `pointer-events-auto px-4 py-2.5 rounded-xl shadow-lg text-xs font-extrabold ${colors} transition-opacity duration-300`;
  el.textContent = msg;
  container.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    setTimeout(() => el.remove(), 300);
  }, 2800);
}

export function calcDocTotal(doc) {
  return (doc.items || []).reduce((sum, item) => sum + ((Number(item.qty) || 0) * (Number(item.unitPrice) || 0)), 0);
}
