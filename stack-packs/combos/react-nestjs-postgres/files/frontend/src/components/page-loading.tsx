/** Hiện trong lúc tải mã của trang (route lazy), thay cho màn trắng. */
export function PageLoading() {
  return (
    <div role="status" className="flex min-h-[40vh] items-center justify-center">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-primary" aria-hidden="true" />
      <span className="sr-only">Đang tải</span>
    </div>
  );
}
