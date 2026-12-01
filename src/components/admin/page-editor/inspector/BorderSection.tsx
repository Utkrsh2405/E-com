"use client";

import { memo } from "react";
import { borderSchema } from "@/components/blocks/shared";
import { Switch } from "@/components/ui";
import { ColorPicker } from "../controls/ColorPicker";
import { Segmented } from "../controls/Segmented";
import { Slider } from "../controls/Slider";
import { isObj, type Obj } from "../util";
import type { StyleCtl } from "./style-model";

const DEFAULT_BORDER = { width: 1, style: "solid", color: "#e5e5e5", radius: 0 };

export const BorderSection = memo(function BorderSection({ ctl }: { ctl: StyleCtl }) {
  const raw = ctl.style.border;
  const b: Obj | null = isObj(raw) ? raw : null;
  const write = (p: Obj) => ctl.set("border", { ...DEFAULT_BORDER, ...(b ?? {}), ...p });
  const radius = b?.radius;
  return (
    <div className="space-y-3">
      <Switch checked={!!b} onChange={(e) => ctl.set("border", e.target.checked ? { ...DEFAULT_BORDER } : undefined)} label="Custom border and corners" />
      {b && (
        <>
          <Slider label="Border width (px)" value={typeof b.width === "number" ? b.width : 1} min={0} max={12} unit="px" schema={borderSchema.shape.width} onChange={(n) => write({ width: n ?? 0 })} />
          <Segmented
            label="Border style"
            value={(b.style as "solid" | "dashed" | "dotted") ?? "solid"}
            options={[
              { value: "solid", label: "Solid" },
              { value: "dashed", label: "Dashed" },
              { value: "dotted", label: "Dotted" },
            ]}
            onChange={(v) => write({ style: v })}
          />
          <ColorPicker label="Border color" value={typeof b.color === "string" ? b.color : "#e5e5e5"} onChange={(v) => v && write({ color: v })} />
          <Switch checked={radius === "full"} onChange={(e) => write({ radius: e.target.checked ? "full" : 0 })} label="Fully rounded (pill / circle)" />
          {radius !== "full" && <Slider label="Corner radius (px)" value={typeof radius === "number" ? radius : 0} min={0} max={64} unit="px" onChange={(n) => write({ radius: n ?? 0 })} />}
        </>
      )}
    </div>
  );
});
