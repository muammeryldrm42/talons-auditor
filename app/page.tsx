"use client";
// /app/page.tsx

import { useState, useCallback, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Shield,
  Zap,
  Lock,
  Eye,
  RotateCcw,
  AlertCircle,
  ChevronDown,
} from "lucide-react";
import RepoInput from "@/components/RepoInput";
import Terminal from "@/components/Terminal";
import ScoreCard from "@/components/ScoreCard";
import FindingCard from "@/components/FindingCard";
import SharePanel from "@/components/SharePanel";
import type { ScanResult, ScanStatus, Finding, Category } from "@/lib/types";
import { sortFindings } from "@/lib/utils";
import { CATEGORY_LABELS, SEVERITY_LABELS } from "@/lib/scanner";
import {
  fetchRepoMeta,
  fetchRepoTree,
  fetchFileContent,
  filterFilesForScan,
  GitHubApiError,
} from "@/lib/github";
import { scanFileContent, calculateTrustScore } from "@/lib/scanner";
import { scoreLabel, deduplicateFindings } from "@/lib/utils";

// ─────────────────────────────────────────────────────────────────────────────
// FEATURE BULLETS
// ─────────────────────────────────────────────────────────────────────────────

const FEATURES = [
  {
    icon: <Lock size={16} />,
    label: "Secrets Detection",
    desc: "AWS keys, tokens, passwords, PEM certs",
  },
  {
    icon: <Zap size={16} />,
    label: "Dangerous Patterns",
    desc: "eval, innerHTML, exec, command injection",
  },
  {
    icon: <Shield size={16} />,
    label: "Config Risks",
    desc: "CORS, CSP, HSTS, debug flags, JWT",
  },
  {
    icon: <Eye size={16} />,
    label: "Dep Heuristics",
    desc: "Deprecated / old-major npm packages",
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// FINDINGS FILTER + GROUP
// ─────────────────────────────────────────────────────────────────────────────

type SeverityFilter = "all" | Finding["severity"];

function groupByCategory(findings: Finding[]): Map<Category, Finding[]> {
  const map = new Map<Category, Finding[]>();
  for (const f of findings) {
    const arr = map.get(f.category) ?? [];
    arr.push(f);
    map.set(f.category, arr);
  }
  return map;
}

// ─────────────────────────────────────────────────────────────────────────────
// MAIN PAGE
// ─────────────────────────────────────────────────────────────────────────────

export default function Page() {
  const [scanStatus, setScanStatus] = useState<ScanStatus>("idle");
  const [scanResult, setScanResult] = useState<ScanResult | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);
  const [filesScanned, setFilesScanned] = useState(0);
  const [currentFile, setCurrentFile] = useState<string | undefined>();
  const [severityFilter, setSeverityFilter] = useState<SeverityFilter>("all");
  const [expandedCategories, setExpandedCategories] = useState<Set<Category>>(
    new Set(["hardcoded-secrets", "dangerous-patterns", "injection-risks"])
  );

  const scanOwnerRef = useRef<string>("");
  const scanRepoRef = useRef<string>("");
  const abortRef = useRef(false);

  const resultsRef = useRef<HTMLDivElement>(null);

  const handleScan = useCallback(
    async (owner: string, repo: string, branch?: string) => {
      // Reset
      setScanStatus("resolving");
      setScanResult(null);
      setScanError(null);
      setFilesScanned(0);
      setCurrentFile(undefined);
      abortRef.current = false;
      scanOwnerRef.current = owner;
      scanRepoRef.current = repo;

      const allFindings: Finding[] = [];
      let filesScannedCount = 0;
      let filesSkippedCount = 0;
      let isPartialScan = false;
      let rateLimited = false;

      try {
        // 1. Resolve repo metadata
        setScanStatus("resolving");
        const meta = await fetchRepoMeta(owner, repo);

        if (meta.private) {
          setScanError(
            "This repository is private. Talons Auditor only scans public repositories."
          );
          setScanStatus("error");
          return;
        }

        const defaultBranch = branch ?? meta.defaultBranch;

        // 2. Fetch tree
        setScanStatus("fetching-tree");
        const tree = await fetchRepoTree(owner, repo, defaultBranch);

        // 3. Filter files
        setScanStatus("filtering");
        const { files, isPartial } = filterFilesForScan(tree);
        isPartialScan = isPartial;
        filesSkippedCount = tree.tree.filter((i) => i.type === "blob").length - files.length;

        // 4. Scan secrets
        setScanStatus("scanning-secrets");
        const secretFiles = files.filter((f) =>
          /\.env|\.json|\.ya?ml|\.toml|\.ini|\.conf/.test(f.path)
        );

        for (const file of secretFiles) {
          if (abortRef.current) break;
          setCurrentFile(file.path);
          try {
            const fetched = await fetchFileContent(owner, repo, file.path);
            if (fetched) {
              const found = scanFileContent(file.path, fetched.content);
              allFindings.push(...found);
              filesScannedCount++;
              setFilesScanned(filesScannedCount);
            } else {
              filesSkippedCount++;
            }
          } catch (e) {
            if (e instanceof GitHubApiError && e.rateLimited) {
              rateLimited = true;
              break;
            }
          }
        }

        // 5. Scan code patterns
        setScanStatus("scanning-patterns");
        const codeFiles = files.filter(
          (f) => !/\.env|\.json|\.ya?ml|\.toml|\.ini|\.conf/.test(f.path)
        );

        for (const file of codeFiles) {
          if (abortRef.current) break;
          if (rateLimited) break;
          setCurrentFile(file.path);
          try {
            const fetched = await fetchFileContent(owner, repo, file.path);
            if (fetched) {
              const found = scanFileContent(file.path, fetched.content);
              allFindings.push(...found);
              filesScannedCount++;
              setFilesScanned(filesScannedCount);
            } else {
              filesSkippedCount++;
            }
          } catch (e) {
            if (e instanceof GitHubApiError && e.rateLimited) {
              rateLimited = true;
              break;
            }
          }
        }

        // 6. Review configs (already done inline; update step label)
        setScanStatus("reviewing-configs");
        await new Promise((r) => setTimeout(r, 300));

        // 7. Calculate score
        setScanStatus("calculating-score");
        const deduped = deduplicateFindings(allFindings);
        const sorted = sortFindings(deduped);
        const score = calculateTrustScore(sorted, isPartialScan || rateLimited);
        const label = scoreLabel(score);

        await new Promise((r) => setTimeout(r, 200));

        // 8. Finalize
        setScanStatus("finalizing");
        await new Promise((r) => setTimeout(r, 300));

        const result: ScanResult = {
          repoOwner: owner,
          repoName: repo,
          repoUrl: `https://github.com/${owner}/${repo}`,
          defaultBranch,
          scannedAt: new Date().toISOString(),
          trustScore: score,
          scoreLabel: label,
          findings: sorted,
          filesScanned: filesScannedCount,
          filesSkipped: filesSkippedCount,
          isPartialScan: isPartialScan || rateLimited,
          rateLimited,
          stars: meta.stars,
          language: meta.language,
          description: meta.description,
        };

        setScanResult(result);
        setScanStatus("done");

        // Scroll to results
        setTimeout(() => {
          resultsRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
        }, 200);
      } catch (err) {
        abortRef.current = true;
        setScanStatus("error");
        if (err instanceof GitHubApiError) {
          setScanError(err.message);
        } else if (err instanceof Error) {
          setScanError(
            `Unexpected error: ${err.message}. Check the URL and try again.`
          );
        } else {
          setScanError("An unknown error occurred. Please try again.");
        }
      }
    },
    []
  );

  const handleReset = () => {
    abortRef.current = true;
    setScanStatus("idle");
    setScanResult(null);
    setScanError(null);
    setFilesScanned(0);
    setCurrentFile(undefined);
    setSeverityFilter("all");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const isScanning =
    scanStatus !== "idle" && scanStatus !== "done" && scanStatus !== "error";

  // Filtered + grouped findings
  const filteredFindings =
    scanResult?.findings.filter(
      (f) => severityFilter === "all" || f.severity === severityFilter
    ) ?? [];

  const groupedFindings = groupByCategory(filteredFindings);

  const toggleCategory = (cat: Category) => {
    setExpandedCategories((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else next.add(cat);
      return next;
    });
  };

  // ─── RENDER ───────────────────────────────────────────────────────────────

  return (
    <main className="min-h-screen grid-bg">
      {/* Hero */}
      <section className="relative px-4 pt-20 pb-16 text-center overflow-hidden">
        {/* Background glow */}
        <div
          className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[300px] rounded-full blur-[120px] pointer-events-none opacity-20"
          style={{
            background: "radial-gradient(ellipse, #a855f7 0%, #ff0033 50%, transparent 80%)",
          }}
        />

        <motion.div
          initial={{ opacity: 0, y: -12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="relative z-10"
        >
          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full border border-purple/30 bg-purple/10 text-purple text-xs font-mono mb-6">
            <span className="w-1.5 h-1.5 rounded-full bg-purple animate-pulse-slow" />
            Heuristic Scan · No Code Execution · Public Repos Only
          </div>

          {/* Title */}
          <h1 className="font-display text-5xl sm:text-6xl font-bold tracking-wider mb-3">
            <span className="text-text-primary">TALONS</span>
            <span className="glow-critical text-critical"> AUDITOR</span>
          </h1>
          <p className="text-text-secondary text-base sm:text-lg max-w-lg mx-auto leading-relaxed mb-8">
            Zero-config security scanning for public GitHub repositories.
            Detects hardcoded secrets, dangerous patterns, and config risks in seconds.
          </p>

          {/* Input */}
          <RepoInput onScan={handleScan} isScanning={isScanning} />

          {/* Features */}
          <div className="mt-10 grid grid-cols-2 sm:grid-cols-4 gap-3 max-w-2xl mx-auto">
            {FEATURES.map((f) => (
              <div
                key={f.label}
                className="flex flex-col items-center gap-1.5 p-3 rounded-lg border border-border bg-surface/50 text-center"
              >
                <span className="text-purple">{f.icon}</span>
                <span className="text-text-secondary text-xs font-medium">
                  {f.label}
                </span>
                <span className="text-text-muted text-[10px] leading-tight">
                  {f.desc}
                </span>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Terminal */}
      <AnimatePresence>
        {isScanning && (
          <motion.section
            key="terminal"
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -20 }}
            className="px-4 pb-12 flex justify-center"
          >
            <Terminal
              status={scanStatus}
              owner={scanOwnerRef.current}
              repo={scanRepoRef.current}
              filesScanned={filesScanned}
              currentFile={currentFile}
            />
          </motion.section>
        )}
      </AnimatePresence>

      {/* Error state */}
      <AnimatePresence>
        {scanStatus === "error" && scanError && (
          <motion.section
            key="error"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="px-4 pb-12 flex justify-center"
          >
            <div className="w-full max-w-2xl rounded-xl border border-critical/40 bg-critical-dim p-5 flex items-start gap-3">
              <AlertCircle size={18} className="text-critical flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="text-critical font-medium text-sm mb-1">Scan Failed</p>
                <p className="text-text-secondary text-xs leading-relaxed">{scanError}</p>
              </div>
              <button
                onClick={handleReset}
                className="text-xs text-text-muted hover:text-text-primary flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw size={13} />
                Reset
              </button>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Results */}
      <AnimatePresence>
        {scanResult && scanStatus === "done" && (
          <motion.section
            key="results"
            ref={resultsRef}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="px-4 pb-20 max-w-3xl mx-auto space-y-6"
          >
            {/* Reset button */}
            <div className="flex justify-end">
              <button
                onClick={handleReset}
                className="flex items-center gap-2 text-xs text-text-muted hover:text-text-primary transition-colors cursor-pointer"
              >
                <RotateCcw size={13} />
                Scan another repo
              </button>
            </div>

            {/* Score card */}
            <ScoreCard result={scanResult} />

            {/* Findings */}
            {scanResult.findings.length > 0 ? (
              <div>
                {/* Filter tabs */}
                <div className="flex flex-wrap items-center gap-2 mb-4">
                  {(
                    [
                      "all",
                      "critical",
                      "warning",
                      "info",
                      "best-practice",
                    ] as const
                  ).map((s) => {
                    const count =
                      s === "all"
                        ? scanResult.findings.length
                        : scanResult.findings.filter((f) => f.severity === s)
                            .length;
                    if (s !== "all" && count === 0) return null;
                    return (
                      <button
                        key={s}
                        onClick={() => setSeverityFilter(s)}
                        className={`text-xs px-3 py-1.5 rounded-md font-mono border transition-colors cursor-pointer ${
                          severityFilter === s
                            ? "border-purple bg-purple/20 text-purple"
                            : "border-border text-text-muted hover:border-border-bright"
                        }`}
                      >
                        {s === "all" ? "All" : SEVERITY_LABELS[s]} ({count})
                      </button>
                    );
                  })}
                </div>

                {/* Grouped by category */}
                <div className="space-y-4">
                  {(Array.from(groupedFindings.entries()) as [Category, Finding[]][]).map(
                    ([cat, catFindings]) => {
                      const isOpen = expandedCategories.has(cat);
                      return (
                        <div
                          key={cat}
                          className="rounded-xl border border-border overflow-hidden"
                        >
                          {/* Category header */}
                          <button
                            className="w-full flex items-center justify-between px-4 py-3 bg-surface hover:bg-[#111] transition-colors cursor-pointer"
                            onClick={() => toggleCategory(cat)}
                            aria-expanded={isOpen}
                          >
                            <div className="flex items-center gap-2">
                              <span className="text-text-primary text-sm font-medium">
                                {CATEGORY_LABELS[cat]}
                              </span>
                              <span className="text-xs font-mono text-text-muted">
                                {catFindings.length} finding
                                {catFindings.length !== 1 ? "s" : ""}
                              </span>
                            </div>
                            <motion.div
                              animate={{ rotate: isOpen ? 180 : 0 }}
                              transition={{ duration: 0.2 }}
                            >
                              <ChevronDown size={15} className="text-text-muted" />
                            </motion.div>
                          </button>

                          {/* Findings list */}
                          <AnimatePresence initial={false}>
                            {isOpen && (
                              <motion.div
                                initial={{ height: 0 }}
                                animate={{ height: "auto" }}
                                exit={{ height: 0 }}
                                transition={{ duration: 0.2 }}
                                className="overflow-hidden"
                              >
                                <div className="divide-y divide-border">
                                  {catFindings.map((finding, idx) => (
                                    <FindingCard
                                      key={finding.id}
                                      finding={finding}
                                      index={idx}
                                    />
                                  ))}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    }
                  )}

                  {filteredFindings.length === 0 && (
                    <div className="text-center text-text-muted text-sm py-8 border border-border rounded-xl">
                      No findings match the selected filter.
                    </div>
                  )}
                </div>
              </div>
            ) : (
              /* Empty state */
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="text-center py-12 rounded-xl border border-border bg-surface"
              >
                <div className="text-success text-4xl mb-3">✓</div>
                <p className="text-text-primary font-medium text-sm mb-1">
                  No issues found
                </p>
                <p className="text-text-muted text-xs max-w-sm mx-auto">
                  No heuristic findings were detected in the scanned files.
                  This does not guarantee the absence of security issues — review
                  your code manually and run additional tooling.
                </p>
              </motion.div>
            )}

            {/* Share panel */}
            <SharePanel result={scanResult} />

            {/* Disclaimer */}
            <p className="text-center text-text-muted text-xs leading-relaxed max-w-xl mx-auto">
              ⚠ Talons Auditor performs lightweight heuristic analysis only.
              Results may contain false positives and false negatives.
              Do not use as a sole security measure. Always review findings manually
              and run dedicated SAST / DAST tools for production systems.
            </p>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Footer */}
      <footer className="border-t border-border px-4 py-6 text-center text-text-muted text-xs font-mono">
        <p>
          Talons Auditor · MIT License · Uses{" "}
          <a
            href="https://docs.github.com/en/rest"
            target="_blank"
            rel="noopener noreferrer"
            className="text-purple hover:underline"
          >
            GitHub REST API
          </a>{" "}
          (unauthenticated) · Public repos only · Heuristic scan
        </p>
      </footer>
    </main>
  );
}
