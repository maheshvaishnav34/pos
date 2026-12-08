import { TooltipProvider } from '@/components/ui/tooltip.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SensitiveFieldMask } from '../components/SensitiveFieldMask.js';

describe('SensitiveFieldMask', () => {
  it('masks sensitive fields when caller lacks staff.manage permission', () => {
    render(
      <TooltipProvider>
        <SensitiveFieldMask label="Bank Account" value="5010099887766" canReveal={false} />
      </TooltipProvider>,
    );

    expect(screen.queryByText('5010099887766')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Bank Account: Restricted')).toHaveTextContent('••••••••');
  });

  it('reveals value and copy control when caller has staff.manage permission', () => {
    render(
      <TooltipProvider>
        <SensitiveFieldMask label="PAN Number" value="ABCDE1234F" canReveal={true} />
      </TooltipProvider>,
    );

    expect(screen.getByText('ABCDE1234F')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copy PAN Number' })).toBeInTheDocument();
  });
});
