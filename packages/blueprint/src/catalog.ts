import type { BackendId, FrontendId } from './schema';

/**
 * Danh mục stack (R-CATALOG). Thu hẹp phạm vi 25/11/2026 theo bản mô tả v9: chỉ còn S1
 * React · NestJS · Prisma · PostgreSQL (+ Docker). S2–S6 chuyển sang "Hướng phát triển".
 */
export interface StackCombo {
  id: 'S1';
  frontend: FrontendId;
  backend: BackendId;
  database: 'postgresql';
  orm: 'prisma';
  tier: 1;
  packId: string;
  label: string;
  available: boolean;
}

export const STACK_CATALOG: readonly StackCombo[] = [
  { id: 'S1', frontend: 'react', backend: 'nestjs', database: 'postgresql', orm: 'prisma', tier: 1, packId: 'react-nestjs-postgres', label: 'React · NestJS · Prisma · PostgreSQL', available: true },
] as const;

export function findCombo(frontend: FrontendId, backend: BackendId): StackCombo {
  const combo = STACK_CATALOG.find((c) => c.frontend === frontend && c.backend === backend);
  if (!combo) throw new Error(`Tổ hợp ${frontend}+${backend} không có trong danh mục`);
  return combo;
}
