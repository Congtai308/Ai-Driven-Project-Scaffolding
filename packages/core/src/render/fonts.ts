import type { ComposedPack } from '../packs';

/**
 * Font giao diện đóng gói trong khung (S2-81): gói `@fontsource/<font>` chốt bản ở nhóm "Font" của pack fe-react, import
 * CSS theo độ đậm trong `src/styles/fonts.ts`; web không gọi Google Fonts lúc chạy. Chỉ font có dấu tiếng Việt có trong
 * nhóm (danh sách tra Fontsource 18/12/2026).
 */

/** Độ đậm có sẵn khác mặc định 400/500/600/700 (import sai độ đậm thì build lỗi). */
const WEIGHTS_EXCEPT: Record<string, number[]> = { Anton: [400] };
const DEFAULT_WEIGHTS = [400, 500, 600, 700];

/** Họ font đầu tiên của giá trị CSS ("'Be Vietnam Pro', system-ui" → "Be Vietnam Pro"). */
export const fontFamilyOf = (css: string) => (css.split(',')[0] ?? '').trim().replace(/^["']|["']$/g, '');

const slug = (family: string) => family.trim().toLowerCase().replace(/\s+/g, '-');

/** Gói font chốt trong pack cho một họ font; không có (font lạ) thì null và khung dùng font hệ thống. */
export function fontPackage(pack: Pick<ComposedPack, 'versions'>, family: string): { pkg: string; version: string; weights: number[] } | null {
  const pkg = `@fontsource/${slug(family)}`;
  const version = pack.versions.Font?.[pkg];
  return version ? { pkg, version, weights: WEIGHTS_EXCEPT[family.trim()] ?? DEFAULT_WEIGHTS } : null;
}

/** frontend/src/styles/fonts.ts: import CSS của font đã chốt (mỗi độ đậm một file, đủ bộ dấu tiếng Việt). */
export function renderFontsTs(f: { pkg: string; weights: number[] } | null): string {
  return [
    '// DO AIPSO SINH: font giao diện đóng gói sẵn (@fontsource), không tải từ Google Fonts lúc chạy.',
    ...(f ? f.weights.map((w) => `import '${f.pkg}/${w}.css';`) : ['// Font của giao diện chưa có trong pack: dùng font hệ thống (system-ui).']),
    'export {};',
    '',
  ].join('\n');
}

/** Độ sáng tương đối (WCAG) của màu #RRGGBB. */
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1, 7), 16);
  const ch = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * ch((n >> 16) & 255) + 0.7152 * ch((n >> 8) & 255) + 0.0722 * ch(n & 255);
}

/** Màu chữ trên nút chính: màu chữ nhấn của giao diện (accentInk) nếu có, không thì trắng hoặc gần đen theo độ tương phản. */
export function onPrimary(primary: string, explicit?: string): string {
  if (explicit && /^#[0-9a-fA-F]{6}$/.test(explicit)) return explicit.toUpperCase();
  if (!/^#[0-9a-fA-F]{6}$/.test(primary)) return '#FFFFFF';
  const l = luminance(primary);
  const white = 1.05 / (l + 0.05);
  const dark = (l + 0.05) / (luminance('#111111') + 0.05);
  return white >= dark ? '#FFFFFF' : '#111111';
}
