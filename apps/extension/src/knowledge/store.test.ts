import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { KnowledgeStore, KnowledgeError } from './store.js';

let root: string;
beforeEach(async () => { root = await mkdtemp(join(tmpdir(), 'NGUYỄN CÔNG TÀI kb ')); });
afterEach(() => rm(root, { recursive: true, force: true }));

describe('KnowledgeStore (M10, globalStorage/knowledge.json)', () => {
  it('chưa có file: Của tôi rỗng; Thêm tạo "Loại hệ thống mới" có một chức năng mẫu, lưu ra file', async () => {
    const kb = new KnowledgeStore(root);
    expect(await kb.mine()).toEqual([]);
    const added = await kb.add();
    expect(added.name).toBe('Loại hệ thống mới');
    expect((await kb.mine()).map((k) => k.id)).toEqual([added.id]);
    expect(JSON.parse(await readFile(join(root, 'knowledge.json'), 'utf8')).schemaVersion).toBe(1);
  });

  it('Sao chép loại có sẵn thành "Bán hàng (bản sao)", copiedFrom ghi tên gốc; sao chép lần hai không trùng tên', async () => {
    const kb = new KnowledgeStore(root);
    const a = await kb.copy('ban-hang');
    const b = await kb.copy('ban-hang');
    expect([a.name, b.name]).toEqual(['Bán hàng (bản sao)', 'Bán hàng (bản sao 2)']);
    expect(a.copiedFrom).toBe('Bán hàng');
    expect(a.features.length).toBeGreaterThan(10);
  });

  it('Lưu: kiểm cấu trúc; trùng tên loại có sẵn hoặc loại khác bị chặn; đổi tên thì đổi mã', async () => {
    const kb = new KnowledgeStore(root);
    const a = await kb.add();
    await expect(kb.save(a.id, { ...a, features: [] })).rejects.toThrow(KnowledgeError);
    await expect(kb.save(a.id, { ...a, name: 'bán hàng' })).rejects.toThrow(/trùng tên/);
    const saved = await kb.save(a.id, { ...a, name: 'Phòng khám nha khoa', features: ['Đặt lịch khám', 'Hồ sơ bệnh nhân'] });
    expect(saved.id).toBe('phong-kham-nha-khoa');
    expect((await kb.mine()).map((k) => k.name)).toEqual(['Phòng khám nha khoa']);
  });

  it('Xóa chỉ loại Của tôi; loại có sẵn không xóa, không sửa được', async () => {
    const kb = new KnowledgeStore(root);
    const a = await kb.add();
    await expect(kb.remove('ban-hang')).rejects.toThrow(/có sẵn/);
    await expect(kb.save('ban-hang', { ...a, id: 'ban-hang', name: 'Bán hàng' })).rejects.toThrow(/có sẵn/);
    await kb.remove(a.id);
    expect(await kb.mine()).toEqual([]);
  });

  it('Xuất rồi Nhập: file hỏng hoặc sai cấu trúc báo lỗi rõ; trùng tên thì đổi tên "(nhập 2)"', async () => {
    const kb = new KnowledgeStore(root);
    await kb.copy('dat-lich-hen');
    const file = join(root, 'xuat.json');
    await kb.exportTo(file);
    expect(await kb.importFrom(file)).toBe(1);
    expect((await kb.mine()).map((k) => k.name)).toEqual(['Đặt lịch hẹn (bản sao)', 'Đặt lịch hẹn (bản sao) (nhập 2)']);
    await writeFile(join(root, 'hong.json'), '{không phải json');
    await expect(kb.importFrom(join(root, 'hong.json'))).rejects.toThrow(/không đọc được/);
    await writeFile(join(root, 'sai.json'), JSON.stringify({ schemaVersion: 1, systems: [{ name: 'x' }] }));
    await expect(kb.importFrom(join(root, 'sai.json'))).rejects.toThrow(KnowledgeError);
  });

  it('file knowledge.json hỏng: coi như rỗng, không ném lỗi khi đọc', async () => {
    await writeFile(join(root, 'knowledge.json'), 'hỏng');
    expect(await new KnowledgeStore(root).mine()).toEqual([]);
  });
});
