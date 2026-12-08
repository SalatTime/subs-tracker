# Lopyra 1.0.84 — billing channel and provider management links

**Status:** CODE-REVIEWED, UNIT-TESTED, CI-VERIFIED, browser-validated. The management panel now also renders while adding a new subscription. Not DEVICE-VERIFIED or PLAY-VERIFIED.
**Code head:** `092f938ec5f02c8d32aab68702f1d0d6ebf88af2`
**PR:** #8 (draft, base `hardening/1.0.84-release-gates`)
**Release:** BLOCKED. Nothing was merged, published, uploaded to Google Play, or deployed.

## 1. Product behaviour

Lopyra records an optional billing channel and optional provider management links for each subscription. The channel is a routing hint, not a claim that Lopyra can cancel the subscription.

| Channel | Route shown | Cancellation claim |
| --- | --- | --- |
| `google-play` | `https://play.google.com/store/account/subscriptions` | User manages it in Play. Lopyra does not cancel. |
| `apple-app-store` | `https://apps.apple.com/account/subscriptions` | User manages it in Apple. Lopyra does not cancel. |
| `provider-website` | Verified directory link for a small provider list, or a user-supplied HTTPS link | Provider manages it. Lopyra does not cancel. |
| `carrier-third-party` | Manual route note only | No link is guessed. |
| `unknown` | Ask the user to choose a channel; optional provider help link | No route is guessed. |

The UI states: "Lopyra does not cancel the subscription. Return here and confirm after you finish." The button labels are "Manage / renew" and "Cancel renewal" only when a real provider URL exists.

## 2. Data model and compatibility

`src/storage/subscriptions.mjs` adds three optional fields:

- `channel`: one of `google-play`, `apple-app-store`, `provider-website`, `carrier-third-party`, `unknown`; default `unknown`.
- `manageUrl`: `null` or a validated HTTPS URL up to 2048 characters.
- `cancelUrl`: `null` or a validated HTTPS URL up to 2048 characters.

Legacy backups remain readable. `normalizeLegacySubscription()` maps:

- `channel`, `billingChannel`, `purchaseChannel` -> `channel`.
- `manageUrl`, `managementUrl` -> `manageUrl`.
- `cancelUrl`, `cancellationUrl` -> `cancelUrl`.

Existing exported v1 backups without these fields import with `channel: "unknown"`, `manageUrl: null`, `cancelUrl: null`. No storage key was renamed or deleted. No data migration rewrites existing records outside the normal validated save path.

## 3. URL safety

`validateExternalUrl()` in `src/domain/service-links.mjs` rejects:

- non-HTTPS schemes;
- empty strings and strings longer than 2048 characters;
- malformed URLs;
- URLs with a username or password;
- `localhost`, `*.localhost`, `0.0.0.0`, IPv4 literals, IPv6 literals and hostless URLs;
- directory links whose origin is not in that entry's allow-list.

The form validates custom links again on submit. A rejected link shows a localized notice and does not save the record. `target="_blank"` links use `rel="noopener noreferrer"`.

## 4. Provider directory

`SERVICE_LINK_DIRECTORY_VERSION` is `2026-12-08`. The directory currently covers Netflix, YouTube Premium, Spotify, Microsoft 365, Disney+ and Max. Every entry records `lastVerified`; links older than 365 days are marked stale in the UI.

The directory is deliberately small. Adding a provider requires an official HTTPS URL, an allow-listed origin, and a verification date. No provider link is generated from a user-supplied service name.

## 5. Visual validation

Browser-only evidence was captured with headless Chromium at 360 x 800 against the built `www/` output:

- English, light, empty state.
- English, light, one-item state.
- Arabic RTL, light, one-item state.
- English and Arabic, dark, one-item state.
- English and Arabic management editor.

Findings:

- The spending snapshot, subscription card and bottom navigation fit 360 px without horizontal scrolling in English and Arabic RTL.
- The new-subscription editor shows the management panel in English and Arabic RTL after the `openEditor()` ordering fix; no clipping or overflow appeared at 360 px.
- The Arabic amount and dates render right-to-left; the amount uses the Arabic locale decimal separator.
- The editor's two-column rows truncated English labels ("Enter", "Mont") at 360 px. A single narrow rule, `@media(max-width:380px){#editor .grid{grid-template-columns:1fr}}`, makes editor rows one column. No global palette, token or unrelated component was changed.
- The service picker still uses a 3-column grid at 360 px, so long provider names wrap character by character in both English and Arabic. This is a pre-existing picker layout issue, not introduced by the management panel, and was not changed here.
- The Add button's decorative icon renders as a box glyph in the Arabic screenshot. This is a font/glyph fallback issue, not a layout or data issue, and was not changed in this PR.

This is **not DEVICE-VERIFIED**. A real Android device still needs the same states checked for font fallback, system bars, keyboard overlap and touch targets.

## 6. Automated evidence

- `npm test`: 153 Node tests pass.
- `python3 -m unittest discover -s tests -p 'test_*.py'`: 33 Python tests pass.
- `npm audit --package-lock-only --audit-level=high`: 0 vulnerabilities.
- Core Tests push [48177480280](https://github.com/SalatTime/subs-tracker/actions/runs/48177480280) on `092f938`: success.
- Core Tests PR [48177492474](https://github.com/SalatTime/subs-tracker/actions/runs/48177492474) on `092f938`: success.
- PR #8 added a `LOPYRA_VERSION_NAME: '1.0.84'` display-name pin. The integration branch supersedes it with `release-version.json`, which controls both `versionName` and `versionCode` without changing applicationId or signing identity.
- Earlier feature-code run on `337c6b7`: Core Tests push [48165988862](https://github.com/SalatTime/subs-tracker/actions/runs/48165988862), PR [48166162560](https://github.com/SalatTime/subs-tracker/actions/runs/48166162560), and Android auth-patch [48166080179](https://github.com/SalatTime/subs-tracker/actions/runs/48166080179): all success. The auth-patch run applied and verified the manifest/backup patch and compiled a debug APK with no release key.

New tests:

- `tests/service-links.test.mjs`: channel aliases, URL rejection, Google/Apple/carrier/unknown routing, provider directory, custom links, stale links.
- `tests/provider-links-ui.test.mjs`: form fields, management panel wiring, no cancellation claim.
- `tests/storage.test.mjs`: schema defaults, aliases, HTTPS validation, v1 round-trip, and unsupported envelope metadata that must be ignored rather than mutate storage.
- `tests/i18n.test.mjs`: all seven locales contain channel and management copy; Arabic RTL direction remains correct.

## 7. Open gates

- Device visual check at 360 px in Arabic RTL and English, light and dark.
- Device check that external links open in the system browser and return safely to Lopyra.
- Real 1.0.80 -> 1.0.84 upgrade and backup import with legacy records.
- Play Console data-safety review of the optional channel/link fields. These fields are local-only; no network call is made by Lopyra.
- Product decision on whether the provider directory should expand. Do not add speculative providers or market claims.
