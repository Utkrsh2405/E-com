"use client";

import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Button, Input, cn } from "@/components/ui";
import type { FileTreeNode } from "@/lib/file-editor/constants";
import { Ico } from "@/components/admin/page-editor/icons";
import { extOf } from "./language";
import type { useTree } from "./useTree";

type Tree = ReturnType<typeof useTree>;
type Row = { node: FileTreeNode; level: number; pos: number; size: number };

const EXT_STYLE: Record<string, [string, string]> = {
  tsx: ["TSX", "text-info"],
  ts: ["TS", "text-info"],
  js: ["JS", "text-warning"],
  mjs: ["JS", "text-warning"],
  css: ["CSS", "text-accent"],
  json: ["{}", "text-warning"],
  md: ["MD", "text-muted"],
  svg: ["SVG", "text-success"],
  html: ["<>", "text-danger"],
  txt: ["TXT", "text-muted"],
};

function FileIcon({ name }: { name: string }) {
  const [label, color] = EXT_STYLE[extOf(name)] ?? ["", "text-muted"];
  return (
    <span aria-hidden="true" className={cn("w-6 shrink-0 text-center font-mono text-[9px] font-bold leading-none", color)}>
      {label}
    </span>
  );
}

function FolderIcon({ open }: { open: boolean }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4 shrink-0 text-muted" fill={open ? "currentColor" : "none"} fillOpacity={open ? 0.2 : 0} stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round">
      <path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z" />
    </svg>
  );
}

export function Explorer({
  tree,
  activePath,
  dirty,
  onOpen,
  onDelete,
  onNew,
}: {
  tree: Tree;
  activePath: string | null;
  dirty: ReadonlySet<string>;
  onOpen: (path: string) => void;
  onDelete: (path: string) => void;
  onNew: (folder: string) => void;
}) {
  const { children, expanded, loading, allFiles, ready } = tree;
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState<string | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const q = query.trim().toLowerCase();

  useEffect(() => {
    if (q) void tree.loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);

  const rows = useMemo<Row[]>(() => {
    if (q) {
      const hits = (allFiles ?? []).filter((n) => n.path.toLowerCase().includes(q));
      return hits.map((node, i) => ({ node, level: 1, pos: i + 1, size: hits.length }));
    }
    const out: Row[] = [];
    const walk = (dir: string, level: number) => {
      const list = children[dir] ?? [];
      list.forEach((node, i) => {
        out.push({ node, level, pos: i + 1, size: list.length });
        if (node.type === "dir" && expanded.has(node.path)) walk(node.path, level + 1);
      });
    };
    walk("", 1);
    return out;
  }, [q, allFiles, children, expanded]);

  const focusPath = focused && rows.some((r) => r.node.path === focused) ? focused : (activePath && rows.some((r) => r.node.path === activePath) ? activePath : rows[0]?.node.path ?? null);

  const moveFocus = (path: string) => {
    setFocused(path);
    requestAnimationFrame(() => listRef.current?.querySelector<HTMLElement>(`[data-path="${CSS.escape(path)}"]`)?.focus());
  };

  const parentOf = (p: string) => (p.includes("/") ? p.slice(0, p.lastIndexOf("/")) : "");

  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    const idx = rows.findIndex((r) => r.node.path === focusPath);
    if (idx < 0) return;
    const { node } = rows[idx];
    const isDir = node.type === "dir";
    switch (e.key) {
      case "ArrowDown":
        if (rows[idx + 1]) moveFocus(rows[idx + 1].node.path);
        break;
      case "ArrowUp":
        if (rows[idx - 1]) moveFocus(rows[idx - 1].node.path);
        break;
      case "Home":
        moveFocus(rows[0].node.path);
        break;
      case "End":
        moveFocus(rows[rows.length - 1].node.path);
        break;
      case "ArrowRight":
        if (!isDir) break;
        if (!expanded.has(node.path)) tree.toggle(node.path, true);
        else if (rows[idx + 1]?.level > rows[idx].level) moveFocus(rows[idx + 1].node.path);
        break;
      case "ArrowLeft":
        if (isDir && expanded.has(node.path)) tree.toggle(node.path, false);
        else if (!q && rows[idx].level > 1) moveFocus(parentOf(node.path));
        break;
      case "Enter":
      case " ":
        if (isDir) tree.toggle(node.path);
        else onOpen(node.path);
        break;
      case "Delete":
        if (!isDir) onDelete(node.path);
        break;
      default:
        return;
    }
    e.preventDefault();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-2 border-b border-border p-2">
        <div className="relative min-w-0 flex-1">
          <label htmlFor="fe-filter" className="sr-only">
            Filter files
          </label>
          <Input id="fe-filter" type="search" placeholder="Filter files…" value={query} onChange={(e) => setQuery(e.target.value)} className="h-8 text-[13px]" />
        </div>
        <Button size="sm" variant="secondary" onClick={() => onNew(activePath ? parentOf(activePath) : "")} aria-label="New file" title="New file">
          <Ico name="plus" />
        </Button>
        <Button size="sm" variant="ghost" onClick={() => void tree.refresh()} aria-label="Refresh file list" title="Refresh">
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M20 11a8 8 0 1 0-2.3 5.7M20 4v7h-7" />
          </svg>
        </Button>
      </div>
      <div
        ref={listRef}
        role="tree"
        aria-label="Project files"
        onKeyDown={onKeyDown}
        className="min-h-0 flex-1 overflow-auto py-1 text-[13px]"
      >
        {!ready && <p className="px-3 py-2 text-muted">Loading files…</p>}
        {ready && rows.length === 0 && <p className="px-3 py-2 text-muted">{q ? (allFiles ? "No matching files." : "Searching…") : "No files."}</p>}
        {rows.map(({ node, level, pos, size }) => {
          const isDir = node.type === "dir";
          const open = isDir && expanded.has(node.path);
          const active = node.path === activePath;
          return (
            <div
              key={node.path}
              role="treeitem"
              data-path={node.path}
              aria-level={level}
              aria-posinset={pos}
              aria-setsize={size}
              aria-expanded={isDir ? open : undefined}
              aria-selected={active}
              tabIndex={node.path === focusPath ? 0 : -1}
              title={node.path}
              onFocus={() => setFocused(node.path)}
              onClick={() => (isDir ? tree.toggle(node.path) : onOpen(node.path))}
              className={cn(
                "group flex cursor-pointer items-center gap-1.5 py-1 pr-2 outline-none hover:bg-surface-muted focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring",
                active && "bg-accent-soft text-accent-soft-foreground",
              )}
              style={{ paddingLeft: 8 + (level - 1) * 14 }}
            >
              {isDir ? (
                <>
                  <Ico name="chevron" className={cn("h-3 w-3 shrink-0 text-muted transition-transform", open && "rotate-90")} />
                  <FolderIcon open={open} />
                </>
              ) : (
                <>
                  <span className="w-3 shrink-0" />
                  <FileIcon name={node.name} />
                </>
              )}
              <span className="min-w-0 flex-1 truncate">{q ? node.path : node.name}</span>
              {dirty.has(node.path) && (
                <span className="h-2 w-2 shrink-0 rounded-full bg-warning" role="img" aria-label="Unsaved changes" />
              )}
              {isDir && loading.has(node.path) && <span className="text-muted">…</span>}
              {isDir && (
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label={`New file in ${node.name}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    onNew(node.path);
                  }}
                  className="rounded p-0.5 text-muted opacity-0 hover:bg-border group-hover:opacity-100 group-focus-within:opacity-100"
                >
                  <Ico name="plus" className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
