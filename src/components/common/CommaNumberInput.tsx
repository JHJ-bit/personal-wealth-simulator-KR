import React, { useEffect, useRef, useState } from 'react';
import { fmtComma } from '../../utils/format';

interface CommaNumberInputProps {
  id?: string;
  value: number;
  onValueChange: (val: number) => void;
  className?: string;
  ariaLabel?: string;
}

export function CommaNumberInput({
  id,
  value,
  onValueChange,
  className = '',
  ariaLabel,
}: CommaNumberInputProps) {
  const [text, setText] = useState(() => fmtComma(value));
  const inputRef = useRef<HTMLInputElement>(null);
  const pendingCursorRef = useRef<number | null>(null);
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setText(fmtComma(value));
    }
  }, [value]);

  useEffect(() => {
    if (pendingCursorRef.current !== null && inputRef.current) {
      const pos = pendingCursorRef.current;
      pendingCursorRef.current = null;
      try {
        inputRef.current.setSelectionRange(pos, pos);
      } catch {
        // Ignore cursor positioning failures on unsupported input types
      }
    }
  }, [text]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    const sel = e.target.selectionStart ?? raw.length;
    let digitsRight = 0;
    for (let i = sel; i < raw.length; i++) {
      if (/\d/.test(raw[i])) digitsRight++;
    }
    const digitsOnly = raw.replace(/[^\d]/g, '');
    if (!digitsOnly) {
      setText('');
      onValueChange(0);
      return;
    }
    const num = Math.min(999999999, parseInt(digitsOnly, 10) || 0);
    const formatted = num.toLocaleString('ko-KR');
    let pos = formatted.length;
    let seen = 0;
    while (pos > 0 && seen < digitsRight) {
      pos--;
      if (/\d/.test(formatted[pos])) seen++;
    }
    pendingCursorRef.current = pos;
    setText(formatted);
    onValueChange(num);
  };

  return (
    <input
      ref={inputRef}
      id={id}
      type="text"
      inputMode="numeric"
      aria-label={ariaLabel}
      value={text}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={handleChange}
      onBlur={() => {
        focusedRef.current = false;
        setText(fmtComma(value));
      }}
      className={className}
    />
  );
}
