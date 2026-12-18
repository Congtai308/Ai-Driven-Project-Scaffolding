import { Toaster as Sonner } from 'sonner';

/** Thông báo góc màn hình 3 giây (thành công, lỗi kèm "Thử lại"). Gọi bằng toast.success(...) / toast.error(...). */
export function Toaster() {
  return <Sonner position="top-right" richColors closeButton duration={3000} toastOptions={{ className: 'font-sans' }} />;
}

export { toast } from 'sonner';
