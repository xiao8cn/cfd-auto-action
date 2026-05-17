import { PortalShell } from "@/components/portal-shell";
import { SettingsPanel } from "@/components/settings-panel";
import { getAutomationSettings, listSchedulerExecutions, listSecurityAuditEvents } from "@/lib/store";
import { getTranslations } from "next-intl/server";

export default async function SettingsPage() {
  const t = await getTranslations();
  const [settings, schedulerExecutions, securityAuditEvents] = await Promise.all([
    getAutomationSettings(),
    listSchedulerExecutions(5),
    listSecurityAuditEvents(6),
  ]);

  return (
    <PortalShell active="settings">
      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.settings")}</h3>
            <p>{t("settings.description")}</p>
          </div>
        </div>
        <SettingsPanel
          settings={settings}
          schedulerExecutions={schedulerExecutions}
          securityAuditEvents={securityAuditEvents}
        />
        <p className="footer-note">{t("safety")}</p>
      </section>
    </PortalShell>
  );
}
