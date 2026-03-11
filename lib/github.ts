// /lib/github.ts

import type { GitHubTree, GitHubFileContent, GitHubTreeItem } from "./types";

const GITHUB_API = "https://api.github.com";

/** Supported file extensions for scanning */
export const SUPPORTED_EXTENSIONS = new Set([
  ".js", ".jsx", ".ts", ".tsx", ".mjs", ".cjs",
  ".json", ".env", ".yml", ".yaml",
  ".py", ".go", ".java", ".rb", ".php",
  ".sh", ".bash", ".zsh",
  ".ini", ".conf", ".toml", ".md",
]);

/** Directories to skip entirely */
export const SKIP_DIRS = new Set([
  "node_modules", ".next", "dist", "build", "coverage",
  "vendor", "out", ".turbo", ".git", "__pycache__",
  ".cache", "tmp", "temp",
]);

/** Patterns that indicate a file should be skipped */
const SKIP_FILE_PATTERNS = [
  /\.min\.(js|css)$/,
  /\.bundle\.(js)$/,
  /package-lock\.json$/,
  /yarn\.lock$/,
  /pnpm-lock\.yaml$/,
  /composer\.lock$/,
  /Gemfile\.lock$/,
  /poetry\.lock$/,
  /cargo\.lock$/i,
  /\.(png|jpg|jpeg|gif|svg|ico|webp|woff|woff2|ttf|eot|mp4|mp3|pdf|zip|tar|gz)$/i,
  /\.map$/,
  /\.d\.ts$/,
];

/** Max files and size limits */
export const MAX_FILES = 200;
export const MAX_FILE_SIZE = 500 * 1024; // 500 KB

export interface RepoMeta {
  defaultBranch: string;
  stars: number;
  language: string | null;
  description: string | null;
  private: boolean;
}

export class GitHubApiError extends Error {
  constructor(
    message: string,
    public statusCode?: number,
    public rateLimited = false
  ) {
    super(message);
    this.name = "GitHubApiError";
  }
}

async function apiFetch<T>(path: string): Promise<T> {
  const url = `${GITHUB_API}${path}`;
  const res = await fetch(url, {
    headers: {
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "talons-auditor/1.0",
    },
    // Next.js: don't cache API calls during scan
    cache: "no-store",
  });

  if (res.status === 403 || res.status === 429) {
    const remaining = res.headers.get("x-ratelimit-remaining");
    if (remaining === "0") {
      const reset = res.headers.get("x-ratelimit-reset");
      const resetDate = reset
        ? new Date(parseInt(reset, 10) * 1000).toLocaleTimeString()
        : "soon";
      throw new GitHubApiError(
        `GitHub API rate limit exceeded. Resets at ${resetDate}. Try again later or use a smaller repository.`,
        res.status,
        true
      );
    }
    throw new GitHubApiError(
      `GitHub API returned ${res.status}. You may be rate limited.`,
      res.status,
      true
    );
  }

  if (res.status === 404) {
    throw new GitHubApiError(
      "Repository not found. Make sure the URL is correct and the repository is public.",
      404
    );
  }

  if (!res.ok) {
    throw new GitHubApiError(
      `GitHub API error: ${res.status} ${res.statusText}`,
      res.status
    );
  }

  return res.json() as Promise<T>;
}

/** Fetch basic repository metadata */
export async function fetchRepoMeta(
  owner: string,
  repo: string
): Promise<RepoMeta> {
  const data = await apiFetch<{
    default_branch: string;
    stargazers_count: number;
    language: string | null;
    description: string | null;
    private: boolean;
  }>(`/repos/${owner}/${repo}`);

  return {
    defaultBranch: data.default_branch,
    stars: data.stargazers_count,
    language: data.language,
    description: data.description,
    private: data.private,
  };
}

/** Fetch the recursive file tree for the given branch */
export async function fetchRepoTree(
  owner: string,
  repo: string,
  branch: string
): Promise<GitHubTree> {
  return apiFetch<GitHubTree>(
    `/repos/${owner}/${repo}/git/trees/${branch}?recursive=1`
  );
}

/** Decode base64-encoded GitHub file content safely */
function decodeBase64Content(encoded: string): string {
  try {
    // GitHub wraps lines at 60 chars with \n
    const cleaned = encoded.replace(/\n/g, "");
    return atob(cleaned);
  } catch {
    return "";
  }
}

/** Fetch a single file's text content */
export async function fetchFileContent(
  owner: string,
  repo: string,
  filePath: string
): Promise<{ content: string; size: number } | null> {
  try {
    const data = await apiFetch<GitHubFileContent>(
      `/repos/${owner}/${repo}/contents/${encodeURIComponent(filePath)}`
    );
    if (data.encoding !== "base64") return null;
    if (data.size > MAX_FILE_SIZE) return null;
    const content = decodeBase64Content(data.content);
    return { content, size: data.size };
  } catch (err) {
    if (err instanceof GitHubApiError && err.rateLimited) throw err;
    return null;
  }
}

/** Decide if a file path should be scanned */
export function shouldScanFile(filePath: string): boolean {
  const parts = filePath.split("/");

  // Skip if any segment is in SKIP_DIRS
  for (const part of parts.slice(0, -1)) {
    if (SKIP_DIRS.has(part)) return false;
  }

  const filename = parts[parts.length - 1];

  // Skip known patterns
  for (const pattern of SKIP_FILE_PATTERNS) {
    if (pattern.test(filename)) return false;
  }

  // Check extension
  const dotIdx = filename.lastIndexOf(".");
  if (dotIdx === -1) {
    // Allow extensionless files that look like dotfiles (.env, .htaccess)
    return filename.startsWith(".");
  }
  const ext = filename.slice(dotIdx);
  return SUPPORTED_EXTENSIONS.has(ext);
}

/** Filter and prioritise a file tree for scanning */
export function filterFilesForScan(
  tree: GitHubTree
): { files: GitHubTreeItem[]; isPartial: boolean } {
  const blobs = tree.tree.filter(
    (item) => item.type === "blob" && shouldScanFile(item.path)
  );

  // Prioritise config/secret-likely files first
  const priority = [
    ".env", ".env.local", ".env.production",
    "package.json", "next.config", "vercel.json",
    "netlify.toml", "nginx.conf", ".htaccess",
    "docker-compose", "Dockerfile",
  ];

  const sorted = [...blobs].sort((a, b) => {
    const aScore = priority.findIndex((p) => a.path.includes(p));
    const bScore = priority.findIndex((p) => b.path.includes(p));
    const as = aScore === -1 ? 999 : aScore;
    const bs = bScore === -1 ? 999 : bScore;
    return as - bs;
  });

  const isPartial = sorted.length > MAX_FILES || tree.truncated;
  return {
    files: sorted.slice(0, MAX_FILES),
    isPartial,
  };
}


