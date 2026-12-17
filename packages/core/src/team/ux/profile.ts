/**
 * Loại sản phẩm của đề (S2-80, L-31): quyết định ngành và tone cho taste chế độ trang web (`draw.mjs --sector --tone`),
 * loại màn ứng dụng (`draw.mjs --app --kind`) và từ khóa tra ui-ux-pro-max. Trước đây chỉ có `drawKind` đọc một câu
 * loại hệ thống, không có "tin tức" nên báo bị vẽ như phần mềm quản trị.
 */
export type Tone = 'quiet' | 'bold' | 'warm' | 'technical' | 'playful' | 'luxury' | 'editorial';
export type UiStyleId = 'ban-hang' | 'doanh-nghiep' | 'am-cung' | 'toi-gian';

export interface ProductProfile {
  id: string;
  /** Ngành của taste (draw.mjs --sector). */
  sector: string;
  /** Tone hợp với ngành, tone đầu là mặc định. */
  tones: Tone[];
  /** Loại màn ứng dụng của taste (draw.mjs --app --kind). */
  appKind: string;
  /** Từ khóa tiếng Anh tra ui-ux-pro-max. */
  kb: string[];
}

/** Thứ tự là ưu tiên: đề "báo có bán gói đọc" là báo, không phải shop. */
const PROFILES: (ProductProfile & { match: RegExp })[] = [
  { id: 'news', match: /tin tuc|bao dien tu|bao chi|tap chi|blog|toa soan|bai viet|phong vien/, sector: 'culture', tones: ['editorial', 'quiet'], appKind: 'community', kb: ['news', 'magazine', 'editorial', 'blog'] },
  { id: 'education', match: /hoc tap|khoa hoc|truong hoc|dai hoc|giao duc|sinh vien|giang vien|thuc tap|lop hoc|bai giang|ojt/, sector: 'education', tones: ['quiet', 'warm', 'playful'], appKind: 'workspace', kb: ['education', 'learning', 'lms'] },
  { id: 'health', match: /y te|phong kham|benh vien|bac si|nha khoa|suc khoe|benh nhan/, sector: 'health', tones: ['quiet', 'warm'], appKind: 'smb-admin', kb: ['healthcare', 'clinic', 'medical'] },
  { id: 'hr', match: /tuyen dung|ung vien|viec lam|\bcv\b|nhan su|ats\b/, sector: 'saas', tones: ['technical', 'quiet'], appKind: 'workspace', kb: ['recruitment', 'job board', 'hr'] },
  { id: 'support', match: /helpdesk|ticket|ho tro|cham soc khach|yeu cau ho tro/, sector: 'saas', tones: ['technical', 'quiet'], appKind: 'support', kb: ['helpdesk', 'support', 'ticketing'] },
  { id: 'event', match: /su kien|ve xem|ban ve|hoi thao|cau lac bo|cong dong/, sector: 'event', tones: ['bold', 'playful'], appKind: 'community', kb: ['event', 'ticketing', 'community'] },
  { id: 'hotel', match: /khach san|homestay|resort|nha nghi|du lich|tour/, sector: 'hospitality', tones: ['warm', 'luxury', 'quiet'], appKind: 'smb-admin', kb: ['hotel', 'booking', 'travel'] },
  { id: 'booking', match: /dat lich|lich hen|dat phong|phong hop|lich lam viec|dat san|dat cho/, sector: 'saas', tones: ['quiet', 'technical'], appKind: 'workspace', kb: ['booking', 'scheduling', 'calendar'] },
  { id: 'food', match: /ca phe|cafe|coffee|quan an|nha hang|do an|do uong|mon an|dat mon|thuc don|tra sua|banh/, sector: 'restaurant', tones: ['warm', 'bold', 'playful'], appKind: 'commerce', kb: ['restaurant', 'cafe', 'food ordering'] },
  { id: 'fashion', match: /thoi trang|quan ao|giay dep|my pham/, sector: 'fashion', tones: ['bold', 'luxury', 'editorial'], appKind: 'commerce', kb: ['fashion', 'ecommerce', 'beauty'] },
  { id: 'realestate', match: /bat dong san|nha dat|can ho|cho thue nha/, sector: 'real-estate', tones: ['quiet', 'luxury'], appKind: 'smb-admin', kb: ['real estate', 'property listing'] },
  { id: 'finance', match: /tai chinh|vi dien tu|vi ca nhan|ngan hang|ke toan|chi tieu|dau tu/, sector: 'finance', tones: ['technical', 'quiet'], appKind: 'finance', kb: ['finance', 'banking', 'wallet'] },
  { id: 'inventory', match: /\bkho\b|ton kho|pos\b|thu ngan|tai san|thiet bi|vat tu/, sector: 'saas', tones: ['technical', 'quiet'], appKind: 'commerce', kb: ['inventory', 'pos', 'asset management'] },
  { id: 'shop', match: /ban hang|cua hang|thuong mai|shop|sieu thi|san pham|gio hang|mua sam/, sector: 'ecommerce', tones: ['bold', 'warm', 'playful'], appKind: 'commerce', kb: ['ecommerce', 'retail', 'shop'] },
];

const GENERAL: ProductProfile = { id: 'general', sector: 'other', tones: ['quiet', 'technical'], appKind: 'smb-admin', kb: ['saas', 'dashboard', 'admin'] };

/** Bỏ dấu, chữ thường: so được cả đề gõ không dấu. */
export const plain = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/gi, 'd').toLowerCase();

export function productProfile(text: string): ProductProfile {
  const t = plain(text);
  const hit = PROFILES.find((p) => p.match.test(t));
  if (!hit) return GENERAL;
  const { match: _m, ...p } = hit;
  return p;
}

const STYLE_TONE: Record<UiStyleId, Tone> = { 'ban-hang': 'bold', 'doanh-nghiep': 'technical', 'am-cung': 'warm', 'toi-gian': 'quiet' };

/** Phong cách người dùng chọn ở M1 chỉ dùng khi hợp với ngành; không hợp thì tone đầu của ngành. */
export function toneFor(p: ProductProfile, uiStyle: UiStyleId): Tone {
  const want = STYLE_TONE[uiStyle];
  return p.tones.includes(want) ? want : p.tones[0]!;
}
