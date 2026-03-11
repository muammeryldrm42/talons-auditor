# 🦅 Talons Auditor

**Zero-config heuristic security scanner for public GitHub repositories.**

[![MIT License](https://img.shields.io/badge/license-MIT-purple.svg)](LICENSE)
[![Next.js](https://img.shields.io/badge/Next.js-14-black.svg)](https://nextjs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue.svg)](https://typescriptlang.org)
[![Deploy on Vercel](https://img.shields.io/badge/Deploy-Vercel-black.svg)](https://vercel.com)

> ⚠️ Lightweight heuristic auditor — not a full enterprise SAST platform. May produce false positives and false negatives. Always review findings manually.

---

## ✨ Features

- **🔑 Hardcoded Secrets** — AWS keys, Stripe, GitHub tokens, PEM certs, OpenAI keys, JWT secrets, database URLs, passwords, .env leaks, Firebase service accounts
- **⚡ Dangerous Code Patterns** — `eval()`, `new Function()`, `dangerouslySetInnerHTML`, raw `innerHTML`, `exec`/`execSync`, weak crypto, disabled TLS
- **💉 Injection Risks** — SQL string concatenation, template literal SQL, command injection vectors
- **🔐 Auth & Config Risks** — Hardcoded admin credentials, debug flags, CORS wildcards, weak JWT, insecure cookies
- **⚙️ Framework Config** — Next.js, Vercel, Netlify config — checks for visible CSP / HSTS / X-Frame-Options setup
- **📦 Dependency Heuristics** — Deprecated/old-major npm packages (heuristic only, no CVE fabrication)
- **📊 Trust Score** — Transparent 0–100 score with weighted severity deductions
- **🔗 Share Results** — X / Farcaster share text generators
- **💎 Mint Certificate** — Placeholder for future Base integration

## 🚀 Deploy

### Vercel (Instant)

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https://github.com/yourusername/talons-auditor)

No environment variables required. Just click and deploy.

### Local Development

```bash
git clone https://github.com/yourusername/talons-auditor
cd talons-auditor
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

### Build

```bash
npm run build
npm start
```

## 🏗 Architecture

```
/app
  page.tsx          — Main application page & scan orchestration
  layout.tsx        — Root layout with metadata
  globals.css       — Global styles, fonts, effects

/components
  RepoInput.tsx     — URL input with validation & example repos
  Terminal.tsx      — Animated terminal scan progress panel
  ScoreCard.tsx     — Trust score ring + severity summary
  FindingCard.tsx   — Expandable finding with snippet & recommendation
  SharePanel.tsx    — X / Farcaster share + mint placeholder

/lib
  types.ts          — TypeScript types for all data structures
  github.ts         — GitHub REST API client & file filtering
  scanner.ts        — Security rules engine & score calculation
  utils.ts          — URL parsing, formatting, share text helpers
```

## 🔒 Security Rules

| Category | Count |
|---|---|
| Hardcoded Secrets | 15+ patterns |
| Dangerous Code | 8+ patterns |
| Injection Risks | 3 patterns |
| Auth / Config | 5 patterns |
| Framework Config | 4 checks |
| Dependency Heuristics | 3+ checks |

## 📋 Limitations

- Scans up to **200 files** per repository
- Skips files > **500 KB**
- Unauthenticated GitHub API: **60 requests/hour**
- **Text-only** — no code execution, no `npm audit`, no CVE database
- May miss obfuscated or dynamically constructed secrets
- May produce false positives on commented-out or example code

## 🤝 Contributing

PRs welcome! To add a new detection rule, add an entry to the `RULES` array in `/lib/scanner.ts` following the `ScanRule` interface.

## 📄 License

MIT © 2024 Talons Auditor contributors
