# Cartograph 0.1.0 verification

## Automated checks

- The Node suites cover URL and amount validation, budgets, deduplicated price
  alerts, failed checks, stale results, backup validation and extracted offers.
- Main adapter tests use real temporary files and mocked Electron APIs. They cover
  state rollback, corrupt-state refusal, backup/restore and application security
  configuration. They are not native integration or penetration tests.
- The Windows preview workflow builds the source and portable ZIPs, launches
  `Cartograph.exe` from a fresh extraction with no data-directory override,
  and exercises collection creation, manual save, capture, comparison, budgets,
  alert generation, isolation checks, rendered text escaping and saved-data
  persistence across a restart. Only the archives from a successful run are staged.

## Reproduce

Use Node 24 and the pinned Electron 45.3.2 and Playwright 1.58.2 dependencies
from the Windows workflow. Extract the full preview ZIP to a fresh, writable
directory. Set `CARTOGRAPH_PACKAGED_EXE` to the extracted `Cartograph.exe` and
`CARTOGRAPH_PLAYWRIGHT` to the Playwright package directory, then run
`node --test test/desktop.cjs`. The test writes a synthetic workspace next to
the executable; it refuses to reuse a directory with existing data. For a source
checkout instead, unset `CARTOGRAPH_PACKAGED_EXE` and set `CARTOGRAPH_ELECTRON`
to `node_modules/electron/dist/electron.exe`.

## Not verified

Retailer pages in the integration test are synthetic. Real retailer product
extraction, login, checkout, site challenges, cookies and actual price accuracy
are not covered. System notification delivery, manual accessibility and scaling,
power-loss durability, long watchlists and production signing are also not
verified. This preview is not approved for sensitive sign-ins or payments.
