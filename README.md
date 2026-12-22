# Cartograph

**Early-access development preview.** Native and live-retailer acceptance gaps
are tracked in [VERIFICATION.md](VERIFICATION.md). Public prerelease builds are
created only after the GitHub workflow passes its native synthetic-store gate.

[Source](https://github.com/SeanShaffer88/Cartograph) ·
[Prereleases](https://github.com/SeanShaffer88/Cartograph/releases) ·
[Build checks](https://github.com/SeanShaffer88/Cartograph/actions)

A private Windows shopping workspace built with Electron. Collect good finds,
compare details, plan a budget, and watch for a price that works for you.

## Run the portable app

Extract the entire portable ZIP into a writable folder, then run
`Cartograph.exe`. Keep all runtime files together. No installer, registry
changes, telemetry, account, or automatic updater. Close Cartograph before
moving its folder. All user state and browser sessions live beside it in `data/`.
Do not put the app in Program Files or another protected directory.

## Shopping workflow

1. Open Amazon, Walmart, Target, or Best Buy under **Shopping tabs**. Search a
   store or paste a supported HTTPS store URL into the address bar.
2. On a product page, choose **Save this product**. Review its price, exact
   model/variant, seller and collection. If capture is incomplete, enter them
   yourself using **Save a product**. Saved cards use initials instead of
   remotely tracked product images.
3. Check **Compare** on up to four cards and open **Compare**. Shipping and
   estimated tax are entered manually; confirm the actual checkout total.
4. Give each collection a budget. Mark items **Purchased** in the editor.
   Each item counts once; budget cards distinguish purchased and considering.
   Unknown prices are explicitly flagged as incomplete totals.
5. Enter a target price, then use **Price alerts → Check prices now**. You can
   opt into hourly checks while the app remains open. Alerts are saved in-app;
   native Windows notification delivery depends on system settings.
6. Export and restore JSON backups in **Settings & backups**. A restore requires
   confirmation and retains the previous state in `data/state.backup.json`.

## Important limits of 0.1

This is an early-access prototype, not a production browser or financial service.
Retailer shortcuts are implemented, but live retailer sign-in, checkout, extraction
and anti-bot compatibility must be tested before relying on them. Some stores may
reject embedded browsers. Payment redirects outside supported store domains are
blocked; complete those purchases in your regular browser. Downloads and remote
permission requests are disabled. No saved cards or password-manager integration.

Price capture uses a single JSON-LD Product / single USD Offer, or explicit product
price/currency metadata. It rejects ambiguous offers, multiple products, missing
currency and human-check pages. It never bypasses bot controls. Model and seller
must match saved values during automatic checks; missing matches require manual
verification. Checks use a separate non-persistent, signed-out session, so member,
location, cart and personalized prices may differ. Shipping/tax are your estimates.
No universal cheapest-price claim, historical market data, or exact cross-store
product matching. USD only. A price history begins with your saved observations;
editing the product identity resets history and verification.

The app makes network requests to stores you open and products you explicitly
watch. Local collections work offline. Hourly scheduled price checks use a timer
because retailer sites provide no price-change push events. Checks do not run
when the app is closed or computer asleep. There is no cloud service or always-on
background process. Closing the main window quits Cartograph.

Local data is not encrypted at rest. The local browser profile can contain store
sessions; protect the Windows account and your backups. Store pages have no Node
integration, preload, or app IPC access. Chromium sandboxing, context isolation,
web security, HTTPS navigation limits and denied permissions remain enabled.
Ten shopping tabs maximum; checks are sequential and have a 25-second deadline.
Renderer failures are contained; bounded, redacted logs live in `data/run.log`.

## Develop

Node.js 22+ and Electron 45.3.2 are pinned for this version. With network access:

```powershell
npm install
npm start
```

Or run an already available matching Electron executable against this directory:

```powershell
& 'PATH\TO\electron.exe' .
node --check src/main.cjs
node --check src/core.cjs
node --check src/app.js
node --test test/*.test.cjs
```

The pure core has no runtime dependencies and returns new snapshots. Main-process
adapters own disk I/O, sandboxed browser tabs, notifications and price checks. The
UI communicates through a narrow validated IPC interface. State writes are queued,
staged in a temporary file, backed up, then atomically renamed. A damaged state
file stops startup without overwriting it. Work is drained before quitting.

Native desktop integration test (requires installed Playwright):

```powershell
$env:CARTOGRAPH_PLAYWRIGHT='PATH\TO\node_modules\playwright'
$env:CARTOGRAPH_ELECTRON='PATH\TO\electron.exe'
node --test test/desktop.cjs
```

The desktop test substitutes synthetic retailer pages. It proves app mechanics,
not live store compatibility. It uses an isolated temporary data folder and closes
its Electron process afterward. The Windows release gate instead sets
CARTOGRAPH_PACKAGED_EXE to Cartograph.exe from a fresh extraction of the ZIP.
That mode verifies the default adjacent data folder and refuses to reuse existing data.

Portable package, using a reviewed Windows x64 Electron runtime directory:

```powershell
node scripts/package.cjs 'PATH\TO\electron-runtime'
```

Output is `dist/Cartograph/`; the packager refuses existing output. It includes
Electron's licenses, excludes your data/tests/development dependencies, and does
not install anything. The package is unsigned. Update the Electron runtime and
rerun security and compatibility checks before public distribution.

## Next production gates

- Live store-by-store capture, redirects, login and checkout acceptance.
- Desktop notification delivery and OS accessibility/manual keyboard review.
- Independently verify the runtime against publisher digests, dependency lockfile
  from a reachable registry, fresh dependency audit, signing and distribution.
- Broader backup recovery, low-disk, power-loss and crash-injection tests.
- Reviewed, permissioned retailer integrations for reliable scheduled prices.

See `VERIFICATION.md` for the evidence and remaining gaps of this build.
