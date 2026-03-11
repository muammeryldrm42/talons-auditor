// /lib/utils.ts

import type { RepoInfo, ScoreLabel, FindingSummary, Finding } from "./types";

/**
 * Parse a GitHub URL into owner, repo, and optional branch.
 * Supports:
 *   https://github.com/owner/repo
 *   https://github.com/owner/repo/tree/branch
 *   https://github.com/owner/repo/blob/branch/file.ts
 */
export function parseGitHubUrl(input: string): RepoInfo | null {
  const trimmed = input.trim();
  // Accept raw "owner/repo" shorthand
  const shorthand = /^([a-zA-Z0-9_.-]+)\/([a-zA-Z0-9_.-]+)$/.exec(trimmed);
  if (shorthand) {
    return { owner: shorthand[1], repo: shorthand[2] };
  }
  try {
    const url = new URL(trimmed);
    if (url.hostname !== "github.com") return null;
    const parts = url.pathname.replace(/^\//, "").split("/");
    if (parts.length < 2) return null;
    const owner = parts[0];
    const repo = parts[1].replace(/\.git$/, "");
    let branch: string | undefined;
    if (parts[2] === "tree" || parts[2] === "blob") {
      branch = parts[3] || undefined;
    }
    if (!owner || !repo) return null;
    return { owner, repo, branch };
  } catch {
    return null;
  }
}

/**
 * Truncate a long string to a max length, appending ellipsis.
 */
export function truncate(str: string, max = 120): string {
  if (str.length <= max) return str;
  return str.slice(0, max - 1) + "…";
}

/**
 * Determine score label from numeric score.
 */
export function scoreLabel(score: number): ScoreLabel {
  if (score >= 80) return "Strong";
  if (score >= 60) return "Caution";
  if (score >= 35) return "Risky";
  return "Critical";
}

/**
 * Map score to a Tailwind color class.
 */
export function scoreColor(score: number): string {
  if (score >= 80) return "text-success";
  if (score >= 60) return "text-warning";
  if (score >= 35) return "text-orange-400";
  return "text-critical";
}

/**
 * Return CSS colour for a severity level.
 */
export function severityColor(
  severity: Finding["severity"]
): string {
  switch (severity) {
    case "critical":
      return "#ff0033";
    case "warning":
      return "#f59e0b";
    case "info":
      return "#3b82f6";
    case "best-practice":
      return "#a855f7";
  }
}

/**
 * Return a Tailwind text colour class for severity.
 */
export function severityTextClass(severity: Finding["severity"]): string {
  switch (severity) {
    case "critical":
      return "text-critical";
    case "warning":
      return "text-warning";
    case "info":
      return "text-info";
    case "best-practice":
      return "text-purple";
  }
}

/**
 * Return a Tailwind bg/border class pair for severity.
 */
export function severityBadgeClass(severity: Finding["severity"]): string {
  switch (severity) {
    case "critical":
      return "bg-critical-dim border-critical text-critical";
    case "warning":
      return "bg-warning-dim border-warning text-warning";
    case "info":
      return "bg-info-dim border-info text-info";
    case "best-practice":
      return "bg-purple-dim border-purple text-purple";
  }
}

/**
 * Summarise findings by severity.
 */
export function summariseFindings(findings: Finding[]): FindingSummary {
  return findings.reduce(
    (acc, f) => {
      acc[f.severity] = (acc[f.severity] ?? 0) + 1;
      return acc;
    },
    { critical: 0, warning: 0, info: 0, "best-practice": 0 } as FindingSummary
  );
}

/**
 * Generate X (Twitter) share text.
 */
export function buildXShareText(
  owner: string,
  repo: string,
  score: number,
  label: ScoreLabel,
  summary: FindingSummary
): string {
  const parts: string[] = [];
  if (summary.critical) parts.push(`${summary.critical} critical`);
  if (summary.warning) parts.push(`${summary.warning} warnings`);
  if (summary["best-practice"])
    parts.push(`${summary["best-practice"]} best-practice issues`);
  const findings =
    parts.length > 0 ? `Found ${parts.join(", ")}.` : "No major issues found.";
  return `🦅 Talons Auditor scanned ${owner}/${repo} → Trust Score: ${score}/100 (${label}). ${findings} Heuristic scan — review findings manually. #SecurityAudit #OpenSource`;
}

/**
 * Generate Farcaster share text (shorter).
 */
export function buildFarcasterShareText(
  owner: string,
  repo: string,
  score: number,
  label: ScoreLabel,
  summary: FindingSummary
): string {
  const parts: string[] = [];
  if (summary.critical) parts.push(`${summary.critical} critical`);
  if (summary.warning) parts.push(`${summary.warning} warn`);
  const findings = parts.length > 0 ? parts.join(", ") : "clean";
  return `🦅 @talons-auditor scanned ${owner}/${repo}\nTrust Score: ${score}/100 — ${label}\n${findings}\nHeuristic scan only.`;
}

/**
 * Format bytes to a human-readable string.
 */
export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

/**
 * Deduplicate findings that share the same rule + file + line.
 */
export function deduplicateFindings(findings: Finding[]): Finding[] {
  const seen = new Set<string>();
  return findings.filter((f) => {
    const key = `${f.id}:${f.file}:${f.line ?? "null"}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/**
 * Sort findings: critical first, then warning, info, best-practice; within
 * each severity sort alphabetically by file.
 */
export function sortFindings(findings: Finding[]): Finding[] {
  const order: Record<Finding["severity"], number> = {
    critical: 0,
    warning: 1,
    info: 2,
    "best-practice": 3,
  };
  return [...findings].sort((a, b) => {
    const sev = order[a.severity] - order[b.severity];
    if (sev !== 0) return sev;
    return a.file.localeCompare(b.file);
  });
}
