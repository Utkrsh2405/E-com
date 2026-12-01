import type { Spacing } from "@/components/blocks/shared";
import { isObj, type Obj } from "../util";
import type { SpacingPatch } from "../controls/BoxModel";

export type Device = "desktop" | "tablet" | "mobile";
export const DEVICE_LABEL: Record<Device, string> = { desktop: "Desktop", tablet: "Tablet", mobile: "Mobile" };

/** Keys that can be overridden per device (style.responsive.<device>.<key>). */
export type ResponsiveKey = "spacing" | "textAlign" | "hide" | "columns" | "fontScale" | "gap";

/** Pure view of the style object for a device. `style` is the raw (untrusted, possibly partial) props.style. */
export function responsiveOf(style: Obj, device: Exclude<Device, "desktop">): Obj {
  const r = isObj(style.responsive) ? style.responsive : {};
  const d = r[device];
  return isObj(d) ? d : {};
}

const cleanSpacing = (s: Obj): Spacing | undefined => {
  const out: Obj = {};
  for (const [k, v] of Object.entries(s)) if (typeof v === "number") out[k] = v;
  return Object.keys(out).length ? (out as Spacing) : undefined;
};

/** Spacing effective on a device: desktop values, then tablet overrides, then mobile overrides. */
export function effectiveSpacing(style: Obj, device: Device): Spacing {
  const base = isObj(style.spacing) ? style.spacing : {};
  const t = device !== "desktop" ? (isObj(responsiveOf(style, "tablet").spacing) ? (responsiveOf(style, "tablet").spacing as Obj) : {}) : {};
  const m = device === "mobile" ? (isObj(responsiveOf(style, "mobile").spacing) ? (responsiveOf(style, "mobile").spacing as Obj) : {}) : {};
  return { ...base, ...t, ...m } as Spacing;
}

export function overriddenSpacing(style: Obj, device: Device): Set<keyof Spacing> {
  if (device === "desktop") return new Set();
  const s = responsiveOf(style, device).spacing;
  return new Set(isObj(s) ? (Object.keys(s).filter((k) => typeof s[k] === "number") as (keyof Spacing)[]) : []);
}

/** Value of a responsive key on a device, falling back through tablet -> desktop. `overridden` = set on this very device. */
export function deviceValue(style: Obj, device: Device, key: Exclude<ResponsiveKey, "spacing">, desktopFallback?: unknown): { value: unknown; overridden: boolean } {
  if (device === "desktop") return { value: desktopFallback, overridden: false };
  const own = responsiveOf(style, device)[key];
  if (own !== undefined) return { value: own, overridden: true };
  if (device === "mobile") {
    const t = responsiveOf(style, "tablet")[key];
    if (t !== undefined) return { value: t, overridden: false };
  }
  return { value: desktopFallback, overridden: false };
}

/** Returns a new `responsive` object with `key` set (or removed when value is undefined). Empty results collapse to undefined. */
export function withResponsive(style: Obj, device: Exclude<Device, "desktop">, key: ResponsiveKey, value: unknown): Obj | undefined {
  const root: Obj = isObj(style.responsive) ? { ...style.responsive } : {};
  const dev: Obj = { ...responsiveOf(style, device) };
  if (value === undefined) delete dev[key];
  else dev[key] = value;
  if (Object.keys(dev).length) root[device] = dev;
  else delete root[device];
  return Object.keys(root).length ? root : undefined;
}

/** Merge a spacing patch into a spacing object; undefined removes a key; empty -> undefined. */
export function mergeSpacing(current: Obj | undefined, patch: SpacingPatch): Spacing | undefined {
  const next: Obj = { ...(current ?? {}) };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) delete next[k];
    else next[k] = v;
  }
  return cleanSpacing(next);
}

/** Controller handed to every style section. */
export type StyleCtl = {
  style: Obj;
  device: Device;
  /** Write a top-level style key (undefined removes it). Always the all-devices value. */
  set: (name: string, value: unknown) => void;
  /** Write a responsive-capable key: desktop writes the base style, tablet/mobile write style.responsive.<device>. */
  setResp: (key: ResponsiveKey, value: unknown) => void;
  setSpacing: (patch: SpacingPatch) => void;
  resetResp: (key: ResponsiveKey) => void;
};

export function makeCtl(style: Obj, device: Device, onStyle: (name: string, value: unknown) => void): StyleCtl {
  const setResp = (key: ResponsiveKey, value: unknown) => {
    if (device === "desktop") {
      // `hide` has no single base key; sections call set() for hideOnDesktop/hideOnMobile themselves.
      onStyle(key, value);
      return;
    }
    onStyle("responsive", withResponsive(style, device, key, value));
  };
  return {
    style,
    device,
    set: onStyle,
    setResp,
    setSpacing: (patch) => {
      if (device === "desktop") {
        onStyle("spacing", mergeSpacing(isObj(style.spacing) ? style.spacing : undefined, patch));
      } else {
        const cur = responsiveOf(style, device).spacing;
        onStyle("responsive", withResponsive(style, device, "spacing", mergeSpacing(isObj(cur) ? cur : undefined, patch)));
      }
    },
    resetResp: (key) => {
      if (device !== "desktop") onStyle("responsive", withResponsive(style, device, key, undefined));
    },
  };
}
