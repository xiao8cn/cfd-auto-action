import { listSecurityAuditEvents } from "@/lib/store";
import type { SecurityAuditOutcome, SecurityRole, SecuritySource } from "@/lib/security-context";
import { getTranslations } from "next-intl/server";
import Link from "next/link";

const outcomes: SecurityAuditOutcome[] = ["allowed", "denied"];
const roles: SecurityRole[] = ["viewer", "operator", "admin", "system"];
const sources: SecuritySource[] = ["api", "ui", "worker", "system"];
const resourceTypes = [
  "automation_settings",
  "artifact",
  "test_inbox",
  "browser_session",
  "runner_worker",
];

const statusTone: Record<string, string> = {
  allowed: "green",
  denied: "red",
  viewer: "",
  operator: "blue",
  admin: "yellow",
  system: "green",
};

type SecurityAuditSearchParams = {
  outcome?: string | string[];
  role?: string | string[];
  source?: string | string[];
  resourceType?: string | string[];
};

export default async function SecurityAuditPage({
  searchParams,
}: {
  searchParams: Promise<SecurityAuditSearchParams>;
}) {
  const t = await getTranslations();
  const params = await searchParams;
  const filters = {
    outcome: pick(params.outcome, outcomes),
    role: pick(params.role, roles),
    source: pick(params.source, sources),
    resourceType: pick(params.resourceType, resourceTypes),
  };
  const events = await listSecurityAuditEvents(100);
  const filteredEvents = events.filter((event) =>
    (!filters.outcome || event.outcome === filters.outcome) &&
    (!filters.role || event.role === filters.role) &&
    (!filters.source || event.source === filters.source) &&
    (!filters.resourceType || event.resourceType === filters.resourceType)
  );

  return (
    <main className="main standalone">
      <div className="topbar">
        <div>
          <p className="eyebrow">{t("nav.settings")}</p>
          <h2>{t("securityAudit.title")}</h2>
          <p>{t("securityAudit.description")}</p>
        </div>
        <Link className="button" href="/#settings">{t("nav.settings")}</Link>
      </div>

      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("securityAudit.filters")}</h3>
            <p>{t("securityAudit.filterDesc")}</p>
          </div>
          <span className="badge blue">
            {t("securityAudit.showing", { filtered: filteredEvents.length, total: events.length })}
          </span>
        </div>
        <form className="stage-grid" action="/security-audit">
          <select className="text-input" name="outcome" defaultValue={filters.outcome ?? ""} aria-label={t("securityAudit.outcomeFilter")}>
            <option value="">{t("securityAudit.allOutcomes")}</option>
            {outcomes.map((outcome) => (
              <option key={outcome} value={outcome}>{t(`securityAuditOutcome.${outcome}`)}</option>
            ))}
          </select>
          <select className="text-input" name="role" defaultValue={filters.role ?? ""} aria-label={t("securityAudit.roleFilter")}>
            <option value="">{t("securityAudit.allRoles")}</option>
            {roles.map((role) => (
              <option key={role} value={role}>{t(`securityRole.${role}`)}</option>
            ))}
          </select>
          <select className="text-input" name="source" defaultValue={filters.source ?? ""} aria-label={t("securityAudit.sourceFilter")}>
            <option value="">{t("securityAudit.allSources")}</option>
            {sources.map((source) => (
              <option key={source} value={source}>{t(`securitySource.${source}`)}</option>
            ))}
          </select>
          <select className="text-input" name="resourceType" defaultValue={filters.resourceType ?? ""} aria-label={t("securityAudit.resourceFilter")}>
            <option value="">{t("securityAudit.allResources")}</option>
            {resourceTypes.map((resourceType) => (
              <option key={resourceType} value={resourceType}>{resourceType}</option>
            ))}
          </select>
          <button className="button compact" type="submit">{t("securityAudit.applyFilters")}</button>
          <Link className="button compact secondary" href="/security-audit">{t("securityAudit.clearFilters")}</Link>
        </form>
      </section>

      <section className="section">
        <div className="section-header">
          <h3>{t("securityAudit.filteredEvents")}</h3>
          <span className="badge blue">{filteredEvents.length}</span>
        </div>
        <div className="change-list">
          {filteredEvents.map((event) => (
            <article className="change" key={event.id}>
              <h4>
                {event.action} <span className={`badge ${statusTone[event.outcome]}`}>{t(`securityAuditOutcome.${event.outcome}`)}</span>{" "}
                <span className={`badge ${statusTone[event.role]}`}>{t(`securityRole.${event.role}`)}</span>
              </h4>
              <p>{event.summary}</p>
              <p className="mono">
                {event.operator} · {event.source} · {event.resourceType}/{event.resourceId} · {event.createdAt}
              </p>
            </article>
          ))}
          {filteredEvents.length === 0 ? <p className="muted">{t("securityAudit.empty")}</p> : null}
        </div>
      </section>
    </main>
  );
}

function pick<const T extends string>(value: string | string[] | undefined, allowed: readonly T[]): T | undefined {
  const item = Array.isArray(value) ? value[0] : value;
  return allowed.includes(item as T) ? (item as T) : undefined;
}
