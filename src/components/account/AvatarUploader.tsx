"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Alert, Button } from "@/components/ui";
import { Avatar } from "./Avatar";

const MAX = 2 * 1024 * 1024;

export function AvatarUploader({ name, email, image }: { name?: string | null; email: string; image?: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(method: "POST" | "DELETE", file?: File) {
    setBusy(true);
    setError(null);
    try {
      const body = file ? new FormData() : undefined;
      if (body && file) body.set("file", file);
      const res = await fetch("/api/account/avatar", { method, body });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) setError(data.error ?? "Upload failed.");
      else router.refresh();
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  function onPick(f: File | undefined) {
    if (!f) return;
    if (f.size > MAX) return setError("Image must be 2 MB or smaller.");
    if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) return setError("Use a JPEG, PNG or WebP image.");
    void send("POST", f);
  }

  return (
    <div className="flex items-center gap-4">
      <Avatar name={name} email={email} image={image} size="xl" />
      <div className="space-y-2">
        <div className="flex flex-wrap gap-2">
          <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" id="avatar-file" onChange={(e) => onPick(e.target.files?.[0])} />
          <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>
            {image ? "Change photo" : "Upload photo"}
          </Button>
          {image && (
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => send("DELETE")}>
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted">JPEG, PNG or WebP, up to 2 MB.</p>
        {error && <Alert tone="danger">{error}</Alert>}
      </div>
    </div>
  );
}
