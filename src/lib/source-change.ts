import type {
  BestBrokersSnapshot,
  BrokerTarget,
  ChangeRecord,
  ChangeSeverity,
} from "@/lib/types";

export function createSourceChangeRecords(
  previousTargets: BrokerTarget[],
  currentSnapshot: BestBrokersSnapshot,
): ChangeRecord[] {
  const currentTargets = currentSnapshot.targets;
  const previousById = new Map(previousTargets.map((target) => [target.id, target]));
  const currentById = new Map(currentTargets.map((target) => [target.id, target]));
  const changes: ChangeRecord[] = [];

  for (const target of currentTargets) {
    const previous = previousById.get(target.id);
    if (!previous) {
      changes.push(sourceChange({
        snapshot: currentSnapshot,
        target,
        area: "BestBrokers CFD target added",
        severity: "medium",
        summary: `${target.name} was added to the BestBrokers CFD target pool at rank #${target.bestBrokersRank}.`,
      }));
      continue;
    }

    if (previous.bestBrokersRank !== target.bestBrokersRank) {
      changes.push(sourceChange({
        snapshot: currentSnapshot,
        target,
        area: "BestBrokers CFD rank changed",
        severity: "low",
        summary: `${target.name} rank changed from #${previous.bestBrokersRank} to #${target.bestBrokersRank}.`,
      }));
    }

    if (previous.canonicalUrl !== target.canonicalUrl) {
      changes.push(sourceChange({
        snapshot: currentSnapshot,
        target,
        area: "BestBrokers CFD official URL changed",
        severity: "high",
        summary: `${target.name} official URL changed from ${previous.canonicalUrl} to ${target.canonicalUrl}. Analyst confirmation required before live automation.`,
      }));
    }

    if (!sameStringSet(previous.jurisdictions, target.jurisdictions)) {
      changes.push(sourceChange({
        snapshot: currentSnapshot,
        target,
        area: "BestBrokers CFD regulators changed",
        severity: "high",
        summary: `${target.name} regulator list changed from ${formatList(previous.jurisdictions)} to ${formatList(target.jurisdictions)}.`,
      }));
    }
  }

  for (const target of previousTargets) {
    if (currentById.has(target.id)) {
      continue;
    }

    changes.push(sourceChange({
      snapshot: currentSnapshot,
      target,
      area: "BestBrokers CFD target removed",
      severity: "high",
      summary: `${target.name} is no longer present in the latest BestBrokers CFD target pool. Existing automation target should be reviewed before further live runs.`,
    }));
  }

  return changes;
}

function sourceChange({
  snapshot,
  target,
  area,
  severity,
  summary,
}: {
  snapshot: BestBrokersSnapshot;
  target: BrokerTarget;
  area: string;
  severity: ChangeSeverity;
  summary: string;
}): ChangeRecord {
  return {
    id: `change-${sanitizeId(snapshot.id)}-${target.id}-${sanitizeId(area)}`,
    brokerId: target.id,
    brokerName: target.name,
    changedArea: area,
    severity,
    analystDecision: "new",
    summary,
    createdAt: snapshot.capturedAt,
  };
}

function sameStringSet(left: string[], right: string[]) {
  const normalizedLeft = normalizeList(left);
  const normalizedRight = normalizeList(right);
  if (normalizedLeft.length !== normalizedRight.length) {
    return false;
  }
  return normalizedLeft.every((value, index) => value === normalizedRight[index]);
}

function normalizeList(value: string[]) {
  return value.map((item) => item.trim().toLowerCase()).filter(Boolean).sort();
}

function formatList(value: string[]) {
  return value.length > 0 ? value.join(", ") : "none";
}

function sanitizeId(value: string) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}
