import en from "../../../locales/en.json";

/** Shared by the server page and the client form. Keep missing copy visible. */
export function checkoutText(key: keyof typeof en.checkout, values: Record<string, string | number> = {}): string {
  const message = en.checkout[key];
  if (typeof message !== "string" || !message.trim()) return `[checkout.${key}]`;
  return message.replace(/\{(\w+)\}/g, (token, name: string) =>
    Object.hasOwn(values, name) ? String(values[name]) : token,
  );
}
