import { describe, expect, it } from 'vitest';
import { productProfile, toneFor } from './profile';

describe('productProfile', () => {
  it('nhận loại sản phẩm theo tên đề, loại hệ thống, tên trang (tiếng Việt có dấu hay không)', () => {
    expect(productProfile('WEB Tin Tức · Trang tin tức có quy trình duyệt bài')).toMatchObject({ id: 'news', sector: 'culture', appKind: 'community' });
    expect(productProfile('Quán Cà Phê Mộc · Bán hàng đồ uống · Đặt món')).toMatchObject({ id: 'food', sector: 'restaurant', appKind: 'commerce' });
    expect(productProfile('ShopVN · Thương mại điện tử')).toMatchObject({ id: 'shop', sector: 'ecommerce', appKind: 'commerce' });
    expect(productProfile('Quan ly thuc tap sinh OJT · sinh viên, mentor')).toMatchObject({ id: 'education', sector: 'education' });
    expect(productProfile('Đặt phòng họp và thiết bị')).toMatchObject({ id: 'booking', appKind: 'workspace' });
    expect(productProfile('Helpdesk nội bộ · ticket IT')).toMatchObject({ id: 'support', appKind: 'support' });
    expect(productProfile('Tuyển dụng ATS mini · ứng viên')).toMatchObject({ id: 'hr', sector: 'saas' });
    expect(productProfile('Phòng khám nha khoa')).toMatchObject({ id: 'health', sector: 'health' });
    expect(productProfile('Ví tài chính cá nhân')).toMatchObject({ id: 'finance', appKind: 'finance' });
  });

  it('không nhận ra thì về hồ sơ chung, có đủ trường cho draw.mjs và ui-ux-pro-max', () => {
    // Chữ thường gặp không kéo nhầm ngành: "thị trường" không phải trường học, "vì" không phải ví.
    expect(productProfile('Khảo sát thị trường vì khách hàng').id).toBe('general');
    const p = productProfile('Hệ thống XYZ');
    expect(p).toMatchObject({ id: 'general', sector: 'other', appKind: 'smb-admin' });
    expect(p.tones.length).toBeGreaterThan(0);
    expect(p.kb.length).toBeGreaterThan(0);
  });

  it('chữ "bán hàng" trong đề tin tức không kéo sang shop: luật đầu khớp thắng theo thứ tự ưu tiên', () => {
    expect(productProfile('Báo điện tử có bán gói đọc').id).toBe('news');
  });
});

describe('toneFor', () => {
  it('phong cách M1 dùng khi hợp với ngành, không hợp thì lấy tone đầu của ngành', () => {
    const news = productProfile('Trang tin tức');
    expect(toneFor(news, 'toi-gian')).toBe('quiet');
    // Lần chạy Web Tin Tức: chọn "bán hàng" cho báo → ra giao diện bán hàng. Nay ngành quyết.
    expect(toneFor(news, 'ban-hang')).toBe('editorial');
    expect(toneFor(productProfile('Shop quần áo'), 'ban-hang')).toBe('bold');
  });
});
