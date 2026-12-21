const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:3000/api';
const TOKEN_KEY = 'bigasup_token';

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });

  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.message || `Erro ${response.status}`);
  }
  if (response.status === 204) return null as T;
  return response.json() as Promise<T>;
}

export const authApi = {
  login: (email: string, password: string) =>
    api<{ accessToken: string; user: any }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),
  register: (data: { email: string; name: string; password: string; phone?: string; company?: string }) =>
    api<{ accessToken: string; user: any }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify(data),
    }),
  me: () => api<any>('/auth/me'),
};

export const ticketsApi = {
  list: (params = '') => api<{ items: any[]; total: number }>(`/tickets${params}`),
  get: (id: string) => api<any>(`/tickets/${id}`),
  create: (data: { title: string; description: string; priority?: string; category?: string }) =>
    api<any>('/tickets', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: any) =>
    api<any>(`/tickets/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  message: (id: string, body: string) =>
    api<any>(`/tickets/${id}/messages`, { method: 'POST', body: JSON.stringify({ body }) }),
};

export const campaignsApi = {
  list: () => api<any[]>('/campaigns'),
  get: (id: string) => api<any>(`/campaigns/${id}`),
  stats: (id: string) => api<any[]>(`/campaigns/${id}/stats`),
  create: (data: any) => api<any>('/campaigns', { method: 'POST', body: JSON.stringify(data) }),
  send: (id: string) => api<{ queued: number }>(`/campaigns/${id}/send`, { method: 'POST' }),
};

export const devicesApi = {
  list: () => api<any>('/devices'),
  fcm: (token: string, platform: string) =>
    api<any>('/devices/fcm', { method: 'POST', body: JSON.stringify({ token, platform }) }),
  webPush: (subscription: PushSubscription) =>
    api<any>('/devices/web-push', {
      method: 'POST',
      body: JSON.stringify(subscription.toJSON()),
    }),
};

export const notificationsApi = {
  list: () => api<any[]>('/notifications?limit=50'),
  stats: () => api<any[]>('/notifications/stats'),
};

export const publicConfig = () => api<{
  vapidPublicKey: string | null;
  firebase: Record<string, string | null>;
}>('/config');
