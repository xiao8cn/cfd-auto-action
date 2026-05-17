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

export type ScheduledBatchDecision =
  | {
      action: "create";
      input: ScheduledBatchInput;
      scheduleCron: string;
      dueAt: string;
      nextDueAt: string;
      status: "created";
      reason?: undefined;
    }
  | {
      action: "skip";
      scheduleCron: string;
      dueAt?: string;
      nextDueAt?: string;
      status: "skipped-disabled" | "skipped-no-targets" | "skipped-not-due" | "skipped-unsupported-cron";
      reason: string;
      input?: undefined;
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
  return createScheduledBatchDecision({ settings, brokerIds, now, force: true }).input;
}

export function createScheduledBatchDecision({
  settings,
  brokerIds,
  lastScheduledBatchAt,
  now = new Date(),
  force = false,
  createdBy = "scheduler",
}: {
  settings: AutomationSettings;
  brokerIds: string[];
  lastScheduledBatchAt?: string;
  now?: Date;
  force?: boolean;
  createdBy?: string;
}): ScheduledBatchDecision {
  const scheduleCron = settings.scheduleCron;
  if (!settings.scheduleEnabled) {
    return {
      action: "skip",
      scheduleCron,
      status: "skipped-disabled",
      reason: "Scheduled runs are disabled",
    };
  }

  if (brokerIds.length === 0) {
    return {
      action: "skip",
      scheduleCron,
      status: "skipped-no-targets",
      reason: "No enabled broker targets",
    };
  }

  const schedule = parseSupportedCron(scheduleCron);
  if (!schedule) {
    return {
      action: "skip",
      scheduleCron,
      status: "skipped-unsupported-cron",
      reason: `Unsupported schedule cron: ${scheduleCron}`,
    };
  }

  const nowIso = now.toISOString();
  const dueAt = force ? nowIso : previousScheduledRunAt(schedule, now);
  const nextDueAt = nextScheduledRunAt(schedule, force ? now : new Date(dueAt));

  if (!force && lastScheduledBatchAt && new Date(lastScheduledBatchAt).getTime() >= new Date(dueAt).getTime()) {
    return {
      action: "skip",
      scheduleCron,
      dueAt,
      nextDueAt,
      status: "skipped-not-due",
      reason: `Current schedule slot already created at ${lastScheduledBatchAt}`,
    };
  }

  return {
    action: "create",
    scheduleCron,
    dueAt,
    nextDueAt,
    status: "created",
    input: {
      name: `Scheduled CFD batch ${dueAt}`,
      brokerIds,
      mode: settings.defaultRunMode,
      createdBy,
      triggerType: "scheduled",
    },
  };
}

type SupportedCron =
  | {
      frequency: "daily";
      minute: number;
      hour: number;
    }
  | {
      frequency: "weekly";
      minute: number;
      hour: number;
      dayOfWeek: number;
    };

function parseSupportedCron(cron: string): SupportedCron | undefined {
  const [minuteRaw, hourRaw, dayOfMonth, month, dayOfWeekRaw] = cron.trim().split(/\s+/);
  const minute = Number(minuteRaw);
  const hour = Number(hourRaw);
  if (
    !Number.isInteger(minute)
    || !Number.isInteger(hour)
    || minute < 0
    || minute > 59
    || hour < 0
    || hour > 23
    || dayOfMonth !== "*"
    || month !== "*"
    || !dayOfWeekRaw
  ) {
    return undefined;
  }

  if (dayOfWeekRaw === "*") {
    return { frequency: "daily", minute, hour };
  }

  const dayOfWeek = Number(dayOfWeekRaw);
  if (Number.isInteger(dayOfWeek) && dayOfWeek >= 0 && dayOfWeek <= 7) {
    return { frequency: "weekly", minute, hour, dayOfWeek: dayOfWeek === 7 ? 0 : dayOfWeek };
  }

  return undefined;
}

function previousScheduledRunAt(schedule: SupportedCron, now: Date) {
  const candidate = scheduleCandidateForCurrentDate(schedule, now);
  if (candidate.getTime() > now.getTime()) {
    candidate.setUTCDate(candidate.getUTCDate() - (schedule.frequency === "daily" ? 1 : 7));
  }
  return candidate.toISOString();
}

function nextScheduledRunAt(schedule: SupportedCron, from: Date) {
  const candidate = scheduleCandidateForCurrentDate(schedule, from);
  if (candidate.getTime() <= from.getTime()) {
    candidate.setUTCDate(candidate.getUTCDate() + (schedule.frequency === "daily" ? 1 : 7));
  }
  return candidate.toISOString();
}

function scheduleCandidateForCurrentDate(schedule: SupportedCron, now: Date) {
  const candidate = new Date(Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
    schedule.hour,
    schedule.minute,
    0,
    0,
  ));

  if (schedule.frequency === "weekly") {
    const diff = candidate.getUTCDay() - schedule.dayOfWeek;
    candidate.setUTCDate(candidate.getUTCDate() - diff);
  }

  return candidate;
}
