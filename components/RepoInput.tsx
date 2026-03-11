"use client";
// /components/RepoInput.tsx

import { useState, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Search, AlertCircle, ChevronRight } from "lucide-react";
import { parseGitHubUrl } from "@/lib/utils";

interface RepoInputProps {
  onScan: (owner: string, repo: string, branch?: string) => void;
  isScanning: boolean;
}

const EXAMPLE_REPOS = [
  "https://github.com/vercel/next.js",
  "https://github.com/facebook/react",
  "https://github.com/expressjs/express",
];

export default function RepoInput({ onScan, isScanning }: RepoInputProps) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input on mount
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const handleSubmit = () => {
    const trimmed = value.trim();
    if (!trimmed) {
      setError("Please enter a GitHub repository URL.");
      return;
    }
    const parsed = parseGitHubUrl(trimmed);
    if (!parsed) {
      setError(
        "Invalid GitHub URL. Use format: https://github.com/owner/repo"
      );
      return;
    }
    setError(null);
    onScan(parsed.owner, parsed.repo, parsed.branch);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter") handleSubmit();
  };

  const setExample = (url: string) => {
    setValue(url);
    setError(null);
    inputRef.current?.focus();
  };

  return (
    <div className="w-full max-w-2xl mx-auto">
      {/* Input group */}
      <div
        className={`relative flex items-center rounded-lg border transition-all duration-200 ${
          focused
            ? "border-purple shadow-[0_0_0_3px_rgba(168,85,247,0.15)]"
            : error
            ? "border-critical shadow-[0_0_0_3px_rgba(255,0,51,0.1)]"
            : "border-border-bright"
        } bg-surface`}
      >
        <div className="pl-4 text-text-muted flex-shrink-0">
          <Search size={18} />
        </div>

        <input
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          onKeyDown={handleKeyDown}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="https://github.com/owner/repository"
          className="flex-1 bg-transparent text-text-primary placeholder:text-text-muted px-3 py-4 font-mono text-sm outline-none"
          disabled={isScanning}
          aria-label="GitHub repository URL"
          aria-describedby={error ? "input-error" : undefined}
          spellCheck={false}
          autoComplete="off"
        />

        <div className="pr-2">
          <motion.button
            onClick={handleSubmit}
            disabled={isScanning || !value.trim()}
            className={`flex items-center gap-2 px-4 py-2.5 rounded-md font-sans font-medium text-sm transition-all duration-200 ${
              isScanning || !value.trim()
                ? "bg-border text-text-muted cursor-not-allowed"
                : "bg-purple hover:bg-purple/90 text-white cursor-pointer"
            }`}
            whileHover={!isScanning && value.trim() ? { scale: 1.02 } : {}}
            whileTap={!isScanning && value.trim() ? { scale: 0.98 } : {}}
            aria-label="Start security scan"
          >
            {isScanning ? (
              <>
                <motion.span
                  className="inline-block w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full"
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 0.8, ease: "linear" }}
                />
                <span>Scanning</span>
              </>
            ) : (
              <>
                <span>Audit</span>
                <ChevronRight size={14} />
              </>
            )}
          </motion.button>
        </div>
      </div>

      {/* Error */}
      <AnimatePresence>
        {error && (
          <motion.div
            id="input-error"
            role="alert"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="flex items-center gap-2 mt-2 text-critical text-sm"
          >
            <AlertCircle size={14} />
            <span>{error}</span>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Example repos */}
      {!isScanning && (
        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-text-muted">
          <span className="font-mono">try:</span>
          {EXAMPLE_REPOS.map((url) => {
            const parts = url.replace("https://github.com/", "").split("/");
            return (
              <button
                key={url}
                onClick={() => setExample(url)}
                className="font-mono text-text-secondary hover:text-purple transition-colors underline underline-offset-2 cursor-pointer"
              >
                {parts[0]}/{parts[1]}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
