"use client";

import { createContext, useContext } from "react";
import type { FieldSpec } from "@/components/blocks/registry";
import type { CollectionOption } from "../util";

export type FieldEnv = { collections: CollectionOption[] };
export const FieldEnvContext = createContext<FieldEnv>({ collections: [] });
export const useFieldEnv = () => useContext(FieldEnvContext);

/** Props of the block being edited (read-only) so a field can look at its siblings (e.g. focal point needs the image URL). */
export const BlockPropsContext = createContext<Record<string, unknown>>({});
export const useBlockProps = () => useContext(BlockPropsContext);

export type FieldProps<V = unknown> = {
  spec: FieldSpec;
  value: V;
  onChange: (v: V) => void;
};
