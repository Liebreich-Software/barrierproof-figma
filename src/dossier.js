"use strict";

/**
 * § 14 BFSG / EU EAA Annex-3 printable HTML dossier, SARIF 2.1.0 & Dev-Handoff JSON.
 * Strictly XSS-escaped, default-src 'none' CSP, zero external requests.
 */
function escHtml(v) {
  return String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

function renderEaaBfsgDossierHtml(title, audit, options) {
  const opts = options || {};
  const seal = opts.sha256 ? escHtml(opts.sha256) : "computed-at-export";
  const rows = (audit.findings || []).map((f) => {
    const sw = f.suggestedHex
      ? `<span style="display:inline-block;width:12px;height:12px;border-radius:3px;border:1px solid #475569;vertical-align:middle;background:${escHtml(f.suggestedHex)}"></span> <code>${escHtml(f.suggestedHex)}</code>`
      : "—";
    return `<tr><td><code>${escHtml(f.ruleId)}</code></td><td>${escHtml(f.sc || "—")}</td><td>${escHtml(f.severity)}</td><td>${escHtml(f.nodeName)}</td><td>${escHtml(f.message)}</td><td>${sw}</td><td><code>${escHtml(f.handoffCss || "")}</code></td></tr>`;
  }).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline';">
<title>${escHtml(title)} — § 14 BFSG / EAA Annex-3 Design Audit</title>
<style>
  body{font-family:ui-sans-serif,system-ui,sans-serif;background:#0b1120;color:#e2e8f0;padding:28px;margin:0}
  h1{font-size:22px;margin:0 0 6px}
  .meta{color:#94a3b8;font-size:13px;margin:0 0 18px}
  .kpis{display:flex;gap:12px;margin-bottom:20px}
  .kpi{background:#111827;border:1px solid #334155;border-radius:8px;padding:12px 16px;min-width:120px}
  .kpi strong{display:block;font-size:22px;color:#38bdf8}
  table{width:100%;border-collapse:collapse;font-size:12px}
  th,td{border:1px solid #1e293b;padding:8px;text-align:left;vertical-align:top}
  th{background:#111827;color:#f8fafc}
  code{font-family:ui-monospace,monospace;font-size:11px;color:#bae6fd}
  footer{margin-top:20px;font-size:11px;color:#64748b}
</style>
</head>
<body>
  <h1>${escHtml(title)}</h1>
  <p class="meta">EU EAA (EN 301 549) &amp; German § 14 BFSG Annex-3 Technical Design Audit · Purely technical check (not legal advice under RDG).</p>
  <div class="kpis">
    <div class="kpi"><span>Score</span><strong>${escHtml(String(audit.score))}/100 (${escHtml(audit.grade)})</strong></div>
    <div class="kpi"><span>Checks</span><strong>${escHtml(String(audit.checksPassed))}/${escHtml(String(audit.checksRun))}</strong></div>
    <div class="kpi"><span>Errors</span><strong>${escHtml(String(audit.errorCount))}</strong></div>
    <div class="kpi"><span>Warnings</span><strong>${escHtml(String(audit.warningCount))}</strong></div>
  </div>
  <table>
    <thead><tr><th>Rule</th><th>SC</th><th>Severity</th><th>Layer</th><th>Finding</th><th>1-Click Fix</th><th>Dev Handoff CSS</th></tr></thead>
    <tbody>${rows || '<tr><td colspan="7">0 findings — all checked nodes pass WCAG 2.2 AA.</td></tr>'}</tbody>
  </table>
  <footer>Integrity SHA-256: <code>${seal}</code> · Generated offline by BarrierProof for Figma (Liebreich Software · Steuerbefreiung für Kleinunternehmer gemäß § 19 UStG.).</footer>
</body>
</html>`;
}

function toSarif(docName, audit) {
  return {
    $schema: "https://json.schemastore.org/sarif-2.1.0.json",
    version: "2.1.0",
    runs: [{
      tool: { driver: { name: "BarrierProof for Figma", version: "1.0.0", informationUri: "https://liebreichsoftware.com/pricing/" } },
      results: (audit.findings || []).map((f) => ({
        ruleId: f.ruleId,
        level: f.severity === "error" ? "error" : "warning",
        message: { text: `${f.nodeName}: ${f.message}` },
        locations: [{ physicalLocation: { artifactLocation: { uri: docName } } }],
      })),
    }],
  };
}

module.exports = { escHtml, renderEaaBfsgDossierHtml, toSarif };
