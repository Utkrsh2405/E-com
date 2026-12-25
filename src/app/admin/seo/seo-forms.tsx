"use client";

import { useActionState } from "react";
import { Button, Field, Input, Textarea } from "@/components/ui";
import { FormMsg } from "@/components/ui/content";
import { saveRobots, saveSeoDefaults } from "@/lib/seo/actions";

export function DefaultsForm({
  initial,
}: {
  initial: { siteName: string; defaultOgImage: string; orgName: string; orgLogo: string; sameAs: string };
}) {
  const [state, action, pending] = useActionState(saveSeoDefaults, undefined);
  const fe = state?.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-5">
      <Field label="Site name" htmlFor="seo-siteName" error={fe.siteName}>
        <Input id="seo-siteName" name="siteName" defaultValue={initial.siteName} maxLength={120} aria-invalid={fe.siteName ? true : undefined} />
      </Field>
      <Field label="Default Open Graph image URL" htmlFor="seo-og" error={fe.defaultOgImage} hint="Shown when a page is shared and has no image of its own.">
        <Input id="seo-og" name="defaultOgImage" defaultValue={initial.defaultOgImage} placeholder="https://..." aria-invalid={fe.defaultOgImage ? true : undefined} />
      </Field>
      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
        <Field label="Organization name" htmlFor="seo-org" error={fe.orgName}>
          <Input id="seo-org" name="orgName" defaultValue={initial.orgName} maxLength={120} aria-invalid={fe.orgName ? true : undefined} />
        </Field>
        <Field label="Organization logo URL" htmlFor="seo-logo" error={fe.orgLogo}>
          <Input id="seo-logo" name="orgLogo" defaultValue={initial.orgLogo} placeholder="https://..." aria-invalid={fe.orgLogo ? true : undefined} />
        </Field>
      </div>
      <Field label="sameAs profile URLs" htmlFor="seo-sameAs" error={fe.sameAs} hint="One per line, https only.">
        <Textarea id="seo-sameAs" name="sameAs" defaultValue={initial.sameAs} rows={4} aria-invalid={fe.sameAs ? true : undefined} />
      </Field>
      <FormMsg error={state?.error} ok={state?.ok} />
      <Button type="submit" loading={pending}>{pending ? "Saving..." : "Save defaults"}</Button>
    </form>
  );
}

export function RobotsForm({ initial }: { initial: string }) {
  const [state, action, pending] = useActionState(saveRobots, undefined);
  return (
    <form action={action} className="space-y-5">
      <Field label="Contents" htmlFor="seo-robots" error={state?.fieldErrors?.body}>
        <Textarea id="seo-robots" name="body" defaultValue={initial} rows={12} className="font-mono" spellCheck={false} aria-invalid={state?.fieldErrors?.body ? true : undefined} />
      </Field>
      <FormMsg error={state?.error} ok={state?.ok} />
      <Button type="submit" loading={pending}>{pending ? "Saving..." : "Save robots.txt"}</Button>
    </form>
  );
}
