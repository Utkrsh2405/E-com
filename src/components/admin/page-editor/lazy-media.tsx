"use client";

import dynamic from "next/dynamic";

/** Media picker / image editor (crop canvas) load on first open, not with the editor shell. */
const loadPicker = () => import("./MediaPicker").then((m) => m.MediaPicker);
const loadImageEditor = () => import("./ImageEditorDialog").then((m) => m.ImageEditorDialog);

export const MediaPicker = dynamic(loadPicker, { loading: () => null });
export const ImageEditorDialog = dynamic(loadImageEditor, { loading: () => null });
export const preloadMediaPicker = () => void loadPicker();
export const preloadImageEditor = () => void loadImageEditor();
