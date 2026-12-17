export const sessionKey = 'gbrawl.backoffice.session';
export const apiKey = 'gbrawl.backoffice.api';
export const categories = ['HUMANS', 'FANTASY', 'COMBAT', 'ANIMALS'];
export const apiBase = () => (localStorage.getItem(apiKey) || 'http://localhost:3001').replace(/\/+$/u, '');

export async function request<T = any>(path: string, options: RequestInit = {}): Promise<T> {
  const session = JSON.parse(localStorage.getItem(sessionKey) || 'null');
  const isForm = options.body instanceof FormData;
  const headers = { ...(options.body && !isForm ? { 'Content-Type': 'application/json' } : {}), ...(session?.accessToken ? { Authorization: `Bearer ${session.accessToken}` } : {}), ...options.headers } as HeadersInit;
  let response: Response;
  try { response = await fetch(`${apiBase()}${path}`, { ...options, headers }); }
  catch { throw new Error(`API inaccessible à ${apiBase()}. Démarre le serveur API et vérifie son adresse.`); }
  const raw = await response.text();
  let result: any;
  try { result = raw ? JSON.parse(raw) : null; } catch { result = raw; }
  if (!response.ok) {
    if (response.status === 401) {
      localStorage.removeItem(sessionKey);
      window.dispatchEvent(new Event('gbrawl:session-expired'));
    }
    throw new Error(Array.isArray(result?.message) ? result.message.join(', ') : result?.message || `Erreur ${response.status}`);
  }
  return result as T;
}

export async function uploadAvatar(file: File) {
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) throw new Error('Choisis une image PNG, JPEG ou WebP.');
  if (file.size > 5 * 1024 * 1024) throw new Error('L’image ne doit pas dépasser 5 Mo.');
  const form = new FormData(); form.append('image', file);
  return (await request<{ imageUrl: string }>('/uploads/avatars', { method: 'POST', body: form })).imageUrl;
}
