import { useEffect, useState } from 'react';

/**
 * Trì hoãn cập nhật giá trị tìm kiếm mặc định 500ms khi người dùng đang gõ phím,
 * giảm tải truy vấn API và cơ sở dữ liệu khi dữ liệu lớn.
 */
export function useDebounce(value, delay = 500) {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}
