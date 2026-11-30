# UI primitives (`@/components/ui`)

Import everything from `@/components/ui`. All are server-component-safe and forward `className` and native props. Colors come from tokens in `globals.css` (`bg-surface`, `bg-surface-muted`, `border-border`, `text-text`, `text-muted`, `bg-accent`, `text-danger`, `bg-success-soft`, ...), light/dark automatic. Admin content sits inside `.app-scope` (the admin layout already does this).

- `cn(...classes)` - join truthy class strings.
- `Button` - `variant` primary|secondary|ghost|danger, `size` sm|md|lg, `loading` (spinner + disabled). `<Button type="submit" loading={pending}>Save</Button>`. Default type is "button".
- `ButtonLink` - next/link styled as a button: `<ButtonLink href="/admin/products/new" variant="primary">New product</ButtonLink>`. `buttonClasses(variant, size)` styles any element.
- `Input`, `Textarea`, `Select` - styled native controls; `aria-invalid="true"` shows the error border. `<Input id="title" name="title" defaultValue={x} />`
- `Label` - `<Label htmlFor="title">Title</Label>`
- `Field` - label + control + hint/error: `<Field label="Title" htmlFor="title" hint="Shown in lists" error={err} required><Input id="title" name="title" /></Field>`
- `Checkbox` - `<Checkbox name="active" defaultChecked label="Active" />`
- `Switch` - native checkbox rendered as a toggle (form-compatible): `<Switch name="enabled" defaultChecked label="Enabled" />`
- `Card`, `CardHeader`, `CardBody` - `<Card><CardHeader title="Details" description="..." actions={<Button size="sm">Edit</Button>} /><CardBody>...</CardBody></Card>`
- `Badge` - `tone` neutral|success|warning|danger|info: `<Badge tone="success">Paid</Badge>`
- Table parts - `<TableWrap><Table><THead><Tr><Th>Name</Th></Tr></THead><TBody><Tr><Td>Shirt</Td></Tr></TBody></Table></TableWrap>` (sticky header, hover rows, horizontal scroll on mobile). Right-align numbers with `className="text-right"`.
- `PageHeader` - `<PageHeader title="Products" description="Manage your catalog" actions={<ButtonLink href="/admin/products/new" variant="primary">New</ButtonLink>} />`
- `EmptyState` - `<EmptyState title="No orders yet" description="..." icon={<svg />} action={<ButtonLink href="/x">Create</ButtonLink>} />`
- `Alert` - `tone` info|success|warning|danger, optional `title`: `<Alert tone="danger" title="Could not save">Try again.</Alert>`
- `SegmentedControl` - link tabs: `<SegmentedControl items={[{ label: "All", href: "?s=all", active: true }]} />`
- `StatCard` - `<StatCard label="Revenue" value="$1,200" delta="+4%" deltaTone="success" />`
- `Pagination` - `<Pagination prevHref={prev} nextHref={next} summary="Page 2 of 5" />` (null href = disabled)
