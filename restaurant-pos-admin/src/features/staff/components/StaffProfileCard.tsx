import { formatCurrency } from '@/lib/decimal.js';
import type { StaffProfile } from '../types/staff.types.js';
import { SensitiveFieldMask } from './SensitiveFieldMask.js';

export function StaffProfileCard({
  profile,
  canRevealSensitive,
}: {
  profile: StaffProfile;
  canRevealSensitive: boolean;
}) {
  return (
    <div className="rounded-2xl border border-[var(--border-subtle)] bg-[var(--surface-card)] p-5 shadow-xs space-y-4">
      <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] pb-3">
        <div className="flex size-11 items-center justify-center rounded-full bg-[var(--brand-primary-soft)] font-bold text-[var(--brand-primary)]">
          {(profile.user?.name ?? profile.employeeCode).slice(0, 2).toUpperCase()}
        </div>
        <div>
          <h3 className="font-bold text-[var(--ink-primary)]">
            {profile.user?.name ?? profile.employeeCode}
          </h3>
          <p className="text-xs text-[var(--ink-muted)]">
            {profile.designation} • <code>{profile.employeeCode}</code>
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
        <div>
          <span className="block text-[var(--ink-muted)]">Monthly Salary</span>
          <span className="font-semibold tabular-nums">
            {canRevealSensitive && profile.monthlySalary
              ? formatCurrency(profile.monthlySalary)
              : '••••••••'}
          </span>
        </div>
        <div>
          <span className="block text-[var(--ink-muted)]">Bank Account</span>
          <SensitiveFieldMask
            label="Bank Account"
            value={profile.bankAccountNumber}
            canReveal={canRevealSensitive}
          />
        </div>
        <div>
          <span className="block text-[var(--ink-muted)]">IFSC Code</span>
          <SensitiveFieldMask
            label="IFSC Code"
            value={profile.ifscCode}
            canReveal={canRevealSensitive}
          />
        </div>
        <div>
          <span className="block text-[var(--ink-muted)]">PAN Number</span>
          <SensitiveFieldMask
            label="PAN Number"
            value={profile.panNumber}
            canReveal={canRevealSensitive}
          />
        </div>
        <div>
          <span className="block text-[var(--ink-muted)]">Aadhaar Last 4</span>
          <SensitiveFieldMask
            label="Aadhaar Last 4"
            value={profile.aadhaarLast4}
            canReveal={canRevealSensitive}
          />
        </div>
      </div>
    </div>
  );
}
