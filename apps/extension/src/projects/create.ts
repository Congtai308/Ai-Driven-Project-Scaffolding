import { randomUUID } from 'node:crypto';
import { copyFile, mkdir, readdir, stat } from 'node:fs/promises';
import { basename, dirname, extname, join } from 'node:path';
import { ProjectFile, STORE_PATHS, STORE_SCHEMA_VERSION, type KnowledgeSystem, type NewProjectForm, type TopicFile } from '@aipco/contracts';
import { AipsoStore } from '../store/aipso-store.js';
import type { ProjectRegistry } from './registry.js';

/** Thư mục đã có dự án AIPSO (UC-04 1a): mở dự án đó thay vì tạo mới. */
const MOCKUP_FILE = /\.(html?|css|js|mjs|json|svg|png|jpe?g|gif|webp|avif|ico|woff2?|ttf|otf)$/i;
const MOCKUP_MAX_FILES = 500;
const MOCKUP_MAX_BYTES = 30 * 1024 * 1024;

/**
 * Chép thư mục chứa index.html của mockup: chỉ file giao diện, bỏ file ẩn và node_modules. Thư mục quá lớn (người dùng để
 * index.html ngay ở Desktop, Downloads) thì báo lỗi, không chép.
 */
export async function copyMockup(index: string, to: string): Promise<{ entry: string; files: string[] }> {
  const root = dirname(index);
  const files: string[] = [];
  let bytes = 0;
  const walk = async (rel: string): Promise<void> => {
    for (const e of await readdir(join(root, rel), { withFileTypes: true })) {
      if (e.name.startsWith('.') || e.name === 'node_modules') continue;
      const path = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) await walk(path);
      else if (e.isFile() && MOCKUP_FILE.test(e.name)) {
        bytes += (await stat(join(root, path))).size;
        files.push(path);
        if (files.length > MOCKUP_MAX_FILES || bytes > MOCKUP_MAX_BYTES) throw new Error('Thư mục chứa mockup quá lớn (trên 500 file hoặc 30 MB). Để mockup trong một thư mục riêng rồi chọn lại.');
      }
    }
  };
  await walk('');
  for (const f of files.sort()) {
    await mkdir(dirname(join(to, f)), { recursive: true });
    await copyFile(join(root, f), join(to, f));
  }
  return { entry: basename(index), files };
}

export class ProjectExistsError extends Error {
  constructor(readonly projectId: string, readonly dir: string) {
    super('Thư mục này đã có dự án AIPSO.');
  }
}

export interface CreateDeps {
  registry: ProjectRegistry;
  now: () => Date;
  aipsoVersion: string;
  newId?: () => string;
  /** Tìm loại hệ thống trong bộ tri thức (có sẵn + của tôi) để chép vào dự án; không có thì không chép. */
  knowledge?: (name: string) => Promise<KnowledgeSystem | null>;
}

/** Tên file không trùng trong docs/: SRS.md, SRS-2.md, SRS-3.md… */
function uniqueName(name: string, used: Set<string>): string {
  const ext = extname(name);
  const stem = name.slice(0, name.length - ext.length);
  let out = name;
  for (let i = 2; used.has(out.toLowerCase()); i++) out = `${stem}-${i}${ext}`;
  used.add(out.toLowerCase());
  return out;
}

/** Tạo dự án AIPSO mới (UC-04): .aipso/project.json, input/topic.json, input/run-options.json, chép tài liệu yêu cầu, thêm vào chỉ mục. */
export async function createProject(form: NewProjectForm, d: CreateDeps): Promise<{ id: string; dir: string }> {
  const store = new AipsoStore(form.dir);
  const existing = await store.readJson(STORE_PATHS.project, ProjectFile).catch(() => null);
  if (existing) throw new ProjectExistsError(existing.id, form.dir);

  const project: ProjectFile = {
    schemaVersion: STORE_SCHEMA_VERSION,
    id: (d.newId ?? randomUUID)(),
    name: form.topic.name,
    description: form.topic.description,
    aipsoVersion: d.aipsoVersion,
    createdAt: d.now().toISOString(),
    steps: { analyze: 'pending', design: 'pending', scaffold: 'pending', build: 'pending' },
  };
  await store.init(project);

  let source: TopicFile['source'];
  if (form.source.kind === 'docs') {
    const docsDir = join(store.root, STORE_PATHS.docs);
    await mkdir(docsDir, { recursive: true });
    const used = new Set<string>();
    const files: string[] = [];
    for (const p of form.source.paths) {
      const name = uniqueName(basename(p), used);
      await copyFile(p, join(docsDir, name));
      files.push(name);
    }
    source = { kind: 'docs', files };
  } else {
    source = { kind: 'knowledge', system: form.source.system };
    // Chép loại hệ thống vào dự án (M10): dự án tự chứa, sửa bộ tri thức sau này không đổi dự án đã tạo.
    const k = await d.knowledge?.(form.source.system);
    if (k) await store.writeJson(STORE_PATHS.knowledge, k);
  }
  // Mockup mẫu (S2-139): chép vào dự án để dự án tự chứa; sửa file gốc sau này không đổi dự án.
  if (form.mockup) {
    const { entry } = await copyMockup(form.mockup, join(store.root, STORE_PATHS.mockupDir));
    await store.writeJson(STORE_PATHS.mockup, { entry });
  }
  const topic: TopicFile = { ...form.topic, source };
  await store.writeJson(STORE_PATHS.topic, topic);
  await store.writeJson(STORE_PATHS.runOptions, form.run);
  await d.registry.upsert({ id: project.id, name: project.name, dir: form.dir });
  return { id: project.id, dir: form.dir };
}
