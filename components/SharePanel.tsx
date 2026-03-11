"use client";
// /components/SharePanel.tsx

import { useState } from "react";
import { motion } from "framer-motion";
import { Copy, Check, Twitter, MessageSquare, Gem } from "lucide-react";
import type { ScanResult } from "@/lib/types";
import {
  buildXShareText,
  buildFarcasterShareText,
  summariseFindings,
} from "@/lib/utils";

interface SharePanelProps {
  result: ScanResult;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // fallback
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <button
      onClick={handleCopy}
      className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md border border-border-bright bg-surface hover:border-purple/50 hover:text-purple transition-colors cursor-pointer"
      aria-label={`Copy ${label}`}
    >
      {copied ? (
        <>
          <Check size={12} className="text-success" />
          <span className="text-success">Copied!</span>
        </>
      ) : (
        <>
          <Copy size={12} />
          <span>Copy</span>
        </>
      )}
    </button>
  );
}

export default function SharePanel({ result }: SharePanelProps) {
  const summary = summariseFindings(result.findings);
  const xText = buildXShareText(
    result.repoOwner,
    result.repoName,
    result.trustScore,
    result.scoreLabel,
    summary
  );
  const farcasterText = buildFarcasterShareText(
    result.repoOwner,
    result.repoName,
    result.trustScore,
    result.scoreLabel,
    summary
  );

  const xUrl = `https://twitter.com/intent/tweet?text=${encodeURIComponent(xText)}`;
  const warpcastUrl = `https://warpcast.com/~/compose?text=${encodeURIComponent(farcasterText)}`;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.3 }}
      className="w-full rounded-xl border border-border-bright bg-surface overflow-hidden"
    >
      <div className="px-5 py-4 border-b border-border">
        <h3 className="text-text-primary font-sans font-semibold text-sm">
          Share Results
        </h3>
        <p className="text-text-muted text-xs mt-0.5">
          Spread awareness about open-source security
        </p>
      </div>

      <div className="p-5 space-y-4">
        {/* X / Twitter */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs text-text-secondary">
              <Twitter size={13} />
              <span className="font-mono">X / Twitter</span>
            </div>
            <div className="flex gap-2">
              <CopyButton text={xText} label="X post text" />
              <a
                href={xUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-[#1d9bf0] hover:bg-[#1a8cd8] text-white transition-colors"
              >
                <Twitter size={12} />
                Post
              </a>
            </div>
          </div>
          <div className="code-block text-text-secondary whitespace-pre-wrap">
            {xText}
          </div>
        </div>

        {/* Farcaster */}
        <div>
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2 text-xs text-text-secondary">
              <MessageSquare size={13} />
              <span className="font-mono">Farcaster</span>
            </div>
            <div className="flex gap-2">
              <CopyButton text={farcasterText} label="Farcaster cast text" />
              <a
                href={warpcastUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-md bg-purple hover:bg-purple/90 text-white transition-colors"
              >
                <MessageSquare size={12} />
                Cast
              </a>
            </div>
          </div>
          <div className="code-block text-text-secondary whitespace-pre-wrap">
            {farcasterText}
          </div>
        </div>

        {/* Mint Certificate – coming soon */}
        <div className="mt-2 rounded-lg border border-dashed border-border-bright p-4 flex items-center justify-between">
          <div>
            <p className="text-text-secondary text-sm font-medium flex items-center gap-2">
              <Gem size={15} className="text-purple" />
              Mint Security Certificate
            </p>
            <p className="text-text-muted text-xs mt-0.5 font-mono">
              Coming Soon on Base
            </p>
          </div>
          <button
            disabled
            className="px-4 py-2 text-xs font-medium rounded-lg bg-border text-text-muted cursor-not-allowed border border-border-bright"
            aria-label="Mint security certificate – coming soon"
          >
            Coming Soon
          </button>
        </div>
      </div>
    </motion.div>
  );
}
