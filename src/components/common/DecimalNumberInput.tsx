import React, { useEffect, useRef, useState } from 'react';

interface DecimalNumberInputProps {
  id?: string;
  value: number;
  onValueChange: (val: number) => void;
  min: number;
  max: number;
  integer?: boolean;
  decimals?: number;
  ariaLabel?: string;
  className?: string;
}

function formatNum(val: number, integer: boolean, decimals: number): string {
  if (!Number.isFinite(val)) return '';
  if (integer) return String(Math.round(val));
  return String(+val.toFixed(decimals));
}

/**
 * Controlled numeric input that preserves local draft text while focused so typing
 * multi-digit numbers (e.g. "15", "7.5", "-2") never snaps mid-keystroke.
 * Emits valid in-range values immediately for live recalculation, and clamps on blur.
 */
export function DecimalNumberInput({
  id,
  value,
  onValueChange,
  min,
  max,
  integer = false,
  decimals = 2,
  ariaLabel,
  className = '',
}: DecimalNumberInputProps) {
  const [text, setText] = useState(() => formatNum(value, integer, decimals));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(formatNum(value, integer, decimals));
    }
  }, [value, integer, decimals]);

  const allowNegative = min < 0;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;
    if (integer) {
      raw = raw.replace(allowNegative ? /[^\d-]/g : /[^\d]/g, '');
      if (allowNegative && raw.indexOf('-') > 0) {
        raw = (raw.startsWith('-') ? '-' : '') + raw.replace(/-/g, '');
      }
    } else {
      raw = raw.replace(allowNegative ? /[^\d.-]/g : /[^\d.]/g, '');
      if (allowNegative && raw.indexOf('-') > 0) {
        raw = (raw.startsWith('-') ? '-' : '') + raw.replace(/-/g, '');
      }
      const firstDot = raw.indexOf('.');
      if (firstDot !== -1) {
        raw = raw.slice(0, firstDot + 1) + raw.slice(firstDot + 1).replace(/\./g, '');
      }
    }

    setText(raw);

    if (raw === '' || raw === '-' || raw === '.' || raw === '-.') {
      return;
    }

    const parsed = integer ? parseInt(raw, 10) : parseFloat(raw);
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      onValueChange(integer ? Math.round(parsed) : parsed);
    }
  };

  const handleBlur = () => {
    focusedRef.current = false;
    const parsed = integer ? parseInt(text, 10) : parseFloat(text);
    if (!Number.isFinite(parsed)) {
      setText(formatNum(value, integer, decimals));
      return;
    }
    const clamped = Math.max(min, Math.min(max, integer ? Math.round(parsed) : parsed));
    setText(formatNum(clamped, integer, decimals));
    if (Math.abs(clamped - value) > 1e-9) {
      onValueChange(clamped);
    }
  };

  return (
    <input
      id={id}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      aria-label={ariaLabel}
      value={text}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={handleChange}
      onBlur={handleBlur}
      className={className}
    />
  );
}
