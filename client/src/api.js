const BASE = import.meta.env.VITE_API_URL || '';
const TOKEN_KEY = 'salon_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => (t ? localStorage.setItem(TOKEN_KEY, t) : localStorage.removeItem(TOKEN_KEY));

export async function api(path, { method = 'GET', body, raw } = {}) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body) headers['Content-Type'] = 'application/json';
  let res;
  try {
    res = await fetch(`${BASE}/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Cannot reach the server. Check that the API is running.');
  }
  if (raw) return res;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

// ---- formatting helpers: everything is shown in the business timezone (a fixed UTC offset from settings) ----
let OFFSET = 330;
export const setBusinessOffset = (m) => { OFFSET = Number(m) || 0; };
export const getBusinessOffset = () => OFFSET;
const shifted = (iso) => new Date(new Date(iso).getTime() + OFFSET * 60000);
const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
export const money = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export const time12 = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`; };
export const fmtTime = (iso) => { const d = shifted(iso); return time12(`${d.getUTCHours()}:${d.getUTCMinutes()}`); };
export const fmtDate = (iso) => { const d = shifted(iso); return `${DAY[d.getUTCDay()]}, ${d.getUTCDate()} ${MON[d.getUTCMonth()]}`; };
export const fmtDateTime = (iso) => `${fmtDate(iso)}, ${fmtTime(iso)}`;
export const todayStr = (offsetDays = 0) => {
  const d = new Date(Date.now() + OFFSET * 60000 + offsetDays * 86400000);
  return d.toISOString().slice(0, 10);
};
// Start of a business-local calendar day as a UTC ISO string
export const dayStartIso = (dateStr, addDays = 0) => new Date(Date.parse(`${dateStr}T00:00:00Z`) - OFFSET * 60000 + addDays * 86400000).toISOString();
export const downloadBlob = async (path, filename) => {
  const res = await api(path, { raw: true });
  if (!res.ok) throw new Error('Download failed');
  const url = URL.createObjectURL(await res.blob());
  const a = Object.assign(document.createElement('a'), { href: url, download: filename });
  a.click();
  URL.revokeObjectURL(url);
};
