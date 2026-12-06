import { afterEach, describe, expect, it } from 'vitest';
import { avatar, PHOTO_AGENTS, setMediaBase } from './art.js';

afterEach(() => setMediaBase(null));

describe('avatar Agent', () => {
  it('có data-media: 13 Agent dùng ảnh media/agents/<id>.png, giữ huy hiệu trạng thái; Agent lạ dùng hình vẽ', () => {
    setMediaBase('vscode-webview://x/media/');
    expect(PHOTO_AGENTS.size).toBe(13);
    const h = avatar('critic', 28, 'done');
    expect(h).toContain('<img src="vscode-webview://x/media/agents/critic.png" alt="" width="28" height="28">');
    expect(h).toContain('av-badge done');
    expect(avatar('spec', 44, 'work')).toMatch(/class="av av-44 photo work"/);
    for (const a of ['orchestrator', 'extract', 'fix', 'build']) expect(avatar(a, 24)).toContain(`agents/${a}.png`);
    expect(avatar('khac', 24)).toContain('<svg');
  });

  it('không có data-media (test, xem trước): hình vẽ SVG', () => {
    expect(avatar('critic', 28)).toContain('<svg');
    expect(avatar('critic', 28)).not.toContain('<img');
  });
});
