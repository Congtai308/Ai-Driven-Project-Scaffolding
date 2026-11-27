import type { ReactNode } from 'react';

export type PageAuth = 'public' | 'guest' | 'CUSTOMER' | 'ADMIN' | 'STAFF' | 'auth';
export type PageLayout = 'shop' | 'admin' | 'auth' | 'none';

/**
 * Khung DO AIPCO SINH – Agent hoàn thiện ở task giao diện nền:
 * kiểm quyền theo "Quy tắc chung" của docs/FRONTEND.md và bọc layout tương ứng (ShopLayout, AdminLayout, AuthLayout).
 */
export function Guard({ children }: { auth: PageAuth; layout: PageLayout; children: ReactNode }) {
  return <>{children}</>;
}
