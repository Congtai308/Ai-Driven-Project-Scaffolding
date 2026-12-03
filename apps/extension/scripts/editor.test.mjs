import { describe, expect, it } from 'vitest';
import { chooseEditor } from './editor.mjs';

const local = 'C:\\Users\\u\\AppData\\Local';
const ag = `${local}\\Programs\\Antigravity IDE\\_\\Antigravity IDE.exe`;
const vs = `${local}\\Programs\\Microsoft VS Code\\Code.exe`;
const has = (...files) => (p) => files.includes(p);
const base = { LOCALAPPDATA: local, ProgramFiles: 'C:\\Program Files' };

describe('chooseEditor', () => {
  it('đang ở terminal của Antigravity thì mở Antigravity', () => {
    const r = chooseEditor([], { ...base, VSCODE_GIT_ASKPASS_NODE: ag }, has(ag, vs));
    expect(r).toEqual({ name: 'Antigravity', exe: ag });
  });

  it('đang ở terminal của VS Code thì mở VS Code', () => {
    const r = chooseEditor([], { ...base, VSCODE_GIT_ASKPASS_NODE: vs }, has(ag, vs));
    expect(r).toEqual({ name: 'VS Code', exe: vs });
  });

  it('cờ --vscode hoặc --antigravity thắng editor của terminal', () => {
    expect(chooseEditor(['--vscode'], { ...base, VSCODE_GIT_ASKPASS_NODE: ag }, has(ag, vs))?.exe).toBe(vs);
    expect(chooseEditor(['--antigravity'], { ...base, VSCODE_GIT_ASKPASS_NODE: vs }, has(ag, vs))?.exe).toBe(ag);
  });

  it('biến AIPSO_EDITOR_EXE thắng tự dò', () => {
    expect(chooseEditor([], { ...base, AIPSO_EDITOR_EXE: 'D:\\x\\Editor.exe', VSCODE_GIT_ASKPASS_NODE: ag }, has(ag))?.exe).toBe('D:\\x\\Editor.exe');
  });

  it('terminal thường thì mặc định VS Code, không có thì Antigravity', () => {
    expect(chooseEditor([], base, has(ag, vs))?.exe).toBe(vs);
    expect(chooseEditor([], base, has(ag))?.exe).toBe(ag);
  });

  it('không tìm thấy editor nào thì trả null', () => {
    expect(chooseEditor([], base, has())).toBeNull();
  });
});
