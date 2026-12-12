export type FileEditorStatus = {
  enabled: boolean;
  /** Machine-readable reason when disabled. */
  reason: "not_enabled" | "production_blocked" | null;
  message: string;
  howToEnable: string[];
};

const HOW = [
  'Set ENABLE_FILE_EDITOR="true" in .env.local.',
  'Restart the dev server (stop it and run "next dev" again) — Next.js only reads .env files when the server starts, so editing .env.local while the server is already running has no effect until you restart it.',
  "The editor only runs in development (NODE_ENV is not production); it is always off on Vercel.",
];

/** Server-side gate. Every handler and the page must check this first. */
export function getFileEditorStatus(env: NodeJS.ProcessEnv = process.env): FileEditorStatus {
  // Production (incl. Vercel, whose filesystem is read-only anyway) always wins: ENABLE_FILE_EDITOR is ignored there.
  if (env.NODE_ENV === "production" || env.VERCEL) {
    return {
      enabled: false,
      reason: "production_blocked",
      message: "The theme code editor is disabled in production builds because saved code would run on your live server.",
      howToEnable: HOW,
    };
  }
  if (env.ENABLE_FILE_EDITOR !== "true") {
    return {
      enabled: false,
      reason: "not_enabled",
      message: "The theme code editor is turned off. It edits real source files, so it must be enabled explicitly.",
      howToEnable: HOW,
    };
  }
  return { enabled: true, reason: null, message: "Enabled.", howToEnable: [] };
}

export const isFileEditorEnabled = (env: NodeJS.ProcessEnv = process.env) => getFileEditorStatus(env).enabled;
