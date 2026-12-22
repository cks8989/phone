import React, { useEffect, useState } from 'react';
import { formatWithCommas, parseCurrencyDigits } from '../../utils/format';

interface CurrencyInputProps {
  value: number | null | undefined;
  onChange: (value: number | null) => void;
  allowEmpty?: boolean;
  placeholder?: string;
  className?: string;
}

export function CurrencyInput({
  value,
  onChange,
  allowEmpty = false,
  placeholder,
  className = '',
}: CurrencyInputProps) {
  const [isCleared, setIsCleared] = useState(false);

  useEffect(() => {
    if (value !== null && value !== undefined && value !== 0) {
      setIsCleared(false);
    }
  }, [value]);

  const displayValue = (() => {
    if (value === null || value === undefined) return '';
    if (value === 0 && isCleared) return '';
    return formatWithCommas(value);
  })();

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const parsed = parseCurrencyDigits(e.target.value);
    if (parsed === null) {
      setIsCleared(true);
      onChange(allowEmpty ? null : 0);
      return;
    }
    setIsCleared(false);
    onChange(parsed);
  };

  const handleBlur = () => {
    setIsCleared(false);
  };

  return (
    <input
      type="text"
      inputMode="numeric"
      value={displayValue}
      onChange={handleChange}
      onBlur={handleBlur}
      placeholder={placeholder}
      className={className}
    />
  );
}
