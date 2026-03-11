"use client";
// /components/Terminal.tsx

import { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Terminal as TerminalIcon, CheckCircle2, Loader2, Clock } from "lucide-react";
import type { ScanStatus, ScanStep } from "@/lib/types";

export const SCAN_STEPS: ScanStep[] = [
  { id: "resolving", label: "Resolving repository metadata" },
  { id: "fetching-tree", label: "Fetching file tree" },
  { id: "filtering", label: "Filtering scannable files" },
  { id: "scanning-secrets", label: "Scanning for hardcoded secrets" },
  { id: "scanning-patterns", label: "Scanning dangerous code patterns" },
  { id: "reviewing-configs", label: "Reviewing config & dependency risks" },
  { id: "calculating-score", label: "Calculating trust score" },
  { id: "finalizing", label: "Finalizing report" },
];

const STATUS_ORDER: ScanStatus[] = SCAN_STEPS.map((s) => s.id);

interface TerminalProps {
  status: ScanStatus;
  owner: string;
  repo: string;
  filesScanned?: number;
  currentFile?: string;
}

interface LogLine {
  id: number;
  text: string;
  type: "cmd" | "info" | "success" | "warn" | "dim";
}

let logLineId = 0;

export default function Terminal({
  status,
  owner,
  repo,
  filesScanned = 0,
  currentFile,
}: TerminalProps) {
  const [logs, setLogs] = useState<LogLine[]>([]);
  const [completedSteps, setCompletedSteps] = useState<Set<ScanStatus>>(new Set());
  const scrollRef = useRef<HTMLDivElement>(null);

  const addLog = (text: string, type: LogLine["type"] = "info") => {
    setLogs((prev) => [...prev.slice(-60), { id: ++logLineId, text, type }]);
  };

  // Seed initial log
  useEffect(() => {
    setLogs([
      { id: ++logLineId, text: `$ talons-audit ${owner}/${repo}`, type: "cmd" },
      { id: ++logLineId, text: `Talons Auditor v1.0.0 — heuristic scan`, type: "dim" },
      { id: ++logLineId, text: `Target: https://github.com/${owner}/${repo}`, type: "dim" },
    ]);
  }, [owner, repo]);

  // React to status changes
  useEffect(() => {
    if (status === "idle" || status === "done" || status === "error") return;

    const currentIdx = STATUS_ORDER.indexOf(status);

    // Mark previous steps as completed
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      STATUS_ORDER.slice(0, currentIdx).forEach((s) => next.add(s));
      return next;
    });

    // Add log lines for this step
    switch (status) {
      case "resolving":
        addLog(`[→] Connecting to api.github.com …`, "info");
        addLog(`[→] Fetching repo metadata for ${owner}/${repo}`, "info");
        break;
      case "fetching-tree":
        addLog(`[→] Fetching recursive file tree …`, "info");
        break;
      case "filtering":
        addLog(`[→] Filtering files by extension & path …`, "info");
        addLog(`[→] Skipping binaries, lockfiles, minified assets …`, "dim");
        break;
      case "scanning-secrets":
        addLog(`[→] Running secret detection heuristics …`, "info");
        addLog(`    ↳ Checking for API keys, tokens, credentials …`, "dim");
        break;
      case "scanning-patterns":
        addLog(`[→] Scanning dangerous code patterns …`, "info");
        addLog(`    ↳ eval, new Function, innerHTML, exec …`, "dim");
        addLog(`    ↳ SQL injection vectors …`, "dim");
        break;
      case "reviewing-configs":
        addLog(`[→] Reviewing framework & deploy configs …`, "info");
        addLog(`    ↳ next.config, vercel.json, package.json …`, "dim");
        break;
      case "calculating-score":
        addLog(`[→] Aggregating ${filesScanned} scanned files …`, "info");
        addLog(`[→] Calculating weighted trust score …`, "info");
        break;
      case "finalizing":
        addLog(`[→] Normalizing and deduplicating findings …`, "info");
        addLog(`[→] Building report …`, "info");
        break;
    }
  }, [status, owner, repo, filesScanned]);

  // Current file log
  useEffect(() => {
    if (currentFile && (status === "scanning-secrets" || status === "scanning-patterns")) {
      addLog(`    ↳ ${currentFile}`, "dim");
    }
  }, [currentFile, status]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [logs]);

  const currentStepIdx = STATUS_ORDER.indexOf(status);

  return (
    <div className="w-full max-w-2xl mx-auto">
      <div className="rounded-lg border border-border-bright bg-surface overflow-hidden shadow-2xl">
        {/* Title bar */}
        <div className="flex items-center gap-2 px-4 py-2.5 bg-[#111] border-b border-border">
          <div className="flex gap-1.5">
            <div className="w-2.5 h-2.5 rounded-full bg-[#ff5f57]" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#febc2e]" />
            <div className="w-2.5 h-2.5 rounded-full bg-[#28c840]" />
          </div>
          <div className="flex items-center gap-2 ml-2 text-text-muted text-xs font-mono">
            <TerminalIcon size={12} />
            <span>talons-audit — {owner}/{repo}</span>
          </div>
        </div>

        {/* Step progress */}
        <div className="px-4 pt-3 pb-2 border-b border-border grid grid-cols-2 gap-1 sm:grid-cols-4">
          {SCAN_STEPS.map((step, idx) => {
            const isDone = completedSteps.has(step.id);
            const isCurrent = status === step.id;
            const isPending = !isDone && !isCurrent;
            return (
              <div
                key={step.id}
                className={`flex items-center gap-1.5 text-xs py-1 transition-all duration-300 ${
                  isDone
                    ? "text-success"
                    : isCurrent
                    ? "text-purple"
                    : "text-text-muted"
                }`}
              >
                {isDone ? (
                  <CheckCircle2 size={11} className="flex-shrink-0" />
                ) : isCurrent ? (
                  <motion.div
                    animate={{ rotate: 360 }}
                    transition={{ repeat: Infinity, duration: 1, ease: "linear" }}
                  >
                    <Loader2 size={11} className="flex-shrink-0" />
                  </motion.div>
                ) : (
                  <Clock size={11} className="flex-shrink-0 opacity-40" />
                )}
                <span className="truncate font-mono leading-tight">
                  {step.label.split(" ")[0]}
                </span>
              </div>
            );
          })}
        </div>

        {/* Log output */}
        <div
          ref={scrollRef}
          className="p-4 h-48 overflow-y-auto font-mono text-xs leading-relaxed space-y-0.5"
          aria-live="polite"
          aria-label="Scan progress log"
        >
          <AnimatePresence initial={false}>
            {logs.map((log) => (
              <motion.div
                key={log.id}
                initial={{ opacity: 0, x: -4 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ duration: 0.15 }}
                className={
                  log.type === "cmd"
                    ? "text-purple font-medium"
                    : log.type === "success"
                    ? "text-success"
                    : log.type === "warn"
                    ? "text-warning"
                    : log.type === "dim"
                    ? "text-text-muted"
                    : "text-text-secondary"
                }
              >
                {log.text}
              </motion.div>
            ))}
          </AnimatePresence>

          {/* Blinking cursor */}
          <div className="flex items-center gap-1 text-purple mt-1">
            <span>▊</span>
            <span className="cursor-blink">_</span>
          </div>
        </div>

        {/* Progress bar */}
        <div className="h-0.5 bg-border">
          <motion.div
            className="h-full bg-gradient-to-r from-purple to-critical"
            initial={{ width: "0%" }}
            animate={{
              width: `${
                status === "done"
                  ? 100
                  : ((currentStepIdx + 1) / STATUS_ORDER.length) * 95
              }%`,
            }}
            transition={{ duration: 0.4, ease: "easeOut" }}
          />
        </div>
      </div>
    </div>
  );
}
