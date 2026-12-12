// Icon pixel art theo nghĩa (giao diện R3, duyệt 12/12/2026): cùng chất bộ skill-icons và run-settings-icons của M1
// (vòng tròn màu nhạt, viền đậm, hình pixel 12×12). Icon có ảnh vẽ sẵn (media/run, media/skills, media/agents) dùng ảnh;
// còn lại vẽ bằng SVG ô vuông. Chỉ dùng thuộc tính SVG (fill, width), không dùng style (CSP của webview).
import { mediaUrl } from './art.js';

const PAL: Record<string, string> = { k: '#2b1d14', w: '#fff7e8', s: '#9c8b7d', y: '#f5c443', l: '#fff1b0', o: '#ee8b3c', r: '#e0553d', g: '#7fbf4d', u: '#56a8e0', p: '#a083db' };

/** Hình 12×12: '.' trống, chữ cái là màu trong PAL. */
const GLYPH: Record<string, string[]> = {
  folder: ['............', '.kkkk.......', 'kyyyyk......', 'kyyyyykkkkk.', 'kllllllllllk', 'klyyyyyyyyyk', 'kyyyyyyyyyyk', 'kyyyyyyyyyyk', 'kooooooooook', 'kooooooooook', '.kkkkkkkkkk.', '............'],
  rocket: ['.....kk.....', '....kwwk....', '....kwwk....', '...kwuuwk...', '...kwuuwk...', '...kwwwwk...', '..kkwwwwkk..', '.kokwwwwkok.', '.kokkkkkkok.', '..k.kook.k..', '....kyyk....', '.....kk.....'],
  git: ['............', '..kkk...kkk.', '..kok...kok.', '..kkk...kkk.', '...k.....k..', '...k....k...', '...k...k....', '...k.kk.....', '...kk.......', '..kkk.......', '..kok.......', '..kkk.......'],
  monitor: ['............', 'kkkkkkkkkkkk', 'kuuuuuuuuuuk', 'kuwuuuuuuuuk', 'kuuuuuuuuuuk', 'kuuuuuuuuuuk', 'kuuuuuuuuuuk', 'kkkkkkkkkkkk', '.....kk.....', '.....kk.....', '...kkkkkk...', '............'],
  book: ['............', '.kkkkkkkkkk.', '.kppppppppk.', '.kpwwwwwppk.', '.kppppppppk.', '.kpwwwwpppk.', '.kppppppppk.', '.kppppppppk.', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '..kkkkkkkk..', '............'],
  gear: ['.....kk.....', '.kk.kkkk.kk.', '.kkksssskkk.', '..kssssssk..', '.kssskksssk.', 'kkssk..ksskk', 'kkssk..ksskk', '.kssskksssk.', '..kssssssk..', '.kkksssskkk.', '.kk.kkkk.kk.', '.....kk.....'],
  bell: ['.....kk.....', '....kyyk....', '...kyyyyk...', '..kyllyyyk..', '..kylyyyyk..', '..kyyyyyyk..', '..kyyyyyyk..', '.kyyyyyyyyk.', 'kyyyyyyyyyyk', 'kkkkkkkkkkkk', '.....oo.....', '............'],
  bolt: ['......kkkk..', '.....kyyk...', '....kyyk....', '...kyyk.....', '..kyykkkkk..', '.kyyyyyyyk..', '.kkkkkyyk...', '.....kyk....', '....kyk.....', '...kyk......', '..kk........', '............'],
  puzzle: ['............', '....kk......', '...kggk.....', '.kkkggkkkkk.', '.kggggggggk.', '.kggggggggkk', '.kgggggggggk', '.kggggggggkk', '.kggggggggk.', '.kkkkkkkkkk.', '............', '............'],
  film: ['............', 'kkkkkkkkkkkk', 'kskskskskskk', 'kkkkkkkkkkkk', 'krrrrkoooook', 'krrrrkoooook', 'krrrrkoooook', 'krrrrkoooook', 'kkkkkkkkkkkk', 'kskskskskskk', 'kkkkkkkkkkkk', '............'],
  bulb: ['....kkkk....', '...kyyyyk...', '..kyllyyyk..', '..kylyyyyk..', '..kyyyyyyk..', '..kyyyyyyk..', '...kyyyyk...', '....kyyk....', '....kssk....', '....kssk....', '.....kk.....', '............'],
  list: ['............', 'oo.kkkkkkkkk', 'oo.kkkkkkkkk', '............', 'yy.kkkkkkkk.', 'yy.kkkkkkkk.', '............', 'gg.kkkkkk...', 'gg.kkkkkk...', '............', 'ss.kkkkkkk..', 'ss.kkkkkkk..'],
  doc: ['.kkkkkkk....', '.kwwwwwkk...', '.kwwwwwkwk..', '.kwwwwwkkkk.', '.kwsssswwwk.', '.kwwwwwwwwk.', '.kwsssssswk.', '.kwwwwwwwwk.', '.kwsssswwwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '............'],
  flag: ['............', '.kk.........', '.kkkkkkkk...', '.kkrrrrrrk..', '.kkrrwrrrrk.', '.kkrrrrrrk..', '.kkkkkkkk...', '.kk.........', '.kk.........', '.kk.........', 'kkkk........', '............'],
  chart: ['............', '........kkk.', '........kgk.', '....kkk.kgk.', '....kok.kgk.', '....kok.kgk.', 'kkk.kok.kgk.', 'kyk.kok.kgk.', 'kyk.kok.kgk.', 'kyk.kok.kgk.', 'kkkkkkkkkkkk', '............'],
};
const TINT: Record<string, string> = { folder: '#fbe7b0', rocket: '#f9d3c0', git: '#f3dcc6', monitor: '#cfe8f2', book: '#e4dbf5', gear: '#e6ded4', bell: '#fbe7b0', bolt: '#fff0b8', puzzle: '#d7eecd', film: '#f4d5dc', bulb: '#fff3c4', list: '#e3e6ea', doc: '#efe4d2', flag: '#f9d6c9', chart: '#d9eed3' };
const CIRCLE = ['.....kkkkkk.....', '...kkffffffkk...', '..kffffffffffk..', '.kffffffffffffk.', '.kffffffffffffk.', 'kffffffffffffffk', 'kffffffffffffffk', 'kffffffffffffffk', 'kffffffffffffffk', 'kffffffffffffffk', 'kffffffffffffffk', '.kffffffffffffk.', '.kffffffffffffk.', '..kffffffffffk..', '...kkffffffkk...', '.....kkkkkk.....'];

/** Icon có ảnh vẽ sẵn trong media/. */
const IMAGE: Record<string, string> = {
  questions: 'run/questions.webp', review: 'run/review.webp', workers: 'run/workers.webp', budget: 'run/budget.webp', webstyle: 'run/web-style.webp',
  card: 'skills/card.webp', db: 'skills/db.webp', gauge: 'skills/gauge.webp', mail: 'skills/mail.webp', palette: 'skills/palette.webp',
  search: 'skills/search.webp', shield: 'skills/shield.webp', test: 'skills/test.webp', team: 'agents/orchestrator.png',
};
/** Ảnh vắng (test, xem trước không có media/) thì vẽ hình gần nghĩa. */
const FALLBACK: Record<string, string> = { questions: 'bulb', review: 'doc', workers: 'gear', budget: 'chart', webstyle: 'monitor', card: 'doc', db: 'list', gauge: 'chart', mail: 'doc', palette: 'monitor', search: 'doc', shield: 'flag', test: 'puzzle', team: 'gear' };

export const PIXEL_ICONS: readonly string[] = [...Object.keys(GLYPH), ...Object.keys(IMAGE)];

const shade = (hex: string, f: number) => `#${hex.slice(1).match(/../g)!.map((h) => Math.round(parseInt(h, 16) * f).toString(16).padStart(2, '0')).join('')}`;
const cache = new Map<string, string>();

function svgBody(name: string): string {
  const hit = cache.get(name);
  if (hit) return hit;
  const tint = TINT[name]!;
  const edge = shade(tint, 0.72);
  let out = '';
  CIRCLE.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.') out += `<rect x="${x}" y="${y}" width="1.02" height="1.02" fill="${c === 'k' ? edge : tint}"/>`; }));
  GLYPH[name]!.forEach((row, y) => [...row].forEach((c, x) => { if (c !== '.' && PAL[c]) out += `<rect x="${x + 2}" y="${y + 2}" width="1.02" height="1.02" fill="${PAL[c]}"/>`; }));
  cache.set(name, out);
  return out;
}

/** Icon pixel art; size theo px. Tên lạ trả chuỗi rỗng. */
export function px(name: string, size = 24, cls = ''): string {
  const c = `px${cls ? ` ${cls}` : ''}`;
  const img = IMAGE[name];
  if (img) {
    const src = mediaUrl(img);
    if (src) return `<img class="${c}" src="${src}" width="${size}" height="${size}" alt="" aria-hidden="true">`;
    name = FALLBACK[name]!;
  }
  if (!GLYPH[name]) return '';
  return `<svg class="${c}" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${svgBody(name)}</svg>`;
}

/** Icon nét (art.ts) → icon pixel cùng nghĩa, cho đầu thẻ .box. Không có thì giữ icon nét. */
export const PX_FOR: Record<string, string> = {
  folder: 'folder', bell: 'bell', clock: 'flag', chart: 'chart', rocket: 'rocket', branch: 'git', git: 'git', gear: 'gear', shield: 'shield',
  users: 'team', gauge: 'gauge', cpu: 'workers', layers: 'puzzle', files: 'doc', file: 'doc', monitor: 'monitor', zap: 'bolt', check: 'test',
  target: 'gauge', db: 'db', list: 'list', eye: 'webstyle', key: 'bolt', box: 'puzzle', alert: 'bell', help: 'bulb', sliders: 'gear', refresh: 'flag',
};
