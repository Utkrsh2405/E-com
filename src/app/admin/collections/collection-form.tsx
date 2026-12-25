"use client";

import { useActionState, useMemo, useState } from "react";
import type { FormState } from "@/lib/collections/actions";
import { COLLECTION_TEMPLATES, slugify } from "@/lib/collections/schema";
import { SORTS, SORT_LABEL, type CollectionMeta, type CollectionSort } from "@/lib/collections/rules";
import { Alert, Button, ButtonLink, Card, CardBody, CardHeader, Field, Input, Select, Switch } from "@/components/ui";
import { DescriptionCard, SeoCard } from "./_components/ContentCards";
import { ImageField } from "./_components/ImageField";
import { ProductsManager } from "./_components/ProductsManager";
import { RuleBuilder } from "./_components/RuleBuilder";
import { EMPTY_RULES, type ProductRef, type RuleDraft } from "./_components/types";

type Initial = {
  title: string;
  slug: string;
  type: "MANUAL" | "SMART";
  template: string;
  ruleSet: RuleDraft | null;
  meta: CollectionMeta;
  products: ProductRef[];
};

export function CollectionForm({
  action, initial, onDelete, isNew, aiEnabled = false,
}: {
  aiEnabled?: boolean;
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
  initial: Initial;
  onDelete?: () => Promise<void>;
  isNew?: boolean;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [title, setTitle] = useState(initial.title);
  const [slug, setSlug] = useState(initial.slug);
  const [slugTouched, setSlugTouched] = useState(!isNew);
  const [type, setType] = useState(initial.type);
  const [template, setTemplate] = useState(initial.template);
  const [rules, setRules] = useState<RuleDraft>(initial.ruleSet ?? EMPTY_RULES);
  const [meta, setMeta] = useState<CollectionMeta>(initial.meta);
  const [products, setProducts] = useState<ProductRef[]>(initial.products);
  const err = state?.fieldErrors ?? {};

  const patch = (p: Partial<CollectionMeta>) => setMeta((m) => ({ ...m, ...p }));
  const metaJson = useMemo(() => JSON.stringify(meta), [meta]);
  const sortOptions = type === "SMART" ? SORTS.filter((s) => s !== "manual") : SORTS;
  const sort: CollectionSort = type === "SMART" && meta.sort === "manual" ? "newest" : meta.sort;

  return (
    <form action={formAction} className="pb-24">
      {state?.error && (
        <Alert tone="danger" title="Could not save collection" className="mb-6">
          {state.error}
        </Alert>
      )}
      {state?.saved && !state.error && (
        <Alert tone="success" className="mb-6">Collection saved.</Alert>
      )}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="template" value={template} />
      <input type="hidden" name="meta" value={metaJson} />
      <input type="hidden" name="ruleSet" value={type === "SMART" ? JSON.stringify(rules) : ""} />
      <input type="hidden" name="productIds" value={type === "MANUAL" ? JSON.stringify(products.map((p) => p.id)) : "[]"} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card>
            <CardHeader title="Details" description="Name and URL of the collection." />
            <CardBody className="space-y-5">
              <Field label="Title" htmlFor="title" required error={err.title}>
                <Input
                  id="title" name="title" value={title} required maxLength={200} aria-invalid={err.title ? true : undefined}
                  onChange={(e) => { setTitle(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)); }}
                />
              </Field>
              <Field label="Handle (URL slug)" htmlFor="slug" required error={err.slug} hint={`/collections/${slug || "handle"}`}>
                <Input
                  id="slug" name="slug" value={slug} required maxLength={200} pattern="[a-z0-9]+(-[a-z0-9]+)*" aria-invalid={err.slug ? true : undefined}
                  onChange={(e) => { setSlugTouched(true); setSlug(e.target.value); }}
                />
              </Field>
            </CardBody>
          </Card>

          <DescriptionCard value={meta.description} onChange={(description) => patch({ description })} />

          {type === "SMART" ? (
            <RuleBuilder value={rules} onChange={setRules} error={err.rules} />
          ) : (
            <ProductsManager
              products={products}
              onProducts={setProducts}
              pinned={meta.pinned}
              onPinned={(pinned) => patch({ pinned })}
              sort={sort}
              onSort={(s) => patch({ sort: s })}
            />
          )}

          <Card>
            <CardHeader title="Images" description="Shown on collection cards and as the page banner. Uploads go to the media library." />
            <CardBody className="grid grid-cols-1 gap-6 sm:grid-cols-2">
              <ImageField label="Collection image" hint="Square, at least 800px." value={meta.image} onChange={(image) => patch({ image })} />
              <ImageField label="Banner" hint="Wide, around 1600x500." wide value={meta.banner} onChange={(banner) => patch({ banner })} />
            </CardBody>
          </Card>

          <SeoCard
            aiEnabled={aiEnabled}
            title={title} slug={slug} description={meta.description}
            seoTitle={meta.seo.title} seoDescription={meta.seo.description}
            onChange={(p) => patch({ seo: { ...meta.seo, ...p } })}
          />
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader title="Visibility" />
            <CardBody>
              <Switch
                checked={meta.status === "published"}
                onChange={(e) => patch({ status: e.target.checked ? "published" : "draft" })}
                label={meta.status === "published" ? "Published" : "Draft (hidden from the storefront)"}
              />
            </CardBody>
          </Card>
          <Card>
            <CardHeader title="Settings" />
            <CardBody className="space-y-5">
              <Field label="Type" htmlFor="type-select">
                <Select id="type-select" value={type} onChange={(e) => setType(e.target.value as "MANUAL" | "SMART")}>
                  <option value="MANUAL">Manual</option>
                  <option value="SMART">Smart (rules)</option>
                </Select>
              </Field>
              {type === "SMART" && (
                <Field label="Sort products" htmlFor="smart-sort">
                  <Select id="smart-sort" value={sort} onChange={(e) => patch({ sort: e.target.value as CollectionSort })}>
                    {sortOptions.map((s) => <option key={s} value={s}>{SORT_LABEL[s]}</option>)}
                  </Select>
                </Field>
              )}
              <Field label="Template" htmlFor="template-select">
                <Select id="template-select" value={template} onChange={(e) => setTemplate(e.target.value)}>
                  {COLLECTION_TEMPLATES.map((t) => <option key={t} value={t}>{t}</option>)}
                </Select>
              </Field>
            </CardBody>
          </Card>
        </div>
      </div>

      <div className="sticky bottom-0 z-10 -mx-4 mt-8 border-t border-border bg-surface/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-2">
          <div className="ml-auto flex items-center gap-2">
            <ButtonLink href="/admin/collections" variant="secondary">Cancel</ButtonLink>
            <Button type="submit" variant="primary" loading={pending}>{pending ? "Saving…" : "Save"}</Button>
          </div>
          {onDelete && (
            <Button
              type="submit" variant="ghost" className="order-first text-danger" formAction={onDelete} formNoValidate
              onClick={(e) => { if (!confirm("Delete this collection? This cannot be undone.")) e.preventDefault(); }}
            >
              Delete
            </Button>
          )}
        </div>
      </div>
    </form>
  );
}
