import type { InputHTMLAttributes, LabelHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

// [:where(&)] gives the default size zero specificity, so a class such as w-40 or h-9 passed by the caller wins.
const control =
  "[:where(&)]:w-full rounded-lg border bg-surface text-text shadow-card transition-colors " +
  "border-border-strong hover:border-muted focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-ring focus-visible:border-ring " +
  "disabled:cursor-not-allowed disabled:bg-surface-muted disabled:opacity-60 aria-[invalid=true]:border-danger";

export function Label({ className, ...rest }: LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("block text-[13px] font-medium text-text", className)} {...rest} />;
}

export function Input({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(control, "[:where(&)]:h-10 [:where(&)]:px-3 text-sm", className)} {...rest} />;
}

export function Textarea({ className, rows = 4, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea rows={rows} className={cn(control, "[:where(&)]:px-3 [:where(&)]:py-2 text-sm", className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cn(control, "[:where(&)]:h-10 [:where(&)]:px-3 text-sm", className)} {...rest}>
      {children}
    </select>
  );
}

export function Checkbox({ className, label, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label?: ReactNode }) {
  const box = (
    <input
      type="checkbox"
      className={cn(
        "h-4 w-4 shrink-0 rounded border-border-strong accent-[var(--accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:opacity-50",
        className,
      )}
      {...rest}
    />
  );
  if (!label) return box;
  return (
    <label className="inline-flex items-center gap-2 text-sm text-text">
      {box}
      <span>{label}</span>
    </label>
  );
}

/** Native checkbox rendered as a switch (keeps form semantics: name/value/defaultChecked). */
export function Switch({ className, label, ...rest }: Omit<InputHTMLAttributes<HTMLInputElement>, "type"> & { label?: ReactNode }) {
  return (
    <label className="inline-flex cursor-pointer items-center gap-3 text-sm text-text">
      <input type="checkbox" role="switch" className={cn("peer sr-only", className)} {...rest} />
      <span
        aria-hidden="true"
        className={cn(
          "relative h-5 w-9 shrink-0 rounded-full bg-border-strong transition-colors",
          "after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow-sm after:transition-transform",
          "peer-checked:bg-accent peer-checked:after:translate-x-4",
          "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring peer-disabled:opacity-50",
        )}
      />
      {label && <span>{label}</span>}
    </label>
  );
}

/** Label + control + hint/error. Pass the control as children; give it the same id as htmlFor. */
export function Field({
  label,
  htmlFor,
  hint,
  error,
  required,
  className,
  children,
}: {
  label?: ReactNode;
  htmlFor?: string;
  hint?: ReactNode;
  error?: ReactNode;
  required?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div className={cn("space-y-1.5", className)}>
      {label && (
        <Label htmlFor={htmlFor}>
          {label}
          {required && <span className="ml-0.5 text-danger" aria-hidden="true">*</span>}
        </Label>
      )}
      {children}
      {error ? (
        <p role="alert" className="text-[13px] text-danger">{error}</p>
      ) : hint ? (
        <p className="text-[13px] text-muted">{hint}</p>
      ) : null}
    </div>
  );
}
