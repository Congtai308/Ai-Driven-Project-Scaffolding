import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { InspectOptions } from './browser';
import { recolorUi } from './recolor';

const base = { ground: '#f5f6f8', surface: '#ffffff', text: '#0c1a33', muted: '#4a5873', accent: '#1550ff', accentInk: '#ffffff', highlight: '#ffcf33' };

describe('đổi màu mockup ở M11 (S2-134)', () => {
  it('viết lại khối màu của mọi trang rồi chụp lại từng trang của hướng đó; không có trình duyệt thì chỉ đổi file', async () => {
    const uiDir = mkdtempSync(join(tmpdir(), 'recolor-'));
    const dir = join(uiDir, 'mockups', 'srs');
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'trang-chu.html'), '<head><style>a{color:#1550ff}</style></head>');
    writeFileSync(join(dir, 'shared.css'), 'b{color:#1550ff}');
    const shot: InspectOptions[] = [];
    const inspect = async (o: InspectOptions) => {
      shot.push(o);
      return { shots: [], fails: [], warns: [], primaryAboveFold: true, consoleErrors: [] };
    };
    const pages = [
      { id: 'trang-chu', direction: 'srs', html: 'mockups/srs/trang-chu.html', kind: 'page' as const },
      { id: 'khac', direction: 'khac', html: 'mockups/khac/khac.html' },
    ];
    await recolorUi({ uiDir, skillsDir: 'skills', direction: 'srs', pages, base, colors: { accent: '#00aa55' }, browser: 'edge.exe', inspect });
    expect(readFileSync(join(dir, 'trang-chu.html'), 'utf8')).toContain('--srs-accent:#00aa55');
    expect(readFileSync(join(dir, 'shared.css'), 'utf8')).toContain('--srs-accent:#00aa55');
    expect(shot.map((s) => s.outDir)).toEqual([join(uiDir, 'work', 'srs', 'trang-chu')]);
    await recolorUi({ uiDir, skillsDir: 'skills', direction: 'srs', pages, base, colors: {}, browser: null, inspect });
    expect(readFileSync(join(dir, 'trang-chu.html'), 'utf8')).toContain('--srs-accent:#1550ff');
    expect(shot).toHaveLength(1);
  });
});
