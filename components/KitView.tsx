"use client";

import { useEffect, useState } from "react";
import hljs from "highlight.js/lib/core";
import sqlLang from "highlight.js/lib/languages/sql";
import jsonLang from "highlight.js/lib/languages/json";
import vbnet from "highlight.js/lib/languages/vbnet";
import plaintext from "highlight.js/lib/languages/plaintext";

hljs.registerLanguage("sql", sqlLang);
hljs.registerLanguage("json", jsonLang);
hljs.registerLanguage("vbnet", vbnet);
hljs.registerLanguage("plaintext", plaintext);

type KitFile = {
  id: string;
  title: string;
  language: string;
  filename: string;
  content: string;
};

type DownloadItem = {
  id: string;
  filename: string;
  bytes: number;
};

function formatBytes(bytes: number): string {
  if (bytes >= 1_000_000) return `${(bytes / 1_000_000).toFixed(1)} MB`;
  if (bytes >= 1_000) return `${(bytes / 1_000).toFixed(1)} KB`;
  return `${bytes} B`;
}

function CodeCard({ file }: { file: KitFile }) {
  const [copied, setCopied] = useState(false);
  const highlighted = hljs.highlight(file.content, { language: file.language }).value;

  async function copy() {
    try {
      await navigator.clipboard.writeText(file.content);
    } catch {
      const area = document.createElement("textarea");
      area.value = file.content;
      document.body.appendChild(area);
      area.select();
      document.execCommand("copy");
      area.remove();
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1500);
  }

  return (
    <article className="panel panel-pad stack">
      <div className="toolbar" style={{ justifyContent: "space-between" }}>
        <div>
          <h2 className="section-title" style={{ margin: 0 }}>{file.title}</h2>
          <div className="muted">{file.filename}</div>
        </div>
        <div className="toolbar">
          <button className="copy-btn" onClick={() => void copy()}>{copied ? "Copied" : "Copy"}</button>
          {["power-query", "vba-macro", "dax-measures", "powerbi-theme"].includes(file.id) && (
            <a className="ghost-btn" href={`/api/download?id=${file.id}`} style={{ textDecoration: "none" }}>
              Download
            </a>
          )}
        </div>
      </div>
      <pre className="code-block">
        <code dangerouslySetInnerHTML={{ __html: highlighted }} />
      </pre>
    </article>
  );
}

export function KitView() {
  const [files, setFiles] = useState<KitFile[]>([]);
  const [downloads, setDownloads] = useState<DownloadItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/kit")
      .then((response) => response.json())
      .then((payload: { files: KitFile[]; downloads: DownloadItem[] }) => {
        setFiles(payload.files);
        setDownloads(payload.downloads);
      })
      .catch(() => setError("Could not load the Excel and Power BI kit."));
  }, []);

  if (error) return <div className="error">{error}</div>;

  return (
    <div className="stack">
      <section className="panel panel-pad">
        <h2 className="section-title">One-click downloads</h2>
        <p className="muted">Excel workbook, Power Query M, VBA macro, DAX library, Power BI theme, and clean star-schema CSVs.</p>
        <div className="score-grid" style={{ marginTop: 12 }}>
          {downloads.map((item) => (
            <a key={item.id} className="score" href={`/api/download?id=${item.id}`} style={{ textDecoration: "none", color: "inherit" }}>
              <span className="muted">{item.filename}</span>
              <strong style={{ fontSize: 16 }}>{formatBytes(item.bytes)}</strong>
              <div className="muted">Download</div>
            </a>
          ))}
        </div>
      </section>
      <section className="kit-grid">
        {files.map((file) => (
          <CodeCard key={file.id} file={file} />
        ))}
      </section>
    </div>
  );
}
