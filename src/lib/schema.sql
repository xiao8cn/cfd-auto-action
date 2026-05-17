create table if not exists bestbrokers_snapshots (
  id text primary key,
  captured_at timestamptz not null,
  source_url text not null,
  source_status text not null,
  top_n integer not null check (top_n > 0),
  broker_count integer not null check (broker_count >= 0),
  notes text not null,
  payload jsonb not null
);

create table if not exists broker_targets (
  id text primary key,
  name text not null,
  canonical_url text not null,
  bestbrokers_review_url text not null,
  bestbrokers_rank integer not null,
  previous_rank integer,
  trust_score text,
  jurisdictions text[] not null,
  enabled boolean not null default true,
  script_profile text not null,
  risk_notes text not null,
  source text not null,
  source_captured_at timestamptz not null,
  payload jsonb not null
);

create table if not exists automation_runs (
  id text primary key,
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  status text not null,
  environment text not null,
  operator text,
  summary text not null,
  payload jsonb not null
);

create table if not exists flow_steps (
  id text primary key,
  run_id text not null references automation_runs(id),
  stage text not null,
  url text not null,
  status text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  detected_labels text[] not null,
  notes text not null,
  sensitive boolean not null default false,
  payload jsonb not null
);

create table if not exists human_tasks (
  id text primary key,
  run_id text not null references automation_runs(id),
  broker_id text not null,
  broker_name text not null,
  reason text not null,
  status text not null,
  browser_session_ref text not null,
  instructions text not null,
  created_at timestamptz not null,
  completed_at timestamptz,
  operator text,
  audit_trail text[] not null,
  payload jsonb not null
);

create table if not exists test_inbox_evidence (
  id text primary key,
  human_task_id text not null references human_tasks(id),
  run_id text not null references automation_runs(id),
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  subject text not null,
  code text,
  links text[] not null,
  redacted_text_preview text not null,
  operator text not null,
  created_at timestamptz not null,
  audit_trail text[] not null,
  payload jsonb not null
);

create table if not exists assisted_observations (
  id text primary key,
  human_task_id text not null references human_tasks(id),
  run_id text not null references automation_runs(id),
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  stage text not null,
  url text not null,
  snapshot_json jsonb not null,
  sensitivity text not null,
  operator text not null,
  created_at timestamptz not null,
  audit_trail text[] not null,
  payload jsonb not null
);

create table if not exists browser_sessions (
  id text primary key,
  run_id text not null references automation_runs(id),
  human_task_id text references human_tasks(id),
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  status text not null,
  paused_stage text not null,
  handoff_url text not null,
  storage_state_path text not null,
  context_path text not null,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  expires_at timestamptz not null,
  last_known_url text,
  takeover_instructions text not null,
  audit_trail text[] not null,
  payload jsonb not null
);

create table if not exists artifacts (
  id text primary key,
  run_id text not null references automation_runs(id),
  step_id text not null references flow_steps(id),
  kind text not null,
  privacy text not null,
  uri text,
  skipped_reason text,
  retention_days integer not null,
  created_at timestamptz not null,
  payload jsonb not null
);

create table if not exists change_records (
  id text primary key,
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  baseline_run_id text references automation_runs(id),
  current_run_id text references automation_runs(id),
  changed_area text not null,
  severity text not null,
  analyst_decision text not null,
  summary text not null,
  notes text,
  created_at timestamptz not null,
  payload jsonb not null
);

alter table change_records add column if not exists notes text;

create table if not exists run_batches (
  id text primary key,
  name text not null,
  trigger_type text not null,
  status text not null,
  requested_broker_ids text[] not null,
  started_at timestamptz,
  ended_at timestamptz,
  created_at timestamptz not null,
  created_by text not null,
  summary text not null,
  mode text not null,
  payload jsonb not null
);

create table if not exists run_queue_items (
  id text primary key,
  batch_id text not null references run_batches(id),
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  run_id text references automation_runs(id),
  status text not null,
  priority integer not null,
  attempts integer not null,
  next_run_at timestamptz,
  last_error text,
  created_at timestamptz not null,
  updated_at timestamptz not null,
  mode text not null,
  payload jsonb not null
);

create table if not exists runner_worker_executions (
  id text primary key,
  trigger_type text not null,
  status text not null,
  started_at timestamptz not null,
  ended_at timestamptz,
  selected_queue_item_ids text[] not null,
  summary_json jsonb not null,
  error text,
  operator text not null,
  payload jsonb not null
);

create table if not exists scheduler_executions (
  id text primary key,
  status text not null,
  checked_at timestamptz not null,
  schedule_cron text not null,
  due_at timestamptz,
  next_due_at timestamptz,
  batch_id text references run_batches(id),
  created_by text not null,
  summary text not null,
  payload jsonb not null
);

create table if not exists security_audit_events (
  id text primary key,
  action text not null,
  operator text not null,
  role text not null,
  source text not null,
  resource_type text not null,
  resource_id text not null,
  outcome text not null,
  summary text not null,
  created_at timestamptz not null,
  payload jsonb not null
);

create table if not exists resume_checkpoints (
  id text primary key,
  run_id text not null references automation_runs(id),
  human_task_id text not null references human_tasks(id),
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  resume_stage text not null,
  status text not null,
  browser_session_ref text not null,
  operator text not null,
  created_at timestamptz not null,
  consumed_at timestamptz,
  audit_trail text[] not null,
  payload jsonb not null
);

create table if not exists step_business_snapshots (
  id text primary key,
  run_id text not null references automation_runs(id),
  step_id text not null references flow_steps(id),
  stage text not null,
  snapshot_json jsonb not null,
  sensitivity text not null,
  comparable_hash text not null,
  created_at timestamptz not null,
  payload jsonb not null
);

create table if not exists business_diffs (
  id text primary key,
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  baseline_run_id text references automation_runs(id),
  current_run_id text not null references automation_runs(id),
  stage text not null,
  category text not null,
  severity text not null,
  title text not null,
  summary text not null,
  before_json jsonb,
  after_json jsonb not null,
  evidence_artifact_ids text[] not null,
  decision text not null,
  notes text,
  created_at timestamptz not null,
  payload jsonb not null
);

create table if not exists automation_settings (
  id text primary key,
  source_url text not null,
  default_run_mode text not null,
  schedule_enabled boolean not null,
  schedule_cron text not null,
  artifact_retention_days integer not null check (artifact_retention_days between 1 and 365),
  sensitive_artifact_policy text not null,
  test_persona_ref text not null,
  credential_vault_ref text not null,
  updated_at timestamptz not null,
  updated_by text not null,
  audit_trail text[] not null,
  payload jsonb not null
);

create table if not exists visual_diff_decisions (
  id text primary key,
  artifact_id text not null references artifacts(id),
  broker_id text not null references broker_targets(id),
  broker_name text not null,
  stage text not null,
  decision text not null,
  operator text not null,
  notes text not null default '',
  created_at timestamptz not null,
  audit_trail text[] not null default '{}',
  payload jsonb not null
);

create index if not exists idx_automation_runs_broker on automation_runs(broker_id);
create index if not exists idx_flow_steps_run on flow_steps(run_id);
create index if not exists idx_human_tasks_run on human_tasks(run_id);
create index if not exists idx_test_inbox_evidence_task on test_inbox_evidence(human_task_id);
create index if not exists idx_test_inbox_evidence_run on test_inbox_evidence(run_id);
create index if not exists idx_assisted_observations_task on assisted_observations(human_task_id);
create index if not exists idx_assisted_observations_run on assisted_observations(run_id);
create index if not exists idx_browser_sessions_run on browser_sessions(run_id);
create index if not exists idx_browser_sessions_human_task on browser_sessions(human_task_id);
create index if not exists idx_browser_sessions_status on browser_sessions(status);
create index if not exists idx_artifacts_run on artifacts(run_id);
create index if not exists idx_change_records_broker on change_records(broker_id);
create index if not exists idx_broker_targets_enabled on broker_targets(enabled);
create index if not exists idx_snapshots_captured_at on bestbrokers_snapshots(captured_at desc);
create index if not exists idx_run_queue_items_batch on run_queue_items(batch_id);
create index if not exists idx_run_queue_items_status on run_queue_items(status);
create index if not exists idx_runner_worker_executions_started on runner_worker_executions(started_at desc);
create index if not exists idx_scheduler_executions_checked on scheduler_executions(checked_at desc);
create index if not exists idx_security_audit_events_created on security_audit_events(created_at desc);
create index if not exists idx_security_audit_events_resource on security_audit_events(resource_type, resource_id);
create index if not exists idx_resume_checkpoints_run on resume_checkpoints(run_id);
create index if not exists idx_resume_checkpoints_status on resume_checkpoints(status);
create index if not exists idx_step_business_snapshots_run on step_business_snapshots(run_id);
create index if not exists idx_business_diffs_broker on business_diffs(broker_id);
create index if not exists idx_business_diffs_current_run on business_diffs(current_run_id);
create index if not exists idx_visual_diff_decisions_artifact on visual_diff_decisions(artifact_id);
create index if not exists idx_visual_diff_decisions_broker_stage on visual_diff_decisions(broker_id, stage, created_at desc);
