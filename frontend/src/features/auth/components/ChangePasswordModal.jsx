import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Button, Modal, PasswordInput } from '../../../components/index.js';
import { toast } from '../../../stores/toast.store.js';
import { authApi } from '../api/auth.api.js';

const schema = z
  .object({
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    newPassword: z.string().min(6, 'Mật khẩu mới phải có ít nhất 6 ký tự'),
    confirmPassword: z.string().min(1, 'Vui lòng xác nhận mật khẩu mới'),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu xác nhận không khớp',
  });

export function ChangePasswordModal({ open, onClose }) {
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { currentPassword: '', newPassword: '', confirmPassword: '' },
  });

  const handleClose = () => {
    reset();
    onClose?.();
  };

  const onSubmit = async (values) => {
    try {
      await authApi.changePassword({
        currentPassword: values.currentPassword,
        newPassword: values.newPassword,
      });
      toast.success('Đổi mật khẩu cá nhân thành công.');
      handleClose();
    } catch (err) {
      if (err.errors?.currentPassword) {
        setError('currentPassword', { message: err.errors.currentPassword });
      } else {
        toast.error(err.message);
      }
    }
  };

  return (
    <Modal
      open={open}
      onClose={handleClose}
      title="Đổi mật khẩu cá nhân (UC01)"
      description="Áp dụng cho tài khoản đang đăng nhập."
      size="sm"
      footer={
        <>
          <Button variant="outline" size="sm" onClick={handleClose}>
            Hủy
          </Button>
          <Button size="sm" loading={isSubmitting} onClick={handleSubmit(onSubmit)}>
            Cập nhật mật khẩu
          </Button>
        </>
      }
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <PasswordInput
          label="Mật khẩu hiện tại"
          required
          error={errors.currentPassword?.message}
          {...register('currentPassword')}
        />
        <PasswordInput
          label="Mật khẩu mới"
          required
          helperText="Tối thiểu 6 ký tự"
          error={errors.newPassword?.message}
          {...register('newPassword')}
        />
        <PasswordInput
          label="Nhập lại mật khẩu mới"
          required
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
      </form>
    </Modal>
  );
}
