import {
  BarChart3,
  Bot,
  CirclePause,
  Database,
  FileDiff,
  FileText,
  ListChecks,
  Play,
  Settings,
} from "lucide-react";
import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type React from "react";

type NavKey = "dashboard" | "source" | "brokers" | "batches" | "reports" | "analysis" | "tasks" | "changes" | "settings";

const navItems: Array<{
  key: NavKey;
  href: string;
  icon: React.ReactNode;
  labelKey: string;
}> = [
  { key: "dashboard", href: "/", icon: <BarChart3 size={16} />, labelKey: "nav.dashboard" },
  { key: "source", href: "/source", icon: <Database size={16} />, labelKey: "nav.source" },
  { key: "brokers", href: "/brokers", icon: <ListChecks size={16} />, labelKey: "nav.matrix" },
  { key: "batches", href: "/batches", icon: <Play size={16} />, labelKey: "nav.batches" },
  { key: "reports", href: "/reports", icon: <FileText size={16} />, labelKey: "nav.report" },
  { key: "analysis", href: "/analysis", icon: <BarChart3 size={16} />, labelKey: "nav.analysis" },
  { key: "tasks", href: "/tasks", icon: <CirclePause size={16} />, labelKey: "nav.tasks" },
  { key: "changes", href: "/changes", icon: <FileDiff size={16} />, labelKey: "nav.changes" },
  { key: "settings", href: "/settings", icon: <Settings size={16} />, labelKey: "nav.settings" },
];

export async function PortalShell({
  active,
  children,
}: {
  active: NavKey;
  children: React.ReactNode;
}) {
  const t = await getTranslations();

  return (
    <div className="shell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">
            <Bot size={20} />
          </div>
          <div>
            <h1>{t("brand.title")}</h1>
            <p>{t("brand.subtitle")}</p>
          </div>
        </div>
        <nav className="nav" aria-label="Primary navigation">
          {navItems.map((item) => (
            <Link className={`nav-item ${item.key === active ? "active" : ""}`} href={item.href} key={`${item.labelKey}-${item.href}`}>
              {item.icon} {t(item.labelKey)}
            </Link>
          ))}
        </nav>
      </aside>
      <main className="main">{children}</main>
    </div>
  );
}
