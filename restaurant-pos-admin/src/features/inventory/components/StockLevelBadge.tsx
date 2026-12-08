import { Badge } from '@/components/ui/badge.js';
import { multiplyDecimal, parseDecimal } from '@/lib/decimal.js';

export function StockLevelBadge({
  currentQty,
  reorderLevel,
}: {
  currentQty: string;
  reorderLevel: string;
}) {
  const qty = parseDecimal(currentQty);
  const min = parseDecimal(reorderLevel);
  const warning = multiplyDecimal(min, '1.5');

  if (qty.lte(0) || qty.lte(min)) {
    return <Badge variant="danger">Low / Critical</Badge>;
  }
  if (qty.lte(warning)) {
    return <Badge variant="warning">Near Reorder</Badge>;
  }
  return <Badge variant="success">Healthy</Badge>;
}
