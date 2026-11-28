import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Edit3, Search, X } from 'lucide-react';
import { normalizeArabicSearch } from '../data/iraqHigherEd2026';

export interface ComboOption {
  value: string;
  label: string;
  group?: string;
  hint?: string;
}

interface SearchableComboFieldProps {
  id?: string;
  label: string;
  required?: boolean;
  value: string;
  onChange: (nextValue: string, selectedOption?: ComboOption) => void;
  options: ComboOption[];
  placeholder: string;
  searchPlaceholder?: string;
  customToggleLabel: string;
  customInputPlaceholder: string;
  emptySearchText?: string;
  forceCustomMode?: boolean;
  onCustomModeChange?: (isCustom: boolean) => void;
}

export function SearchableComboField({
  id,
  label,
  required = false,
  value,
  onChange,
  options,
  placeholder,
  searchPlaceholder = 'ابحث بالاسم...',
  customToggleLabel,
  customInputPlaceholder,
  emptySearchText = 'لا توجد نتائج مطابقة؛ يمكنك الإدخال يدوياً أدناه.',
  forceCustomMode,
  onCustomModeChange,
}: SearchableComboFieldProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [internalCustomMode, setInternalCustomMode] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const isCustomMode = forceCustomMode ?? internalCustomMode;

  function setCustomMode(next: boolean) {
    if (forceCustomMode === undefined) {
      setInternalCustomMode(next);
    }
    onCustomModeChange?.(next);
  }

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  useEffect(() => {
    if (isOpen) {
      const t = window.setTimeout(() => searchInputRef.current?.focus(), 40);
      return () => window.clearTimeout(t);
    }
  }, [isOpen]);

  const filteredGroups = useMemo(() => {
    const q = normalizeArabicSearch(searchQuery);
    const matching = q
      ? options.filter((opt) => {
          const hay = normalizeArabicSearch(
            `${opt.label} ${opt.group ?? ''} ${opt.hint ?? ''}`
          );
          return hay.includes(q);
        })
      : options;

    const groups = new Map<string, ComboOption[]>();
    for (const opt of matching) {
      const g = opt.group || 'الخيارات المتاحة';
      const list = groups.get(g) ?? [];
      list.push(opt);
      groups.set(g, list);
    }
    return Array.from(groups.entries());
  }, [options, searchQuery]);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value || o.label === value),
    [options, value]
  );

  return (
    <div ref={rootRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label
          htmlFor={id}
          className="block text-xs font-medium text-[var(--text-primary)]"
        >
          {label} {required && <span className="text-[var(--urgent)]">*</span>}
        </label>
        {isCustomMode ? (
          <button
            type="button"
            onClick={() => {
              setCustomMode(false);
              setSearchQuery('');
              setIsOpen(true);
            }}
            className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            الاختيار من القائمة
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              setCustomMode(true);
              setIsOpen(false);
              onChange('');
            }}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
          >
            <Edit3 className="w-3 h-3" />
            <span>إدخال يدوي</span>
          </button>
        )}
      </div>

      {isCustomMode ? (
        <div className="relative">
          <input
            id={id}
            type="text"
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={customInputPlaceholder}
            className="w-full h-11 px-3.5 pl-9 rounded-xl bg-[var(--bg-inset)] border border-[var(--accent-border)] text-sm text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
          />
          {value && (
            <button
              type="button"
              onClick={() => onChange('')}
              aria-label="مسح النص"
              className="absolute left-2.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-md flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      ) : (
        <button
          id={id}
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-expanded={isOpen}
          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-[var(--bg-inset)] border border-[var(--border-subtle)] hover:border-[var(--accent-border)] focus:outline-none focus:border-[var(--accent)] text-right flex items-center justify-between gap-2 transition-colors cursor-pointer"
        >
          <span
            className={`text-sm truncate ${
              value ? 'text-[var(--text-primary)] font-medium' : 'text-[var(--text-secondary)]/70'
            }`}
          >
            {selectedOption ? selectedOption.label : value || placeholder}
          </span>
          <ChevronDown
            className={`w-4 h-4 text-[var(--text-secondary)] shrink-0 transition-transform duration-150 ${
              isOpen ? 'rotate-180 text-[var(--accent)]' : ''
            }`}
          />
        </button>
      )}

      {!isCustomMode && isOpen && (
        <div className="absolute z-40 left-0 right-0 mt-1 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] shadow-[var(--modal-shadow)] overflow-hidden">
          {/* Search input */}
          <div className="p-2.5 border-b border-[var(--border-subtle)] bg-[var(--bg-inset)]">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--text-secondary)] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={searchPlaceholder}
                className="w-full h-9 pr-9 pl-8 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-secondary)]/60 focus:outline-none focus:border-[var(--accent)]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="مسح البحث"
                  className="absolute left-2 top-1/2 -translate-y-1/2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Options list */}
          <div className="max-h-60 overflow-y-auto p-1.5 space-y-2">
            {filteredGroups.length === 0 ? (
              <p className="px-3 py-4 text-center text-xs text-[var(--text-secondary)]">
                {emptySearchText}
              </p>
            ) : (
              filteredGroups.map(([groupName, items]) => (
                <div key={groupName} className="space-y-0.5">
                  {items.length > 0 && groupName !== 'الخيارات المتاحة' && (
                    <div className="px-2.5 py-1 text-[11px] font-bold text-[var(--accent)] bg-[var(--accent-soft)]/50 rounded-lg">
                      {groupName}
                    </div>
                  )}
                  {items.map((opt) => {
                    const active = opt.label === value || opt.value === value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => {
                          onChange(opt.label, opt);
                          setIsOpen(false);
                          setSearchQuery('');
                        }}
                        className={`w-full text-right px-3 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                          active
                            ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-semibold'
                            : 'text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate">{opt.label}</p>
                          {opt.hint && (
                            <p className="text-[10px] text-[var(--text-secondary)] truncate">
                              {opt.hint}
                            </p>
                          )}
                        </div>
                        {active && <Check className="w-3.5 h-3.5 text-[var(--accent)] shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              ))
            )}
          </div>

          {/* Manual Fallback Action Footer */}
          <div className="p-2 border-t border-[var(--border-subtle)] bg-[var(--bg-inset)]">
            <button
              type="button"
              onClick={() => {
                setCustomMode(true);
                setIsOpen(false);
                if (searchQuery.trim()) {
                  onChange(searchQuery.trim());
                } else {
                  onChange('');
                }
                setSearchQuery('');
              }}
              className="w-full min-h-[38px] px-3 rounded-xl bg-[var(--bg-surface)] border border-[var(--accent-border)] hover:bg-[var(--accent-soft)] text-xs font-semibold text-[var(--accent)] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <Edit3 className="w-3.5 h-3.5 shrink-0" />
              <span>{customToggleLabel}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
