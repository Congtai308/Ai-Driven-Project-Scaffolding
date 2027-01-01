import { QueryClient } from '@tanstack/react-query';

export const queryClient = new QueryClient({
  // Dữ liệu còn mới 15 giây: chuyển qua lại giữa các trang không gọi lại API. Sau khi ghi thì invalidateQueries.
  defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: false, staleTime: 15_000 } },
});
