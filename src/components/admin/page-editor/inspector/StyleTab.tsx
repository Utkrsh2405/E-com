"use client";

import { useMemo } from "react";
import type { Block } from "@/components/blocks/registry";
import { Accordion } from "../controls/Accordion";
import { isObj } from "../util";
import { AnimationSection } from "./AnimationSection";
import { BackgroundSection } from "./BackgroundSection";
import { DeviceBanner } from "./Bits";
import { BorderSection } from "./BorderSection";
import { EffectsSection } from "./EffectsSection";
import { LayoutSection } from "./LayoutSection";
import { SpacingSection } from "./SpacingSection";
import { makeCtl, type Device } from "./style-model";

/** Style tab: box model, layout, background, border, effects, animation. Device-aware for the responsive keys. */
export function StyleTab({ block, device, onStyle, isContainer }: { block: Block; device: Device; onStyle: (name: string, value: unknown) => void; isContainer: boolean }) {
  const rawStyle = block.props.style;
  const ctl = useMemo(() => makeCtl(isObj(rawStyle) ? rawStyle : {}, device, onStyle), [rawStyle, device, onStyle]);
  const allDevices = device === "desktop" ? undefined : <span className="rounded bg-surface-muted px-1.5 py-0.5 text-[10px] font-normal text-muted">all devices</span>;
  const layout = typeof block.props.layout === "string" ? block.props.layout : undefined;
  return (
    <div className="space-y-3">
      <DeviceBanner device={device} />
      <Accordion title="Spacing" defaultOpen>
        <SpacingSection ctl={ctl} />
      </Accordion>
      <Accordion title="Layout and size" defaultOpen={device !== "desktop"}>
        <LayoutSection ctl={ctl} isContainer={isContainer} layout={layout} />
      </Accordion>
      <Accordion title="Background" badge={allDevices}>
        <BackgroundSection ctl={ctl} />
      </Accordion>
      <Accordion title="Border and corners" badge={allDevices}>
        <BorderSection ctl={ctl} />
      </Accordion>
      <Accordion title="Shadow, opacity and color" badge={allDevices}>
        <EffectsSection ctl={ctl} />
      </Accordion>
      <Accordion title="Animation" badge={allDevices}>
        <AnimationSection ctl={ctl} blockId={block.id} />
      </Accordion>
    </div>
  );
}
