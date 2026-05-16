create table if not exists bestbrokers_snapshots (
  id text primary key,
  captured_at timestamptz not null,
  source_url text not null,
  source_status text not null,
  payload jsonb not null
);

create table if not exists broker_targets (
  id text primary key,
  name text not null,
  canonical_url text not null,
  bestbrokers_review_url text not null,
  bestbrokers_rank integer not null,
  enabled boolean not null default true,
  script_profile text not null,
  payload jsonb not null
);

create table if not exists automation_runs (
  id text primary key,
  broker_id text not null references broker_targets(id),
  started_at timestamptz not null,
  ended_at timestamptz,
  status text not null,
  environment text not null,
  summary text not null
);

create table if not exists flow_steps (
  id text primary key,
  run_id text not null references automation_runs(id),
  stage text not null,
  url text not null,
  status text not null,
  sensitive boolean not null default false,
  payload jsonb not null
);

create table if not exists human_tasks (
  id text primary key,
  run_id text not null references automation_runs(id),
  reason text not null,
  status text not null,
  browser_session_ref text not null,
  instructions text not null,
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
  retention_days integer not null
);

create table if not exists change_records (
  id text primary key,
  broker_id text not null references broker_targets(id),
  severity text not null,
  changed_area text not null,
  analyst_decision text not null,
  summary text not null,
  payload jsonb not null
);
