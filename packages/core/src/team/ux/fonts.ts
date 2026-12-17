/**
 * Font có bộ dấu tiếng Việt (S2-80). Taste chia font từ 49 họ; 26 họ không có tiếng Việt (toàn bộ Fontshare, Bebas Neue,
 * Jost, DM Sans, Figtree…): chữ có dấu rơi sang font khác, lổn nhổn. Danh sách tra từ api.fontsource.org (subsets có
 * "vietnamese") ngày 18/12/2026, ghi cứng để chạy không cần mạng.
 */
export const VI_FONTS = new Set([
  'Hanken Grotesk', 'Bricolage Grotesque', 'Libre Franklin', 'Source Serif 4', 'Archivo', 'Work Sans', 'Anton', 'Big Shoulders',
  'Public Sans', 'EB Garamond', 'Barlow Condensed', 'Barlow', 'TikTok Sans', 'Unbounded', 'Onest', 'Chivo', 'Epilogue',
  'League Spartan', 'Imbue', 'Newsreader', 'Literata', 'STIX Two Text', 'Rokkitt', 'Geist', 'IBM Plex Sans', 'Manrope', 'Inter',
  'Be Vietnam Pro', 'Lora', 'Playfair Display', 'Roboto', 'Noto Sans', 'Noto Serif', 'Montserrat', 'Nunito', 'Lexend', 'Mulish',
  'Josefin Sans', 'Fraunces', 'Roboto Slab', 'Space Grotesk', 'Plus Jakarta Sans',
]);

/** Font thiếu tiếng Việt → font cùng dáng có tiếng Việt. */
export const VI_SUBSTITUTE: Record<string, string> = {
  Switzer: 'Hanken Grotesk',
  'General Sans': 'Plus Jakarta Sans',
  'Schibsted Grotesk': 'Libre Franklin',
  'Clash Grotesk': 'Bricolage Grotesque',
  'Cabinet Grotesk': 'Bricolage Grotesque',
  Panchang: 'Unbounded',
  'Bebas Neue': 'Anton',
  'Red Hat Display': 'Plus Jakarta Sans',
  'Red Hat Text': 'Be Vietnam Pro',
  Jost: 'Lexend',
  'Stack Sans Headline': 'Archivo',
  'Stack Sans Text': 'Work Sans',
  'Albert Sans': 'Manrope',
  Figtree: 'Plus Jakarta Sans',
  'Pilcrow Rounded': 'Nunito',
  Roundo: 'Nunito',
  Chillax: 'Lexend',
  Gambarino: 'Fraunces',
  'Bodoni Moda': 'Playfair Display',
  Erode: 'Literata',
  Boska: 'Fraunces',
  Zodiak: 'Playfair Display',
  Sentient: 'Source Serif 4',
  'Young Serif': 'Fraunces',
  'Zilla Slab': 'Roboto Slab',
  Besley: 'Lora',
  'DM Sans': 'Be Vietnam Pro',
  'Instrument Sans': 'Inter',
  Sora: 'Lexend',
  Outfit: 'Lexend',
};

const byLower = new Map([...VI_FONTS].map((f) => [f.toLowerCase(), f]));

export const hasVietnamese = (family: string) => byLower.has(family.trim().toLowerCase());

/** Font dùng được cho tiếng Việt: giữ nguyên nếu có dấu, không thì font thay thế cùng dáng. */
export const viFont = (family: string) => (hasVietnamese(family) ? byLower.get(family.trim().toLowerCase())! : (VI_SUBSTITUTE[family.trim()] ?? 'Be Vietnam Pro'));

/** Ghi chú thêm vào bộ thông số khi phải thay font (AI nạp font thay từ Google Fonts, giữ vai trò và cỡ chữ). */
export function fontNote(families: string[]): string {
  const bad = [...new Set(families.map((f) => f.trim()).filter((f) => f && !hasVietnamese(f)))];
  if (!bad.length) return '';
  return `FONT TIẾNG VIỆT (AIPSO, bắt buộc): ${bad.map((f) => `${f} → ${viFont(f)}`).join('; ')}. Font gốc không có dấu tiếng Việt; dùng font thay (Google Fonts, cùng độ đậm) đúng vai trò của font gốc, giữ nguyên cỡ chữ, khoảng chữ và nhịp của bộ thông số.`;
}
