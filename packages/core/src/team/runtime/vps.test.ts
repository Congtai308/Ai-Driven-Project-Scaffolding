import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { prepareVps } from './vps';

function project(khungDir = 'web') {
  const dir = mkdtempSync(join(process.env.AIPSO_TEST_TMP || tmpdir(), 'Dự án vps '));
  const khung = join(dir, khungDir);
  mkdirSync(khung, { recursive: true });
  writeFileSync(join(khung, 'package.json'), '{}');
  writeFileSync(join(khung, '.env.example'), 'JWT_SECRET=dev_access\nJWT_REFRESH_SECRET=dev_refresh\nJWT_ACCESS_TTL=15m\nPAGE_SIZE=20\n');
  return { dir, khung };
}
const read = (f: string) => readFileSync(f, 'utf8');

describe('Deploy lên VPS: soạn sẵn file (S2-151)', () => {
  it('tự sao lưu cơ sở dữ liệu hằng ngày, giữ 7 ngày; log không phình mãi (S2-157)', () => {
    const c = read(join(prepareVps(project()).bundle, 'docker-compose.yml'));
    expect(c).toContain('./sao-luu:/sao-luu');
    expect(c).toContain('pg_dump');
    expect(c).toContain('-mtime +7 -delete');
    expect(c.match(/logging: \*log/g)).toHaveLength(4);
    expect(c).toContain('max-size: "10m"');
  });

  it('thư mục dua-len-mang chỉ có hai file người dùng cần, tự bỏ khỏi git, nằm ngoài mã web', () => {
    const p = project();
    const r = prepareVps(p);
    expect(r.folder).toBe(join(p.dir, 'dua-len-mang'));
    expect(read(join(r.folder, '.gitignore'))).toBe('*\n');
    expect(existsSync(r.env)).toBe(true);
    expect(existsSync(r.script)).toBe(true);
    expect(existsSync(join(p.khung, 'dua-len-mang'))).toBe(false);
  });

  it('cấu hình: IP và tên miền để trống; mật khẩu CSDL và khóa đăng nhập tạo ngẫu nhiên, không dùng giá trị dev', () => {
    const env = read(prepareVps(project()).env);
    expect(env).toMatch(/^IP=$/m);
    expect(env).toMatch(/^TEN_MIEN=$/m);
    expect(env).toMatch(/^DB_PASSWORD=[0-9a-f]{32}$/m);
    expect(env).toMatch(/^JWT_SECRET=[0-9a-f]{32}$/m);
    expect(env).toMatch(/^JWT_REFRESH_SECRET=[0-9a-f]{32}$/m);
    expect(env).not.toContain('dev_');
    expect(env).not.toContain('PAGE_SIZE');
  });

  it('làm lại không đổi cấu hình đã có (giữ mật khẩu CSDL và IP người dùng đã điền)', () => {
    const p = project();
    const r = prepareVps(p);
    writeFileSync(r.env, `${read(r.env).replace('IP=', 'IP=203.0.113.7')}`);
    const before = read(r.env);
    prepareVps(p);
    expect(read(r.env)).toBe(before);
  });

  it('bộ đóng gói trong .aipso/deploy/vps: CSDL không mở ra ngoài, HTTPS theo tên miền', () => {
    const p = project();
    const r = prepareVps(p);
    const compose = read(join(r.bundle, 'docker-compose.yml'));
    expect(compose).toContain('${DB_PASSWORD}');
    expect(compose).not.toContain('5432:5432');
    expect(compose).toContain('caddy reverse-proxy --from ${TEN_MIEN} --to web:80');
    expect(compose).toContain('"443:443"');
    expect(read(r.script)).not.toContain('\r');
    expect(read(r.script)).toContain('docker compose --env-file cau-hinh.env up -d --build');
    for (const f of ['Dockerfile', 'Dockerfile.dockerignore', 'nginx.conf', 'app.env', 'gui.ps1']) expect(existsSync(join(r.bundle, f)), f).toBe(true);
  });

  it('script gửi: UTF-8 BOM, không lưu mật khẩu máy chủ, kiểm IP và tên miền trước khi ghép lệnh', () => {
    const r = prepareVps(project());
    const ps = read(join(r.bundle, 'gui.ps1'));
    expect(ps.charCodeAt(0)).toBe(0xfeff);
    expect(ps).toContain("-notmatch '^[A-Za-z0-9.\\-]+$'");
    expect(ps).toContain('scp ');
    expect(ps).toContain('ssh ');
    expect(ps).not.toMatch(/SecureString|sshpass/);
  });

  it('khung trùng thư mục dự án: không đóng gói theo dua-len-mang, .aipso', () => {
    const r = prepareVps(project('.'));
    expect(read(join(r.bundle, 'gui.ps1'))).toContain('--exclude=dua-len-mang');
  });

  it('chưa có mã web thì báo lỗi dễ hiểu', () => {
    const dir = mkdtempSync(join(process.env.AIPSO_TEST_TMP || tmpdir(), 'rong-'));
    expect(() => prepareVps({ dir, khung: dir })).toThrow('Chưa thấy mã web');
  });
});
