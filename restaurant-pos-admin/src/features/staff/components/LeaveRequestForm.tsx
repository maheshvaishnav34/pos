import { Button } from '@/components/ui/button.js';
import { Input } from '@/components/ui/input.js';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select.js';
import { useState } from 'react';

export function LeaveRequestForm({
  isPending,
  onSubmit,
}: {
  isPending: boolean;
  onSubmit: (payload: {
    fromDate: string;
    toDate: string;
    leaveType: string;
    reason: string;
  }) => void;
}) {
  const today = new Date().toISOString().slice(0, 10);
  const [fromDate, setFromDate] = useState(today);
  const [toDate, setToDate] = useState(today);
  const [leaveType, setLeaveType] = useState('CASUAL');
  const [reason, setReason] = useState('');

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit({ fromDate, toDate, leaveType, reason: reason.trim() });
      }}
      className="space-y-4"
    >
      <div>
        <label className="block text-sm font-medium">Leave Type *</label>
        <Select value={leaveType} onValueChange={setLeaveType}>
          <SelectTrigger className="mt-1">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="CASUAL">Casual Leave</SelectItem>
            <SelectItem value="SICK">Sick Leave</SelectItem>
            <SelectItem value="EARNED">Earned Leave</SelectItem>
            <SelectItem value="UNPAID">Unpaid Leave</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-sm font-medium">From Date *</label>
          <Input
            type="date"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
            required
            className="mt-1"
          />
        </div>
        <div>
          <label className="block text-sm font-medium">To Date *</label>
          <Input
            type="date"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
            required
            className="mt-1"
          />
        </div>
      </div>
      <div>
        <label className="block text-sm font-medium">Reason *</label>
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          minLength={3}
          required
          placeholder="Personal or medical reason"
          className="mt-1"
        />
      </div>
      <Button type="submit" disabled={isPending}>
        {isPending ? 'Submitting...' : 'Submit Leave Request'}
      </Button>
    </form>
  );
}
