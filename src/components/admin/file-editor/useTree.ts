"use client";

import { useCallback, useState } from "react";
import { useLatest } from "./useLatest";
import type { FileTreeNode } from "@/lib/file-editor/constants";
import { api } from "./api";

function ingest(map: Record<string, FileTreeNode[]>, parent: string, nodes: FileTreeNode[]) {
  map[parent] = nodes;
  for (const n of nodes) if (n.type === "dir" && n.children) ingest(map, n.path, n.children);
}

function flattenFiles(nodes: FileTreeNode[], out: FileTreeNode[] = []) {
  for (const n of nodes) {
    if (n.type === "file") out.push(n);
    else if (n.children) flattenFiles(n.children, out);
  }
  return out;
}

/** Lazy file-tree state: children per directory, expanded set, and a cached flat list for search. */
export function useTree(onError: (msg: string) => void) {
  const [children, setChildren] = useState<Record<string, FileTreeNode[]>>({});
  const [expanded, setExpanded] = useState<Set<string>>(() => new Set());
  const [loading, setLoading] = useState<Set<string>>(() => new Set());
  const [allFiles, setAllFiles] = useState<FileTreeNode[] | null>(null);
  const [ready, setReady] = useState(false);
  const expandedRef = useLatest(expanded);
  const err = useLatest(onError);

  const load = useCallback(async (dir: string) => {
    setLoading((s) => new Set(s).add(dir));
    try {
      const { tree } = await api.tree(dir || undefined, true);
      setChildren((c) => {
        const next = { ...c };
        ingest(next, dir, tree);
        return next;
      });
    } catch (e) {
      err.current(e instanceof Error ? e.message : "Could not load files");
    } finally {
      setLoading((s) => {
        const n = new Set(s);
        n.delete(dir);
        return n;
      });
      if (!dir) setReady(true);
    }
  }, [err]);

  const toggle = useCallback(
    (path: string, force?: boolean) => {
      const open = force ?? !expandedRef.current.has(path);
      setExpanded((s) => {
        const n = new Set(s);
        if (open) n.add(path);
        else n.delete(path);
        return n;
      });
      if (open) void load(path);
    },
    [load, expandedRef],
  );

  const refresh = useCallback(async () => {
    setAllFiles(null);
    await Promise.all(["", ...expandedRef.current].map((d) => load(d)));
  }, [load, expandedRef]);

  const loadAll = useCallback(async () => {
    if (allFiles) return;
    try {
      const { tree } = await api.tree(undefined, false);
      setAllFiles(flattenFiles(tree));
    } catch (e) {
      err.current(e instanceof Error ? e.message : "Search failed");
    }
  }, [allFiles, err]);

  return { children, expanded, loading, allFiles, ready, load, toggle, refresh, loadAll };
}
