"use client";

import { useEffect, useRef, useState, type ClipboardEvent, type KeyboardEvent } from "react";
import { Input, cn } from "@/components/ui";
import { passwordStrength } from "@/lib/auth/password";

/** Six single-digit boxes: auto-advance, backspace, arrow keys and paste of a full code. */
export function OtpInput({ value, onChange, disabled, invalid }: { value: string; onChange: (v: string) => void; disabled?: boolean; invalid?: boolean }) {
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] ?? "");
  const focus = (i: number) => refs.current[Math.max(0, Math.min(5, i))]?.focus();

  const setAt = (i: number, d: string) => {
    const arr = digits.slice();
    arr[i] = d;
    onChange(arr.join("").slice(0, 6));
  };
  const onKey = (i: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Backspace") {
      e.preventDefault();
      if (digits[i]) setAt(i, "");
      else if (i > 0) {
        setAt(i - 1, "");
        focus(i - 1);
      }
    } else if (e.key === "ArrowLeft") focus(i - 1);
    else if (e.key === "ArrowRight") focus(i + 1);
  };
  const onPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    const t = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
    if (!t) return;
    e.preventDefault();
    onChange(t);
    focus(t.length >= 6 ? 5 : t.length);
  };

  return (
    <div role="group" aria-label="6-digit code" className="flex justify-between gap-2">
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => {
            refs.current[i] = el;
          }}
          value={d}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          disabled={disabled}
          aria-label={`Digit ${i + 1}`}
          aria-invalid={invalid || undefined}
          onFocus={(e) => e.currentTarget.select()}
          onKeyDown={(e) => onKey(i, e)}
          onPaste={onPaste}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            if (!v) return setAt(i, "");
            if (v.length > 1) {
              onChange((value.slice(0, i) + v).slice(0, 6));
              return focus(i + v.length);
            }
            setAt(i, v);
            if (i < 5) focus(i + 1);
          }}
          className={cn(
            "h-12 w-full min-w-0 rounded-lg border bg-surface text-center text-lg font-semibold text-text",
            "border-border-strong focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring aria-[invalid=true]:border-danger disabled:opacity-60",
          )}
        />
      ))}
    </div>
  );
}

export function PasswordInput({
  id,
  name,
  autoComplete,
  minLength,
  onValue,
  invalid,
}: {
  id: string;
  name: string;
  autoComplete: string;
  minLength?: number;
  onValue?: (v: string) => void;
  invalid?: boolean;
}) {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <Input
        id={id}
        name={name}
        type={show ? "text" : "password"}
        autoComplete={autoComplete}
        required
        minLength={minLength}
        maxLength={128}
        aria-invalid={invalid || undefined}
        onChange={onValue ? (e) => onValue(e.target.value) : undefined}
        className="pr-16"
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        aria-pressed={show}
        className="absolute inset-y-0 right-0 px-3 text-xs font-medium text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-ring"
      >
        {show ? "Hide" : "Show"}
      </button>
    </div>
  );
}

const BAR = ["bg-danger", "bg-danger", "bg-warning", "bg-success", "bg-success"];

export function StrengthMeter({ password, minLength }: { password: string; minLength: number }) {
  const s = passwordStrength(password, minLength);
  return (
    <div className="mt-2" aria-live="polite">
      <div className="flex gap-1" aria-hidden="true">
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={cn("h-1.5 flex-1 rounded-full", s.score >= n ? BAR[s.score] : "bg-border")} />
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">
        {s.label} · at least {minLength} characters with letters and numbers
      </p>
    </div>
  );
}

/** Ticks once per second; returns seconds left until `sentAt + seconds`. */
export function useCountdown(sentAt: number | undefined, seconds = 60) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  if (!sentAt) return 0;
  return Math.max(0, Math.ceil((sentAt + seconds * 1000 - now) / 1000));
}
