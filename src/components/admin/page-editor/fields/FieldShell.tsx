import type { ReactNode } from "react";

/** Label + control + help/error wrapper shared by all field renderers. */
export function FieldShell({
  id,
  label,
  help,
  error,
  required,
  children,
  as = "div",
}: {
  id?: string;
  label: string;
  help?: string;
  error?: string | null;
  required?: boolean;
  children: ReactNode;
  as?: "div" | "fieldset";
}) {
  const text = (
    <>
      {label}
      {required && (
        <span className="ml-0.5 text-danger" aria-hidden="true">
          *
        </span>
      )}
    </>
  );
  const cls = "block p-0 text-[13px] font-medium text-text";
  const foot = (
    <>
      {help && !error && <p className="text-xs text-muted">{help}</p>}
      {error && (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      )}
    </>
  );
  if (as === "fieldset") {
    return (
      <fieldset className="min-w-0 space-y-1.5 border-0 p-0">
        <legend className={cls}>{text}</legend>
        {children}
        {foot}
      </fieldset>
    );
  }
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className={cls}>
        {text}
      </label>
      {children}
      {foot}
    </div>
  );
}
