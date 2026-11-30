"use client";

import { memo } from "react";
import { deviceOverrideSchema, styleSchema, TEXT_ALIGNS } from "@/components/blocks/shared";
import { Switch } from "@/components/ui";
import { NumberInput } from "../controls/NumberInput";
import { Segmented } from "../controls/Segmented";
import { Slider } from "../controls/Slider";
import { Inherit } from "./Bits";
import { deviceValue, type StyleCtl } from "./style-model";

const ALIGN_OPTS = TEXT_ALIGNS.map((a) => ({ value: a, label: a.charAt(0).toUpperCase() + a.slice(1) }));

export const LayoutSection = memo(function LayoutSection({ ctl, isContainer, layout }: { ctl: StyleCtl; isContainer: boolean; layout?: string }) {
  const { style, device } = ctl;
  const align = deviceValue(style, device, "textAlign", style.textAlign ?? "left");
  const fontScale = deviceValue(style, device, "fontScale");
  const columns = deviceValue(style, device, "columns");
  const gap = deviceValue(style, device, "gap");
  const minH = style.minHeight;
  const maxW = style.maxWidth;
  return (
    <>
      <Inherit device={device} overridden={align.overridden} onReset={() => ctl.resetResp("textAlign")} label="text alignment">
        <Segmented label="Text alignment" value={align.value as (typeof TEXT_ALIGNS)[number]} options={ALIGN_OPTS} onChange={(v) => ctl.setResp("textAlign", v)} />
      </Inherit>

      {device !== "desktop" && (
        <>
          <Inherit device={device} overridden={fontScale.overridden} onReset={() => ctl.resetResp("fontScale")} label="text size">
            <Slider
              label="Text size (%)"
              value={typeof fontScale.value === "number" ? fontScale.value : undefined}
              fallback={100}
              min={50}
              max={200}
              step={5}
              unit="%"
              allowEmpty
              schema={deviceOverrideSchema.shape.fontScale}
              onChange={(v) => ctl.setResp("fontScale", v)}
            />
          </Inherit>
          {isContainer && layout !== "stack" && (
            <Inherit device={device} overridden={columns.overridden} onReset={() => ctl.resetResp("columns")} label="columns">
              <Slider label="Columns" value={typeof columns.value === "number" ? columns.value : undefined} fallback={device === "mobile" ? 1 : 2} min={1} max={4} allowEmpty schema={deviceOverrideSchema.shape.columns} onChange={(v) => ctl.setResp("columns", v)} />
            </Inherit>
          )}
          {isContainer && (
            <Inherit device={device} overridden={gap.overridden} onReset={() => ctl.resetResp("gap")} label="gap">
              <Slider label="Gap (px)" value={typeof gap.value === "number" ? gap.value : undefined} fallback={16} min={0} max={120} step={4} unit="px" allowEmpty schema={deviceOverrideSchema.shape.gap} onChange={(v) => ctl.setResp("gap", v)} />
            </Inherit>
          )}
        </>
      )}

      <Segmented
        label="Content width"
        value={(style.width as "contained" | "wide" | "full") ?? "contained"}
        options={[
          { value: "contained", label: "Contained" },
          { value: "wide", label: "Wide" },
          { value: "full", label: "Full" },
        ]}
        onChange={(v) => ctl.set("width", v)}
      />
      <div className="space-y-2">
        <NumberInput
          label="Max width (px)"
          value={typeof maxW === "number" ? maxW : undefined}
          min={320}
          max={1920}
          step={10}
          unit="px"
          scrub
          placeholder={maxW === "none" ? "none" : "theme"}
          schema={styleSchema.shape.maxWidth}
          onChange={(v) => ctl.set("maxWidth", v)}
        />
        <Switch checked={maxW === "none"} onChange={(e) => ctl.set("maxWidth", e.target.checked ? "none" : undefined)} label="No max width" />
      </div>
      <div className="space-y-2">
        <NumberInput
          label="Min height (px)"
          value={typeof minH === "number" ? minH : undefined}
          min={0}
          max={1200}
          step={10}
          unit="px"
          scrub
          placeholder={minH === "screen" ? "screen" : "auto"}
          schema={styleSchema.shape.minHeight}
          onChange={(v) => ctl.set("minHeight", v)}
        />
        <Switch checked={minH === "screen"} onChange={(e) => ctl.set("minHeight", e.target.checked ? "screen" : undefined)} label="Full screen height" />
      </div>
      <Segmented
        label="Vertical align"
        value={(style.verticalAlign as "top" | "center" | "bottom" | undefined) ?? "top"}
        options={[
          { value: "top", label: "Top" },
          { value: "center", label: "Middle" },
          { value: "bottom", label: "Bottom" },
        ]}
        onChange={(v) => ctl.set("verticalAlign", v === "top" ? undefined : v)}
      />
    </>
  );
});
