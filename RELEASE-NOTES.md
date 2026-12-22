# Cartograph 0.1.0 - early-access preview

Cartograph is an Electron shopping workspace for Amazon, Walmart, Target and
Best Buy. Save products into collections, compare up to four items, plan budgets
including shipping and tax estimates, and set local target-price alerts.

Extract the whole Windows ZIP into a writable folder and run `Cartograph.exe`.
No installer or account is required. Alerts check prices only while the app is
open; automatic hourly checks are opt-in. Product capture and prices are best
effort and must be verified before purchase.

This is an unsigned development prerelease. Live retailer login, checkout,
site challenges, price accuracy and notification delivery remain unverified.
Read README.md and VERIFICATION.md before using sensitive accounts.

The release gate requires the automated core and adapter tests and a Windows
desktop test on the exact extracted ZIP. The desktop test uses synthetic store
responses. It is not proof of live retailer compatibility or manual accessibility.

The GitHub workflow installs Electron from the official npm package. Compare
downloads with SHA256SUMS.txt. Checksums identify bytes, not publisher identity.
