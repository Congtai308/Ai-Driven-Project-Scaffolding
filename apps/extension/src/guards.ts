/** Thư mục chưa được tin cậy (Workspace Trust) thì không chạy gì, chỉ cho xem. */
export function assertTrusted(isTrusted: boolean): void {
  if (!isTrusted) throw new Error('Thư mục này chưa được tin cậy. Bật Workspace Trust để AIPSO chạy.');
}
