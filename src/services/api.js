const API_BASE = import.meta.env.VITE_API_URL || '/api';

const TOKEN_KEY = 'pingui_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(path, options = {}) {
  const token = getStoredToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(options.headers || {}),
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { message: text };
    }
  }

  if (!response.ok) {
    const rawMsg = data?.message;
    const message = Array.isArray(rawMsg)
      ? rawMsg.join('. ')
      : rawMsg || `Error ${response.status} al conectar con el servidor`;
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return data;
}

export function formatCOP(value) {
  const num = Number(value) || 0;
  return `Bs. ${num.toLocaleString('es-BO')}`;
}
