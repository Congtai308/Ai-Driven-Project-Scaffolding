import axios from 'axios';
import { API_URL } from './env';

/**
 * Axios instance dùng chung (DO AIPCO SINH). Agent bổ sung interceptor response:
 * 401 → gọi refresh đúng 1 lần rồi thử lại; refresh lỗi → tokenStore.clear() và về /login (rules/frontend.md).
 */
const ACCESS = 'accessToken';
const REFRESH = 'refreshToken';

export const tokenStore = {
  get access(): string | null { return localStorage.getItem(ACCESS); },
  get refresh(): string | null { return localStorage.getItem(REFRESH); },
  set(access: string, refresh?: string): void {
    localStorage.setItem(ACCESS, access);
    if (refresh) localStorage.setItem(REFRESH, refresh);
  },
  clear(): void {
    localStorage.removeItem(ACCESS);
    localStorage.removeItem(REFRESH);
  },
};

export const api = axios.create({ baseURL: API_URL });

api.interceptors.request.use((config) => {
  const token = tokenStore.access;
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

/** Lấy message lỗi server theo định dạng { statusCode, message, errors? } (docs/API.md). */
export function apiError(error: unknown): { message: string; errors: Record<string, string> } {
  if (axios.isAxiosError(error)) {
    if (!error.response) return { message: 'Không thể kết nối máy chủ', errors: {} };
    const data = error.response.data as { message?: string; errors?: Record<string, string> } | undefined;
    return { message: data?.message ?? 'Đã có lỗi xảy ra', errors: data?.errors ?? {} };
  }
  return { message: 'Đã có lỗi xảy ra', errors: {} };
}
