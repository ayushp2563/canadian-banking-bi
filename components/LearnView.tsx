"use client";

import { useEffect, useMemo, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

const STORAGE_KEY = "canadian-banking-learn-progress";

type Step = { id: string; label: string };

function extractSteps(markdown: string): Step[] {
  return markdown
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => /^## /.test(line) || /^### /.test(line))
    .map((line) => {
      const label = line.replace(/^#+\s*/, "").replace(/[*`]/g, "");
      return { id: label, label };
    });
}

export function LearnView() {
  const [markdown, setMarkdown] = useState("");
  const [done, setDone] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/guide")
      .then((response) => response.json())
      .then((payload: { markdown: string }) => setMarkdown(payload.markdown))
      .catch(() => setError("Could not load the Learn & Build guide."));

    try {
      const stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored) setDone(JSON.parse(stored) as Record<string, boolean>);
    } catch {
      setDone({});
    }
  }, []);

  const steps = useMemo(() => extractSteps(markdown), [markdown]);
  const completed = steps.filter((step) => done[step.id]).length;

  function toggle(id: string) {
    setDone((current) => {
      const next = { ...current, [id]: !current[id] };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      return next;
    });
  }

  if (error) return <div className="error">{error}</div>;
  if (!markdown) return <p className="muted">Loading the hands-on guide…</p>;

  return (
    <div className="learn-layout">
      <aside className="panel panel-pad">
        <h2 className="section-title">Progress</h2>
        <p className="muted">{completed} of {steps.length} steps checked. Saved in this browser.</p>
        <div className="checklist" style={{ marginTop: 12 }}>
          {steps.map((step) => (
            <label key={step.id} className="check-item">
              <input type="checkbox" checked={Boolean(done[step.id])} onChange={() => toggle(step.id)} />
              <span>{step.label}</span>
            </label>
          ))}
        </div>
      </aside>
      <article className="panel panel-pad markdown">
        <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
      </article>
    </div>
  );
}
