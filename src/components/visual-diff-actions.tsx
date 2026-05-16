"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

export function VisualDiffActions({ artifactId }: { artifactId: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState<"accepted" | "ignored" | "needs-follow-up" | null>(null);

  async function submit(decision: "accepted" | "ignored" | "needs-follow-up") {
    setBusy(decision);
    await fetch(`/api/visual-diffs/${artifactId}/decision`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        decision,
        operator: "local-operator",
        notes: decision === "accepted" ? "Accepted as reviewed visual baseline." : "",
      }),
    });
    setBusy(null);
    router.refresh();
  }

  return (
    <div className="task-actions" aria-label="Visual diff actions">
      <button className="button secondary" type="button" disabled={busy !== null} onClick={() => submit("accepted")}>
        {busy === "accepted" ? "Saving..." : "Accept baseline"}
      </button>
      <button className="button secondary" type="button" disabled={busy !== null} onClick={() => submit("needs-follow-up")}>
        Needs follow-up
      </button>
      <button className="button secondary" type="button" disabled={busy !== null} onClick={() => submit("ignored")}>
        Ignore
      </button>
    </div>
  );
}
