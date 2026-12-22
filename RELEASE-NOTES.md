# Cartograph 0.1.0 — early-access preview

Cartograph is an Electron shopping workspace for Amazon, Walmart, Target and
Best Buy. Save products into collections, compare up to four items, plan budgets
including your shipping/tax estimates, and set local target-price alerts.

Extract the whole Windows ZIP into a writable folder and run `Cartograph.exe`.
No installer or account is required. Alerts check prices only while the app is
open; automatic hourly checks are opt-in. Product capture and prices are best
effort and must be verified before purchase.

This is an unsigned development prerelease. Live retailer login, checkout,
anti-bot compatibility, price accuracy and notification delivery remain
unverified. Read README.md and VERIFICATION.md before using sensitive accounts.

41 automated core/adapter tests passed locally. The publication workflow also
requires the native desktop test harness with synthetic store responses before
creating this GitHub prerelease. That harness is not proof of live retailer
compatibility. No claim is made that the interface passed a manual visual or
accessibility review.

The GitHub workflow installs Electron from the official npm package; it does not
redistribute the earlier local cached runtime. Compare downloaded files with
SHA256SUMS.txt. Checksums identify bytes, not publisher identity.
