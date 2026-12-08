import type { ReactNode } from 'react';

/** public · guest (chỉ khách chưa đăng nhập) · auth (đã đăng nhập) · mã vai trò, nhiều vai trò nối bằng dấu phẩy ("WAREHOUSE,ADMIN"). */
export type PageAuth = string;
export type PageLayout = 'shop' | 'admin' | 'auth' | 'none';

/**
 * Khung DO AIPSO SINH – Agent hoàn thiện ở task giao diện nền:
 * kiểm quyền theo "Quy tắc chung" của docs/FRONTEND.md và bọc layout tương ứng (ShopLayout, AdminLayout, AuthLayout).
 */
export function Guard({ children }: { auth: PageAuth; layout: PageLayout; children: ReactNode }) {
  return <>{children}</>;
}
