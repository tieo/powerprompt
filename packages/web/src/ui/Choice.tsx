import type { ReactNode } from 'react';
import { RadioButton, RadioField } from 'react-aria-components';

/** One option of a radio group, the whole row its clickable area. */
export function Choice({ value, className, isDisabled, children }: { value: string; className: string; isDisabled?: boolean; children: ReactNode }) {
  return (
    <RadioField value={value} isDisabled={isDisabled} className="choice">
      <RadioButton className={className}>{children}</RadioButton>
    </RadioField>
  );
}
