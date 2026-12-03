export type AipsoStoreErrorCode = 'INVALID' | 'NOT_FOUND' | 'LOCKED';

/** Lỗi của lớp lưu trữ .aipso/; `file` là đường dẫn tương đối trong .aipso/. */
export class AipsoStoreError extends Error {
  constructor(
    readonly code: AipsoStoreErrorCode,
    readonly file: string,
    message: string,
  ) {
    super(message);
    this.name = 'AipsoStoreError';
  }
}
