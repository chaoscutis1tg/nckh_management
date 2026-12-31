import { QueryClient, keepPreviousData } from '@tanstack/react-query';

/**
 * Cấu hình TanStack Query tối ưu tốc độ phản hồi và chịu lỗi sập máy chủ:
 * - keepPreviousData: Giữ nguyên dữ liệu đang hiển thị trên bảng ngay cả khi tìm kiếm / chuyển trang hoặc máy chủ tạm mất kết nối.
 * - retry thông minh: `httpClient` đã tự thử lại ngầm 2 lần cho các pha chập chờn < 2s; nếu máy chủ sập hẳn (`error.isOutage`),
 *   dừng retry dồn dập trên từng bảng và nhường cho `useConnectionStore` dò `/api/health` mỗi 3 giây rồi tự `invalidateQueries()`.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60 * 1000,
      gcTime: 15 * 60 * 1000,
      placeholderData: keepPreviousData,
      retry: (failureCount, error) => {
        if (error?.isOutage) return false;
        if (error?.status >= 400 && error?.status < 500) return false;
        return failureCount < 1;
      },
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
    },
  },
});
