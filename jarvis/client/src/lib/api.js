const SESSION_KEY = 'jarvis.sessionId';
const SETTINGS_KEY = 'jarvis.settings';

export function getSessionId() {
  let id = localStorage.getItem(SESSION_KEY);
  if (!id) {
    id = `jarvis-${crypto.randomUUID()}`;
    localStorage.setItem(SESSION_KEY, id);
  }
  return id;
}

export function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
  } catch {
    return {};
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export async function fetchMeta() {
  const res = await fetch('/api/meta');
  if (!res.ok) throw new Error('Meta failed');
  return res.json();
}

export async function sendChat({ message, mode, settings }) {
  const res = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message,
      mode,
      sessionId: getSessionId(),
      apiKey: settings.apiKey || undefined,
      baseURL: settings.baseURL || undefined,
      model: settings.model || undefined,
    }),
  });

  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Chat failed');
  return data;
}

export async function resetSession() {
  const res = await fetch('/api/reset', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ sessionId: getSessionId() }),
  });
  return res.json();
}
