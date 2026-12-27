const BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

let accessToken = '';

export function setAccessToken(token: string) {
  accessToken = token;
}

async function send<T>(path: string, options: RequestInit, token: string): Promise<{ response: Response; data: T }> {
  const response = await fetch(BASE + path, {
    ...options,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
      ...options.headers
    }
  });
  const data = await response.json().catch(() => ({})) as T;
  return { response, data };
}

export async function api<T>(path: string, options: RequestInit = {}, token?: string): Promise<T> {
  let activeToken = accessToken || token || '';
  let result = await send<T>(path, options, activeToken);

  // Access tokens are deliberately short-lived. Refresh once on an authenticated
  // API request; the refresh credential is an HttpOnly cookie, never JS storage.
  if (result.response.status === 401 && !path.startsWith('/auth/') &&
      typeof navigator !== 'undefined' && navigator.onLine) {
    const refreshed = await send<{ token?: string }>('/auth/refresh', { method: 'POST' }, '');
    if (refreshed.response.ok && refreshed.data.token) {
      activeToken = refreshed.data.token;
      accessToken = activeToken;
      result = await send<T>(path, options, activeToken);
    }
  }

  if (!result.response.ok) {
    const data = result.data as { error?: string };
    throw new Error(data?.error || 'Request failed');
  }
  return result.data;
}
