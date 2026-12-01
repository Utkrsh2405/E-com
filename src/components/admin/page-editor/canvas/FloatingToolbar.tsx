"use client";

import { memo, type DragEvent, type ReactNode } from "react";
import { Icon } from "./icons";

export type ToolbarActions = {
  onMove: (delta: -1 | 1) => void;
  onParent: () => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onDelete: () => void;
  onAddInside?: () => void;
  onSaveTemplate?: () => void;
  onEditText?: () => void;
  onDragStart: (e: DragEvent<HTMLDivElement>) => void;
  onDragEnd: () => void;
};

type Props = {
  label: string;
  left: number;
  top: number;
  locked: boolean;
  hasParent: boolean;
  multi: number;
  actions: ToolbarActions;
};

const btn = {
  display: "inline-flex",
  alignItems: "center",
  justifyContent: "center",
  width: 26,
  height: 26,
  borderRadius: 5,
  border: 0,
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
  padding: 0,
} as const;

function Btn({ label, onClick, disabled, children }: { label: string; onClick: () => void; disabled?: boolean; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      style={{ ...btn, opacity: disabled ? 0.4 : 1, cursor: disabled ? "not-allowed" : "pointer" }}
    >
      {children}
    </button>
  );
}

/** Floating toolbar over the selected block (rendered inside the canvas frame, above everything). */
export const FloatingToolbar = memo(function FloatingToolbar({ label, left, top, locked, hasParent, multi, actions }: Props) {
  return (
    <div
      role="toolbar"
      aria-label={`${label} actions`}
      onPointerDown={(e) => e.stopPropagation()}
      style={{
        position: "absolute",
        left,
        top,
        zIndex: 10001,
        display: "flex",
        alignItems: "center",
        gap: 1,
        height: 30,
        padding: "0 3px",
        borderRadius: 7,
        background: "#4f46e5",
        color: "#fff",
        font: "600 11px/1 system-ui,sans-serif",
        boxShadow: "0 4px 12px rgba(0,0,0,.25)",
        pointerEvents: "auto",
        whiteSpace: "nowrap",
      }}
    >
      <div
        draggable={!locked}
        onDragStart={actions.onDragStart}
        onDragEnd={actions.onDragEnd}
        title={locked ? "Locked" : "Drag to move"}
        aria-label={locked ? "Locked block" : "Drag handle: drag to move this block"}
        style={{ ...btn, cursor: locked ? "not-allowed" : "grab", opacity: locked ? 0.6 : 1 }}
      >
        <Icon name={locked ? "lock" : "grip"} className="h-4 w-4" style={{ width: 16, height: 16 }} />
      </div>
      <span style={{ padding: "0 6px", maxWidth: 140, overflow: "hidden", textOverflow: "ellipsis" }}>{multi > 1 ? `${multi} selected` : label}</span>
      <Btn label="Move up (Alt+Up)" onClick={() => actions.onMove(-1)} disabled={locked}>
        <Icon name="up" style={{ width: 16, height: 16 }} />
      </Btn>
      <Btn label="Move down (Alt+Down)" onClick={() => actions.onMove(1)} disabled={locked}>
        <Icon name="down" style={{ width: 16, height: 16 }} />
      </Btn>
      <Btn label="Select parent (Esc)" onClick={actions.onParent} disabled={!hasParent}>
        <Icon name="parent" style={{ width: 16, height: 16 }} />
      </Btn>
      {actions.onAddInside && multi <= 1 && (
        <Btn label="Add block inside" onClick={actions.onAddInside}>
          <Icon name="plus" style={{ width: 16, height: 16 }} />
        </Btn>
      )}
      <Btn label="Duplicate (Ctrl+D)" onClick={actions.onDuplicate}>
        <Icon name="layers" style={{ width: 16, height: 16 }} />
      </Btn>
      <Btn label="Copy (Ctrl+C)" onClick={actions.onCopy}>
        <Icon name="copy" style={{ width: 16, height: 16 }} />
      </Btn>
      {actions.onSaveTemplate && multi <= 1 && (
        <Btn label="Save as template" onClick={actions.onSaveTemplate}>
          <Icon name="bookmark" style={{ width: 16, height: 16 }} />
        </Btn>
      )}
      <Btn label="Delete (Del)" onClick={actions.onDelete} disabled={locked}>
        <Icon name="trash" style={{ width: 16, height: 16 }} />
      </Btn>
    </div>
  );
});
