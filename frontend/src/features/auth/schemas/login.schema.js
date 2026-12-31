import { z } from 'zod';

export const loginSchema = z.object({
  username: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập Email, tên đăng nhập, mã giảng viên hoặc mã sinh viên'),
  password: z
    .string()
    .min(1, 'Vui lòng nhập mật khẩu'),
});
