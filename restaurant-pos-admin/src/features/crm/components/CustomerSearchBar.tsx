import { Input } from '@/components/ui/input.js';
import { Search, X } from 'lucide-react';
import { useEffect, useState } from 'react';

export function CustomerSearchBar({
  onSearch,
  placeholder = 'Search customer name, phone, or email...',
}: {
  onSearch: (query: string) => void;
  placeholder?: string;
}) {
  const [text, setText] = useState('');

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onSearch(text.trim());
    }, 300);
    return () => window.clearTimeout(timer);
  }, [text, onSearch]);

  return (
    <div className="relative max-w-md">
      <Search
        className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[var(--ink-muted)]"
        aria-hidden="true"
      />
      <Input
        aria-label="Search customers"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={placeholder}
        className="pr-9 pl-9"
      />
      {text ? (
        <button
          type="button"
          aria-label="Clear customer search"
          onClick={() => setText('')}
          className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
