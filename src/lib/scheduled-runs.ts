import type {
  AutomationSettings,
  RunBatchTriggerType,
  RunMode,
} from "@/lib/types";

export type ScheduledBatchInput = {
  name: string;
  brokerIds: string[];
  mode: RunMode;
  createdBy: string;
  triggerType: RunBatchTriggerType;
};

export function createScheduledBatchInput({
  settings,
  brokerIds,
  now = new Date(),
}: {
  settings: AutomationSettings;
  brokerIds: string[];
  now?: Date;
}): ScheduledBatchInput | undefined {
  if (!settings.scheduleEnabled || brokerIds.length === 0) {
    return undefined;
  }

  return {
    name: `Scheduled CFD batch ${now.toISOString()}`,
    brokerIds,
    mode: settings.defaultRunMode,
    createdBy: "scheduler",
    triggerType: "scheduled",
  };
}
