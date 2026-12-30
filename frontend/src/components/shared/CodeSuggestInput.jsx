import { forwardRef, useState } from 'react';
import { Sparkles } from 'lucide-react';
import { Input } from '../ui/Input.jsx';
import httpClient from '../../lib/httpClient.js';

/**
 * Ô nhập mã hồ sơ có nút "Gợi ý mã" tự động từ Backend nhưng vẫn cho phép Chuyên viên sửa tay (Mục 6 & 12).
 */
export const CodeSuggestInput = forwardRef(function CodeSuggestInput(
  { moduleCode = 'M04', unitCode = '', onSuggested, label = 'Mã hồ sơ', required = true, ...props },
  ref
) {
  const [loading, setLoading] = useState(false);

  const handleSuggest = async () => {
    setLoading(true);
    try {
      const res = await httpClient.get('/codes/suggest', {
        params: { moduleCode, unitCode, year: new Date().getFullYear() },
      });
      if (res?.data?.code) {
        onSuggested?.(res.data.code);
      }
    } catch {
      const fallback = `${moduleCode}-${new Date().getFullYear()}-001`;
      onSuggested?.(fallback);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Input
      ref={ref}
      label={label}
      required={required}
      rightAddon={
        <button
          type="button"
          onClick={handleSuggest}
          disabled={loading}
          title="Gợi ý mã tự động theo quy tắc"
          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-accent-soft hover:bg-primary/18 text-primary text-[11px] font-semibold transition-colors"
        >
          <Sparkles className="w-3 h-3" aria-hidden="true" />
          <span>{loading ? '...' : 'Gợi ý'}</span>
        </button>
      }
      {...props}
    />
  );
});
