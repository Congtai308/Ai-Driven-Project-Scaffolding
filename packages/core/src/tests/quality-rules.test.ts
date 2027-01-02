import { assembleBlueprint, ecommerceFixture } from '@aipco/blueprint';
import { describe, expect, it } from 'vitest';
import { generatePackage } from '../generate';
import { DESIGN_QUALITY } from '../team/design/by-module';
import { NGINX } from '../team/runtime/deploy';

const files = generatePackage(assembleBlueprint({ ...ecommerceFixture, answers: {}, packVersion: '0.1.0' })).files;
const file = (p: string) => String(files.get(p) ?? '');

describe('quy tắc chất lượng cho Agent (S2-157)', () => {
  it('Agent thiết kế API và trang nhận quy tắc bảo mật, dữ liệu, dễ dùng', () => {
    for (const t of ['quyền sở hữu', 'phân trang', 'độ dài tối đa', 'server tính', 'dung lượng tối đa']) expect(DESIGN_QUALITY['interface-api-module.v1']).toContain(t);
    for (const t of ['đang tải', 'xác nhận trước khi xóa', 'nhãn', 'bàn phím']) expect(DESIGN_QUALITY['interface-ui-module.v1']).toContain(t);
  });

  it('khung có quy tắc tải file, dễ dùng cho mọi người và sẵn hàm giới hạn file', () => {
    expect(file('rules/security.md')).toContain('uploadLimits');
    expect(file('rules/security.md')).toContain('Giá, tổng tiền');
    expect(file('rules/frontend.md')).toContain('Dễ dùng cho mọi người');
    expect(file('backend/src/common/upload.ts')).toContain('export function uploadLimits');
  });

  it('Deploy: file giao diện được trình duyệt nhớ lâu', () => {
    expect(NGINX).toContain('location /assets/');
    expect(NGINX).toContain('max-age=31536000, immutable');
  });
});
