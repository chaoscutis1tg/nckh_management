import { useEffect, useState } from 'react';
import { Search, UserPlus, Trash2 } from 'lucide-react';
import { Button } from '../ui/Button.jsx';
import { Badge } from '../ui/Badge.jsx';
import { Select } from '../ui/Select.jsx';
import { useDebounce } from '../../hooks/useDebounce.js';
import { formatPersonWithDegree } from '../../lib/formatters.js';
import httpClient from '../../lib/httpClient.js';

export function PersonSnapshotPicker({
  label = 'Danh sách thành viên',
  items = [],
  onChange,
  roleOptions = [],
  defaultRole = '',
  multiRole = false,
  studentMode = false,
  personTypeFilter = '',
  maxItems = null,
  error = null,
}) {
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebounce(query, 500);
  const [suggestions, setSuggestions] = useState([]);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  const fallbackRole = defaultRole || roleOptions[0]?.value || 'thanh_vien';
  const reachedMax = maxItems !== null && items.length >= maxItems;

  useEffect(() => {
    if (!dropdownOpen) return undefined;
    let active = true;
    httpClient
      .get('/people/autocomplete', {
        params: {
          q: debouncedQuery,
          personType: personTypeFilter || undefined,
          limit: 10,
        },
      })
      .then((res) => {
        if (active) setSuggestions(res.data || []);
      })
      .catch(() => {
        if (active) setSuggestions([]);
      });
    return () => {
      active = false;
    };
  }, [debouncedQuery, personTypeFilter, dropdownOpen]);

  const handlePickPerson = (person) => {
    if (reachedMax) return;
    const initialRole =
      items.length === 0 && roleOptions.some((r) => r.value === 'chu_nhiem') ? 'chu_nhiem' : fallbackRole;

    const newItem = {
      personId: person.personId || null,
      code: person.code || '',
      fullName: person.fullName || '',
      academicDegree: person.academicDegree || '',
      unitName: person.unitName || '',
      email: person.email || '',
      phone: person.phone || '',
      studentClass: person.studentClass || '',
      cohort: person.cohort || '',
      ...(multiRole ? { roles: [fallbackRole] } : { role: initialRole }),
    };

    onChange?.([...items, newItem]);
    setQuery('');
    setDropdownOpen(false);
  };

  const handleAddManual = () => {
    if (reachedMax) return;
    const initialRole =
      items.length === 0 && roleOptions.some((r) => r.value === 'chu_nhiem') ? 'chu_nhiem' : fallbackRole;

    onChange?.([
      ...items,
      {
        personId: null,
        code: '',
        fullName: '',
        academicDegree: '',
        unitName: '',
        email: '',
        phone: '',
        studentClass: '',
        cohort: '',
        ...(multiRole ? { roles: [fallbackRole] } : { role: initialRole }),
      },
    ]);
  };

  const updateItem = (idx, patch) => {
    const next = items.map((item, i) => (i === idx ? { ...item, ...patch } : item));
    onChange?.(next);
  };

  const toggleMultiRole = (idx, roleVal) => {
    const current = items[idx]?.roles || [];
    const exists = current.includes(roleVal);
    const nextRoles = exists ? current.filter((r) => r !== roleVal) : [...current, roleVal];
    if (nextRoles.length === 0) return;
    updateItem(idx, { roles: nextRoles });
  };

  const removeItem = (idx) => {
    onChange?.(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-bold text-heading">{label}</span>
          <Badge variant="indigo">
            {items.length}
            {maxItems ? ` / ${maxItems}` : ''} người
          </Badge>
        </div>

        {!reachedMax && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-64 sm:w-72">
              <Search className="w-3.5 h-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={query}
                onFocus={() => setDropdownOpen(true)}
                onBlur={() => setTimeout(() => setDropdownOpen(false), 180)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setDropdownOpen(true);
                }}
                placeholder="Tìm nhanh nhân sự trong danh mục..."
                className="w-full h-9 pl-8 pr-3 rounded-lg border border-input-border bg-input text-foreground placeholder:text-muted-foreground text-xs focus:outline-none focus:border-primary"
              />

              {dropdownOpen && suggestions.length > 0 && (
                <ul className="absolute z-30 mt-1 w-full max-h-52 overflow-y-auto rounded-xl border border-border bg-card shadow-lg divide-y divide-border/60 text-xs">
                  {suggestions.map((s) => (
                    <li key={s.personId}>
                      <button
                        type="button"
                        onMouseDown={(e) => e.preventDefault()}
                        onClick={() => handlePickPerson(s)}
                        className="w-full text-left px-3 py-2 hover:bg-accent-soft flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-heading truncate">
                            {formatPersonWithDegree(s.academicDegree, s.fullName)}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {[
                              s.code,
                              s.studentClass ? `Lớp ${s.studentClass}` : '',
                              s.unitName,
                            ]
                              .filter(Boolean)
                              .join(' · ')}
                          </p>
                        </div>
                        <span className="text-[10px] font-semibold text-primary shrink-0">+ Chọn</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Button variant="secondary" size="sm" leftIcon={UserPlus} onClick={handleAddManual}>
              Nhập tay
            </Button>
          </div>
        )}
      </div>

      {error && (
        <p role="alert" className="text-xs font-medium text-destructive">
          {error}
        </p>
      )}

      {items.length === 0 ? (
        <p className="text-xs text-muted-foreground py-4 text-center rounded-xl border border-dashed border-border bg-surface-subtle">
          Chưa có nhân sự nào. Gõ tên vào ô tìm nhanh ở trên để chọn từ danh sách nhân sự hoặc bấm &ldquo;Nhập tay&rdquo;.
        </p>
      ) : (
        <div className="space-y-2">
          {items.map((item, idx) => (
            <div
              key={`${item.personId || 'manual'}-${idx}`}
              className="p-3 rounded-xl border border-border bg-card grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-xs"
            >
              <div className="sm:col-span-4">
                <input
                  type="text"
                  value={item.fullName}
                  onChange={(e) => updateItem(idx, { fullName: e.target.value })}
                  placeholder="Họ và tên *"
                  className="w-full h-9 px-2.5 rounded-lg border border-input-border bg-input font-medium text-foreground focus:outline-none focus:border-primary"
                />
              </div>

              {studentMode ? (
                <>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={item.code || ''}
                      onChange={(e) => updateItem(idx, { code: e.target.value })}
                      placeholder="Mã SV"
                      className="w-full h-9 px-2.5 rounded-lg border border-input-border bg-input text-foreground font-mono focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={item.studentClass || ''}
                      onChange={(e) => updateItem(idx, { studentClass: e.target.value })}
                      placeholder="Lớp / Khóa"
                      className="w-full h-9 px-2.5 rounded-lg border border-input-border bg-input text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>
                </>
              ) : (
                <>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={item.academicDegree || ''}
                      onChange={(e) => updateItem(idx, { academicDegree: e.target.value })}
                      placeholder="Học vị"
                      className="w-full h-9 px-2.5 rounded-lg border border-input-border bg-input text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <input
                      type="text"
                      value={item.unitName || ''}
                      onChange={(e) => updateItem(idx, { unitName: e.target.value })}
                      placeholder="Đơn vị"
                      className="w-full h-9 px-2.5 rounded-lg border border-input-border bg-input text-foreground focus:outline-none focus:border-primary"
                    />
                  </div>
                </>
              )}

              <div className="sm:col-span-3">
                {multiRole ? (
                  <div className="flex flex-wrap gap-1.5">
                    {roleOptions.map((opt) => {
                      const checked = (item.roles || []).includes(opt.value);
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => toggleMultiRole(idx, opt.value)}
                          className={`px-2 py-1 rounded-md text-[11px] font-semibold border transition-colors ${
                            checked
                              ? 'bg-primary text-white border-primary'
                              : 'bg-surface-subtle text-muted-foreground border-border hover:bg-muted hover:text-heading'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <Select
                    value={item.role || fallbackRole}
                    options={roleOptions}
                    onChange={(e) => updateItem(idx, { role: e.target.value })}
                    className="min-h-9 py-1.5 text-xs font-semibold text-primary"
                  />
                )}
              </div>

              <div className="sm:col-span-1 flex justify-end">
                <button
                  type="button"
                  onClick={() => removeItem(idx)}
                  aria-label="Xóa thành viên"
                  className="p-1.5 rounded-lg text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

