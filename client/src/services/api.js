const RAW_API_URL = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');
const TOKEN_KEY = 'krikbuzz_token';
const SCORECARD_STORAGE_KEY = 'krikbuzz_last_scorecard_';

export function getApiBaseUrl() {
  return RAW_API_URL;
}

export function getWsBaseUrl() {
  const configured = (import.meta.env.VITE_WS_URL || '').trim().replace(/\/+$/, '');
  if (configured) return configured;

  if (RAW_API_URL) {
    return RAW_API_URL.replace(/^http/i, 'ws');
  }

  // Fallback to same host (works with Vite dev proxy)
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}`;
}

export function getStoredToken() {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setStoredToken(token) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function cacheScorecard(matchId, data) {
  try {
    localStorage.setItem(
      `${SCORECARD_STORAGE_KEY}${matchId}`,
      JSON.stringify({ data, cachedAt: new Date().toISOString() })
    );
  } catch {
    // ignore quota errors
  }
}

export function getCachedScorecard(matchId) {
  try {
    const raw = localStorage.getItem(`${SCORECARD_STORAGE_KEY}${matchId}`);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export class ApiError extends Error {
  constructor(message, status, data = null) {
    super(message);
    this.status = status;
    this.data = data;
  }
}

export async function apiFetch(path, { method = 'GET', body, token } = {}) {
  const headers = {
    Accept: 'application/json',
  };

  const authToken = token !== undefined ? token : getStoredToken();
  if (authToken) {
    headers.Authorization = `Bearer ${authToken}`;
  }

  const options = { method, headers };
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }

  const url = `${RAW_API_URL}${path}`;
  let response;
  try {
    response = await fetch(url, options);
  } catch {
    throw new ApiError('Unable to reach server. Check your connection or backend status.', 0);
  }

  let data = null;
  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    data = await response.json().catch(() => null);
  }

  if (!response.ok) {
    const message = data?.error || `Request failed with status ${response.status}`;
    throw new ApiError(message, response.status, data);
  }

  return data;
}

export const api = {
  health: () => apiFetch('/api/health'),
  signup: (payload) => apiFetch('/api/auth/signup', { method: 'POST', body: payload }),
  login: (payload) => apiFetch('/api/auth/login', { method: 'POST', body: payload }),
  me: () => apiFetch('/api/auth/me'),
  getMatches: () => apiFetch('/api/matches'),
  getMatch: (matchId) => apiFetch(`/api/matches/${encodeURIComponent(matchId)}`),
  getBalls: (matchId, since = 0) =>
    apiFetch(`/api/matches/${encodeURIComponent(matchId)}/balls?since=${since}`),
  getLeaderboard: (matchId) =>
    apiFetch(`/api/matches/${encodeURIComponent(matchId)}/leaderboard`),
  getMyPredictions: (matchId) =>
    apiFetch(`/api/matches/${encodeURIComponent(matchId)}/predictions/me`),
  submitPrediction: (matchId, payload) =>
    apiFetch(`/api/matches/${encodeURIComponent(matchId)}/predictions`, {
      method: 'POST',
      body: payload,
    }),
  getChat: (matchId) => apiFetch(`/api/matches/${encodeURIComponent(matchId)}/chat`),
  sendChat: (matchId, text) =>
    apiFetch(`/api/matches/${encodeURIComponent(matchId)}/chat`, {
      method: 'POST',
      body: { text },
    }),
  askMatch: (matchId, question) =>
    apiFetch(`/api/matches/${encodeURIComponent(matchId)}/ask`, {
      method: 'POST',
      body: { question },
    }),
  getInningsSummary: (matchId, innings = 1) =>
    apiFetch(`/api/matches/${encodeURIComponent(matchId)}/summary?innings=${innings}`),
  controlSimulator: (matchId, payload) =>
    apiFetch(`/api/matches/${encodeURIComponent(matchId)}/simulate`, {
      method: 'POST',
      body: payload,
    }),
  getAdminOverview: (matchId = 'demo') =>
    apiFetch(`/api/admin/overview?matchId=${encodeURIComponent(matchId)}`),
};
