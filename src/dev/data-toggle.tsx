"use client";

import { useEffect, useState } from "react";
import type { DevDataKey, DevFixture } from "./fixtures";

/** DEV ONLY. Segmented control that swaps the results screen's data via `?data=`. */

const STATES: { key: DevDataKey | null; label: string }[] = [
  { key: null, label: "Live" },
  { key: "demo", label: "Demo data" },
  { key: "worst", label: "Worst case" },
  { key: "empty", label: "Empty" },
  { key: "one", label: "One" },
];

export function useDevData(fixtures: Record<DevDataKey, DevFixture> | undefined) {
  const [key, setKey] = useState<DevDataKey | null>(null);

  useEffect(() => {
    if (!fixtures) return;
    const read = () => setKey((new URLSearchParams(location.search).get("data") as DevDataKey) || null);
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, [fixtures]);

  const fixture = fixtures && key ? fixtures[key] : undefined;

  // The AI panel fetches its data, so stub that response at the same boundary.
  useEffect(() => {
    if (!fixture) return;
    const real = window.fetch;
    window.fetch = async (input, init) => {
      if (String(input).includes("/api/second-opinion")) {
        await new Promise((r) => setTimeout(r, 300));
        return new Response(JSON.stringify(fixture.ai), { headers: { "content-type": "application/json" } });
      }
      return real(input, init);
    };
    return () => {
      window.fetch = real;
    };
  }, [fixture]);

  function select(next: DevDataKey | null) {
    const url = new URL(location.href);
    if (next) url.searchParams.set("data", next);
    else url.searchParams.delete("data");
    history.pushState(null, "", url);
    setKey(next);
  }

  return { key, fixture, select };
}

export function DataToggle({ value, onChange }: { value: DevDataKey | null; onChange: (k: DevDataKey | null) => void }) {
  return (
    <div
      style={{
        position: "fixed",
        bottom: 16,
        left: "50%",
        transform: "translateX(-50%)",
        zIndex: 50,
        display: "flex",
        gap: 2,
        padding: 3,
        borderRadius: 999,
        background: "#e5e5e5",
        boxShadow: "0 1px 3px rgba(0,0,0,.2)",
        font: "12px/1 system-ui, sans-serif",
        maxWidth: "calc(100vw - 16px)",
        overflowX: "auto",
      }}
    >
      {STATES.map((s) => (
        <button
          key={s.label}
          type="button"
          onClick={() => onChange(s.key)}
          style={{
            padding: "7px 10px",
            borderRadius: 999,
            border: 0,
            whiteSpace: "nowrap",
            cursor: "pointer",
            background: value === s.key ? "#fff" : "transparent",
            color: "#111",
            fontWeight: value === s.key ? 600 : 400,
          }}
        >
          {s.label}
        </button>
      ))}
    </div>
  );
}
