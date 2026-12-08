import { parseApiError } from '@/lib/api-error.js';
import { toDecimalString } from '@/lib/decimal.js';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { toast } from 'sonner';
import { couponsApi } from '../api/coupons.api.js';
import type { CouponValidationResult } from '../types/crm.types.js';

export function useCouponValidator(businessId: string | null) {
  const [code, setCode] = useState('');
  const [orderAmount, setOrderAmount] = useState('500.00');
  const [result, setResult] = useState<CouponValidationResult | null>(null);

  const mutation = useMutation({
    mutationFn: () =>
      couponsApi.validate({
        businessId: businessId!,
        code: code.trim().toUpperCase(),
        orderAmount: toDecimalString(orderAmount),
      }),
    onSuccess: (res) => setResult(res),
    onError: (err) => toast.error(parseApiError(err).message),
  });

  const reset = () => {
    setCode('');
    setResult(null);
  };

  return {
    code,
    setCode,
    orderAmount,
    setOrderAmount,
    validate: () => {
      if (!businessId || !code.trim()) return;
      mutation.mutate();
    },
    result,
    isLoading: mutation.isPending,
    reset,
  };
}
