# Lopyra product strategy roadmap (hypotheses, not engineering commitments)

Status: **strategy draft only.** Nothing in this document is implemented, priced, or promised in the 1.0.84 codebase. No billing, paywall, analytics, cloud service, or new dependency was added.

## Product mission

Lopyra is a **private, offline-first recurring-money planner**. It is not just a subscription list: the long-term job is to help a person understand recurring commitments, upcoming charges, price changes, cancellation deadlines, and what they actually paid versus what they expected to pay — without linking a bank account or sending their data to a cloud service.

Core principles:

- Local-first storage and manual JSON export/import.
- No bank linking, no cloud sync, no ads, no trackers.
- Optional Google sign-in only for identity/profile display; no subscription data upload.
- Reminders and widgets are local device features.
- The free tier keeps the essentials useful without a paywall.

## Target segment and positioning

Primary hypothesis: Arabic/RTL-speaking users in MENA who want a private recurring-money planner and are unwilling or unable to link a bank account. Secondary: multilingual users elsewhere who value offline operation and manual control.

Positioning hypothesis:

> A private, offline-first recurring-money planner for people who do not want to connect a bank account.

Why this segment may fit:

- Strong Arabic/RTL support is already a product capability.
- No bank linking avoids a major trust and availability barrier.
- Local-first storage matches privacy expectations and low-connectivity use.
- Manual entry is a real cost; the product must earn it with forecasting, price history, and cancellation help.

**Validation needed:** interviews with Arabic/RTL users in MENA, willingness-to-pay research, and store-listing tests. Do not claim an unoccupied market or unique features until validated.

## Competitive context (re-validate before external use)

These descriptions come from the current product briefing and must be checked against live competitor pages before being used in marketing or investor material.

| Product | Observed positioning | Implication for Lopyra |
| --- | --- | --- |
| Subby | One-time Pro purchase; screenshot import; Google Drive backup. | A one-time Pro model is plausible, but Drive backup is a cloud feature Lopyra deliberately avoids. |
| Suby | 50+ currencies, offline operation, widgets, analytics, price-promotion support. | Lopyra cannot claim unique offline/widget/currency support. It must differentiate on privacy posture, Arabic/RTL depth, and recurring-money workflow. |
| Rocket Money | Premium cancellation service for supported providers. | Lopyra can offer cancellation deadlines and verified self-service links, but not a human/automated cancellation service without partners and cost. |

No claim of an unoccupied market, unique feature, or superior accuracy is supported yet.

## Sequence

### 0. Release stabilization (current)

- Close P0 auth, backup, privacy, reminder, and Play-readiness gates.
- No monetization work in this phase.
- Keep the app free and local-first.

### 1.1 — Recurring-money planner depth

Hypotheses to validate with users before building each item:

1. **Manual charge ledger:** record actual charges against an expected renewal, with amount, date, and note.
2. **Forecast vs actual separation:** show expected upcoming charges separately from confirmed payments.
3. **Price-change history:** keep a local history of price changes per subscription.
4. **Cancellation deadline and verified self-service links:** surface the deadline and a checked link to the provider's official cancellation page. Links must be verified manually; no scraping or automated cancellation.
5. **Irregular recurrence:** support non-monthly patterns (every N weeks, seasonal, custom intervals) without pretending to predict them precisely.
6. **Android widget:** next charges, monthly total, and a quick-add action.

Success signals: more users complete a first forecast, record at least one actual charge, and return before a renewal. Validate with local beta users; do not infer from installs alone.

### 1.2 — Household and reporting

1. **Household split / local profiles:** multiple local profiles on one device, or a simple split of shared costs. No cloud account or sync.
2. **Exportable reports:** local CSV/PDF-style summaries generated on device.
3. **Richer currencies and optional manual FX:** more currencies; if FX is added, it must be explicitly manual, user-entered, and stored locally. No remote rate API.

### Later — optional on-device extraction

On-device screenshot/receipt extraction only if it can run fully offline, with a clear privacy impact assessment, no upload, and no new paid service. Treat this as a research spike, not a roadmap commitment.

## Free vs Pro hypothesis

**Free essentials (hypothesis):**

- Manual subscriptions and reminders.
- Budget and basic spending snapshot.
- Manual JSON export/import.
- Core Arabic/RTL and multilingual experience.
- No ads.

**One-time lifetime Pro (hypothesis):**

- Manual charge ledger and forecast-vs-actual.
- Price-change history.
- Cancellation deadline and verified links.
- Irregular recurrence.
- Android widget.
- Household profiles and exportable reports (scope may move).

Do **not** introduce a recurring subscription until there is an actual cloud service with ongoing cost and users explicitly request it. Keep the core free and privacy-first.

## Price tests (hypotheses only)

Proposed experiments, not prices:

- Introductory one-time price: **US$4.99**.
- Later one-time price: **US$6.99**.
- Test willingness to pay with a small beta cohort and a clear “lifetime, no subscription” promise.
- Compare conversion, refund rate, and qualitative feedback. Do not optimize only for conversion.

**Validation needed:** local purchasing-power research for MENA, Play Store price tiers, tax handling, and refund policy. Prices are hypotheses, not commitments.

## Revenue arithmetic examples (not forecasts)

These are arithmetic illustrations only. They exclude store fees, taxes, refunds, chargebacks, and marketing cost.

- 1,000 lifetime purchases × US$4.99 = **US$4,990 gross**.
- 5,000 × US$4.99 = **US$24,950 gross**.
- 10,000 × US$6.99 = **US$69,900 gross**.
- At a 30% store fee, US$4,990 gross is **US$3,493** before taxes/refunds; at 15%, **US$4,241.50**.
- At a 30% store fee, US$69,900 gross is **US$48,930** before taxes/refunds; at 15%, **US$59,415**.

Do not present these as revenue forecasts. Actual outcomes depend on conversion, price tier, fees, taxes, refunds, and retention.

## Google Play Billing compliance (future work)

If a one-time Pro unlock is implemented later:

- Use Google Play Billing for the in-app purchase. Do not add external payment links or direct payment instructions.
- Model Pro as a non-consumable one-time product with a restore-purchase path.
- Show the localized Play price and tax treatment; do not hardcode a currency price in the UI.
- Keep the free tier usable without purchase; no ads and no dark patterns.
- Do not gate existing user data behind the purchase.
- Test purchase, restore, refund, and reinstall flows in Play internal testing.
- Update the Data safety form and store listing only after the billing behaviour is final.

## Explicit non-goals for this branch

- No billing SDK, paywall, price display, or purchase flow in the 1.0.84 code.
- No new dependency, cloud service, analytics, or recurring cost.
- No market-size, revenue, or uniqueness claim in shipped source or store copy.
- No external payment link.
