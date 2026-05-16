create table if not exists bestbrokers_snapshots (
  id text primary key,
  captured_at timestamptz not null,
  source_url text not null,
  source_status text not null,
  top_n integer not null,
  broker_count integer not null,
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

create table if not exists artifacts (
  id text primary key,
  run_id text not null references automation_runs(id),
  step_id text not null,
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
  baseline_run_id text,
  current_run_id text,
  changed_area text not null,
  severity text not null,
  analyst_decision text not null,
  summary text not null,
  created_at timestamptz not null,
  payload jsonb not null
);
