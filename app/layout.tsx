// /app/layout.tsx

import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Talons Auditor — Security Scanner for Public GitHub Repos",
  description:
    "Zero-config heuristic security auditor for public GitHub repositories. Scan for hardcoded secrets, dangerous patterns, and configuration risks instantly.",
  keywords: ["security", "github", "audit", "scanner", "open source", "secrets", "SAST"],
  openGraph: {
    title: "Talons Auditor",
    description: "Heuristic security scanning for public GitHub repos.",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className="dark">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
      </head>
      <body className="noise-bg scanlines antialiased">
        <div className="relative z-10">
          {children}
        </div>
      </body>
    </html>
  );
}
