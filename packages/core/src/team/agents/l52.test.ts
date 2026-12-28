import type { PageCheck, UiBrief } from '@aipco/contracts';
import { describe, expect, it } from 'vitest';
import { LOOK_FAIL, pageGates } from './ux-gates';

const brief = (systemType: string) => ({ projectName: 'Mộc', systemType, uiStyle: 'am-cung', roles: [], sample: {}, pages: [] }) as unknown as UiBrief;
const page = { id: 'menu', name: 'Menu', role: 'ROLE-CUSTOMER', purpose: 'x', requirements: [], fields: [], route: '', spec: '', kind: 'page' as const };
const check = (over: Partial<PageCheck> = {}): PageCheck => ({ shots: [], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [], blends: [], covered: [], ...over });
const html = (img = '') => `<!doctype html><html><head><title>Mộc</title></head><body><header>Mộc</header>${img}</body></html>`;
const PHOTO = '<img src="https://picsum.photos/id/10/400/300" alt="x">';

describe('L-52: cổng giao diện người duyệt đã chê', () => {
  it('header lẫn nền và ô bị che là lỗi', () => {
    const errs = pageGates(html(), page, brief('Bán hàng'), check({ blends: ['header'], covered: ['390px: input#key'] }));
    expect(errs.filter((e) => e.startsWith(LOOK_FAIL))).toHaveLength(2);
    expect(errs.join()).toMatch(/header.*input#key/);
  });
  it('sản phẩm số dùng ảnh chụp ngẫu nhiên là lỗi; quán cà phê thì được', () => {
    expect(pageGates(html(PHOTO), page, brief('Web bán key bản quyền, mã nguồn'), check()).join()).toMatch(/ảnh chụp/);
    expect(pageGates(html(PHOTO), page, brief('Quán cà phê'), check())).toEqual([]);
  });
  it('trang đo bằng bản cũ (không có số đo mới) không bị bắt vẽ lại', () => {
    const old: PageCheck = { shots: [], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [] };
    expect(pageGates(html(PHOTO), page, brief('Web bán key'), old)).toEqual([]);
  });
});
