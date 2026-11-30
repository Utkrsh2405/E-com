"use client";

import { useActionState, useState } from "react";
import { Button, ButtonLink, Card, CardBody, Field, Input, Switch, Textarea } from "@/components/ui";
import { FormActions, FormMsg } from "@/components/ui/content";
import { saveBlogPost } from "@/lib/blog/actions";

type Initial = { id?: string; title: string; slug: string; body: string; published: boolean };

export default function BlogForm({ initial }: { initial?: Initial }) {
  const [state, action, pending] = useActionState(saveBlogPost, undefined);
  // Controlled so React 19's post-action form reset doesn't wipe input on validation errors
  const [f, setF] = useState({
    title: initial?.title ?? "",
    slug: initial?.slug ?? "",
    body: initial?.body ?? "",
    published: initial?.published ?? false,
  });
  const fe = state?.fieldErrors ?? {};

  return (
    <form action={action} className="max-w-3xl space-y-6">
      {initial?.id && <input type="hidden" name="id" value={initial.id} />}
      <FormMsg error={state?.error} />
      <Card>
        <CardBody className="space-y-5">
          <Field label="Title" htmlFor="post-title" error={fe.title} required>
            <Input id="post-title" name="title" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} required aria-invalid={fe.title ? true : undefined} />
          </Field>
          <Field label="Slug" htmlFor="post-slug" error={fe.slug} hint="Leave blank to generate from the title.">
            <Input id="post-slug" name="slug" value={f.slug} onChange={(e) => setF({ ...f, slug: e.target.value })} className="font-mono" aria-invalid={fe.slug ? true : undefined} />
          </Field>
          <Field label="Body" htmlFor="post-body" error={fe.body} hint="Markdown: # headings, **bold**, *italic*, [text](url), - lists. No HTML.">
            <Textarea id="post-body" name="body" value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} rows={18} className="font-mono" aria-invalid={fe.body ? true : undefined} />
          </Field>
          <Switch name="published" checked={f.published} onChange={(e) => setF({ ...f, published: e.target.checked })} label="Published (off = draft)" />
        </CardBody>
      </Card>
      <FormActions>
        <Button type="submit" loading={pending}>{pending ? "Saving..." : "Save post"}</Button>
        <ButtonLink href="/admin/blog" variant="ghost">Cancel</ButtonLink>
      </FormActions>
    </form>
  );
}
