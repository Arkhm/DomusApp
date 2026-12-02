import axios, { AxiosError, type AxiosInstance, type InternalAxiosRequestConfig } from 'axios';
import Constants from 'expo-constants';
import { secureStorage, STORAGE_KEYS } from './secureStorage';
import { normalizeServerUrl } from '../utils/serverUrl';

/** Lê `extra.apiUrl` definido em `app.config.ts`. */
function resolveBaseUrl(): string {
  const extra = Constants.expoConfig?.extra as { apiUrl?: string } | undefined;
  return extra?.apiUrl ?? 'http://localhost:3333';
}

export const API_BASE_URL = resolveBaseUrl();

export const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 10000,
  headers: { 'Content-Type': 'application/json' },
});

export function getApiBaseUrl(): string {
  return api.defaults.baseURL ?? API_BASE_URL;
}

// A configuração fica no login para que os tokens da sessão não sigam para outro servidor.
export async function setApiBaseUrl(url: string | null): Promise<string> {
  const normalized = url === null ? API_BASE_URL : normalizeServerUrl(url);
  if (!normalized) throw new Error('Endereço de servidor inválido.');

  await apiUrlReady;
  await refreshPromise?.catch(() => undefined);
  const [token, refreshToken] = await Promise.all([
    secureStorage.get(STORAGE_KEYS.token, { strict: true }),
    secureStorage.get(STORAGE_KEYS.refreshToken, { strict: true }),
  ]);
  if (token || refreshToken) {
    throw new Error('Encerre a sessão no servidor atual antes de trocar o endereço.');
  }

  if (url === null) {
    await secureStorage.remove(STORAGE_KEYS.apiUrl, { strict: true });
  } else {
    await secureStorage.set(STORAGE_KEYS.apiUrl, normalized, { strict: true });
  }
  api.defaults.baseURL = normalized;
  return normalized;
}

export const apiUrlReady = secureStorage.get(STORAGE_KEYS.apiUrl).then((saved) => {
  const normalized = normalizeServerUrl(saved ?? '');
  if (normalized) api.defaults.baseURL = normalized;
});

// Anexa o JWT em toda requisição autenticada.
api.interceptors.request.use(async (config) => {
  // Finish renewal before logout revokes the version and clears storage.
  if (config.url === '/auth/logout') await refreshPromise?.catch(() => undefined);
  const token = await secureStorage.get(STORAGE_KEYS.token);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

/**
 * Ouvintes de sessão expirada. O AuthContext se registra aqui para derrubar a
 * sessão quando a API responder 401 — evita que o serviço importe o contexto.
 */
type UnauthorizedListener = () => void;
const unauthorizedListeners = new Set<UnauthorizedListener>();

export function onUnauthorized(listener: UnauthorizedListener): () => void {
  unauthorizedListeners.add(listener);
  return () => {
    unauthorizedListeners.delete(listener);
  };
}

let refreshPromise: Promise<void> | null = null;
type RetryConfig = InternalAxiosRequestConfig & { _retry?: boolean };

async function expireSession() {
  await Promise.all([
    secureStorage.remove(STORAGE_KEYS.token),
    secureStorage.remove(STORAGE_KEYS.refreshToken),
  ]);
  unauthorizedListeners.forEach((listener) => listener());
}

api.interceptors.response.use(
  (response) => response,
  async (error: unknown) => {
    if (!isAxiosError(error) || error.response?.status !== 401) return Promise.reject(error);
    const config = error.config as RetryConfig | undefined;
    const noRefresh = ['/auth/login', '/auth/logout', '/auth/refresh', '/auth/forgot-password', '/auth/reset-password'];
    if (!config || noRefresh.includes(config.url?.split('?')[0] ?? '')) return Promise.reject(error);
    if (config._retry) {
      await expireSession();
      return Promise.reject(error);
    }
    config._retry = true;
    try {
      if (!refreshPromise) {
        refreshPromise = (async () => {
          const refreshToken = await secureStorage.get(STORAGE_KEYS.refreshToken);
          if (!refreshToken) throw new Error('Sessão expirada.');
          const { data } = await api.post<{ token: string; refreshToken: string }>('/auth/refresh', {
            client: 'mobile', refreshToken,
          });
          if (typeof data.token !== 'string' || typeof data.refreshToken !== 'string') {
            throw new Error('Resposta de sessão inválida.');
          }
          await Promise.all([
            secureStorage.set(STORAGE_KEYS.token, data.token),
            secureStorage.set(STORAGE_KEYS.refreshToken, data.refreshToken),
          ]);
        })().finally(() => { refreshPromise = null; });
      }
      await refreshPromise;
    } catch (refreshError) {
      const failure = toApiFailure(refreshError, 'Falha ao renovar sessão.');
      if (failure.kind !== 'network' && failure.kind !== 'server') await expireSession();
      return Promise.reject(refreshError);
    }
    return api(config);
  },
);

function isAxiosError(error: unknown): error is AxiosError<{ error?: string }> {
  return axios.isAxiosError(error);
}

/** Categorias de falha que a UI precisa distinguir. */
export type ApiFailureKind = 'credentials' | 'forbidden' | 'network' | 'server' | 'unknown';

export interface ApiFailure {
  kind: ApiFailureKind;
  message: string;
}

/**
 * Traduz qualquer erro de requisição em algo exibível.
 *
 * A API responde sempre `{ error: string }` com mensagens já em português
 * (ver `api/src/controllers/*`), então preferimos essa mensagem quando existe.
 */
export function toApiFailure(error: unknown, fallback: string): ApiFailure {
  if (!isAxiosError(error)) {
    return { kind: 'unknown', message: fallback };
  }

  if (error.code === 'ECONNABORTED' || error.message === 'Network Error' || !error.response) {
    return {
      kind: 'network',
      message: 'Não foi possível falar com o servidor. Verifique sua conexão e tente de novo.',
    };
  }

  const apiMessage = error.response.data?.error;
  const status = error.response.status;

  if (status === 401) {
    return { kind: 'credentials', message: apiMessage ?? 'Credenciais inválidas.' };
  }
  if (status === 403) {
    return { kind: 'forbidden', message: apiMessage ?? 'Você não tem acesso a este recurso.' };
  }
  if (status >= 500) {
    return { kind: 'server', message: apiMessage ?? 'O servidor falhou. Tente novamente em instantes.' };
  }

  return { kind: 'unknown', message: apiMessage ?? fallback };
}
