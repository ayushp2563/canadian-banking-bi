"use client";

import { useEffect, useState } from "react";
import { DashboardView } from "@/components/DashboardView";
import { SchemaView } from "@/components/SchemaView";
import { SqlView } from "@/components/SqlView";
import { KitView } from "@/components/KitView";
import { LearnView } from "@/components/LearnView";

const TABS = [
  { id: "dashboard", label: "Executive BI Dashboard" },
  { id: "schema", label: "Star Schema & ETL Quality" },
  { id: "sql", label: "SQL Explorer & Index Lab" },
  { id: "kit", label: "Excel, Power Query, VBA & Power BI" },
  { id: "learn", label: "Learn & Build Guide" },
] as const;

type TabId = (typeof TABS)[number]["id"];

function tabFromHash(): TabId {
  const hash = window.location.hash.replace("#", "");
  return TABS.some((tab) => tab.id === hash) ? (hash as TabId) : "dashboard";
}

export function AppShell() {
  const [tab, setTab] = useState<TabId>("dashboard");

  useEffect(() => {
    setTab(tabFromHash());
    const onHash = () => setTab(tabFromHash());
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  function selectTab(next: TabId) {
    setTab(next);
    window.location.hash = next;
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-row">
          <div>
            <div className="brand-kicker">Canadian Retail Banking · 2025–2026</div>
            <h1 className="brand-title">Executive BI & Analytics Pipeline</h1>
            <p className="brand-sub">
              Live star-schema warehouse · 52,500 cleaned transactions · 8 Canadian branches · 6 retail products
            </p>
          </div>
          <div className="badge">100% synthetic portfolio data · no personal or real banking records</div>
        </div>
        <nav className="tabs" aria-label="Application views" role="tablist">
          {TABS.map((item) => (
            <button
              key={item.id}
              className="tab"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => selectTab(item.id)}
            >
              {item.label}
            </button>
          ))}
        </nav>
      </header>

      <main className="main">
        {tab === "dashboard" && <DashboardView />}
        {tab === "schema" && <SchemaView />}
        {tab === "sql" && <SqlView />}
        {tab === "kit" && <KitView />}
        {tab === "learn" && <LearnView />}
      </main>

      <footer className="footer">
        Dataset is 100% synthetic Canadian retail banking portfolio data generated for analytics practice.
        Figures, customer names, and branch activity are fictional and do not represent any real institution or person.
      </footer>
    </div>
  );
}
