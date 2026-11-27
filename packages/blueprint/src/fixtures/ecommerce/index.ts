import type { ProjectInput } from '../../partials';
import { ecommerceAnalysis } from './analysis';
import { ecommerceData } from './data';
import {
  extCommonTestids, extEndpoints, extEntities, extEnums, extModules, extObjects, extPagePatches, extPages,
  extRequirements, extSeedRecords, extSeedRules, extTests,
} from './ext';
import { ecommerceInterface } from './interface';
import { ecommerceTests } from './tests';

export const ecommerceInput: ProjectInput = {
  name: 'ShopVN',
  description: 'Website bán hàng trực tuyến hoàn chỉnh cho một cửa hàng thời trang: khách xem, tìm, lọc giá, yêu thích, đánh giá sản phẩm; giỏ hàng, sổ địa chỉ, mã giảm giá, giao hàng theo tỉnh, đặt hàng, thanh toán, thông báo, hóa đơn, đổi trả, mua lại; quên mật khẩu; trang nội dung, liên hệ, nhận tin. Khung quản trị có nhân viên: thống kê, báo cáo doanh thu, sản phẩm, tồn kho, danh mục, banner, trang nội dung, mã giảm giá, phí giao, đơn hàng, đổi trả, người dùng, đánh giá, liên hệ, hộp thư, nhật ký, cài đặt.',
  frontend: 'react',
  backend: 'nestjs',
  features: [
    'Đăng ký', 'Đăng nhập', 'Danh sách & tìm sản phẩm', 'Quản lý sản phẩm', 'Giỏ hàng', 'Đặt hàng & thanh toán', 'Đơn hàng của tôi',
    'Quản lý đơn hàng', 'Hủy đơn', 'Hồ sơ & đổi mật khẩu', 'Sổ địa chỉ', 'Quản lý danh mục', 'Đánh giá sản phẩm', 'Danh sách yêu thích',
    'Mã giảm giá', 'Bảng thống kê quản trị', 'Quản lý người dùng (khóa tài khoản)', 'Lịch sử trạng thái đơn', 'Chi tiết đơn quản trị', 'Mua lại đơn cũ',
    'Quên / đặt lại mật khẩu', 'Hộp thư hệ thống', 'Banner trang chủ', 'Sản phẩm nổi bật', 'Sản phẩm liên quan', 'Lọc theo khoảng giá',
    'Gợi ý tìm kiếm', 'Sản phẩm đã xem gần đây', 'Trang nội dung', 'Liên hệ', 'Đăng ký nhận tin', 'Thông báo trong web', 'Giao hàng & phí giao',
    'Hóa đơn in', 'Đổi trả', 'Điều chỉnh tồn kho', 'Nhật ký quản trị', 'Nhân viên (STAFF)', 'Cài đặt cửa hàng', 'Báo cáo doanh thu', 'Kiểm duyệt đánh giá',
  ],
  stylePreset: 'clean-commerce',
};

/* ---- Ghép R01–R20 (file gốc) với R21–R41 (ext.ts) */
const host = (id: string) => ecommerceAnalysis.modules.findIndex((m) => m.id === id);
const modules = [...ecommerceAnalysis.modules];
// dịch vụ nội bộ mail/audit gắn vào auth; module admin phụ thuộc audit
modules[host('auth')] = { ...modules[host('auth')]!, dependsOn: ['mail', 'audit'] };
for (const id of ['users', 'categories', 'products', 'coupons', 'orders']) modules[host(id)] = { ...modules[host(id)]!, dependsOn: [...(modules[host(id)]!.dependsOn ?? []), 'audit'] };
modules[host('orders')] = { ...modules[host('orders')]!, dependsOn: [...(modules[host('orders')]!.dependsOn ?? []), 'mail', 'notifications', 'shipping', 'settings'], requirements: [...(modules[host('orders')]!.requirements ?? []), 'R33'] };
modules[host('stats')] = { ...modules[host('stats')]!, dependsOn: [...(modules[host('stats')]!.dependsOn ?? []), 'settings'] };
modules[host('reviews')] = { ...modules[host('reviews')]!, requirements: [...(modules[host('reviews')]!.requirements ?? []), 'R41'] };
modules[host('products')] = { ...modules[host('products')]!, requirements: [...(modules[host('products')]!.requirements ?? []), 'R24', 'R25', 'R26', 'R27'] };
modules[host('users')] = { ...modules[host('users')]!, requirements: [...(modules[host('users')]!.requirements ?? []), 'R38'] };
modules[host('auth')] = { ...modules[host('auth')]!, requirements: [...(modules[host('auth')]!.requirements ?? []), 'R21', 'R38'] };
// thứ tự module = thứ tự task backend: dịch vụ nền trước, nghiệp vụ dùng chúng sau
const byId = new Map([...modules, ...extModules].map((m) => [m.id, m]));
const order = ['mail', 'audit', 'auth', 'users', 'mailbox', 'audit-logs', 'settings', 'account', 'categories', 'products', 'inventory', 'content', 'contact', 'reviews', 'wishlist', 'notifications', 'shipping', 'cart', 'coupons', 'payments', 'orders', 'returns', 'reports', 'stats'];

const analysis = {
  ...ecommerceAnalysis,
  project: { ...ecommerceAnalysis.project, summary: ecommerceInput.description },
  requirements: [...ecommerceAnalysis.requirements, ...extRequirements],
  modules: order.map((id) => byId.get(id)!),
};

const data = {
  ...ecommerceData,
  enums: [...(ecommerceData.enums ?? []), ...(extEnums ?? [])],
  entities: [...ecommerceData.entities, ...extEntities],
  seed: { ...ecommerceData.seed, records: [...(ecommerceData.seed.records ?? []), ...(extSeedRecords ?? [])], rules: [...(ecommerceData.seed.rules ?? []), ...extSeedRules] },
};

const iface = {
  ...ecommerceInterface,
  defaults: { ...ecommerceInterface.defaults, 'Email': 'Không gửi thật; ghi vào hộp thư mô phỏng email_logs (R22)', 'Quyền quản trị': 'ADMIN toàn quyền; STAFF chỉ endpoint ghi "ADMIN hoặc STAFF"' },
  api: { ...ecommerceInterface.api, objects: [...(ecommerceInterface.api.objects ?? []), ...(extObjects ?? [])] },
  endpoints: [...ecommerceInterface.endpoints, ...extEndpoints],
  ui: {
    ...ecommerceInterface.ui,
    testids: [...ecommerceInterface.ui.testids.map((t) => (t.id === 'admin-nav' ? { ...t, element: 'Menu quản trị theo quyền: ADMIN thấy mọi mục; STAFF chỉ thấy Đơn hàng, Đổi trả, Liên hệ' } : t)), ...extCommonTestids],
    rules: [...(ecommerceInterface.ui.rules ?? []), 'STAFF vào trang chỉ dành cho ADMIN → toast-error "Bạn không có quyền truy cập" và về /admin/orders', 'Footer: tên + hotline cửa hàng, link trang nội dung, ô nhận tin'],
  },
  pages: (() => {
    const pages = ecommerceInterface.pages.map((p) => {
      const patch = extPagePatches[p.route];
      if (!patch) return p;
      return {
        ...p,
        requirements: [...(p.requirements ?? []), ...(patch.requirements ?? [])],
        apis: [...(p.apis ?? []), ...(patch.apis ?? [])],
        testids: [...(p.testids ?? []), ...(patch.testids ?? [])],
        messages: [...(p.messages ?? []), ...(patch.messages ?? [])],
        behaviors: [...(p.behaviors ?? []), ...(patch.behaviors ?? [])],
      };
    });
    const notFound = pages.findIndex((p) => p.route === '*');
    return [...pages.slice(0, notFound), ...extPages, ...pages.slice(notFound)];
  })(),
};

const tests = { tests: [...ecommerceTests.tests.filter((t) => t.scope !== 'SEC'), ...extTests, ...ecommerceTests.tests.filter((t) => t.scope === 'SEC')] };

export const ecommerceFixture = { input: ecommerceInput, analysis, data, iface, tests };
