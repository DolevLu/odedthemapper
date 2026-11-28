"use client";

import { useState, useTransition } from "react";
import { runTickNow } from "./actions";

export function RunNowButton() {
  const [pending, start] = useTransition();
  const [msg, setMsg] = useState("");
  return (
    <div className="flex items-center gap-2">
      <button
        disabled={pending}
        onClick={() =>
          start(async () => {
            const r = await runTickNow();
            setMsg(`רצו ${r.ran.length} משימות`);
          })
        }
        className="rounded-full bg-[#6D28D9] px-4 py-1.5 text-sm font-bold text-white disabled:opacity-50"
      >
        {pending ? "רץ..." : "הרצה עכשיו"}
      </button>
      {msg && <span className="text-xs text-neutral-500">{msg}</span>}
    </div>
  );
}
