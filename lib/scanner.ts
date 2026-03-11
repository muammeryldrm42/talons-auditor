// /lib/scanner.ts

import type {
  Finding,
  ScanRule,
  Severity,
  Category,
  Confidence,
  ScoreLabel,
  ScanResult,
} from "./types";
import { scoreLabel, deduplicateFindings, sortFindings } from "./utils";

// ─────────────────────────────────────────────────────────────────────────────
// RULE DEFINITIONS
// ─────────────────────────────────────────────────────────────────────────────

const RULES: ScanRule[] = [
  // ── A) HARDCODED SECRETS ────────────────────────────────────────────────────
  {
    id: "aws-access-key",
    title: "AWS Access Key Detected",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A string matching the AWS access key ID format (AKIA…) was found hardcoded in source. If genuine, this credential could grant unauthorized access to AWS resources.",
    recommendation:
      "Remove the key immediately, rotate it in the AWS console, and use environment variables or IAM roles instead.",
    confidence: "high",
    pattern: /AKIA[0-9A-Z]{16}/g,
  },
  {
    id: "aws-secret-key",
    title: "Potential AWS Secret Access Key",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A 40-character base64-like string near 'aws_secret' or 'secret_access_key' variable assignment was detected.",
    recommendation:
      "Remove and rotate any exposed AWS secrets. Use environment variables or AWS Secrets Manager.",
    confidence: "medium",
    pattern:
      /(?:aws_secret_access_key|AWS_SECRET_ACCESS_KEY)\s*[=:]\s*['"]([A-Za-z0-9/+]{40})['"]/gi,
  },
  {
    id: "stripe-secret-key",
    title: "Stripe Secret Key Detected",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A Stripe secret key (sk_live_… or sk_test_…) was found in source code. Live keys can be used to make real charges.",
    recommendation:
      "Revoke the key immediately in the Stripe dashboard and use environment variables.",
    confidence: "high",
    pattern: /sk_(?:live|test)_[0-9a-zA-Z]{24,}/g,
  },
  {
    id: "stripe-publishable-key",
    title: "Stripe Publishable Key in Source",
    severity: "info",
    category: "hardcoded-secrets",
    description:
      "A Stripe publishable key was hardcoded. While less sensitive than a secret key, it should ideally be managed via environment variables.",
    recommendation:
      "Move to environment variables even for publishable keys for consistent configuration management.",
    confidence: "high",
    pattern: /pk_(?:live|test)_[0-9a-zA-Z]{24,}/g,
  },
  {
    id: "github-token",
    title: "GitHub Personal Access Token Detected",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A GitHub personal access token (ghp_, gho_, ghs_, ghu_) was found hardcoded. This can be used to access private repositories and perform actions on behalf of the token owner.",
    recommendation:
      "Revoke the token immediately in GitHub Settings and use secrets management.",
    confidence: "high",
    pattern: /gh[opsu]_[0-9A-Za-z]{36,}/g,
  },
  {
    id: "pem-private-key",
    title: "PEM Private Key Block Found",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A PEM private key block (-----BEGIN … PRIVATE KEY-----) was detected. Committing private keys to source control is a critical security risk.",
    recommendation:
      "Immediately remove the key from source, rotate it, and ensure .gitignore covers key files.",
    confidence: "high",
    pattern: /-----BEGIN (?:RSA |EC |DSA |OPENSSH )?PRIVATE KEY-----/g,
  },
  {
    id: "openai-api-key",
    title: "OpenAI API Key Detected",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "An OpenAI API key (sk-…) was found hardcoded. This could lead to unauthorized usage and unexpected billing.",
    recommendation:
      "Revoke the key at platform.openai.com and use environment variables.",
    confidence: "high",
    pattern: /sk-[A-Za-z0-9]{32,}/g,
  },
  {
    id: "jwt-secret-hardcoded",
    title: "Hardcoded JWT Secret",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A JWT secret appears to be hardcoded in source code. A predictable or exposed JWT secret allows attackers to forge valid tokens.",
    recommendation:
      "Use a strong random secret managed via environment variables. Never hardcode JWT secrets.",
    confidence: "medium",
    pattern:
      /(?:jwt[_\s-]?secret|JWT[_\s-]?SECRET)\s*[=:]\s*['"]([^'"]{8,})['"]/gi,
  },
  {
    id: "generic-api-key",
    title: "Generic API Key Assignment",
    severity: "warning",
    category: "hardcoded-secrets",
    description:
      "A variable named api_key, apikey, or API_KEY is assigned a hardcoded string value. This may indicate a secret stored in source code.",
    recommendation:
      "Move API keys to environment variables. Use a secrets manager for production.",
    confidence: "medium",
    pattern:
      /(?:api[_\s-]?key|API[_\s-]?KEY|apiKey)\s*[=:]\s*['"]([^'"]{8,})['"]/gi,
  },
  {
    id: "hardcoded-password",
    title: "Hardcoded Password Assignment",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A variable named password, passwd, or pwd is assigned a non-empty string literal in source code.",
    recommendation:
      "Never hardcode passwords. Use environment variables and enforce rotation policies.",
    confidence: "medium",
    pattern:
      /(?:password|passwd|PASSWORD|PASSWD)\s*[=:]\s*['"]([^'"]{4,})['"]/gi,
  },
  {
    id: "database-url",
    title: "Hardcoded Database Connection String",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A database connection URI (postgresql://, mysql://, mongodb://, redis://) with embedded credentials was detected in source code.",
    recommendation:
      "Remove the connection string from source. Use environment variables and restrict database network access.",
    confidence: "high",
    pattern:
      /(?:postgresql|postgres|mysql|mongodb|redis|mssql):\/\/[^:\s'"]+:[^@\s'"]+@[^\s'"]+/gi,
  },
  {
    id: "env-file-in-repo",
    title: ".env File Committed to Repository",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A .env file has been committed to the repository. These files frequently contain secrets and credentials.",
    recommendation:
      "Add .env files to .gitignore immediately and rotate any exposed credentials. Use .env.example for templates.",
    confidence: "high",
    pattern: /^/g, // Triggered by file-path check, not content regex
    // actual check happens in file-path scanner
  },
  {
    id: "firebase-service-account",
    title: "Firebase / Service Account Credential Detected",
    severity: "critical",
    category: "hardcoded-secrets",
    description:
      "A JSON structure resembling a Firebase service account or GCP service account key was detected.",
    recommendation:
      "Remove service account files from source. Use environment variables or secret stores.",
    confidence: "medium",
    pattern:
      /"type"\s*:\s*"service_account"[\s\S]*?"private_key_id"\s*:/g,
  },
  {
    id: "slack-token",
    title: "Slack Token Detected",
    severity: "critical",
    category: "hardcoded-secrets",
    description: "A Slack API token was found hardcoded in source.",
    recommendation:
      "Revoke the token in Slack's API console and use environment variables.",
    confidence: "high",
    pattern: /xox[baprs]-[0-9A-Za-z\-]{10,}/g,
  },
  {
    id: "sendgrid-key",
    title: "SendGrid API Key Detected",
    severity: "critical",
    category: "hardcoded-secrets",
    description: "A SendGrid API key was found hardcoded.",
    recommendation: "Revoke and replace; use environment variables.",
    confidence: "high",
    pattern: /SG\.[A-Za-z0-9_-]{22,}\.[A-Za-z0-9_-]{43,}/g,
  },
  {
    id: "twilio-key",
    title: "Twilio API Key / Token Detected",
    severity: "critical",
    category: "hardcoded-secrets",
    description: "A Twilio account SID or auth token pattern was found.",
    recommendation: "Rotate credentials in the Twilio console and use environment variables.",
    confidence: "medium",
    pattern: /AC[a-f0-9]{32}/g,
  },

  // ── B) DANGEROUS CODE PATTERNS ──────────────────────────────────────────────
  {
    id: "eval-usage",
    title: "Dangerous eval() Usage",
    severity: "critical",
    category: "dangerous-patterns",
    description:
      "eval() executes arbitrary JavaScript from a string, opening the door to code injection attacks if any user-controlled data reaches it.",
    recommendation:
      "Eliminate eval(). Use safer alternatives like JSON.parse(), a template engine, or a sandboxed interpreter.",
    confidence: "high",
    pattern: /\beval\s*\(/g,
  },
  {
    id: "new-function",
    title: "new Function() Dynamic Code Execution",
    severity: "critical",
    category: "dangerous-patterns",
    description:
      "new Function(…) is functionally equivalent to eval() and should be avoided for the same reasons.",
    recommendation:
      "Refactor to avoid dynamic code construction. Consider a purpose-built expression parser if needed.",
    confidence: "high",
    pattern: /new\s+Function\s*\(/g,
  },
  {
    id: "dangerously-set-inner-html",
    title: "dangerouslySetInnerHTML Usage",
    severity: "warning",
    category: "dangerous-patterns",
    description:
      "dangerouslySetInnerHTML bypasses React's XSS protections. If the content includes any user-supplied data it can lead to cross-site scripting.",
    recommendation:
      "Sanitize content with DOMPurify or a similar library before passing to dangerouslySetInnerHTML, or restructure to avoid raw HTML injection.",
    confidence: "high",
    pattern: /dangerouslySetInnerHTML/g,
  },
  {
    id: "unsafe-inner-html",
    title: "Direct innerHTML Assignment",
    severity: "warning",
    category: "dangerous-patterns",
    description:
      "Setting innerHTML directly can introduce XSS vulnerabilities if content contains user-controlled data.",
    recommendation:
      "Sanitize content before assigning to innerHTML, or use textContent / DOM manipulation methods instead.",
    confidence: "medium",
    pattern: /\.innerHTML\s*=/g,
  },
  {
    id: "child-process-exec",
    title: "child_process exec / execSync Usage",
    severity: "warning",
    category: "dangerous-patterns",
    description:
      "exec() and execSync() spawn shell commands. If arguments are influenced by user input this is a command injection risk.",
    recommendation:
      "Use execFile() or spawn() with argument arrays instead of exec(). Validate and sanitize any external input before use.",
    confidence: "high",
    pattern: /\b(?:exec|execSync)\s*\(/g,
  },
  {
    id: "shell-user-input",
    title: "Shell Command Built With String Interpolation",
    severity: "critical",
    category: "dangerous-patterns",
    description:
      "A shell command string appears to be assembled using template literals or concatenation, which is a common command-injection vector.",
    recommendation:
      "Use parameterised command APIs (e.g. spawn with argument arrays). Never interpolate untrusted data into shell strings.",
    confidence: "medium",
    pattern:
      /(?:exec|execSync|spawn|spawnSync)\s*\(`[^`]*\$\{/g,
  },
  {
    id: "weak-crypto-md5-sha1",
    title: "Weak Cryptographic Hash (MD5 / SHA-1)",
    severity: "warning",
    category: "dangerous-patterns",
    description:
      "MD5 and SHA-1 are cryptographically broken and should not be used for security-sensitive operations such as password hashing or integrity verification.",
    recommendation:
      "Use SHA-256 or stronger for integrity checks. For password hashing, use bcrypt, Argon2, or scrypt.",
    confidence: "medium",
    pattern:
      /(?:createHash\(['"](?:md5|sha1)['"]\)|MD5\(|SHA1\(|hashlib\.md5|hashlib\.sha1)/gi,
  },
  {
    id: "disabled-tls-verify",
    title: "TLS Certificate Verification Disabled",
    severity: "critical",
    category: "dangerous-patterns",
    description:
      "SSL/TLS certificate verification appears to be disabled. This makes connections vulnerable to man-in-the-middle attacks.",
    recommendation:
      "Never disable TLS verification in production. Fix certificate issues rather than bypassing them.",
    confidence: "high",
    pattern:
      /(?:rejectUnauthorized\s*:\s*false|verify\s*=\s*False|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['"]?0['"]?|ssl_verify\s*=\s*false)/gi,
  },
  {
    id: "insecure-random",
    title: "Math.random() in Security Context",
    severity: "warning",
    category: "dangerous-patterns",
    description:
      "Math.random() is not cryptographically secure and should not be used to generate tokens, secrets, nonces, or IDs used in security contexts.",
    recommendation:
      "Use crypto.randomBytes() (Node.js) or the Web Crypto API's getRandomValues() for security-sensitive random values.",
    confidence: "low",
    pattern: /Math\.random\(\)/g,
  },

  // ── C) INJECTION RISKS ──────────────────────────────────────────────────────
  {
    id: "sql-string-concat",
    title: "SQL Query Built With String Concatenation",
    severity: "critical",
    category: "injection-risks",
    description:
      "A SQL query string appears to be assembled by concatenating variables. This is a classic SQL injection vulnerability if any concatenated value derives from user input.",
    recommendation:
      "Use parameterised queries or a query builder. Never concatenate user input directly into SQL strings.",
    confidence: "medium",
    pattern:
      /(?:SELECT|INSERT|UPDATE|DELETE|FROM|WHERE)\s[^;'"]{0,60}(?:\+\s*(?:req\.|request\.|params\.|query\.|body\.|input)|`[^`]*\$\{)/gi,
  },
  {
    id: "sql-template-literal",
    title: "SQL Query With Template Literal Interpolation",
    severity: "critical",
    category: "injection-risks",
    description:
      "A SQL-like query is constructed using a template literal with interpolated variables. If any interpolated value is user-controlled, this is a SQL injection risk.",
    recommendation:
      "Use parameterised queries (e.g. prepared statements, Prisma, Drizzle). Avoid dynamic SQL construction.",
    confidence: "medium",
    pattern:
      /`\s*(?:SELECT|INSERT|UPDATE|DELETE|FROM|WHERE)[^`]*\$\{[^}]+\}[^`]*`/gi,
  },
  {
    id: "command-injection-risk",
    title: "Possible Command Injection Assembling",
    severity: "critical",
    category: "injection-risks",
    description:
      "A shell command string appears to incorporate request/user input variables via template interpolation, indicating a potential command injection risk.",
    recommendation:
      "Use spawn/execFile with explicit argument arrays. Validate and escape all inputs.",
    confidence: "medium",
    pattern:
      /(?:exec|execSync|spawn|system|popen|subprocess\.run)\s*\([^)]*(?:req\.|request\.|params\.|query\.|body\.|input|argv|ARGV)/gi,
  },

  // ── D) AUTH / SESSION / CONFIG RISKS ────────────────────────────────────────
  {
    id: "hardcoded-admin-credentials",
    title: "Hardcoded Admin Credentials",
    severity: "critical",
    category: "auth-config",
    description:
      "Username/password pairs for admin or root accounts appear to be hardcoded in source code.",
    recommendation:
      "Remove hardcoded credentials. Use environment variables and a credential management solution.",
    confidence: "medium",
    pattern:
      /(?:admin|root|superuser)['":\s,{]{1,10}['"]?(?:password|passwd|pwd)['":\s,{]{1,10}['"][^'"]{4,}['"]/gi,
  },
  {
    id: "debug-mode-production",
    title: "Debug Mode Enabled in Config",
    severity: "warning",
    category: "auth-config",
    description:
      "DEBUG=true or similar debug flags found in what appears to be a production or general configuration file. Debug mode can expose stack traces, internals, and sensitive data.",
    recommendation:
      "Disable debug mode in production. Use environment-specific config files and guard debug output with environment checks.",
    confidence: "medium",
    pattern:
      /(?:DEBUG\s*[=:]\s*(?:true|1|yes|on)|debug\s*=\s*(?:true|1)|APP_DEBUG\s*=\s*true)/gi,
  },
  {
    id: "cors-wildcard",
    title: "Permissive CORS Wildcard Configuration",
    severity: "warning",
    category: "auth-config",
    description:
      "CORS is configured with a wildcard (*) origin. This allows any domain to make cross-origin requests to your API, which can be dangerous for authenticated endpoints.",
    recommendation:
      "Restrict CORS to known trusted origins. Avoid wildcard CORS on endpoints that handle authentication or sensitive data.",
    confidence: "medium",
    pattern:
      /(?:origin\s*:\s*['"]?\*['"]?|Access-Control-Allow-Origin['":\s]+\*)/gi,
  },
  {
    id: "weak-jwt-algorithm",
    title: "JWT Algorithm: none or HS256 in Obvious Context",
    severity: "warning",
    category: "auth-config",
    description:
      "JWT algorithm 'none' or a potentially weak configuration was detected. 'none' allows unsigned tokens; HS256 with a weak secret is also exploitable.",
    recommendation:
      "Use RS256 or ES256 for production JWTs. Never allow 'none' as an algorithm. Enforce algorithm explicitly.",
    confidence: "medium",
    pattern: /algorithm\s*:\s*['"]none['"]|alg\s*:\s*['"]none['"]/gi,
  },
  {
    id: "cookie-no-secure",
    title: "Cookie Configured Without Secure / httpOnly Flags",
    severity: "warning",
    category: "auth-config",
    description:
      "A cookie is being set without the Secure and/or httpOnly flags visible in the configuration, making it accessible over HTTP or to JavaScript.",
    recommendation:
      "Always set Secure and httpOnly (and SameSite) on session/auth cookies.",
    confidence: "low",
    pattern:
      /(?:setCookie|cookie\.set|res\.cookie)\s*\([^)]*\)\s*(?!.*(?:secure|httpOnly))/gi,
  },
  {
    id: "allow-all-origins",
    title: "Suspicious allow-all Origin Pattern",
    severity: "info",
    category: "auth-config",
    description:
      "A pattern resembling allow_origins=[\"*\"] or similar was found, suggesting open cross-origin access.",
    recommendation:
      "Restrict allowed origins to a known set in production environments.",
    confidence: "low",
    pattern:
      /allow_origins\s*=\s*\[\s*['"]?\*['"]?\s*\]|allowedOrigins\s*[=:]\s*\[\s*['"]?\*['"]?\s*\]/gi,
  },

  // ── E) FRAMEWORK / DEPLOY CONFIG ────────────────────────────────────────────
  {
    id: "no-csp-header-config",
    title: "No Visible CSP Configuration in Scanned Config Files",
    severity: "best-practice",
    category: "framework-config",
    description:
      "No Content-Security-Policy configuration was detected in the scanned config files. Without a CSP, the application may be more vulnerable to XSS attacks.",
    recommendation:
      "Add a Content-Security-Policy header in your Next.js/Express/nginx config. Start with a restrictive policy and relax as needed.",
    confidence: "low",
    pattern: /^/g, // triggered by file-level check
  },

  // ── F) DEPENDENCY RISK HEURISTICS ───────────────────────────────────────────
  {
    id: "deprecated-request-package",
    title: "Deprecated 'request' Package Detected",
    severity: "info",
    category: "dependency-risk",
    description:
      "The 'request' npm package is deprecated and no longer maintained. It may contain unpatched vulnerabilities.",
    recommendation:
      "Migrate to 'node-fetch', 'axios', or the native fetch API.",
    confidence: "high",
    pattern: /"request"\s*:/g,
  },
  {
    id: "old-lodash",
    title: "Potentially Old Lodash Version",
    severity: "info",
    category: "dependency-risk",
    description:
      "Lodash versions below 4.x have known prototype pollution vulnerabilities. Review your version.",
    recommendation:
      "Upgrade to lodash 4.17.21+ and review for prototype pollution risks.",
    confidence: "low",
    pattern: /"lodash"\s*:\s*["']\^?[0-3]\./g,
  },
];

// ─────────────────────────────────────────────────────────────────────────────
// SCANNER CORE
// ─────────────────────────────────────────────────────────────────────────────

let findingCounter = 0;
function nextId(): string {
  return `finding-${++findingCounter}`;
}

/**
 * Scan a single file's content and return any findings.
 */
export function scanFileContent(
  filePath: string,
  content: string
): Finding[] {
  const findings: Finding[] = [];
  const lines = content.split("\n");
  const filename = filePath.split("/").pop() ?? filePath;

  // Special file-path based checks
  // .env files committed to repo
  if (/^\.env(\.|$)/.test(filename) && !filePath.includes(".env.example")) {
    findings.push({
      id: nextId(),
      title: ".env File Committed to Repository",
      severity: "critical",
      category: "hardcoded-secrets",
      description:
        "A .env file has been committed to the repository. These files frequently contain secrets and credentials that should never be in version control.",
      file: filePath,
      line: 1,
      snippet: lines[0]?.slice(0, 80) ?? null,
      recommendation:
        "Add .env to .gitignore and rotate any exposed credentials. Use .env.example as a template.",
      confidence: "high",
    });
  }

  // Check for config files missing CSP
  if (
    filename === "next.config.js" ||
    filename === "next.config.ts" ||
    filename === "next.config.mjs"
  ) {
    if (
      !content.includes("Content-Security-Policy") &&
      !content.includes("csp") &&
      !content.includes("CSP")
    ) {
      findings.push({
        id: nextId(),
        title: "No Visible CSP Configuration in next.config",
        severity: "best-practice",
        category: "framework-config",
        description:
          "No Content-Security-Policy header configuration was found in next.config. Could not verify runtime header behaviour from static source alone.",
        file: filePath,
        line: null,
        snippet: null,
        recommendation:
          "Add security headers including Content-Security-Policy to your Next.js headers() config or via middleware.",
        confidence: "low",
      });
    }
    if (
      !content.includes("X-Frame-Options") &&
      !content.includes("frameOptions")
    ) {
      findings.push({
        id: nextId(),
        title: "No Visible Clickjacking Protection in next.config",
        severity: "best-practice",
        category: "framework-config",
        description:
          "X-Frame-Options or frame-ancestors CSP directive not visible in next.config. Could not verify runtime header behaviour from static source alone.",
        file: filePath,
        line: null,
        snippet: null,
        recommendation:
          "Add 'X-Frame-Options: DENY' or a CSP frame-ancestors directive to prevent clickjacking.",
        confidence: "low",
      });
    }
    if (!content.includes("Strict-Transport-Security") && !content.includes("HSTS")) {
      findings.push({
        id: nextId(),
        title: "No Visible HSTS Configuration in next.config",
        severity: "best-practice",
        category: "framework-config",
        description:
          "Strict-Transport-Security header not visible in next.config. Could not verify runtime HSTS behaviour from static source alone.",
        file: filePath,
        line: null,
        snippet: null,
        recommendation:
          "Add Strict-Transport-Security to your security headers to enforce HTTPS connections.",
        confidence: "low",
      });
    }
  }

  // Vercel config checks
  if (filename === "vercel.json") {
    if (!content.includes("headers")) {
      findings.push({
        id: nextId(),
        title: "No Security Headers Configured in vercel.json",
        severity: "best-practice",
        category: "framework-config",
        description:
          "No 'headers' section was found in vercel.json. Security headers like CSP, HSTS, and X-Frame-Options are not visibly configured here.",
        file: filePath,
        line: null,
        snippet: null,
        recommendation:
          "Add a 'headers' section to vercel.json to configure security headers for all routes.",
        confidence: "low",
      });
    }
  }

  // package.json dependency heuristics
  if (filename === "package.json") {
    try {
      const pkg = JSON.parse(content);
      const allDeps = {
        ...(pkg.dependencies ?? {}),
        ...(pkg.devDependencies ?? {}),
      };
      if (allDeps["request"]) {
        findings.push({
          id: nextId(),
          title: "Deprecated 'request' Package Detected",
          severity: "info",
          category: "dependency-risk",
          description:
            "The 'request' npm package is deprecated and no longer maintained. It may contain unpatched vulnerabilities. This is a heuristic warning based on package history.",
          file: filePath,
          line: null,
          snippet: `"request": "${allDeps["request"]}"`,
          recommendation: "Migrate to 'node-fetch', 'axios', or the native fetch API.",
          confidence: "high",
        });
      }
      // Check lodash version
      if (allDeps["lodash"]) {
        const ver = allDeps["lodash"].replace(/[\^~>=]/g, "");
        const major = parseInt(ver.split(".")[0], 10);
        if (!isNaN(major) && major < 4) {
          findings.push({
            id: nextId(),
            title: "Potentially Old Lodash Version (< 4.x)",
            severity: "warning",
            category: "dependency-risk",
            description:
              "Lodash versions below 4.x have known prototype pollution vulnerabilities. Heuristic warning — review manually.",
            file: filePath,
            line: null,
            snippet: `"lodash": "${allDeps["lodash"]}"`,
            recommendation: "Upgrade to lodash 4.17.21+ and audit for prototype pollution.",
            confidence: "medium",
          });
        }
      }
      // very old major versions of express
      if (allDeps["express"]) {
        const ver = allDeps["express"].replace(/[\^~>=]/g, "");
        const major = parseInt(ver.split(".")[0], 10);
        if (!isNaN(major) && major < 4) {
          findings.push({
            id: nextId(),
            title: "Potentially Old Express Version (< 4.x)",
            severity: "warning",
            category: "dependency-risk",
            description:
              "Express versions below 4.x are end-of-life and may have unpatched security issues. Heuristic warning — review package version manually.",
            file: filePath,
            line: null,
            snippet: `"express": "${allDeps["express"]}"`,
            recommendation: "Upgrade to Express 4.x or 5.x.",
            confidence: "medium",
          });
        }
      }
    } catch {
      // invalid JSON; skip
    }
    // Don't run regex rules on package.json (only dep heuristics above)
    return findings;
  }

  // ── Per-line regex scanning ─────────────────────────────────────────────────

  // Rules that should only run once per file (file-level patterns)
  const FILE_LEVEL_RULE_IDS = new Set([
    "no-csp-header-config",
    "env-file-in-repo",
  ]);

  // Rules that are already handled above
  const SKIP_RULE_IDS = new Set([
    "no-csp-header-config",
    "env-file-in-repo",
    "deprecated-request-package",
    "old-lodash",
  ]);

  // Firebase service account check (multiline) — do it on full content first
  const firebaseRule = RULES.find((r) => r.id === "firebase-service-account");
  if (firebaseRule && firebaseRule.pattern.test(content)) {
    findings.push({
      id: nextId(),
      title: firebaseRule.title,
      severity: firebaseRule.severity,
      category: firebaseRule.category,
      description: firebaseRule.description,
      file: filePath,
      line: null,
      snippet: null,
      recommendation: firebaseRule.recommendation,
      confidence: firebaseRule.confidence,
    });
  }

  // Line-by-line scanning
  for (let lineIdx = 0; lineIdx < lines.length; lineIdx++) {
    const line = lines[lineIdx];
    const lineNumber = lineIdx + 1;

    // Skip obvious comment lines
    const trimmed = line.trim();
    const isComment =
      trimmed.startsWith("//") ||
      trimmed.startsWith("#") ||
      trimmed.startsWith("*") ||
      trimmed.startsWith("<!--");

    for (const rule of RULES) {
      if (SKIP_RULE_IDS.has(rule.id)) continue;
      if (rule.id === "firebase-service-account") continue;
      if (FILE_LEVEL_RULE_IDS.has(rule.id)) continue;
      if (isComment && rule.skipIfComment) continue;

      // Reset regex lastIndex
      rule.pattern.lastIndex = 0;
      if (rule.pattern.test(line)) {
        // Avoid flagging obvious test/example patterns for some rules
        if (
          (rule.id === "generic-api-key" || rule.id === "hardcoded-password") &&
          isComment
        )
          continue;
        if (
          rule.id === "hardcoded-password" &&
          (line.includes("placeholder") ||
            line.includes("example") ||
            line.includes("YOUR_PASSWORD") ||
            line.includes("<password>"))
        )
          continue;

        const snippet = line.slice(0, 120).trim();
        findings.push({
          id: nextId(),
          title: rule.title,
          severity: rule.severity,
          category: rule.category,
          description: rule.description,
          file: filePath,
          line: lineNumber,
          snippet: snippet || null,
          recommendation: rule.recommendation,
          confidence: rule.confidence,
        });
        // Only report each rule once per line
        break;
      }
    }
  }

  return findings;
}

// ─────────────────────────────────────────────────────────────────────────────
// SCORE CALCULATION
// ─────────────────────────────────────────────────────────────────────────────

export function calculateTrustScore(
  findings: Finding[],
  isPartialScan: boolean
): number {
  let score = 100;

  for (const f of findings) {
    const confidenceMult =
      f.confidence === "high" ? 1.0 : f.confidence === "medium" ? 0.7 : 0.4;

    switch (f.severity) {
      case "critical":
        score -= 18 * confidenceMult;
        break;
      case "warning":
        score -= 8 * confidenceMult;
        break;
      case "info":
        score -= 3 * confidenceMult;
        break;
      case "best-practice":
        score -= 1.5 * confidenceMult;
        break;
    }
  }

  if (isPartialScan) score = Math.min(score, 85);

  return Math.max(0, Math.min(100, Math.round(score)));
}

// ─────────────────────────────────────────────────────────────────────────────
// CATEGORY LABELS
// ─────────────────────────────────────────────────────────────────────────────

export const CATEGORY_LABELS: Record<Category, string> = {
  "hardcoded-secrets": "Hardcoded Secrets",
  "dangerous-patterns": "Dangerous Code Patterns",
  "injection-risks": "Injection Risks",
  "auth-config": "Auth / Session / Config",
  "framework-config": "Framework & Deploy Config",
  "dependency-risk": "Dependency Risk",
};

export const SEVERITY_LABELS: Record<Severity, string> = {
  critical: "Critical",
  warning: "Warning",
  info: "Info",
  "best-practice": "Best Practice",
};
