import type { CSSProperties } from "react";

const wrap: CSSProperties = { padding: "72px 24px 96px", textAlign: "center", color: "#525252", font: "14px/1.5 system-ui,sans-serif" };
const primary: CSSProperties = { background: "#4f46e5", color: "#fff", border: 0, borderRadius: 10, padding: "11px 20px", font: "600 14px system-ui,sans-serif", cursor: "pointer" };
const secondary: CSSProperties = { background: "#fff", color: "#171717", border: "1px solid #d4d4d4", borderRadius: 10, padding: "10px 20px", font: "600 14px system-ui,sans-serif", cursor: "pointer" };

/** Drawn with SVG so it needs no image files. Rendered inside the canvas frame (inline styles only). */
function Illustration() {
  return (
    <svg width="200" height="140" viewBox="0 0 200 140" fill="none" aria-hidden="true" style={{ display: "block", margin: "0 auto 20px" }}>
      <rect x="20" y="10" width="160" height="120" rx="10" fill="#fff" stroke="#d4d4d4" strokeWidth="2" />
      <rect x="20" y="10" width="160" height="22" rx="10" fill="#eef2ff" />
      <circle cx="34" cy="21" r="3" fill="#a5b4fc" />
      <circle cx="44" cy="21" r="3" fill="#c7d2fe" />
      <rect x="36" y="46" width="128" height="30" rx="6" fill="#eef2ff" stroke="#a5b4fc" strokeWidth="1.5" strokeDasharray="5 4" />
      <rect x="36" y="86" width="60" height="8" rx="4" fill="#e5e5e5" />
      <rect x="36" y="100" width="90" height="8" rx="4" fill="#f0f0f0" />
      <circle cx="164" cy="104" r="14" fill="#4f46e5" />
      <path d="M164 97v14M157 104h14" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  );
}

export function EmptyPage({ editing, onAdd, onStarter }: { editing: boolean; onAdd: () => void; onStarter?: () => void }) {
  return (
    <div style={wrap}>
      <Illustration />
      <h2 style={{ margin: "0 0 6px", font: "600 20px/1.3 system-ui,sans-serif", color: "#171717" }}>Your page is empty</h2>
      <p style={{ margin: "0 auto 22px", maxWidth: 360 }}>{editing ? "Start with a ready-made design, or build it one section at a time." : "Nothing to show yet."}</p>
      {editing && (
        <div style={{ display: "flex", gap: 10, justifyContent: "center", flexWrap: "wrap" }}>
          {onStarter && (
            <button type="button" onClick={onStarter} style={primary}>
              Start from a ready-made design
            </button>
          )}
          <button type="button" onClick={onAdd} style={onStarter ? secondary : primary}>
            Add your first section
          </button>
        </div>
      )}
    </div>
  );
}

/** Large dashed target at the bottom of the page. */
export function AddHereTarget({ onClick }: { onClick: () => void }) {
  return (
    <div style={{ padding: "28px 24px 56px", background: "#fff" }}>
      <button
        type="button"
        data-pe-ui=""
        onClick={(e) => {
          e.stopPropagation();
          onClick();
        }}
        style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", maxWidth: 720, margin: "0 auto", minHeight: 72, border: "2px dashed #a5b4fc", borderRadius: 14, background: "#f5f7ff", color: "#4338ca", font: "600 15px system-ui,sans-serif", cursor: "pointer" }}
      >
        <span aria-hidden="true" style={{ fontSize: 22, lineHeight: 1 }}>
          +
        </span>
        Add a section here
      </button>
    </div>
  );
}
