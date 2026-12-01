"use client";

import { memo } from "react";
import { PADDING_VALUES } from "@/components/blocks/shared";
import { Select } from "@/components/ui";
import { BoxModel } from "../controls/BoxModel";
import { Inherit } from "./Bits";
import { effectiveSpacing, overriddenSpacing, type StyleCtl } from "./style-model";

export const SpacingSection = memo(function SpacingSection({ ctl }: { ctl: StyleCtl }) {
  const { style, device } = ctl;
  const over = overriddenSpacing(style, device);
  const preset = typeof style.paddingY === "string" ? style.paddingY : "auto";
  return (
    <>
      <Inherit device={device} overridden={over.size > 0} onReset={() => ctl.resetResp("spacing")} label="spacing">
        <BoxModel value={effectiveSpacing(style, device)} overridden={over} onChange={ctl.setSpacing} />
      </Inherit>
      {device === "desktop" && (
        <div>
          <label htmlFor="pad-preset" className="mb-1 block text-xs font-medium text-muted">
            Vertical spacing preset (used while top/bottom padding is unset)
          </label>
          <Select id="pad-preset" value={preset} onChange={(e) => ctl.set("paddingY", e.target.value === "auto" ? undefined : e.target.value)} className="h-8 text-[13px]">
            {PADDING_VALUES.map((p) => (
              <option key={p} value={p}>
                {p === "auto" ? "Default for this block" : p.toUpperCase() === p ? p : p.charAt(0).toUpperCase() + p.slice(1)}
              </option>
            ))}
          </Select>
        </div>
      )}
    </>
  );
});
