import type { PageCheck, UiBrief } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { guideGates, pageGates, sharedGates, splitGuide } from './ux-gates';

const brief = { projectName: 'Quán cà phê Mộc', systemType: 'Bán hàng', uiStyle: 'am-cung', roles: [], sample: {}, pages: [] } as unknown as UiBrief;
const page = { id: 'menu', name: 'Đặt món', role: 'ROLE-CUSTOMER', purpose: 'x', requirements: ['R02', 'R03'], fields: [], route: '', spec: '', kind: 'page' as const };
const check = (over: Partial<PageCheck> = {}): PageCheck => ({ shots: [], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [], ...over });
const good = `<!doctype html><html><head><title>Đặt món · Quán cà phê Mộc</title></head><body><header>Quán cà phê Mộc</header><h1>Đặt món</h1>
<ul data-req="R02"><li><svg></svg>Cà phê sữa đá 29.000đ</li></ul><div data-req="R03"></div><button data-primary>Đặt</button></body></html>`;

describe('pageGates (10 quy tắc AIPSO, phần đo được bằng code)', () => {
  it('trang đạt mọi cổng', () => expect(pageGates(good, page, brief, check())).toEqual([]));

  it('quy tắc 1: thiếu tên dự án ở title hoặc thân trang', () => {
    expect(pageGates(good.replace(/Quán cà phê Mộc/g, 'Hẻm 24'), page, brief, check()).join()).toMatch(/1\..*Quán cà phê Mộc/);
  });
  it('quy tắc 2 (S2-80): trang không hình vẫn đạt cổng (trang đăng nhập, form); ảnh do bước chấm thẩm mỹ xét', () => {
    expect(pageGates(good.replace('<svg></svg>', ''), page, brief, check())).toEqual([]);
  });
  it('quy tắc 3: nút chính dưới nếp gập hoặc không gắn data-primary', () => {
    expect(pageGates(good, page, brief, check({ primaryAboveFold: false })).join()).toMatch(/3\..*900/);
    expect(pageGates(good, page, brief, check({ primaryAboveFold: null })).join()).toMatch(/3\..*data-primary/);
  });
  it('quy tắc 6: requirement của trang thiếu data-req', () => {
    expect(pageGates(good.replace(' data-req="R03"', ''), page, brief, check()).join()).toMatch(/6\..*R03/);
  });
  it('quy tắc 7: lỗi console hoặc console.assert sai', () => {
    expect(pageGates(good, page, brief, check({ consoleErrors: ['tổng sai'] })).join()).toMatch(/7\..*tổng sai/);
  });
  it('quy tắc 8–9: mọi FAIL của inspect/lint', () => {
    expect(pageGates(good, page, brief, check({ fails: ['edge-text: chữ sát mép'] })).join()).toMatch(/edge-text/);
  });
  it('quy tắc 10: tiền sai định dạng', () => {
    for (const bad of ['35000 đ', '35,000đ', '35.000 VNĐ', '35.000 đ']) expect(pageGates(good.replace('29.000đ', bad), page, brief, check()).join(), bad).toMatch(/10\./);
  });
});

describe('cổng không ép sửa thứ AI không sửa được (L-51)', () => {
  const two = { ...brief, pages: [{ ...page, id: 'trang-chu' }, page] } as unknown as UiBrief;
  const fails = (list: string[], p = page) => pageGates(good, p, two, check({ fails: list })).filter((e) => e.startsWith('8–9'));

  it('font do AIPSO thay (không có tiếng Việt) thì không tính lỗi; dùng font khác hẳn vẫn lỗi', () => {
    expect(fails(['font-not-dealt: The sheet dealt Jost and Jost, but the page renders Lexend.'])).toEqual([]);
    expect(fails(['font-not-dealt: The sheet dealt Jost and Jost, but the page renders Arial.'])).toHaveLength(1);
  });

  it('luật ảnh lớn, hero chỉ áp cho trang đại diện', () => {
    expect(fails(['few-pictures: Only 0 picture(s)', 'focal-point: none'])).toEqual([]);
    expect(fails(['few-pictures: Only 0 picture(s)'], { ...page, id: 'trang-chu' })).toHaveLength(1);
    expect(fails(['contrast: Unreadable text'])).toHaveLength(1);
  });
});

describe('sharedGates (quy tắc 13, S2-80)', () => {
  it('trang vẽ sau Bộ nhận diện phải link shared.css và không định nghĩa lại :root', () => {
    expect(sharedGates(good)).toHaveLength(1);
    expect(sharedGates(good)[0]).toMatch(/13\..*shared\.css/);
    const linked = good.replace('</title>', '</title><link rel="stylesheet" href="shared.css">');
    expect(sharedGates(linked)).toEqual([]);
    expect(sharedGates(linked.replace('</head>', '<style>:root{--accent:#f00}</style></head>')).join()).toMatch(/:root/);
  });
});

describe('guideGates (Bộ nhận diện)', () => {
  const guide = `<!doctype html><html><head><title>Bộ nhận diện · Quán cà phê Mộc</title><style id="shared">:root{--accent:#a33}</style></head><body><svg data-logo viewBox="0 0 120 24"><text>Quán cà phê Mộc</text></svg><h1>Quán cà phê Mộc</h1></body></html>`;
  it('đủ style#shared, logo data-logo, tên dự án thì đạt', () => expect(guideGates(guide, brief)).toEqual([]));
  it('tách shared.css và logo.svg (thêm xmlns để mở được như file riêng)', () => {
    const g = splitGuide(guide);
    expect(g.css).toBe(':root{--accent:#a33}\n');
    expect(g.logo).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" data-logo/);
    expect(splitGuide('<html></html>')).toEqual({ css: '\n', logo: null });
  });
  it('thiếu style#shared hoặc logo thì báo rõ', () => {
    expect(guideGates(guide.replace(' id="shared"', ''), brief).join()).toMatch(/style id="shared"/);
    expect(guideGates(guide.replace(' data-logo', ''), brief).join()).toMatch(/data-logo/);
  });
});
