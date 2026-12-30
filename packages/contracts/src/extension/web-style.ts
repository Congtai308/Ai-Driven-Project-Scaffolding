/**
 * Phong cách web và bộ màu chọn ở M1 (S2-131). Phong cách quyết bố cục, phông, bo góc; bộ màu quyết màu.
 * Hai trường đều tùy chọn: dự án không có thì Agent UX/UI chạy như trước (chia hướng bằng draw.mjs).
 */
export const WEB_STYLE_IDS = ['san', 'cong-nghe', 'ke-chuyen', 'tap-chi', 'brutal', 'kinh'] as const;
export type WebStyleId = (typeof WEB_STYLE_IDS)[number];

/** "Theo giao diện trong SRS" (S2-134): màu, phông, bố cục lấy từ mục Giao diện của tài liệu yêu cầu. */
export const SRS_STYLE = 'srs';
export const WEB_STYLE_CHOICES = [...WEB_STYLE_IDS, SRS_STYLE] as const;
export type WebStyleChoice = (typeof WEB_STYLE_CHOICES)[number];

export const SRS_COLOR_KEYS = ['ground', 'surface', 'text', 'muted', 'accent', 'accentInk', 'highlight'] as const;
export type SrsColorKey = (typeof SRS_COLOR_KEYS)[number];
export type SrsColors = Record<SrsColorKey, string>;
export const SRS_COLOR_NAMES: SrsColors = {
  ground: 'Nền', surface: 'Mặt thẻ', text: 'Chữ', muted: 'Chữ phụ', accent: 'Thương hiệu', accentInk: 'Chữ trên thương hiệu', highlight: 'Nhấn',
};
export interface SrsDesign {
  colors: SrsColors;
  font: string;
  radius: number;
  /** Nguyên văn mục Giao diện. */
  guide: string;
}

export interface WebStyle {
  id: WebStyleId;
  name: string;
  hint: string;
  /** Phong cách khung tương ứng (preset của bộ khung và tone). */
  uiStyle: 'ban-hang' | 'doanh-nghiep' | 'am-cung' | 'toi-gian';
  font: string;
  radius: number;
  palette: string;
}

export const WEB_STYLES: readonly WebStyle[] = [
  { id: 'san', name: 'Sàn thương mại', hint: 'Header hai tầng, ba cột, nhiều lối vào', uiStyle: 'ban-hang', font: 'Be Vietnam Pro', radius: 14, palette: 'dai-duong' },
  { id: 'cong-nghe', name: 'Công nghệ', hint: 'Đồ họa 3D tương tác, giao diện tương lai', uiStyle: 'toi-gian', font: 'Space Grotesk', radius: 2, palette: 'cuc-quang' },
  { id: 'ke-chuyen', name: 'Kể chuyện cuộn', hint: 'Cảnh ảnh lớn, mở dần khi cuộn', uiStyle: 'toi-gian', font: 'Be Vietnam Pro', radius: 16, palette: 'ca-phe-toi' },
  { id: 'tap-chi', name: 'Tạp chí', hint: 'Bìa ảnh lớn, mục lục, chữ có chân', uiStyle: 'am-cung', font: 'Playfair Display', radius: 0, palette: 'muc-giay' },
  { id: 'brutal', name: 'Neo-brutalism', hint: 'Viền đen, bóng cứng, khối màu đặc', uiStyle: 'ban-hang', font: 'Space Grotesk', radius: 6, palette: 'cho-sang' },
  { id: 'kinh', name: 'Kính lỏng', hint: 'Tấm kính nổi trên ảnh, sáng và mềm', uiStyle: 'doanh-nghiep', font: 'Plus Jakarta Sans', radius: 26, palette: 'ngoc-bich' },
];

export interface WebColors {
  ground: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  accentInk: string;
  highlight: string;
}

const p = (id: string, name: string, ground: string, surface: string, text: string, muted: string, accent: string, accentInk: string, highlight: string) =>
  ({ id, name, colors: { ground, surface, text, muted, accent, accentInk, highlight } as WebColors });

export const WEB_PALETTES = [
  p('dai-duong', 'Đại Dương', '#f5f6f8', '#ffffff', '#0c1a33', '#4a5873', '#1550ff', '#ffffff', '#ffcf33'),
  p('cho-sang', 'Chợ Sáng', '#fbf5e6', '#ffffff', '#111111', '#4a4038', '#ff5a36', '#111111', '#ffd23f'),
  p('cuc-quang', 'Cực Quang', '#05080c', '#0f1620', '#eaf6f4', '#9fb4b1', '#3ff5c8', '#04211b', '#5aa9ff'),
  p('ngoc-bich', 'Ngọc Bích', '#f1fbf8', '#ffffff', '#0d2b26', '#4d6b65', '#0b7d72', '#ffffff', '#7ed9c5'),
  p('muc-giay', 'Mực và Giấy', '#f3efe7', '#fffdf8', '#13100d', '#5c5248', '#c2330f', '#ffffff', '#13100d'),
  p('ca-phe-toi', 'Cà Phê Tối', '#0d0b0a', '#1a1613', '#f6efe6', '#b9ab9c', '#ffb454', '#2a1600', '#f6efe6'),
  p('neon-dem', 'Neon Đêm', '#09090c', '#14141b', '#f4f4f6', '#a9a9b8', '#c8ff2e', '#111111', '#ff3ea5'),
  p('hong-dao', 'Hồng Đào', '#fff3f4', '#ffffff', '#3d1220', '#7a4a58', '#c22a60', '#ffffff', '#ffc4da'),
  p('ca-phe-rang', 'Cà Phê Rang', '#f5ece0', '#fffaf2', '#2d1a10', '#6e5a4c', '#7a4426', '#ffffff', '#e8a643'),
  p('rung-thong', 'Rừng Thông', '#f2f5ec', '#ffffff', '#14261b', '#4c6353', '#1f5c3a', '#ffffff', '#d7ec5c'),
  p('hac-kim', 'Hắc Kim', '#0f0e10', '#19171b', '#efe9dc', '#ada593', '#d9b56c', '#1a1305', '#b8924f'),
  p('than-chi', 'Than Chì', '#f6f7f9', '#ffffff', '#111827', '#4b5563', '#2563eb', '#ffffff', '#111827'),
] as const;

/** Bộ màu: một mã trong WEB_PALETTES, hoặc hai màu riêng "#rrggbb,#rrggbb" (chính, nhấn). */
export const WEB_PALETTE_PATTERN = new RegExp(`^(${WEB_PALETTES.map((x) => x.id).join('|')}|#[0-9a-f]{6},#[0-9a-f]{6})$`);

const inkOn = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 > 140 ? '#111111' : '#ffffff';
};

/** Màu cuối của một dự án: bộ đã chọn; màu riêng thì giữ nền và chữ của bộ mặc định theo phong cách. */
export function webColors(style: WebStyleId, palette: string | undefined): WebColors {
  const own = WEB_STYLES.find((s) => s.id === style)!.palette;
  const base = WEB_PALETTES.find((x) => x.id === own)!.colors;
  const custom = /^(#[0-9a-f]{6}),(#[0-9a-f]{6})$/.exec(palette ?? '');
  if (custom) return { ...base, accent: custom[1]!, accentInk: inkOn(custom[1]!), highlight: custom[2]! };
  return WEB_PALETTES.find((x) => x.id === palette)?.colors ?? base;
}
