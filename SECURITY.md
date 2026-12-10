# Security policy

## Reporting a vulnerability

Please do not publish credentials, API keys, private experiment files or exploit details in a public issue. Use GitHub's **Security → Advisories → Report a vulnerability** flow for this repository if private vulnerability reporting is enabled. The repository owner should enable that feature in repository settings before announcing a private reporting channel. If the private flow is not available, contact the maintainer through the GitHub profile and ask for a private reporting route; do not attach secrets to a public issue.

## Scope and expectations

Report issues involving cross-site scripting, unsafe imported configuration handling, dependency compromise, credential exposure, unintended data transmission, or denial of service in the public application. Include the affected version/commit, browser/runtime, minimal reproduction and impact. Redact all secrets and personal data.

## Credential handling principles

- Never commit API keys or real `.env` files.
- Keep future BYOK keys out of `localStorage`, IndexedDB, URLs, exports, screenshots, analytics and logs by default.
- Explain that a key used by browser JavaScript is inspectable by that page runtime.
- Do not route user keys through an OPTIX-owned shared proxy.
- Treat imports and AI responses as untrusted input; validate data and disable raw HTML rendering.
