import { IMAGE_TYPES, uploadLimits } from './upload';

describe('giới hạn file tải lên', () => {
  const options = uploadLimits(IMAGE_TYPES, 2);
  const accept = (mimetype: string, originalname: string) =>
    new Promise<boolean>((done) => options.fileFilter(null, { mimetype, originalname }, (_error, ok) => done(ok)));

  it('một file, tối đa đúng số MB đã khai', () => {
    expect(options.limits).toEqual({ fileSize: 2 * 1024 * 1024, files: 1 });
  });

  it('chỉ nhận đúng loại và đuôi', async () => {
    expect(await accept('image/png', 'A.PNG')).toBe(true);
    expect(await accept('image/png', 'a.exe')).toBe(false);
    expect(await accept('text/html', 'a.png')).toBe(false);
  });
});
