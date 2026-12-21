export async function api(path, { method = 'GET', body, signal } = {}) {
  let res;
  try {
    res = await fetch(`/api/${path}`, {
      method,
      signal,
      headers: { 'x-desk': '1', ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (err) {
    if (err.name === 'AbortError') throw err;
    throw new Error("Can't reach the site's server. Check that it is still running.");
  }
  if (res.ok) return res;
  const data = await res.json().catch(() => ({}));
  if (data.signIn) document.dispatchEvent(new Event('signin'));
  throw Object.assign(new Error(data.error ?? `The server answered with an error (${res.status}).`), { status: res.status });
}
export const getJson = async (path, signal) => (await api(path, { signal })).json();
export const sendJson = async (path, body, method = 'POST') => (await api(path, { method, body })).json();
