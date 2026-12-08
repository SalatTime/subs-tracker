# Lopyra product strategy roadmap (owner direction, hypotheses, not engineering commitments)

Status: **strategy draft only.** Nothing in this document is implemented, priced, or promised in the 1.0.84 codebase. No Billing SDK, paywall, purchase flow, analytics, cloud service, or new dependency was added. Release hardening remains separate.

## Product mission

Lopyra is a **private, offline-first recurring-money planner**. It is not just a subscription list: the long-term job is to help a person understand recurring commitments, upcoming charges, price changes, cancellation deadlines, and what they actually paid versus what they expected to pay — without linking a bank account or sending their data to a cloud service.

Core principles:

- Local-first storage and manual JSON export/import.
- No bank linking, no cloud sync, no ads, no trackers.
- Optional Google sign-in only for identity/profile display; no subscription data upload.
- Reminders, widgets and provider links are local device features.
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
| Subby | One-time Pro purchase; screenshot import; Google Drive backup. | Lopyra's owner has chosen a recurring subscription instead of a lifetime unlock. Drive backup remains a cloud feature Lopyra deliberately avoids. |
| Suby | 50+ currencies, offline operation, widgets, analytics, price-promotion support. | Lopyra cannot claim unique offline/widget/currency support. It must differentiate on privacy posture, Arabic/RTL depth, and the recurring-money workflow. |
| Rocket Money | Premium cancellation service for supported providers. | Lopyra can offer cancellation deadlines and verified self-service links, but not a human/automated cancellation service without partners and cost. |

No claim of an unoccupied market, unique feature, or superior accuracy is supported yet.

## Monetization: Lopyra Plus auto-renewing subscription

Owner preference: **recurring subscription**, not a lifetime purchase.

### Product structure

- One Plus entitlement and one subscription product/SKU.
- Three Google Play auto-renewing base plans:
  - Monthly.
  - Every 3 months.
  - Yearly.
- Do not fragment Plus into multiple feature tiers. All Plus features belong to the same entitlement; the base plan only changes the billing period.
- Google Play supports Monthly, Every 3 months and Yearly auto-renewing base plans. Confirm current Play Billing product/base-plan limits before implementation.

### Indicative test prices (planning only, not published prices)

- Monthly: **US$2.49**.
- Every 3 months: **US$5.99** (about 20% below three monthly charges).
- Yearly: **US$19.99** (about 33% below twelve monthly charges).

These are hypotheses for planning and price testing. They are not hard-coded store prices and not commitments. Google Play country pricing must set the localized price; the app must display the Play-localized price and tax treatment, not a manually converted USD or DZD value.

### Algeria and currency

- Algeria supports Google Play merchant registration.
- The default developer currency is USD.
- Do not assume DZD pricing or manually convert USD to DZD. Configure Play country pricing and let Play display the local price.
- Local purchasing power and price-tier research are required before launch.

### Terms and disclosure

Before purchase, the paywall must state prominently:

- The exact amount charged, in the Play-localized currency.
- The billing period (month, 3 months, or year).
- That the subscription auto-renews until cancelled.
- How to cancel: Google Play subscriptions center, not a Lopyra-only cancellation path.
- Any trial or introductory offer terms, if one is added later.

Do not hide the price behind a “continue” step or require a second screen to reveal the charge. Do not add external payment links.

### Net-after-fee examples (estimates only)

Google Play’s subscription fee in remaining markets is currently 15%, subject to market/program exceptions. The examples below subtract 15% only. They exclude tax, refunds, chargebacks, currency conversion and any market-specific fee. They are arithmetic illustrations, not forecasts.

| Plan | Gross | Net after 15% (estimate) |
| --- | ---: | ---: |
| Monthly | US$2.49 | US$2.1165 |
| Every 3 months | US$5.99 | US$5.0915 |
| Yearly | US$19.99 | US$16.9915 |

At 1,000 active yearly subscribers, gross is US$19,990 and the 15%-fee estimate is US$16,991.50 before tax/refunds. Do not present these as revenue forecasts.

### Ongoing recurring value

Plus must remain worth paying for every period, not a bundle of one-time features. Candidate recurring value:

- Manual charge ledger and forecast-vs-actual.
- Price-change history and renewal alerts.
- Cancellation deadline and verified provider management links.
- Irregular recurrence and multi-currency planning.
- Android widget and household/reporting views.

Validate that these are recurring jobs users return to, not a one-off setup. If Plus becomes a static feature bundle, a subscription is hard to justify.

### Implementation boundary

- No Billing SDK, paywall, price display, purchase flow, entitlement check, or restore flow in the 1.0.84 hardening branch.
- Future implementation must use Google Play Billing, one subscription entitlement with three base plans, restore handling, and Play internal testing.
- Do not add a recurring cost or paid dependency to the app before the Billing work is separately approved.

## Per-service management links (separate Draft feature)

Owner request: prominent external management buttons on a subscription's details:

- Primary: **إدارة / تجديد** (“Manage / Renew”).
- Secondary: **إلغاء التجديد** (“Cancel renewal”).

This is a separate feature branch and Draft PR, isolated from P0 hardening. Product rules:

1. **Billing channel is part of each subscription record:** Google Play, Apple App Store, provider website, carrier/third party, or unknown. The UI must ask for the actual channel; never assume provider-direct billing.
2. **Route by channel, not by service name alone.**
   - Google Play-billed: use the official Play subscriptions center `https://play.google.com/store/account/subscriptions`. Do not send a third-party service to a Lopyra package/SKU-specific URL. A package/SKU-specific Play URL is only valid for purchases belonging to this app, and Lopyra has no Billing products in 1.0.84.
   - Apple-billed: use Apple's subscriptions management page, not the provider's direct cancellation page.
   - Provider website: use the verified official provider manage/cancel URL.
   - Carrier/third party: route to the carrier/partner if a verified URL exists; otherwise show a contact/help fallback.
   - Unknown: show the official help route if known, otherwise prompt the user to add a verified link manually. Do not invent a URL.
3. **Offline, versioned directory:** static module with exact official URLs, a `lastVerified` date, and a directory version. No network call until the user taps a link. No backend, tracker, or remote directory fetch.
4. **Freshness:** mark entries stale after a documented interval (proposed 365 days) and show a review notice. A stale link is still shown only if it is the official URL, with a caution.
5. **No false success:** the app never marks a subscription cancelled automatically. The user returns and confirms. The button label is “manage” or “cancel renewal”, not “cancelled”.
6. **Login/steps disclosure:** provider links usually require sign-in and several steps; do not label them as one-click cancellation.
7. **Custom URLs:** accept HTTPS only, reject credentials, `javascript:`, `data:`, localhost/IP hosts and malformed URLs. Mark custom links as unverified. Prefer an allow-listed official origin when available.
8. **Accessibility/RTL:** visible labels, 44 px touch targets, logical properties, Arabic translations, screen-reader labels, and no icon-only controls.
9. **Privacy:** the local app makes no request when rendering the buttons. The external browser opens only after an explicit tap, with `rel="noopener noreferrer"`.

### Verified reference URLs (owner-provided; re-check before release)

| Service | Official route | Notes |
| --- | --- | --- |
| Google Play subscriptions | https://play.google.com/store/account/subscriptions | General Play subscriptions center; not provider-direct. |
| Netflix | https://help.netflix.com/en/node/407 | Help-center cancellation guidance; login/steps may follow. |
| YouTube paid memberships | https://www.youtube.com/paid_memberships | Requires Google sign-in. |
| Spotify | https://support.spotify.com/us/article/cancel-premium/ | Support article, not one-click cancellation. |
| Microsoft | https://account.microsoft.com/services | Account services page. |
| Disney+ | https://help.disneyplus.com/article/disneyplus-cancel | Official help article. |
| Max | https://www.hbomax.com/subscription | Subscription page; verify current brand/domain before release. |

These URLs were supplied by the owner. They were not re-fetched in this environment and must be re-verified before shipping. Do not claim they were live-tested or that they cancel a subscription directly.

## Visual direction: original cosmic-glass 3D finance dashboard

Owner inspiration: premium, immersive cosmic-glass/3D dashboard. The three short `pin.it` links did not resolve in the research environment and were **not inspected**. Do not claim they were viewed or copy any competitor design or image.

Build an original Lopyra visual brief:

- **Brand separation:** Indigo/Plum remains the icon-only gradient. The interface uses Deep Teal, Mint and Warm Gold. Do not merge the icon gradient into the app UI.
- **Original assets:** static SVG/3D renders authored for Lopyra; no copied competitor art, stock images, or external CDN fonts.
- **Performance:** static renders plus subtle CSS motion only. No continuous heavy shader, video background, or GPU-heavy animation. Target low-end Android devices.
- **Accessibility:** `prefers-reduced-motion` support, readable contrast, no motion-only state changes, and no reliance on 3D depth for meaning.
- **Scope:** a design brief and component direction first; no global redesign inside the 1.0.84 hardening branch.

## Sequence

### 0. Release stabilization (current)

- Close P0 auth, backup, privacy, reminder and Play-readiness gates.
- No monetization or provider-link implementation in the hardening branch.

### 1.1 — Recurring-money planner depth

1. Manual charge ledger and forecast-vs-actual.
2. Price-change history.
3. Cancellation deadline and verified provider management links (separate Draft PR).
4. Irregular recurrence.
5. Android widget.

### 1.2 — Household and reporting

1. Local household profiles or shared-cost split, with no cloud account.
2. Exportable reports generated on device.
3. Richer currencies and optional manual FX only; no remote rate API.

### Later — optional on-device extraction

On-device screenshot/receipt extraction only if fully offline, with a privacy impact assessment and no upload. Research spike, not a commitment.

## Open risks

- Price sensitivity and willingness to pay in MENA are unvalidated.
- Play country pricing, tax and fee programs may change the net result.
- Recurring billing increases the obligation to ship ongoing value; a static feature bundle will cause churn.
- Provider URLs change, require login, or vary by country. The directory needs a review owner and freshness process.
- A provider-direct link can be wrong for a Play/Apple/carrier-billed subscription. Channel routing is mandatory.
- Custom user URLs cannot be fully verified; they must be marked unverified and never presented as guaranteed.
- The visual direction could hurt low-end performance if implemented as heavy 3D; static assets and reduced motion are constraints, not suggestions.
- No market-size, revenue, or uniqueness claim is supported yet.

## Explicit non-goals for the 1.0.84 hardening branch

- No Billing SDK, paywall, price display, purchase flow, entitlement, or restore flow.
- No provider-link UI implementation in the hardening branch.
- No new dependency, cloud service, analytics, or recurring cost.
- No market-size, revenue, or uniqueness claim in shipped source or store copy.
- No external payment link.
