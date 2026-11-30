export type SdkPayment = {
  provider: string;
  orderId: string;
  params: Record<string, string | number>;
  successUrl: string;
  customer: { name: string; email: string; phone: string };
};

export type CheckoutState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  sdk?: SdkPayment;
};
