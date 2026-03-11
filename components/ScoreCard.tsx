"use client";
// /components/ScoreCard.tsx

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { Shield, ShieldAlert, ShieldCheck, ShieldX, Star, GitBranch, Code2 } from "lucide-react";
import type { ScanResult, FindingSummary } from "@/lib/types";
import { scoreColor, summariseFindings, severityTextClass } from "@/lib/utils";

interface ScoreCardProps {
  result: ScanResult;
}

const CIRCUMFERENCE = 2 * Math.PI * 45; // r=45

function ScoreRing({ score }: { score: number }) {
  const [animated, setAnimated] = useState(false);
  const offset = CIRCUMFERENCE - (score / 100) * CIRCUMFERENCE;
  const color =
    score >= 80 ? "#10b981" : score >= 60 ? "#f59e0b" : score >= 35 ? "#f97316" : "#ff0033";

  useEffect(() => {
    const t = setTimeout(() => setAnimated(true), 100);
    return () => clearTimeout(t);
  }, []);

  return (
    <div className="relative w-32 h-32 flex-shrink-0">
      <svg className="w-full h-full -rotate-90" viewBox="0 0 100 100">
        <circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke="#1a1a1a"
          strokeWidth="6"
        />
        <motion.circle
          cx="50"
          cy="50"
          r="45"
          fill="none"
          stroke={color}
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={CIRCUMFERENCE}
          initial={{ strokeDashoffset: CIRCUMFERENCE }}
          animate={{ strokeDashoffset: animated ? offset : CIRCUMFERENCE }}
          transition={{ duration: 1.5, ease: "easeOut", delay: 0.2 }}
          style={{ filter: `drop-shadow(0 0 6px ${color}60)` }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <motion.span
          className={`font-display text-3xl font-bold leading-none ${scoreColor(score)}`}
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ delay: 0.4, type: "spring", bounce: 0.3 }}
        >
          {score}
        </motion.span>
        <span className="text-text-muted text-xs font-mono mt-0.5">/100</span>
      </div>
    </div>
  );
}

function ShieldIcon({ score }: { score: number }) {
  if (score >= 80) return <ShieldCheck size={20} className="text-success" />;
  if (score >= 60) return <Shield size={20} className="text-warning" />;
  if (score >= 35) return <ShieldAlert size={20} className="text-orange-400" />;
  return <ShieldX size={20} className="text-critical" />;
}

function SeverityPill({
  count,
  label,
  severity,
}: {
  count: number;
  label: string;
  severity: "critical" | "warning" | "info" | "best-practice";
}) {
  return (
    <div className="flex flex-col items-center gap-0.5">
      <span className={`font-display text-xl font-bold ${severityTextClass(severity)}`}>
        {count}
      </span>
      <span className="text-text-muted text-xs font-mono">{label}</span>
    </div>
  );
}

export default function ScoreCard({ result }: ScoreCardProps) {
  const summary = summariseFindings(result.findings);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5 }}
      className="w-full rounded-xl border border-border-bright bg-surface overflow-hidden"
    >
      {/* Header */}
      <div className="px-6 py-4 border-b border-border flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldIcon score={result.trustScore} />
          <div>
            <h2 className="text-text-primary font-sans font-semibold text-sm">
              {result.repoOwner}/{result.repoName}
            </h2>
            <p className="text-text-muted text-xs font-mono">
              Scanned {new Date(result.scannedAt).toLocaleString()}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3 text-xs text-text-muted">
          {result.stars !== undefined && (
            <span className="flex items-center gap-1">
              <Star size={11} />
              {result.stars.toLocaleString()}
            </span>
          )}
          {result.language && (
            <span className="flex items-center gap-1">
              <Code2 size={11} />
              {result.language}
            </span>
          )}
          <span className="flex items-center gap-1">
            <GitBranch size={11} />
            {result.defaultBranch}
          </span>
        </div>
      </div>

      {/* Score + summary */}
      <div className="px-6 py-5 flex flex-col sm:flex-row items-center sm:items-start gap-6">
        {/* Ring */}
        <div className="flex flex-col items-center gap-2">
          <ScoreRing score={result.trustScore} />
          <motion.span
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
            className={`font-display text-sm font-bold tracking-widest uppercase ${scoreColor(result.trustScore)}`}
          >
            {result.scoreLabel}
          </motion.span>
        </div>

        {/* Divider */}
        <div className="hidden sm:block w-px bg-border self-stretch" />

        {/* Stats */}
        <div className="flex-1 flex flex-col justify-between gap-4">
          {/* Severity summary */}
          <div className="grid grid-cols-4 gap-2 text-center">
            <SeverityPill
              count={summary.critical}
              label="Critical"
              severity="critical"
            />
            <SeverityPill
              count={summary.warning}
              label="Warning"
              severity="warning"
            />
            <SeverityPill
              count={summary.info}
              label="Info"
              severity="info"
            />
            <SeverityPill
              count={summary["best-practice"]}
              label="Best Prac."
              severity="best-practice"
            />
          </div>

          {/* Meta */}
          <div className="flex flex-wrap gap-4 text-xs font-mono text-text-secondary">
            <span>
              <span className="text-text-muted">files scanned </span>
              {result.filesScanned}
            </span>
            <span>
              <span className="text-text-muted">files skipped </span>
              {result.filesSkipped}
            </span>
            <span>
              <span className="text-text-muted">total findings </span>
              {result.findings.length}
            </span>
          </div>

          {/* Description if any */}
          {result.description && (
            <p className="text-text-secondary text-xs leading-relaxed line-clamp-2">
              {result.description}
            </p>
          )}
        </div>
      </div>

      {/* Warning banners */}
      {(result.isPartialScan || result.rateLimited) && (
        <div className="px-6 pb-4">
          {result.rateLimited && (
            <div className="flex items-start gap-2 text-xs text-warning bg-warning-dim border border-warning/30 rounded-lg px-4 py-3 mb-2">
              <span className="mt-0.5">⚠</span>
              <p>
                <strong>GitHub API rate limit reached.</strong> This scan may be
                incomplete. Unauthenticated requests are limited to 60/hour.
                Wait a moment and try again, or try a smaller repository.
              </p>
            </div>
          )}
          {result.isPartialScan && (
            <div className="flex items-start gap-2 text-xs text-info bg-info-dim border border-info/30 rounded-lg px-4 py-3">
              <span className="mt-0.5">ℹ</span>
              <p>
                <strong>Partial scan.</strong> The repository has more than{" "}
                {200} scannable files or the tree was truncated. Results reflect
                only a subset of the codebase. Trust score is capped accordingly.
              </p>
            </div>
          )}
        </div>
      )}
    </motion.div>
  );
}
