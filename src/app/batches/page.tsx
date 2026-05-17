import { BatchRunsPanel } from "@/components/batch-runs-panel";
import { PortalShell } from "@/components/portal-shell";
import { getAutomationSettings, getBrokerMatrix, getRunnerWorkerHealth, listRunBatches, listRunnerWorkerExecutions } from "@/lib/store";
import { getTranslations } from "next-intl/server";

export default async function BatchesPage() {
  const t = await getTranslations();
  const [matrix, batches, workerHealth, workerExecutions, settings] = await Promise.all([
    getBrokerMatrix(),
    listRunBatches(),
    getRunnerWorkerHealth(),
    listRunnerWorkerExecutions(5),
    getAutomationSettings(),
  ]);

  return (
    <PortalShell active="batches">
      <section className="section">
        <div className="section-header">
          <div>
            <h3>{t("sections.batchRuns")}</h3>
            <p>{t("sections.batchRunsDesc")}</p>
          </div>
          <span className="badge blue">{batches.length}</span>
        </div>
        <BatchRunsPanel
          brokers={matrix.filter((broker) => broker.enabled).map((broker) => ({ id: broker.id, name: broker.name }))}
          batches={batches}
          workerHealth={workerHealth}
          workerExecutions={workerExecutions}
          defaultRunMode={settings.defaultRunMode}
        />
      </section>
    </PortalShell>
  );
}
