"use client";
// /components/FindingCard.tsx

import { useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Hash,
  Lightbulb,
  AlertTriangle,
  Info,
  XCircle,
  CheckSquare,
} from "lucide-react";
import type { Finding } from "@/lib/types";
import { CATEGORY_LABELS } from "@/lib/scanner";
import { severityBadgeClass, severityTextClass } from "@/lib/utils";

interface FindingCardProps {
  finding: Finding;
  index: number;
}

function SeverityIcon({ severity }: { severity: Finding["severity"] }) {
  switch (severity) {
    case "critical":
      return <XCircle size={14} className="text-critical flex-shrink-0" />;
    case "warning":
      return <AlertTriangle size={14} className="text-warning flex-shrink-0" />;
    case "info":
      return <Info size={14} className="text-info flex-shrink-0" />;
    case "best-practice":
      return <CheckSquare size={14} className="text-purple flex-shrink-0" />;
  }
}

function ConfidenceDot({ confidence }: { confidence: Finding["confidence"] }) {
  const classes =
    confidence === "high"
      ? "bg-success"
      : confidence === "medium"
      ? "bg-warning"
      : "bg-text-muted";
  return (
    <span className="flex items-center gap-1.5 text-xs text-text-muted">
      <span className={`inline-block w-1.5 h-1.5 rounded-full ${classes}`} />
      {confidence} confidence
    </span>
  );
}

export default function FindingCard({ finding, index }: FindingCardProps) {
  const [expanded, setExpanded] = useState(false);

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, delay: index * 0.04 }}
      className={`rounded-lg border transition-colors duration-150 overflow-hidden ${
        expanded ? "border-border-bright" : "border-border hover:border-border-bright"
      } bg-surface`}
    >
      {/* Header (always visible) */}
      <button
        className="w-full flex items-start gap-3 px-4 py-3 text-left cursor-pointer"
        onClick={() => setExpanded((v) => !v)}
        aria-expanded={expanded}
        aria-label={`${finding.severity}: ${finding.title}`}
      >
        <SeverityIcon severity={finding.severity} />

        <div className="flex-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-0.5">
            <span
              className={`font-sans font-medium text-sm ${severityTextClass(finding.severity)}`}
            >
              {finding.title}
            </span>
            <span
              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-mono border ${severityBadgeClass(
                finding.severity
              )}`}
            >
              {finding.severity.toUpperCase()}
            </span>
          </div>

          {/* File + line */}
          <div className="flex flex-wrap items-center gap-3 text-xs text-text-muted font-mono">
            {finding.file && (
              <span className="flex items-center gap-1.5">
                <FileCode2 size={11} />
                <span className="truncate max-w-[280px]">{finding.file}</span>
              </span>
            )}
            {finding.line !== null && (
              <span className="flex items-center gap-1">
                <Hash size={10} />
                <span>line {finding.line}</span>
              </span>
            )}
            <span className="text-text-muted text-[10px]">
              {CATEGORY_LABELS[finding.category]}
            </span>
          </div>
        </div>

        <div className="flex-shrink-0 text-text-muted mt-0.5">
          {expanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
        </div>
      </button>

      {/* Expanded body */}
      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-3 border-t border-border pt-3">
              {/* Description */}
              <p className="text-text-secondary text-xs leading-relaxed">
                {finding.description}
              </p>

              {/* Snippet */}
              {finding.snippet && (
                <div>
                  <p className="text-text-muted text-xs font-mono mb-1">
                    Evidence snippet:
                  </p>
                  <div className="code-block text-text-secondary">
                    {finding.line && (
                      <span className="text-text-muted select-none mr-3">
                        {String(finding.line).padStart(4, " ")}
                      </span>
                    )}
                    {finding.snippet}
                  </div>
                </div>
              )}

              {/* Recommendation */}
              <div className="flex items-start gap-2 bg-[#0d1108] border border-success/20 rounded-lg px-3 py-2.5">
                <Lightbulb
                  size={13}
                  className="text-success flex-shrink-0 mt-0.5"
                />
                <p className="text-xs text-text-secondary leading-relaxed">
                  <span className="text-success font-medium">Fix: </span>
                  {finding.recommendation}
                </p>
              </div>

              {/* Confidence */}
              <ConfidenceDot confidence={finding.confidence} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
