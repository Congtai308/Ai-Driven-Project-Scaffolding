/** Hiện khi một trang lỗi lúc vẽ hoặc không tải được (mất mạng, vừa cập nhật web), thay cho màn trắng. */
export function ErrorScreen() {
  return (
    <div data-testid="error-screen" role="alert" className="flex min-h-screen flex-col items-center justify-center gap-4 p-6 text-center">
      <h1 className="text-xl font-semibold">Trang đang gặp lỗi</h1>
      <p className="text-muted">Bạn thử tải lại. Nếu vẫn lỗi, hãy về trang chủ.</p>
      <div className="flex gap-3">
        <button type="button" className="rounded-md bg-primary px-4 py-2 text-on-primary" onClick={() => window.location.reload()}>
          Tải lại
        </button>
        <a href="/" className="rounded-md border border-border px-4 py-2">
          Về trang chủ
        </a>
      </div>
    </div>
  );
}
