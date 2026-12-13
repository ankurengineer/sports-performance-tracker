import { localToday } from '../../shared/metrics.js';

export async function api(path, { method = 'GET', body } = {}) {
  let res;
  try {
    res = await fetch(`/api${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'spt', 'X-Local-Date': localToday() },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    if (!navigator.onLine) throw new Error("You're offline. Reconnect to save changes.");
    throw new Error('Cannot reach the server. Check that the backend is running.');
  }
  if (method === 'GET') {
    const savedAt = res.headers.get('x-spt-offline') ? res.headers.get('x-spt-saved-at') : null;
    window.dispatchEvent(new CustomEvent('spt:data-source', { detail: savedAt }));
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok || data === null) {
    const err = new Error(data?.error || 'Cannot reach the server. Check that the backend is running.');
    err.status = res.status;
    err.fields = data?.fields;
    if (res.status === 401 && path !== '/auth/login') window.dispatchEvent(new Event('spt:signed-out'));
    throw err;
  }
  return data;
}
