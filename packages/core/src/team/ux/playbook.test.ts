import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { styleAllowed } from './browser';
import { uxSystem } from './prompts';
import { UI_3D, UI_PLAYBOOK } from './ui-playbook';

const root = join(dirname(fileURLToPath(import.meta.url)), '../../../../..');
const lf = (s: string) => s.replace(/\r\n/g, '\n');

describe('skill giao diện tương lai (S2-115)', () => {
  it('bản dùng ngoài AIPSO khớp bản gửi cho Agent', () => {
    const body = UI_PLAYBOOK.split('\n').slice(1, -1).join('\n');
    expect(lf(readFileSync(join(root, 'docs/skills/giao-dien-tuong-lai/SKILL.md'), 'utf8'))).toContain(lf(body));
  });

  it('chế độ 3D chỉ gửi khi được tick (S2-116)', () => {
    const o = { skillsDir: join(root, 'apps/extension/skills'), kind: 'page' as const, projectName: 'x', kb: '' };
    for (const step of ['page', 'guide', 'fix', 'revise'] as const) {
      expect(uxSystem(step, o), step).not.toContain(UI_3D);
      expect(uxSystem(step, { ...o, threeD: true }), step).toContain(UI_3D);
    }
    const doc = lf(readFileSync(join(root, 'docs/skills/giao-dien-tuong-lai/SKILL.md'), 'utf8'));
    expect(doc).toContain(lf(UI_3D.split('\n').slice(1, -1).join('\n')));
  });

  it('lượt vẽ không kèm luật cấm của taste hay của bộ thông số', () => {
    const kb = '## 1. Idea\nÝ tưởng\n\n## Always\nno gradients, no shadows\n`inspect.mjs` measures.\nSaved to x/direction.json';
    const s = uxSystem('page', { skillsDir: join(root, 'apps/extension/skills'), kind: 'page', projectName: 'x', kb });
    expect(s).not.toContain('<skill file="taste/');
    expect(s).not.toContain('no gradients');
    expect(s).toContain('Ý tưởng');
    expect(s).toContain('Saved to x/direction.json');
  });

  it('cổng bỏ luật trái kiểu, giữ lỗi thật', () => {
    for (const f of ['gradient: x', 'shadow: x', 'hairline: x', 'glass: x', 'few-pictures: x', 'still-page: x', 'focal-point: x']) expect(styleAllowed(f), f).toBe(false);
    for (const f of ['contrast: x', 'overflow: x', 'covered-text: x', 'broken-image: x', 'placeholder-data: x']) expect(styleAllowed(f), f).toBe(true);
  });
});
