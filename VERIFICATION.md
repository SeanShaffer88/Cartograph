# Cartograph 0.1.0 verification

Date: 2026-12-22. Status: **development test build; not production-ready**.

## Passed

- 41 Node tests: pure shopping core, amount and URL validation, collection
  budgets, price-alert deduplication/rearming, failed check retention,
  immutable snapshots, bounded history, malformed backups, stale result
  rejection, identity changes, and structured-data extraction ambiguity.
- Main adapter tests use **real temporary filesystem storage and mocked
  Electron APIs**: untrusted IPC rejection, atomic rollback after a synthetic
  write failure, backup/restore round-trip, corrupted-state startup protection,
  sandbox configuration, navigation policy, denied permissions, tab limit and
  popup error containment, and synthetic price results. These are not native
  integration tests or security penetration tests.
- Node syntax checks for main, core, preload, extractor, interface, packaging
  script and test harnesses.
- Independent worker review and regression tests, reviewed again in the main
  checkout. Separate worktrees prevented overlapping changes.
- DevWorkbench portable environment static text audit: 0 findings. This does
  not prove runtime confinement or absence of network activity.
- DevHeadroom build preflight reported ready, approximately 8 GB available
  RAM and 261 GB free disk at the time of checking.
- Pinned GroundControl doctor and workspace inspection. GroundControl's
  artifact checks are recorded separately with delivered checksums; they prove
  byte identity, not native functionality.
- Local ctxslice/ctxroute planning, no external model transmission.

## Blocked / not verified

- Native Electron launch and desktop integration harness: the installed cached
  Electron 45.3.2 exits with code 2147483651 (0x80000003) before application code
  runs. Cached Electron 33 and a separate Playwright Chromium executable fail
  the same way, including version-only/startup attempts. The cause is not
  established. No Chromium sandbox protections were disabled to bypass it.
- Browser-based visual inspection was also blocked by local-file URL policy.
  No claim is made that the interface was visually or manually validated.
- Real Amazon, Walmart, Target and Best Buy product extraction, login,
  checkout, site challenges, redirects, cookie/session behavior, price accuracy,
  notifications, keyboard/screen-reader operation and display scaling.
- Runtime provenance: Electron 45.3.2 was taken from an existing local Electron
  cache and extracted using reviewed Toolbox 7-Zip. The cached archive SHA-256
  was cd1ab0d49c2f76838c0c9ff75afefb4d9d85ca59036691932bf35be8eceba98b.
  No independent publisher checksum was available; the executable is unsigned.
- npm install, registry-backed lockfile generation and fresh dependency
  vulnerability audit: registry DNS/network unavailable. No dependency audit
  result is claimed. The application runtime has no third-party npm modules;
  Electron is the sole development dependency.
- Power loss/fsync durability, low-disk recovery, long watchlists, accessibility,
  memory/performance profiling and production signing/distribution.
- Toolbox wrapper status could not write its private journal outside this
  session's writable roots. Shared configuration and pins were not changed.
  Applicable documented direct tools were used. GroundControl's installed
  workflow exposes inspection/verification, not arbitrary build worker jobs.
- Ollama readiness was unreachable; no local model job ran.
- Central DevWorkbench close-out could not be written because its repository
  is outside writable roots. The development handoff is included here, with
  no changes to shared tooling or other projects.

## Reproduce the remaining desktop gate

On a normal Windows development session with a verified current runtime,
set CARTOGRAPH_ELECTRON and CARTOGRAPH_PLAYWRIGHT as documented in README,
then run `node --test test/desktop.cjs`. It covers collection creation, manual
save, sandboxed page capture, comparison, budgets, synthetic alert generation,
untrusted destination blocking, text escaping and persistence after restart.
It substitutes synthetic retailer responses and is **not live-store proof**.

Do not treat this test build as approved for sensitive sign-ins or payments.
Verify the runtime and complete native and store-specific acceptance first.
