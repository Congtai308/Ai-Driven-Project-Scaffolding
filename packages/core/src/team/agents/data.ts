import type { DomainModel } from '@aipco/contracts';
import type { DataDesign, EntityField, Lifecycle } from '@aipco/blueprint';
import type { z } from 'zod';
import { entityName } from './convert';

type Data = z.infer<typeof DataDesign>;
type DomainEntity = DomainModel['entities'][number];
type DomainField = DomainEntity['fields'][number];
type Account = Data['seed']['accounts'][number];

/** Mật khẩu dùng thử chung cho mọi tài khoản seed (dữ liệu demo, không phải bí mật). */
export const DEMO_PASSWORD = 'Demo@123';
const DEFAULT_TEXT_MAX = 255;

/** "Chờ pha" → CHO_PHA; giá trị enum của bộ khung chỉ gồm A–Z và _. */
export function enumValue(label: string): string {
  return (
    label
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/đ/gi, 'D')
      .toUpperCase()
      .replace(/[^A-Z]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'VALUE'
  );
}

const pascal = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const roleId = (code: string) => code.replace(/^ROLE-/, '');
/** OrderItem → order_items (bảng chỉ gồm a–z và _). */
const tableOf = (name: string) => `${name.replace(/([a-z])([A-Z])/g, '$1_$2').toLowerCase().replace(/[^a-z_]/g, '')}s`.replace(/(s|x|ch|sh)s$/, '$1es').replace(/([^aeiou])ys$/, '$1ies');
/** Trường ref của Mô hình nghiệp vụ ("customer") → khóa ngoại "customerId". */
const refName = (f: DomainField) => (f.type === 'ref' && !/Id$/.test(f.name) ? `${f.name}Id` : f.name);

/** Độ dài tối đa ghi trong rule: "tối đa 120 ký tự", "8–64 ký tự", "đúng 10 ký tự". */
function maxLength(rule: string): number | undefined {
  const m = rule.match(/(?:tối đa|không quá|<=|≤)\s*(\d+)\s*ký tự/iu) ?? rule.match(/\d+\s*[–-]\s*(\d+)\s*ký tự/u) ?? rule.match(/đúng\s*(\d+)\s*ký tự/iu);
  return m ? Number(m[1]) : undefined;
}

/** Giá trị enum ghi trong rule: "Giá trị: A, B, C; ..." hoặc "Chờ pha, Đã xong". */
function enumLabels(rule: string): string[] {
  const part = rule.match(/(?:giá trị|gồm|một trong)\s*:?\s*([^;.]+)/iu)?.[1] ?? rule.split(/[;.]/)[0] ?? '';
  return [...new Set(part.split(/\s*(?:,|\||\/|\bhoặc\b)\s*/u).map((s) => s.trim()).filter(Boolean))];
}

function isUserEntity(e: DomainEntity): boolean {
  return /^ENT-(USER|ACCOUNT|TAI_KHOAN)$/.test(e.code) || (e.module === 'auth' && e.fields.some((f) => f.name === 'email'));
}

/** Trường khung S1 cần để đăng nhập, thêm vào entity người dùng khi Mô hình nghiệp vụ chưa có. */
const AUTH_FIELDS = ['email', 'passwordHash', 'fullName', 'role'] as const;

/**
 * Thiết kế dữ liệu của khung lấy đúng Mô hình nghiệp vụ (spec/domain.json) làm nguồn: mỗi ENT- thành một entity,
 * mỗi trường giữ tên, kiểu, ràng buộc; enum lấy từ rule hoặc vòng đời ST-. Không dùng AI, không thêm entity nghiệp vụ.
 * Chỉ thêm phần bắt buộc để đăng nhập (entity User và các trường email, passwordHash, fullName, role) khi còn thiếu.
 */
export function domainToData(domain: DomainModel): { data: Data; lifecycles: Lifecycle[] } {
  const enums: Data['enums'] = [];
  const lifecycles: Lifecycle[] = [];
  const nameOf = new Map(domain.entities.map((e) => [e.code, entityName(e.code)]));
  const accountRoles = domain.roles.filter((r) => r.kind !== 'guest');
  const roles = accountRoles.length ? accountRoles : [{ code: 'ROLE-ADMIN', name: 'Quản trị viên', kind: 'admin' as const, description: '' }];
  enums.push({ name: 'Role', values: roles.map((r) => roleId(r.code)), labels: Object.fromEntries(roles.map((r) => [roleId(r.code), r.name])) });

  const userCode = domain.entities.find(isUserEntity)?.code;
  const source: DomainEntity[] = userCode ? domain.entities : [{ code: 'ENT-USER', name: 'Người dùng', module: 'auth', description: 'Tài khoản đăng nhập', fields: [] as DomainField[] }, ...domain.entities];
  if (!userCode) nameOf.set('ENT-USER', 'User');

  const entities = source.map((e) => {
    const name = nameOf.get(e.code)!;
    const isUser = e.code === (userCode ?? 'ENT-USER');
    const fields: EntityField[] = [{ name: 'id', type: 'id', nullable: false, unique: false, index: false }];
    for (const f of e.fields) {
      const base = { name: refName(f), nullable: !f.required, unique: f.unique, index: false, ...(f.rule ? { note: f.rule } : {}) };
      if (f.type === 'text') fields.push({ ...base, type: 'string', max: maxLength(f.rule) ?? DEFAULT_TEXT_MAX });
      else if (f.type === 'longtext') fields.push({ ...base, type: 'text' });
      else if (f.type === 'ref') {
        const target = nameOf.get(f.rule.match(/ENT-[A-Z][A-Z0-9_]*/)?.[0] ?? '') ?? nameOf.get(userCode ?? 'ENT-USER')!;
        fields.push({ ...base, type: 'ref', index: true, ref: { entity: target, onDelete: f.required ? 'restrict' : 'setNull' } });
      } else if (f.type === 'enum') {
        if (isUser && f.name === 'role') {
          fields.push({ ...base, type: 'enum', enum: 'Role' });
          continue;
        }
        const enumName = `${name}${pascal(f.name)}`;
        const st = domain.states.find((s) => s.entity === e.code && (domain.states.filter((x) => x.entity === e.code).length === 1 || /status|state/i.test(f.name)));
        const labels = st ? st.states : enumLabels(f.rule);
        const values = labels.map(enumValue);
        enums.push({ name: enumName, values, labels: Object.fromEntries(labels.map((l, i) => [values[i]!, l]).filter(([v, l]) => v !== l)) });
        fields.push({ ...base, type: 'enum', enum: enumName, ...(values[0] ? { default: values[0] } : {}) });
        if (st) {
          lifecycles.push({
            code: st.code,
            entity: name,
            field: f.name,
            enum: enumName,
            module: e.module,
            transitions: st.transitions.map((t) => ({ from: enumValue(t.from), to: enumValue(t.to), by: roleId(t.by), requirement: t.requirement })),
          });
        }
      } else fields.push({ ...base, type: f.type });
    }
    if (isUser) {
      const has = (re: RegExp) => fields.some((f) => re.test(f.name));
      const note = 'Khung cần để đăng nhập';
      if (!has(/^email$/)) fields.splice(1, 0, { name: 'email', type: 'string', max: 254, nullable: false, unique: true, index: false, note });
      if (!has(/password/i)) fields.push({ name: 'passwordHash', type: 'string', max: 100, nullable: false, unique: false, index: false, note: 'Chuỗi băm bcrypt (BCRYPT_ROUNDS), không lưu mật khẩu gốc' });
      if (!has(/^(fullName|name)$/)) fields.push({ name: 'fullName', type: 'string', max: 100, nullable: false, unique: false, index: false, note });
      if (!has(/^role$/)) fields.push({ name: 'role', type: 'enum', enum: 'Role', nullable: false, unique: false, index: false, note });
    }
    return { name, table: tableOf(name), ...(e.description ? { description: e.description } : {}), timestamps: true, fields, uniques: [] };
  });

  // Mỗi vai trò có tài khoản một tài khoản dùng thử; vai trò khách hàng đầu tiên có thêm tài khoản thứ hai (test quyền sở hữu).
  const firstCustomer = roles.find((r) => r.kind === 'customer') ?? roles.find((r) => r.kind !== 'admin') ?? roles[0]!;
  const accounts: Account[] = roles.flatMap((r) => {
    const local = roleId(r.code).toLowerCase().replace(/_/g, '-');
    const one = { email: `${local}@example.com`, password: DEMO_PASSWORD, fullName: r.name, role: roleId(r.code) };
    return r === firstCustomer ? [one, { ...one, email: `${local}2@example.com`, fullName: `${r.name} 2` }] : [one];
  });
  const data: Data = {
    enums,
    entities,
    seed: {
      accounts,
      records: [],
      rules: ['Mật khẩu trong seedAccounts là mật khẩu gốc để đăng nhập thử; seed.ts băm bằng bcrypt (BCRYPT_ROUNDS) trước khi lưu', 'Mỗi vai trò có tài khoản dùng thử (SRS mục 2.4)'],
    },
  };
  return { data, lifecycles };
}

/**
 * Cổng kiểm khớp thiết kế dữ liệu với Mô hình nghiệp vụ: không thiếu, không thừa entity hay trường.
 * Phần được thêm cho đăng nhập (User, email, passwordHash, fullName, role) và khóa chính id không tính là thừa.
 */
export function dataMatchesDomain(domain: DomainModel, data: Pick<Data, 'entities'>): string[] {
  const issues: string[] = [];
  const byName = new Map(data.entities.map((e) => [e.name, e]));
  const known = new Set<string>();
  for (const e of domain.entities) {
    const name = entityName(e.code);
    known.add(name);
    const mine = byName.get(name);
    if (!mine) {
      issues.push(`${e.code} (${name}) có trong Mô hình nghiệp vụ nhưng thiếu trong thiết kế dữ liệu`);
      continue;
    }
    const expected = new Set(e.fields.map(refName));
    for (const f of e.fields) if (!mine.fields.some((x) => x.name === refName(f))) issues.push(`${name}.${refName(f)} có trong ${e.code} nhưng thiếu trong thiết kế dữ liệu`);
    const allowed = isUserEntity(e) ? new Set<string>(AUTH_FIELDS) : new Set<string>();
    for (const f of mine.fields) if (f.type !== 'id' && !expected.has(f.name) && !allowed.has(f.name)) issues.push(`${name}.${f.name} không có trong Mô hình nghiệp vụ (${e.code})`);
  }
  const userAdded = !domain.entities.some(isUserEntity);
  for (const e of data.entities) if (!known.has(e.name) && !(userAdded && e.name === 'User')) issues.push(`${e.name} không có trong Mô hình nghiệp vụ`);
  return issues;
}

/** Tài khoản bộ test dùng (admin, customer, customer2, staff) chọn từ seed theo loại vai trò, không để AI đoán. */
export function actorsFrom(accounts: Account[], roles: DomainModel['roles']) {
  const kindOf = new Map(roles.map((r) => [roleId(r.code), r.kind]));
  const pick = (a?: Account) => (a ? { email: a.email, password: a.password } : undefined);
  const ofKind = (k: string) => accounts.filter((a) => kindOf.get(a.role) === k);
  const customers = ofKind('customer').length ? ofKind('customer') : accounts.filter((a) => kindOf.get(a.role) !== 'admin');
  const customer = customers[0] ?? accounts[0]!;
  const customer2 = customers.find((a) => a !== customer && a.role === customer.role) ?? customer;
  const staff = ofKind('staff')[0];
  return {
    admin: pick(ofKind('admin')[0] ?? accounts[0])!,
    customer: pick(customer)!,
    customer2: pick(customer2)!,
    ...(staff ? { staff: pick(staff)! } : {}),
  };
}
