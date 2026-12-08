import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import { Eye, EyeOff, KeyRound, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';

export interface CredentialEntry {
  key: string;
  value: string;
}

/**
 * Secure AES-256-GCM config field editor.
 * Never logs credential values to console and displays masked hints from `maskedConfig`.
 */
export function EncryptedCredentialField({
  entries,
  maskedConfig,
  onChange,
}: {
  entries: CredentialEntry[];
  maskedConfig?: Record<string, unknown>;
  onChange: (next: CredentialEntry[]) => void;
}) {
  const [revealedKeys, setRevealedKeys] = useState<Record<number, boolean>>({});

  const addEntry = () => {
    onChange([...entries, { key: '', value: '' }]);
  };

  const updateEntry = (index: number, patch: Partial<CredentialEntry>) => {
    const next = entries.map((item, idx) => (idx === index ? { ...item, ...patch } : item));
    onChange(next);
  };

  const removeEntry = (index: number) => {
    onChange(entries.filter((_, idx) => idx !== index));
  };

  const maskedPairs = maskedConfig ? Object.entries(maskedConfig) : [];

  return (
    <div className="space-y-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-subtle)] p-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-primary)]">
          <KeyRound className="size-4 text-[var(--brand-primary)]" aria-hidden="true" />
          <span>Encrypted Connector Credentials</span>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={addEntry}>
          <Plus className="size-3.5" aria-hidden="true" />
          Add Key
        </Button>
      </div>

      {maskedPairs.length > 0 ? (
        <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--surface-card)] p-2.5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ink-muted)]">
            Saved Masked Keys (Leave blank below to preserve existing)
          </p>
          <div className="mt-1.5 grid gap-1 text-xs">
            {maskedPairs.map(([k, v]) => (
              <div key={k} className="flex items-center justify-between gap-2 font-mono">
                <span className="text-[var(--ink-secondary)]">{k}</span>
                <span className="text-[var(--ink-muted)]">{String(v ?? '••••••••')}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {entries.length === 0 ? (
        <p className="text-xs text-[var(--ink-muted)]">
          Click &ldquo;Add Key&rdquo; to set or rotate credentials (for example <code>apiKey</code>,{' '}
          <code>webhookSecret</code>, <code>merchantId</code>). Values are encrypted server-side
          with AES-256-GCM.
        </p>
      ) : (
        <div className="space-y-2">
          {entries.map((entry, idx) => {
            const revealed = Boolean(revealedKeys[idx]);
            return (
              <div key={idx} className="grid grid-cols-[1fr_1.4fr_auto_auto] items-center gap-2">
                <Input
                  value={entry.key}
                  onChange={(e) => updateEntry(idx, { key: e.target.value })}
                  placeholder="Key (e.g. apiKey)"
                  autoComplete="off"
                />
                <Input
                  type={revealed ? 'text' : 'password'}
                  value={entry.value}
                  onChange={(e) => updateEntry(idx, { value: e.target.value })}
                  placeholder="Enter new secret value"
                  autoComplete="new-password"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  onClick={() => setRevealedKeys((prev) => ({ ...prev, [idx]: !prev[idx] }))}
                  aria-label={revealed ? 'Hide secret' : 'Show secret'}
                >
                  {revealed ? (
                    <EyeOff className="size-4" aria-hidden="true" />
                  ) : (
                    <Eye className="size-4" aria-hidden="true" />
                  )}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-[var(--status-danger)]"
                  onClick={() => removeEntry(idx)}
                  aria-label="Remove credential row"
                >
                  <Trash2 className="size-4" aria-hidden="true" />
                </Button>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
