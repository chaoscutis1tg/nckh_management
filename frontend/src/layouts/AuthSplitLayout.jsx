import { Badge } from '../components/index.js';
import { ServerStatusBanner } from './components/ServerStatusBanner.jsx';

/**
 * Bố cục Đăng nhập 2 cột 50/50 chuẩn theo giao diện mẫu Đại học Victoria Hòa Bình.
 * Tích hợp sẵn thanh cảnh báo trạng thái Máy chủ để xử lý ngoại lệ ngay cả khi máy chủ gặp sự cố ở màn hình đăng nhập / quên mật khẩu.
 */
export default function AuthSplitLayout({ children }) {
  return (
    <div className="min-h-screen flex flex-col bg-background">
      <ServerStatusBanner compact />

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-2">
        {/* Cột trái: Nền sáng #F5F5F7 / Nền tối #0B1022 + Thẻ nổi đổ bóng mềm */}
        <main className="flex items-center justify-center p-5 sm:p-8 lg:p-12">
          <div className="w-full max-w-[440px] bg-card border border-transparent dark:border-border rounded-3xl p-7 sm:p-10 shadow-(--shadow-vhb-card)">
            {children}
          </div>
        </main>

        {/* Cột phải: Nền Royal Indigo Gradient + Vòng tròn đồng tâm mờ */}
        <aside
          aria-label="Giới thiệu không gian nghiên cứu Victoria Hòa Bình"
          className="hidden lg:flex relative overflow-hidden vhb-brand-gradient text-white flex-col justify-between p-12 xl:p-16"
        >
          {/* Họa tiết vòng tròn đồng tâm góc phải giống ảnh mẫu */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-36 -right-36 w-[620px] h-[620px] rounded-full border-[52px] border-white/[0.045]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-12 -right-12 w-[430px] h-[430px] rounded-full border-[36px] border-white/[0.035]"
          />

          <div />

          <div className="relative z-10 max-w-xl space-y-5 my-auto">
            <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-slate-300/85">
              VHB IRIS · INTEGRATED RESEARCH &amp; INNOVATION SYSTEM
            </p>

            <h2 className="text-4xl xl:text-[44px] font-bold leading-[1.18] tracking-tight">
              <span className="block text-white">Tri thức được kết nối.</span>
              <span className="block text-brand-lavender mt-1">Nghiên cứu được dẫn lối.</span>
            </h2>

            <p className="text-[15px] text-slate-200/85 leading-relaxed max-w-md pt-1">
              Không gian thống nhất để quản lý đề tài, công bố, chuyên gia và quy trình giáo trình.
            </p>

            <div className="flex flex-wrap items-center gap-2.5 pt-2">
              <Badge variant="glass" className="px-3.5 py-1.5 text-xs">
                Đề tài &amp; công bố
              </Badge>
              <Badge variant="glass" className="px-3.5 py-1.5 text-xs">
                Quy trình 5 giai đoạn
              </Badge>
              <Badge variant="glass" className="px-3.5 py-1.5 text-xs">
                Dữ liệu tập trung
              </Badge>
            </div>
          </div>

          <footer className="relative z-10 text-[11px] uppercase tracking-[0.16em] text-slate-300/70">
            © VHB IRIS · VHBIRIS.IO.VN · ĐẠI HỌC VICTORIA HÒA BÌNH
          </footer>
        </aside>
      </div>
    </div>
  );
}
