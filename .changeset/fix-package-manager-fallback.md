---
"shadcn": patch
"@shadcn/registry": patch
---

Respect the detected lockfile (npm, yarn, pnpm) in `getPackageManager` when `withFallback` is enabled, instead of always falling back to the user agent.
