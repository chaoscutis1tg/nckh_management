import { QueryClient, keepPreviousData } from '@tanstack/react-query';

/**
 * Cấu hình TanStack Query tối ưu cho hệ thống dữ liệu lớn:
 * - keepPreviousData: Giữ dữ liệu trang hiện tại khi chuyển trang / lọc sau 500ms debounce, chống giật khung bảng.
 * - staleTime 30s & gcTime 10 phút: Tái sử dụng cache thông minh, giảm truy vấn lặp lại về Backend.
 */
export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      gcTime: 10 * 60 * 1000,
      placeholderData: keepPreviousData,
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});
