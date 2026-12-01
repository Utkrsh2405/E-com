// Pure, client-safe: explains in plain English why a sign-in button/method is hidden or visible.

export type VisibilityPortal = "customer" | "staff";
export type VisibilityMethod = "social" | "emailOtp";
export type VisibilityCode = "off" | "no_credentials" | "provider_off" | "no_mail" | "visible";
export type Visibility = { visible: boolean; code: VisibilityCode; tone: "success" | "danger" | "warning" | "muted"; text: string };

export const portalPath = (p: VisibilityPortal) => (p === "customer" ? "/login" : "/admin-login");

export function visibilityReason(i: {
  credentialsSaved: boolean;
  providerActive: boolean;
  methodOn: boolean;
  portal: VisibilityPortal;
  mailConfigured: boolean;
  method?: VisibilityMethod;
}): Visibility {
  const path = portalPath(i.portal);
  if (i.method === "emailOtp") {
    if (!i.methodOn) return { visible: false, code: "off", tone: "muted", text: `Off: the email code option is hidden on ${path}.` };
    if (!i.mailConfigured) {
      return { visible: false, code: "no_mail", tone: "danger", text: "Option hidden: set up an email provider under Email so codes can be delivered." };
    }
    return { visible: true, code: "visible", tone: "success", text: `Option visible on ${path}.` };
  }
  if (!i.methodOn) return { visible: false, code: "off", tone: "muted", text: `Off: the button is hidden on ${path}.` };
  if (!i.credentialsSaved) return { visible: false, code: "no_credentials", tone: "danger", text: "Button hidden: add your Client ID and secret below." };
  if (!i.providerActive) {
    return { visible: false, code: "provider_off", tone: "warning", text: "Button hidden: the credentials are saved but the provider is switched off. Press Save on its card below to activate it." };
  }
  return { visible: true, code: "visible", tone: "success", text: `Button visible on ${path}.` };
}
