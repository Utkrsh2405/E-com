import { Suspense, type ReactNode } from "react";
import { ChartSkeleton } from "@/components/charts/chart-core";
import { Card, CardBody, CardHeader, cn } from "@/components/ui";
import { getWidget, WIDGETS, type WidgetData, type WidgetId } from "@/lib/reporting";
import type { ReportContext } from "@/lib/reporting/range";
import { WidgetError } from "./retry-button";

export interface Env {
  ctx: ReportContext;
  canExport: boolean;
  /** Query string (without leading ?) that reproduces the current range for the export endpoint. */
  qs: string;
}

async function Body<K extends WidgetId>({ id, env, render }: { id: K; env: Env; render: (d: WidgetData<K>) => ReactNode }) {
  let data: WidgetData<K>;
  try {
    data = await getWidget(id, env.ctx);
  } catch (e) {
    // Never leak SQL/driver details to the browser.
    console.error(`[dashboard] widget ${id} failed`, e instanceof Error ? e.message : e);
    return <WidgetError />;
  }
  return <>{render(data)}</>;
}

/** A dashboard card whose data streams in behind its own Suspense boundary and fails independently. */
export function WidgetCard<K extends WidgetId>({
  id,
  env,
  title,
  description,
  render,
  className,
  height = 240,
  bare,
}: {
  id: K;
  env: Env;
  title: string;
  description?: string;
  render: (data: WidgetData<K>) => ReactNode;
  className?: string;
  height?: number;
  /** No padding around the body (tables). */
  bare?: boolean;
}) {
  const exportable = env.canExport && Boolean(WIDGETS[id].table);
  return (
    <Card className={cn("min-w-0", className)}>
      <CardHeader
        title={title}
        description={description}
        actions={
          exportable ? (
            <a
              href={`/api/admin/reporting/export?widget=${id}&${env.qs}`}
              download
              className="rounded-md border border-border px-2 py-1 text-[12px] text-muted outline-none transition-colors hover:bg-surface-muted hover:text-text focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`Export ${title} as CSV`}
            >
              Export CSV
            </a>
          ) : undefined
        }
      />
      <CardBody className={bare ? "p-0" : undefined}>
        <Suspense fallback={<ChartSkeleton height={height} className={bare ? "rounded-none" : undefined} />}>
          <Body id={id} env={env} render={render} />
        </Suspense>
      </CardBody>
    </Card>
  );
}

export function Grid({ children, cols = 3 }: { children: ReactNode; cols?: 2 | 3 }) {
  return <div className={cn("grid grid-cols-1 gap-4", cols === 3 ? "lg:grid-cols-3" : "lg:grid-cols-2")}>{children}</div>;
}
