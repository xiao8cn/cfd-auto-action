import type {
  BestBrokersSnapshot,
  ChangeRecord,
  RunBatchTriggerType,
  RunMode,
} from "@/lib/types";

export type SourceChangeBatchInput = {
  name: string;
  brokerIds: string[];
  mode: RunMode;
  createdBy: string;
  triggerType: RunBatchTriggerType;
};

const nonRunnableSourceAreas = new Set(["BestBrokers CFD target removed"]);

export function createSourceChangeBatchInput({
  changes,
  snapshot,
  mode = "mock",
  createdBy = "source-monitor",
  now = new Date(),
}: {
  changes: ChangeRecord[];
  snapshot: BestBrokersSnapshot;
  mode?: RunMode;
  createdBy?: string;
  now?: Date;
}): SourceChangeBatchInput | undefined {
  const runnableChangeBrokerIds = new Set(
    changes
      .filter((change) => !nonRunnableSourceAreas.has(change.changedArea))
      .map((change) => change.brokerId),
  );
  const brokerIds = snapshot.targets
    .filter((target) => target.enabled && runnableChangeBrokerIds.has(target.id))
    .map((target) => target.id);

  if (brokerIds.length === 0) {
    return undefined;
  }

  return {
    name: `BestBrokers source-change batch ${now.toISOString()}`,
    brokerIds,
    mode,
    createdBy,
    triggerType: "source-change",
  };
}
