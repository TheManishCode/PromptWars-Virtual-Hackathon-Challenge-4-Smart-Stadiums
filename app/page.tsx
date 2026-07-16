"use client";

import dynamic from "next/dynamic";

/* The whole shell is live-simulation + browser-API driven (matchMedia,
   speech, WebGL) with no meaningful static content to pre-render, so it
   mounts client-side only — SSR would only produce a stale snapshot that
   immediately diverges from the 6-second simulation. */
const AppShell = dynamic(() => import("@/components/AppShell").then((m) => m.AppShell), {
  ssr: false,
});

export default function Page() {
  return <AppShell />;
}
