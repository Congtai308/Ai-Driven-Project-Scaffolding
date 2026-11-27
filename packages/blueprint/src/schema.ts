import { z } from 'zod';

/** Mã yêu cầu R01..R99 hoặc SEC cho test bảo mật chung. */
export const RequirementId = z.string().regex(/^R\d{2}$/, 'Mã yêu cầu dạng R01');
export const TestScope = z.union([RequirementId, z.literal('SEC')]);

export const Priority = z.enum(['Must', 'Should', 'Could']);
/** STAFF = ADMIN hoặc STAFF (nhân viên vận hành); ADMIN = chỉ quản trị viên. */
export const AuthLevel = z.enum(['public', 'auth', 'ADMIN', 'STAFF', 'CUSTOMER']);
export const PageAuth = z.enum(['public', 'guest', 'CUSTOMER', 'ADMIN', 'STAFF', 'auth']);

/* ---------------------------------------------------------------- stack */
/** Thu hẹp phạm vi (25/11/2026, theo v9): một stack duy nhất React + NestJS + PostgreSQL + Docker. */
export const FrontendId = z.enum(['react']);
export const BackendId = z.enum(['nestjs']);
export const StylePreset = z.enum(['clean-commerce', 'corporate', 'friendly', 'minimal-dark']);

export const StackSelection = z.object({
  frontend: FrontendId,
  backend: BackendId,
  packId: z.string(),
  packVersion: z.string(),
  locked: z.boolean(),
});

/* ---------------------------------------------------------------- yêu cầu */
export const Requirement = z.object({
  id: RequirementId,
  title: z.string().min(2),
  priority: Priority,
  roles: z.array(z.string()).min(1),
  description: z.string().min(5),
  flow: z.array(z.string()).min(1),
  constraints: z.array(z.string()).default([]),
  edgeCases: z.array(z.object({ case: z.string(), result: z.string() })).default([]),
  acceptance: z.array(z.string()).min(1),
});

export const Role = z.object({
  id: z.string().regex(/^[A-Z_]+$/),
  name: z.string(),
  description: z.string(),
});

export const Clarification = z.object({
  id: z.string(),
  question: z.string(),
  options: z.array(z.string()).min(2),
  default: z.string(),
  answer: z.string().optional(),
});

/* ---------------------------------------------------------------- dữ liệu */
export const FieldType = z.enum(['id', 'string', 'text', 'int', 'money', 'bool', 'datetime', 'enum', 'ref']);

export const EntityField = z.object({
  name: z.string().regex(/^[a-z][a-zA-Z0-9]*$/),
  type: FieldType,
  max: z.number().int().positive().optional(),
  min: z.number().int().optional(),
  nullable: z.boolean().default(false),
  unique: z.boolean().default(false),
  index: z.boolean().default(false),
  default: z.union([z.string(), z.number(), z.boolean()]).optional(),
  enum: z.string().optional(),
  ref: z.object({ entity: z.string(), onDelete: z.enum(['cascade', 'restrict', 'setNull']) }).optional(),
  pattern: z.string().optional(),
  note: z.string().optional(),
});

export const Entity = z.object({
  name: z.string().regex(/^[A-Z][A-Za-z0-9]*$/),
  table: z.string().regex(/^[a-z_]+$/),
  description: z.string().optional(),
  timestamps: z.boolean().default(true),
  fields: z.array(EntityField).min(1),
  uniques: z.array(z.array(z.string())).default([]),
});

export const EnumDef = z.object({
  name: z.string().regex(/^[A-Z][A-Za-z]*$/),
  values: z.array(z.string().regex(/^[A-Z_]+$/)).min(1),
  labels: z.record(z.string(), z.string()).default({}),
});

export const SeedAccount = z.object({
  email: z.string().email(),
  password: z.string(),
  fullName: z.string(),
  role: z.string(),
});

export const Seed = z.object({
  accounts: z.array(SeedAccount).min(1),
  records: z.array(z.object({ entity: z.string(), rows: z.array(z.record(z.string(), z.unknown())) })).default([]),
  rules: z.array(z.string()).default([]),
});

/* ---------------------------------------------------------------- module & API */
export const Module = z.object({
  id: z.string().regex(/^[a-z][a-z-]*$/),
  name: z.string(),
  responsibility: z.string(),
  requirements: z.array(TestScope).default([]),
  entities: z.array(z.string()).default([]),
  dependsOn: z.array(z.string()).default([]),
  /** Có endpoint công khai/HTTP hay chỉ dùng nội bộ */
  internal: z.boolean().default(false),
  transactions: z.array(z.string()).default([]),
});

export const ApiField = z.object({
  name: z.string(),
  type: z.string(),
  required: z.boolean().default(true),
  rule: z.string().optional(),
});

export const ApiError = z.object({
  status: z.number().int(),
  message: z.string(),
  field: z.string().optional(),
  when: z.string(),
});

export const Endpoint = z.object({
  id: z.string().regex(/^[a-z][a-zA-Z0-9-]*\.[a-zA-Z0-9-]+$/, 'id dạng module.action'),
  module: z.string(),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  path: z.string().startsWith('/'),
  auth: AuthLevel,
  requirements: z.array(TestScope).min(1),
  summary: z.string(),
  query: z.array(ApiField).default([]),
  body: z.array(ApiField).default([]),
  status: z.number().int(),
  response: z.string(),
  paged: z.boolean().default(false),
  errors: z.array(ApiError).default([]),
  notes: z.array(z.string()).default([]),
});

export const ApiConventions = z.object({
  baseUrl: z.string(),
  errorFormat: z.string(),
  pagination: z.string(),
  objects: z.array(z.object({ name: z.string(), shape: z.string() })).default([]),
});

/* ---------------------------------------------------------------- giao diện */
export const TestIdDef = z.object({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  element: z.string(),
  note: z.string().optional(),
});

export const Page = z.object({
  route: z.string().startsWith('/').or(z.literal('*')),
  name: z.string(),
  auth: PageAuth,
  group: z.string(),
  requirements: z.array(TestScope).default([]),
  layout: z.enum(['shop', 'admin', 'auth', 'none']),
  description: z.string(),
  apis: z.array(z.string()).default([]),
  testids: z.array(TestIdDef).default([]),
  messages: z.array(z.object({ text: z.string(), when: z.string() })).default([]),
  behaviors: z.array(z.string()).default([]),
});

export const UiCommon = z.object({
  testids: z.array(TestIdDef),
  rules: z.array(z.string()).default([]),
  formats: z.array(z.string()).default([]),
});

/* ---------------------------------------------------------------- test DSL */
export const Actor = z.enum(['none', 'admin', 'staff', 'customer', 'customer2', 'new', 'invalid']);

const Json = z.unknown();

export const ApiExpect = z.object({
  status: z.number().int(),
  message: z.string().optional(),
  fieldError: z.object({ field: z.string(), message: z.string() }).optional(),
  /** đường dẫn dạng a.b.0.c → giá trị mong đợi */
  equals: z.record(z.string(), Json).default({}),
  truthy: z.array(z.string()).default([]),
  absentKeys: z.array(z.string()).default([]),
  length: z.record(z.string(), z.number().int()).default({}),
  sorted: z.object({ path: z.string(), field: z.string(), order: z.enum(['asc', 'desc']) }).optional(),
  every: z.object({ path: z.string(), field: z.string(), contains: z.string() }).optional(),
  /** CORS phải từ chối origin này (không echo lại, không dùng *). */
  corsRejected: z.string().optional(),
});

export const ApiStep = z.object({
  do: z.literal('request'),
  as: Actor.default('none'),
  method: z.enum(['GET', 'POST', 'PUT', 'PATCH', 'DELETE']),
  path: z.string(),
  body: Json.optional(),
  headers: z.record(z.string(), z.string()).default({}),
  save: z.record(z.string(), z.string()).default({}),
  expect: ApiExpect.optional(),
});

export const UiStep = z.discriminatedUnion('do', [
  z.object({ do: z.literal('login'), as: Actor }),
  z.object({ do: z.literal('goto'), path: z.string() }),
  z.object({ do: z.literal('fill'), testid: z.string(), value: z.string() }),
  z.object({ do: z.literal('click'), testid: z.string(), nth: z.number().int().optional() }),
  z.object({ do: z.literal('select'), testid: z.string(), value: z.string() }),
  z.object({ do: z.literal('press'), testid: z.string(), key: z.string() }),
  z.object({ do: z.literal('expectText'), testid: z.string(), text: z.string(), nth: z.number().int().optional() }),
  z.object({ do: z.literal('expectContains'), testid: z.string(), text: z.string() }),
  z.object({ do: z.literal('expectEveryContains'), testid: z.string(), text: z.string() }),
  z.object({ do: z.literal('expectCount'), testid: z.string(), count: z.number().int() }),
  z.object({ do: z.literal('expectVisible'), testid: z.string() }),
  z.object({ do: z.literal('expectHidden'), testid: z.string() }),
  z.object({ do: z.literal('expectDisabled'), testid: z.string() }),
  z.object({ do: z.literal('expectUrl'), path: z.string() }),
]);

export const TestStep = z.union([ApiStep, UiStep]);

export const AcceptanceTest = z.object({
  id: z.string().regex(/^AT-(R\d{2}|SEC)-\d{2}$/),
  scope: TestScope,
  level: z.enum(['api', 'e2e', 'security']),
  polarity: z.enum(['happy', 'negative']),
  title: z.string(),
  when: z.string(),
  then: z.string(),
  steps: z.array(TestStep).min(1),
});

/* ---------------------------------------------------------------- thiết kế */
export const DesignSpec = z.object({
  preset: StylePreset,
  notes: z.array(z.string()).default([]),
});

/* ---------------------------------------------------------------- auth contract cho test */
export const AuthContract = z.object({
  loginEndpoint: z.string(),
  registerEndpoint: z.string(),
  tokenField: z.string(),
  loginRoute: z.string(),
  loginTestids: z.object({ email: z.string(), password: z.string(), submit: z.string() }),
  registerBody: z.record(z.string(), z.string()),
  actors: z.object({
    admin: z.object({ email: z.string(), password: z.string() }),
    customer: z.object({ email: z.string(), password: z.string() }),
    customer2: z.object({ email: z.string(), password: z.string() }),
    /** Nhân viên (role STAFF) – chỉ khi dự án có vai trò nhân viên */
    staff: z.object({ email: z.string(), password: z.string() }).optional(),
  }),
});

/* ---------------------------------------------------------------- Blueprint */
export const Blueprint = z.object({
  schemaVersion: z.literal(1),
  project: z.object({
    name: z.string().min(2),
    slug: z.string().regex(/^[a-z0-9-]+$/),
    type: z.string(),
    language: z.literal('vi'),
    summary: z.string(),
    goal: z.string(),
    outOfScope: z.array(z.string()).default([]),
  }),
  stack: StackSelection,
  design: DesignSpec,
  clarifications: z.array(Clarification).default([]),
  roles: z.array(Role).min(1),
  requirements: z.array(Requirement).min(1),
  nonFunctional: z.array(z.string()).default([]),
  defaults: z.record(z.string(), z.string()).default({}),
  enums: z.array(EnumDef).default([]),
  entities: z.array(Entity).min(1),
  seed: Seed,
  modules: z.array(Module).min(1),
  api: ApiConventions,
  endpoints: z.array(Endpoint).min(1),
  ui: UiCommon,
  pages: z.array(Page).min(1),
  auth: AuthContract,
  /** Rỗng khi Test Agent đang tắt (TEST_AGENT_ENABLED=false) – gói không có test nghiệm thu. */
  tests: z.array(AcceptanceTest),
});

export type Blueprint = z.infer<typeof Blueprint>;
export type BlueprintInput = z.input<typeof Blueprint>;
export type Requirement = z.infer<typeof Requirement>;
export type Entity = z.infer<typeof Entity>;
export type EntityField = z.infer<typeof EntityField>;
export type Endpoint = z.infer<typeof Endpoint>;
export type Page = z.infer<typeof Page>;
export type Module = z.infer<typeof Module>;
export type AcceptanceTest = z.infer<typeof AcceptanceTest>;
export type TestStep = z.infer<typeof TestStep>;
export type ApiStep = z.infer<typeof ApiStep>;
export type UiStep = z.infer<typeof UiStep>;
export type Clarification = z.infer<typeof Clarification>;
export type StackSelection = z.infer<typeof StackSelection>;
export type FrontendId = z.infer<typeof FrontendId>;
export type BackendId = z.infer<typeof BackendId>;
export type StylePreset = z.infer<typeof StylePreset>;
