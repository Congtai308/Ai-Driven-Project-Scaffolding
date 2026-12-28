/**
 * Mã nguồn helper được ghi nguyên văn vào gói đầu ra (acceptance/helpers/*).
 * Viết ở dạng chuỗi để Test Compiler sinh tất định; được typecheck trong golden test.
 */

export const CTX_TS = `import { createHmac } from 'node:crypto';
import { expect, type APIRequestContext, type APIResponse, type Page } from '@playwright/test';
import { ACTORS, API, AUTH, FE } from './config';

export type Actor = 'none' | 'admin' | 'staff' | 'customer' | 'customer2' | 'new' | 'invalid';

export interface ApiExpect {
  status: number;
  message?: string;
  fieldError?: { field: string; message: string };
  equals?: Record<string, unknown>;
  truthy?: string[];
  absentKeys?: string[];
  length?: Record<string, number>;
  sorted?: { path: string; field: string; order: 'asc' | 'desc' };
  every?: { path: string; field: string; contains: string };
  corsRejected?: string;
}

export interface ApiCall {
  as: Actor;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  body?: unknown;
  /** Tên trường multipart → tên file. */
  files?: Record<string, string>;
  headers?: Record<string, string>;
  expect?: ApiExpect;
  save?: Record<string, string>;
}

/** File giả để tải lên: ảnh PNG 1x1 thật, PDF và chữ tối thiểu. */
function fakeFile(name: string): { name: string; mimeType: string; buffer: Buffer } {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  if (['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext)) return { name, mimeType: ext === 'jpg' ? 'image/jpeg' : 'image/' + ext, buffer: Buffer.from(png, 'base64') };
  if (ext === 'pdf') return { name, mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\\n%%EOF\\n') };
  return { name, mimeType: ext === 'zip' ? 'application/zip' : 'text/plain', buffer: Buffer.from('aipso test file\\n') };
}

/** Lấy giá trị theo đường dẫn a.b.0.c */
export function getPath(obj: unknown, path: string): unknown {
  if (!path) return obj;
  return path.split('.').reduce<unknown>((acc, key) => {
    if (acc === null || acc === undefined) return undefined;
    return (acc as Record<string, unknown>)[key];
  }, obj);
}

/** Tìm khóa bị cấm ở mọi độ sâu của JSON. */
export function findKeys(obj: unknown, keys: string[], at = '$'): string[] {
  if (Array.isArray(obj)) return obj.flatMap((v, i) => findKeys(v, keys, at + '[' + i + ']'));
  if (obj && typeof obj === 'object') {
    return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
      (keys.includes(k) ? [at + '.' + k] : []).concat(findKeys(v, keys, at + '.' + k)),
    );
  }
  return [];
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^\${}()|[\\]\\\\]/g, '\\\\$&');
}

export class Ctx {
  private readonly vars: Record<string, unknown> = {};
  private readonly tokens = new Map<Actor, string>();
  private newUser?: { email: string; password: string };
  readonly uniq = Date.now().toString(36) + Math.random().toString(36).slice(2, 8);

  constructor(private readonly request: APIRequestContext, private readonly page?: Page) {}

  /** Mỗi test là một người dùng riêng với bộ đếm giới hạn tần suất của backend (chỉ khi AIPSO_ACCEPTANCE=1). */
  private get testHeader(): Record<string, string> {
    return { 'x-aipso-test': this.uniq };
  }

  /* ---------------- biến & nội suy {{...}} */
  interpolate<T>(value: T): T {
    if (typeof value === 'string') {
      // "{{x}}" đứng một mình → giữ nguyên kiểu (số/boolean) của biến đã lưu
      const whole = /^\\{\\{([a-zA-Z0-9_]+)\\}\\}$/.exec(value);
      if (whole && whole[1] !== 'uniq' && whole[1] in this.vars) return this.vars[whole[1]] as T;
      return value.replace(/\\{\\{([a-zA-Z0-9_.]+)\\}\\}/g, (_m, key: string) => {
        if (key === 'uniq') return this.uniq;
        if (key === 'new.email') return this.newUser?.email ?? '';
        if (!(key in this.vars)) throw new Error('Biến {{' + key + '}} chưa được lưu');
        return String(this.vars[key]);
      }) as T;
    }
    if (Array.isArray(value)) return value.map((v) => this.interpolate(v)) as T;
    if (value && typeof value === 'object') {
      return Object.fromEntries(Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, this.interpolate(v)])) as T;
    }
    return value;
  }

  /* ---------------- tài khoản */
  private async ensureNew(): Promise<{ email: string; password: string }> {
    if (this.newUser) return this.newUser;
    const email = 'at_' + this.uniq + '_new@test.com';
    const password = 'Matkhau@123';
    const body = JSON.parse(JSON.stringify(AUTH.registerBody).replace(/\\{\\{email\\}\\}/g, email).replace(/\\{\\{password\\}\\}/g, password));
    const res = await this.request.post(API + AUTH.registerEndpoint, { data: body, headers: this.testHeader });
    expect(res.status(), 'Tạo khách hàng mới cho test').toBe(201);
    const json = await res.json();
    this.tokens.set('new', String(getPath(json, AUTH.tokenField)));
    this.newUser = { email, password };
    return this.newUser;
  }

  async credentials(actor: Actor): Promise<{ email: string; password: string }> {
    if (actor === 'new') return this.ensureNew();
    if (actor === 'admin' || actor === 'customer' || actor === 'customer2') return ACTORS[actor];
    if (actor === 'staff' && 'staff' in ACTORS) return (ACTORS as Record<string, { email: string; password: string }>).staff!;
    throw new Error('Actor ' + actor + ' không có tài khoản');
  }

  private async token(actor: Actor): Promise<string | undefined> {
    if (actor === 'none') return undefined;
    if (actor === 'invalid') return 'invalid.token.value';
    if (actor === 'new') await this.ensureNew();
    const cached = this.tokens.get(actor);
    if (cached) return cached;
    const cred = await this.credentials(actor);
    const res = await this.request.post(API + AUTH.loginEndpoint, { data: cred, headers: this.testHeader });
    expect(res.status(), 'Đăng nhập ' + actor).toBe(200);
    const token = String(getPath(await res.json(), AUTH.tokenField));
    this.tokens.set(actor, token);
    return token;
  }

  /* ---------------- API */
  async api(call: ApiCall): Promise<unknown> {
    const path = this.interpolate(call.path);
    const token = await this.token(call.as);
    const headers: Record<string, string> = { ...this.testHeader };
    for (const [name, value] of Object.entries(call.headers ?? {})) headers[name] = value === '{{webhookSignature}}' ? value : this.interpolate(value);
    if (token) headers.Authorization = 'Bearer ' + token;
    let data: unknown = call.body === undefined ? undefined : this.interpolate(call.body);
    // Webhook ký HMAC trên đúng body gửi đi; khóa thử trùng khóa trong dữ liệu mẫu của khung (L-60).
    for (const [name, value] of Object.entries(headers)) {
      if (value !== '{{webhookSignature}}') continue;
      data = JSON.stringify(data);
      headers['Content-Type'] = 'application/json';
      headers[name] = createHmac('sha256', process.env.AIPSO_WEBHOOK_KEY ?? 'aipso-test-webhook-key').update(data as string).digest('hex');
    }
    const multipart = call.files
      ? { ...Object.fromEntries(Object.entries((data ?? {}) as Record<string, unknown>).map(([k, v]) => [k, String(v)])), ...Object.fromEntries(Object.entries(call.files).map(([field, name]) => [field, fakeFile(name)])) }
      : undefined;
    const res: APIResponse = await this.request.fetch(API + path, {
      method: call.method,
      headers,
      ...(multipart ? { multipart } : { data }),
      failOnStatusCode: false,
    });
    const text = await res.text();
    let json: unknown = undefined;
    try { json = text ? JSON.parse(text) : undefined; } catch { json = text; }
    const label = call.method + ' ' + path;
    const e = call.expect;
    if (e) {
      expect(res.status(), label + ' → ' + text.slice(0, 300)).toBe(e.status);
      if (e.message !== undefined) expect(getPath(json, 'message'), label + ' message').toBe(this.interpolate(e.message));
      if (e.fieldError) expect(getPath(json, 'errors.' + e.fieldError.field), label + ' errors.' + e.fieldError.field).toBe(this.interpolate(e.fieldError.message));
      for (const [p, v] of Object.entries(e.equals ?? {})) expect(getPath(json, p), label + ' ' + p).toEqual(this.interpolate(v));
      for (const p of e.truthy ?? []) expect(getPath(json, p), label + ' ' + p).toBeTruthy();
      if (e.absentKeys?.length) expect(findKeys(json, e.absentKeys), label + ' không được chứa ' + e.absentKeys.join(', ')).toEqual([]);
      for (const [p, n] of Object.entries(e.length ?? {})) expect((getPath(json, p) as unknown[] | undefined)?.length, label + ' độ dài ' + p).toBe(n);
      if (e.sorted) {
        const values = ((getPath(json, e.sorted.path) as Record<string, unknown>[]) ?? []).map((x) => x[e.sorted!.field] as number);
        const sorted = [...values].sort((a, b) => (e.sorted!.order === 'asc' ? a - b : b - a));
        expect(values, label + ' sắp xếp ' + e.sorted.field).toEqual(sorted);
      }
      if (e.every) {
        for (const item of (getPath(json, e.every.path) as Record<string, unknown>[]) ?? []) {
          expect(String(item[e.every.field])).toContain(e.every.contains);
        }
      }
      if (e.corsRejected) {
        const allowed = res.headers()['access-control-allow-origin'];
        expect(allowed === e.corsRejected || allowed === '*', label + ' CORS cho phép origin lạ: ' + allowed).toBe(false);
      }
    }
    for (const [name, p] of Object.entries(call.save ?? {})) this.vars[name] = getPath(json, p);
    return json;
  }

  /* ---------------- UI */
  private get p(): Page {
    if (!this.page) throw new Error('Test này không có page');
    return this.page;
  }

  async login(actor: Actor): Promise<void> {
    const cred = await this.credentials(actor);
    await this.p.setExtraHTTPHeaders(this.testHeader);
    await this.p.goto(FE + AUTH.loginRoute);
    await this.p.getByTestId(AUTH.loginTestids.email).fill(cred.email);
    await this.p.getByTestId(AUTH.loginTestids.password).fill(cred.password);
    await this.p.getByTestId(AUTH.loginTestids.submit).click();
    await expect(this.p, 'Đăng nhập ' + actor + ' qua giao diện').not.toHaveURL(new RegExp(escapeRe(FE + AUTH.loginRoute) + '(?:[?#].*)?$'));
  }

  async goto(path: string): Promise<void> {
    await this.p.setExtraHTTPHeaders(this.testHeader);
    await this.p.goto(FE + this.interpolate(path));
  }

  el(testid: string, nth = 0) {
    return this.p.getByTestId(testid).nth(nth);
  }

  async fill(testid: string, value: string): Promise<void> {
    await this.el(testid).fill(this.interpolate(value));
  }

  async click(testid: string, nth = 0): Promise<void> {
    await this.el(testid, nth).click();
  }

  async select(testid: string, value: string): Promise<void> {
    await this.el(testid).selectOption(this.interpolate(value));
  }

  async upload(testid: string, file: string): Promise<void> {
    await this.el(testid).setInputFiles(fakeFile(file));
  }

  async press(testid: string, key: string): Promise<void> {
    await this.el(testid).press(key);
  }

  async expectText(testid: string, text: string, nth = 0): Promise<void> {
    await expect(this.el(testid, nth)).toHaveText(this.interpolate(text));
  }

  async expectContains(testid: string, text: string): Promise<void> {
    await expect(this.el(testid)).toContainText(this.interpolate(text));
  }

  async expectEveryContains(testid: string, text: string): Promise<void> {
    const items = this.p.getByTestId(testid);
    await expect(items.first()).toBeVisible();
    for (const t of await items.allTextContents()) expect(t).toContain(this.interpolate(text));
  }

  async expectCount(testid: string, count: number): Promise<void> {
    await expect(this.p.getByTestId(testid)).toHaveCount(count);
  }

  async expectVisible(testid: string): Promise<void> {
    await expect(this.el(testid)).toBeVisible();
  }

  async expectHidden(testid: string): Promise<void> {
    await expect(this.el(testid)).toBeHidden();
  }

  async expectDisabled(testid: string): Promise<void> {
    await expect(this.el(testid)).toBeDisabled();
  }

  async expectUrl(path: string): Promise<void> {
    await expect(this.p).toHaveURL(new RegExp('^' + escapeRe(FE + this.interpolate(path)) + '(?:[?#].*)?$'));
  }
}
`;

export const DB_TS = `import { execSync } from 'node:child_process';

/** Đưa DB về đúng dữ liệu seed (TRUNCATE + seed, id bắt đầu từ 1). */
export function resetDb(): void {
  execSync('npm run db:reseed', { stdio: 'inherit' });
}
`;

export const LOCK_TS = `import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';

/** Kiểm checksum bộ test (chống sửa test – rules/testing.md). */
export function verifyLock(lockPath = 'acceptance/.lock'): void {
  const lock = JSON.parse(readFileSync(lockPath, 'utf8')) as { files: Record<string, string> };
  const bad: string[] = [];
  for (const [file, hash] of Object.entries(lock.files)) {
    if (!existsSync(file)) { bad.push(file + ' (bị xóa)'); continue; }
    const actual = createHash('sha256').update(readFileSync(file, 'utf8').replace(/\\r\\n/g, '\\n'), 'utf8').digest('hex');
    if (actual !== hash) bad.push(file);
  }
  if (bad.length) throw new Error('TAMPERED – bộ test nghiệm thu đã bị sửa: ' + bad.join(', '));
}
`;

export const GLOBAL_SETUP_TS = `import { verifyLock } from './helpers/lock';
import { resetDb } from './helpers/db';

export default async function globalSetup(): Promise<void> {
  verifyLock('acceptance/.lock');
  resetDb();
}
`;
