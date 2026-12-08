import { Badge } from '@/components/ui/badge.js';

export function OvertimeIndicator({ overtimeMinutes }: { overtimeMinutes?: number }) {
  if (!overtimeMinutes || overtimeMinutes <= 0) return null;
  const hours = (overtimeMinutes / 60).toFixed(1);
  return <Badge variant="warning">OT: {hours}h</Badge>;
}
