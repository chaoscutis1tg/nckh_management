import { cn } from '../lib/cn.js';

/**
 * Cụm Logo Trường Đại học Victoria Hòa Bình:
 * Tự động co gọn dòng phụ trên Sidebar (isDark) để không bao giờ bị cắt chữ.
 */
export function VhbBrandLogo({ theme = 'light', compact = false, className }) {
  const isDark = theme === 'dark';

  return (
    <div className={cn('flex items-center gap-3 select-none min-w-0', className)}>
      <div
        className={cn(
          'w-10 h-10 rounded-xl flex flex-col items-center justify-center shrink-0 transition-transform duration-200 hover:scale-105',
          isDark
            ? 'bg-white/12 border border-white/18 shadow-xs'
            : 'bg-[#F3F5FC] border border-[#E3E8F8]'
        )}
      >
        <svg
          viewBox="0 0 64 52"
          className="w-7 h-6"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
        >
          <path
            d="M10 12C19 13 27 20 32 32C37 20 45 13 54 12C46 17 39 26 33.5 39H30.5C25 26 18 17 10 12Z"
            fill={isDark ? '#FFFFFF' : '#253280'}
          />
          <path
            d="M17 9C24 11 29 17 32 25C35 17 40 11 47 9C41 13 36.5 19 32 29C27.5 19 23 13 17 9Z"
            fill={isDark ? '#90A2E2' : '#4E63C8'}
          />
          <text
            x="32"
            y="48"
            textAnchor="middle"
            fontSize="8.5"
            fontWeight="700"
            fontFamily="serif"
            letterSpacing="0.6"
            fill={isDark ? '#E2E8F0' : '#1E295E'}
          >
            VICTORIA
          </text>
        </svg>
      </div>

      {!compact && (
        <div className="leading-tight min-w-0">
          <p
            className={cn(
              'font-bold text-[14.5px] tracking-tight truncate',
              isDark ? 'text-white' : 'text-[#141B45]'
            )}
          >
            Đại học Victoria Hòa Bình
          </p>
          <p
            className={cn(
              'text-[10px] font-semibold uppercase tracking-[0.07em] mt-0.5 flex items-center gap-1.5 min-w-0',
              isDark ? 'text-[#AEBBEF]' : 'text-slate-500'
            )}
          >
            <span
              className={cn(
                'inline-flex items-center px-1.5 py-[1px] rounded text-[9.5px] font-extrabold tracking-[0.1em] shrink-0',
                isDark
                  ? 'bg-white/16 text-white border border-white/20'
                  : 'bg-[#EEF1FB] text-[#253280] border border-[#D4DCF7]'
              )}
            >
              VHB IRIS
            </span>
            <span className="truncate">
              {isDark ? 'Quản lý KH&CN' : 'Quản lý Nghiên cứu Khoa học'}
            </span>
          </p>
        </div>
      )}
    </div>
  );
}
