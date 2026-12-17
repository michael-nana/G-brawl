import { io, type Socket } from 'socket.io-client';

export const API_URL = (process.env.EXPO_PUBLIC_API_URL || 'http://localhost:3001').replace(/\/+$/u, '');
export function resolveImageUrl(imageUrl: string): string {
  return /^https?:\/\//iu.test(imageUrl) ? imageUrl : `${API_URL}${imageUrl.startsWith('/') ? '' : '/'}${imageUrl}`;
}

let accessToken: string | null = null;
let refreshToken: string | null = null;
let onTokensChanged: ((tokens: { accessToken: string; refreshToken: string } | null) => void) | null = null;
let refreshing: Promise<string> | null = null;
export function setAccessToken(token: string | null) { accessToken = token; }
export function setAuthTokens(tokens: { accessToken: string; refreshToken: string } | null) {
  accessToken = tokens?.accessToken ?? null;
  refreshToken = tokens?.refreshToken ?? null;
  onTokensChanged?.(tokens);
}
export function setTokenChangeListener(listener: typeof onTokensChanged) { onTokensChanged = listener; }

export function refreshSessionTokens(): Promise<string> {
  if (refreshing) return refreshing;
  if (!refreshToken) return Promise.reject(new ApiError('Session expirée.', 401));
  const currentRefreshToken = refreshToken;
  refreshing = (async () => {
    try {
      const response = await fetch(`${API_URL}/auth/refresh`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: currentRefreshToken }),
      });
      const payload = await response.json() as AuthResponse & { message?: string };
      if (!response.ok || !payload.accessToken || !payload.refreshToken) {
        throw new ApiError(payload.message || 'Impossible de renouveler la session.', response.status);
      }
      setAuthTokens({ accessToken: payload.accessToken, refreshToken: payload.refreshToken });
      return payload.accessToken;
    } catch (error) {
      if (error instanceof ApiError && (error.status === 401 || error.status === 403)) setAuthTokens(null);
      throw error;
    } finally { refreshing = null; }
  })();
  return refreshing;
}

export type SessionUser = {
  id: string;
  email: string;
  nickname: string;
  role: 'PLAYER' | 'ADMIN';
  avatarId: string | null;
  avatar?: Pick<Avatar, 'id' | 'name' | 'category' | 'imageUrl'> | null;
  balance: number;
};
export type AuthResponse = { accessToken: string; refreshToken: string; user: SessionUser };
export type Avatar = { id: string; name: string; category: string; imageUrl: string; isActive: boolean; price: number; owned?: boolean };
export type Profile = {
  id: string; nickname: string; avatar: (Pick<Avatar, 'id' | 'name' | 'category' | 'imageUrl'>) | null;
  balance: number; grade: string;
};
export type GamePlayer = {
  id: string; userId: string | null; nickname: string; avatar: Pick<Avatar, 'id' | 'name' | 'imageUrl'> | null;
  isBot: boolean; turnOrder: number; pattern: string | null; guessedLetters: string[]; result: string | null; secretWord?: string;
};
export type PublicGame = {
  id: string; mode: string; status: string; endReason: string | null; roomCode: string | null;
  currentPlayerId: string | null; turnDeadline: string | null; createdAt: string; startedAt: string | null;
  finishedAt: string | null; players: GamePlayer[];
};
export type PublicMove = {
  id: number; playerId: string; nickname: string; type: string; letter: string | null;
  word: string | null; result: string; revealedPositions: number[]; createdAt: string;
};
export type GameHistoryItem = {
  id: string; mode: string; status: string; endReason: string | null; createdAt: string; finishedAt: string | null;
  players: { id: string; userId: string | null; nickname: string; isBot: boolean; turnOrder: number; result: string | null }[];
};
export type PointsSummary = {
  balance: number;
  transactions: { id: string; gameId: string | null; amount: number; reason: string; createdAt: string }[];
};
export type PowerUp = {
  code: 'RANDOM_LETTER' | 'REVEAL_POSITION' | 'FIRST_LETTER' | 'SKIP_BOT_TURN';
  name: string;
  description: string;
  cost: number;
  availableInSolo: boolean;
  availableInMulti: boolean;
};
export type LeaderboardEntry = {
  id: string;
  nickname: string;
  balance: number;
  avatar: Pick<Avatar, 'id' | 'name' | 'imageUrl'> | null;
  rank: number;
};
export type LeaderboardPage = {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  myRank: number | null;
  myBalance: number | null;
  items: LeaderboardEntry[];
};
export type AdminPowerUp = PowerUp & { id: string; active: boolean; createdAt: string; updatedAt: string };
export type AuditPage = {
  page: number; limit: number; total: number; totalPages: number;
  items: { id: string; userId: string | null; action: string; entity: string | null; entityId: string | null; metadata: unknown; createdAt: string; user: { id: string; nickname: string } | null }[];
};
export type ImportWordsResult = { inputCount: number; addedCount: number; duplicateCount: number; rejectedWords: { word: string; reason: string }[] };

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) { super(message); this.name = 'ApiError'; this.status = status; }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const send = (token: string | null) => {
    const headers = new Headers(init.headers);
    if (init.body !== undefined) headers.set('Content-Type', 'application/json');
    if (token) headers.set('Authorization', `Bearer ${token}`);
    return fetch(`${API_URL}${path}`, { ...init, headers });
  };
  let response: Response;
  try {
    response = await send(accessToken);
    if (response.status === 401 && refreshToken && path !== '/auth/login' && path !== '/auth/register' && path !== '/auth/refresh') {
      await refreshSessionTokens();
      response = await send(accessToken);
    }
  }
  catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(`Serveur inaccessible. VÃ©rifie EXPO_PUBLIC_API_URL (${API_URL}).`, 0);
  }
  const text = await response.text();
  let payload: unknown;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = text; }
  if (!response.ok) {
    const body = payload as { message?: string | string[]; code?: string } | null;
    const message = Array.isArray(body?.message) ? body.message.join('\n') : body?.message || body?.code || `Erreur ${response.status}`;
    throw new ApiError(message, response.status);
  }
  return payload as T;
}

export const login = (email: string, password: string) => request<AuthResponse>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) });
export const register = (email: string, password: string, nickname: string) => request<AuthResponse>('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, nickname }) });
export const getProfile = () => request<Profile>('/me');
export const getMyPoints = () => request<PointsSummary>('/me/points');
export const getPowerUps = (mode: string) => request<PowerUp[]>(`/power-ups?mode=${encodeURIComponent(mode)}`);
export const updateProfile = (data: { nickname?: string; avatarId?: string | null }) => request<Profile>('/me/profile', { method: 'PATCH', body: JSON.stringify(data) });
export const getAvatars = (category?: string) => request<Avatar[]>(`/avatars${category ? `?category=${encodeURIComponent(category)}` : ''}`);
export const getMyGames = (cursor?: string) => request<{ items: GameHistoryItem[]; nextCursor: string | null }>(`/me/games${cursor ? `?cursor=${encodeURIComponent(cursor)}` : ''}`);
export const getLeaderboard = (page = 1, limit = 20) => request<LeaderboardPage>(`/leaderboard?page=${page}&limit=${limit}`);
export const getAudit = (page = 1, limit = 25) => request<AuditPage>(`/admin/audit?page=${page}&limit=${limit}`);
export const getAdminPowerUps = () => request<AdminPowerUp[]>('/power-ups/admin/catalog');
export const updatePowerUp = (code: PowerUp['code'], update: Partial<Pick<PowerUp, 'cost' | 'availableInSolo' | 'availableInMulti'>> & { active?: boolean }) => request<AdminPowerUp>(`/power-ups/admin/${encodeURIComponent(code)}`, { method: 'PATCH', body: JSON.stringify(update) });
export const importDictionaryWords = (text: string) => request<ImportWordsResult>('/dictionary/words', { method: 'POST', body: JSON.stringify({ text }) });
export const createAvatar = (data: Pick<Avatar, 'name' | 'category' | 'imageUrl'> & { price?: number }) => request<Avatar>('/avatars', { method: 'POST', body: JSON.stringify(data) });
export const updateAvatar = (id: string, data: Partial<Pick<Avatar, 'name' | 'category' | 'imageUrl' | 'isActive' | 'price'>>) => request<Avatar>(`/avatars/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify(data) });
export const purchaseAvatar = (id: string) => request<{ avatarId: string; price: number; balance: number; alreadyOwned: boolean }>(`/avatars/${encodeURIComponent(id)}/purchase`, { method: 'POST', body: JSON.stringify({}) });
export const deleteAvatar = (id: string) => request<{ id: string; isActive: boolean }>(`/avatars/${encodeURIComponent(id)}`, { method: 'DELETE' });
export const getGame = (id: string) => request<PublicGame>(`/games/${encodeURIComponent(id)}`);
export const getMoves = (id: string) => request<PublicMove[]>(`/games/${encodeURIComponent(id)}/moves`);

export function createGameSocket(token: string): Socket {
  const socket = io(`${API_URL}/game`, { autoConnect: false, auth: { token }, transports: ['websocket'] });
  socket.on('connect_error', (error) => {
    if (error.message === 'UNAUTHORIZED' && refreshToken) void refreshSessionTokens().catch(() => undefined);
  });
  return socket;
}

export function emitGameCommand<T>(socket: Socket, event: string, payload: object): Promise<T> {
  return new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { cleanup(); reject(new Error('Le serveur ne rÃ©pond pas.')); }, 12_000);
    const onError = (error: { message?: string; code?: string }) => { cleanup(); reject(new Error(error?.message || error?.code || 'Action impossible.')); };
    const cleanup = () => { clearTimeout(timeout); socket.off('game:error', onError); };
    socket.once('game:error', onError);
    socket.emit(event, payload, (result: T) => { cleanup(); resolve(result); });
  });
}


