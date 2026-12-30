"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { checkoutText as t } from "@/lib/checkout/locale";
import type { SdkPayment } from "@/lib/checkout/types";

type RazorpayCtor = new (opts: Record<string, unknown>) => { open(): void };

const SCRIPT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (document.querySelector(`script[src="${src}"]`)) return resolve();
    const s = document.createElement("script");
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("script failed"));
    document.body.appendChild(s);
  });
}

/** Minimal SDK payment launcher. Only Razorpay is supported; the script loads only when this renders. */
export function SdkPay({ payment }: { payment: SdkPayment }) {
  const [error, setError] = useState<string | null>(null);
  const started = useRef(false);

  const open = useCallback(async () => {
    setError(null);
    if (payment.provider !== "razorpay") {
      setError(t("unsupportedPayment"));
      return;
    }
    try {
      await loadScript(SCRIPT_SRC);
      const Razorpay = (window as unknown as { Razorpay?: RazorpayCtor }).Razorpay;
      if (!Razorpay) throw new Error("missing");
      const p = payment.params;
      const rzp = new Razorpay({
        ...p,
        key: p.key ?? p.keyId ?? p.key_id,
        order_id: p.order_id ?? p.orderId ?? p.providerRef,
        prefill: { name: payment.customer.name, email: payment.customer.email, contact: payment.customer.phone },
        handler: () => {
          window.location.href = payment.successUrl;
        },
        modal: { ondismiss: () => setError(t("incompletePayment")) },
      });
      rzp.open();
    } catch {
      setError(t("paymentWindowError"));
    }
  }, [payment]);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void open();
  }, [open]);

  return (
    <div className="space-y-3">
      <p>{t("finishPayment")}</p>
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      <button onClick={() => void open()} className="rounded-lg bg-accent px-5 py-2.5 text-accent-foreground">
        {t("payNow")}
      </button>
      <p className="text-sm text-muted">
        {t("alreadyPaid")} <a className="underline" href={payment.successUrl}>{t("viewOrder")}</a>
      </p>
    </div>
  );
}
