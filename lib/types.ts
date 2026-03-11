// /lib/types.ts

export type Severity = "critical" | "warning" | "info" | "best-practice";

export type Category =
  | "hardcoded-secrets"
  | "dangerous-patterns"
  | "injection-risks"
  | "auth-config"
  | "framework-config"
  | "dependency-risk";

export type Confidence = "high" | "medium" | "low";

export interface Finding {
  id: string;
  title: string;
  severity: Severity;
  category: Category;
  description: string;
  file: string;
  line: number | null;
  snippet: string | null;
  recommendation: string;
  confidence: Confidence;
}

export type ScoreLabel = "Strong" | "Caution" | "Risky" | "Critical";

export interface ScanResult {
  repoOwner: string;
  repoName: string;
  repoUrl: string;
  defaultBranch: string;
  scannedAt: string;
  trustScore: number;
  scoreLabel: ScoreLabel;
  findings: Finding[];
  filesScanned: number;
  filesSkipped: number;
  isPartialScan: boolean;
  rateLimited: boolean;
  error?: string;
  stars?: number;
  language?: string | null;
  description?: string | null;
}

export type ScanStatus =
  | "idle"
  | "resolving"
  | "fetching-tree"
  | "filtering"
  | "scanning-secrets"
  | "scanning-patterns"
  | "reviewing-configs"
  | "calculating-score"
  | "finalizing"
  | "done"
  | "error";

export interface ScanStep {
  id: ScanStatus;
  label: string;
}

export interface RepoInfo {
  owner: string;
  repo: string;
  branch?: string;
}

export interface GitHubTreeItem {
  path: string;
  mode: string;
  type: "blob" | "tree";
  sha: string;
  size?: number;
  url: string;
}

export interface GitHubTree {
  sha: string;
  url: string;
  tree: GitHubTreeItem[];
  truncated: boolean;
}

export interface GitHubFileContent {
  content: string;
  encoding: string;
  size: number;
}

export interface ScanRule {
  id: string;
  title: string;
  severity: Severity;
  category: Category;
  description: string;
  recommendation: string;
  confidence: Confidence;
  pattern: RegExp;
  skipIfComment?: boolean;
}

export interface FindingSummary {
  critical: number;
  warning: number;
  info: number;
  "best-practice": number;
}
