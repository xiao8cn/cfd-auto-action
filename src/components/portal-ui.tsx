import type { FlowStage, StepStatus } from "@/lib/types";
import { Check, CirclePause } from "lucide-react";
import type React from "react";

export const statusTone: Record<string, string> = {
  completed: "green",
  passed: "green",
  paused: "yellow",
  running: "blue",
  failed: "red",
  confirmed: "green",
  "needs-review": "yellow",
  pending: "blue",
  open: "yellow",
  consumed: "green",
  "needs-follow-up": "yellow",
  accepted: "green",
  ignored: "",
  new: "blue",
  "profile-hit": "green",
  "generic-fallback": "yellow",
  "manual-review": "red",
  "defensive-pause": "blue",
  "not-run": "",
};

export function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string | number }) {
  return (
    <div className="metric">
      <span className="label">
        {icon}
        {label}
      </span>
      <strong>{value}</strong>
    </div>
  );
}

export function StageDot({
  status,
  label,
  translatedStatus,
}: {
  status: StepStatus | "not-run";
  label: string;
  translatedStatus: string;
}) {
  return (
    <span className={`stage-dot ${status}`} title={`${label}: ${translatedStatus}`} aria-label={`${label}: ${translatedStatus}`}>
      {status === "passed" ? <Check size={12} /> : status === "paused" ? <CirclePause size={12} /> : status === "failed" ? "!" : label.slice(0, 1)}
    </span>
  );
}

export function stageLabels(t: (key: string) => string): Array<[FlowStage, string]> {
  return [
    ["official-site", t("stages.official-site")],
    ["signup", t("stages.signup")],
    ["email-verification", t("stages.email-verification")],
    ["profile", t("stages.profile")],
    ["suitability", t("stages.suitability")],
    ["kyc", t("stages.kyc")],
    ["poa", t("stages.poa")],
  ];
}
