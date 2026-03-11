import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        bg: "#050505",
        surface: "#0d0d0d",
        border: "#1a1a1a",
        "border-bright": "#2a2a2a",
        critical: "#ff0033",
        "critical-dim": "#4d000f",
        warning: "#f59e0b",
        "warning-dim": "#3d2600",
        info: "#3b82f6",
        "info-dim": "#0d1f3d",
        success: "#10b981",
        "success-dim": "#052e1c",
        purple: "#a855f7",
        "purple-dim": "#2d0f4d",
        "text-primary": "#f0f0f0",
        "text-secondary": "#888888",
        "text-muted": "#555555",
      },
      fontFamily: {
        mono: ["'JetBrains Mono'", "'Fira Code'", "monospace"],
        display: ["'Share Tech Mono'", "monospace"],
        sans: ["'DM Sans'", "sans-serif"],
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "scan-line": "scanLine 2s linear infinite",
        flicker: "flicker 8s linear infinite",
      },
      keyframes: {
        scanLine: {
          "0%": { transform: "translateY(-100%)" },
          "100%": { transform: "translateY(100vh)" },
        },
        flicker: {
          "0%, 98%, 100%": { opacity: "1" },
          "99%": { opacity: "0.8" },
        },
      },
    },
  },
  plugins: [],
};

export default config;
