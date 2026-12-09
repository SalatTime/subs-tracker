# Optional cloud differentiators — 1.0.84 evaluation

**Status:** DEFERRED. No cloud feature is implemented in 1.0.84.
**Decision rule:** a cloud differentiator is only eligible if it is genuinely free, privacy-preserving, opt-in, encrypted, and offline-first. Anything that needs a paid service, an always-on account, analytics, bank linking, or a remote AI API is rejected.

## What was evaluated

| Option | Free | Privacy-preserving | Opt-in | Encrypted | Offline-first | Decision |
| --- | --- | --- | --- | --- | --- | --- |
| Manual encrypted backup file | Yes | Yes, local file only | Yes | Yes, client-side | Yes | **Eligible future increment, not 1.0.84** |
| User-chosen folder sync (Android SAF / iOS Files) | Yes, OS feature | Yes, no Lopyra server | Yes | Yes, if the file format is encrypted | Yes, local folder | **Deferred: needs a native folder-picker plugin and conflict rules** |
| Self-hosted WebDAV / Nextcloud | User pays for their own server | Data stays on the user's server | Yes | Only with client-side encryption | Partial | **Deferred: credentials, certificate handling and support burden** |
| Peer-to-peer local transfer (QR/WebRTC) | Yes | Yes, direct device-to-device | Yes | Yes, if paired and encrypted | Yes | **Deferred: native networking and pairing security are not in this release** |
| Firebase / Supabase / hosted sync | Free tier is not a durable guarantee | No, third-party data processor | Possible | At rest only, not end-to-end by default | No | **Rejected: violates the no-cloud/no-Firebase constraint** |
| Google Drive appdata sync | Yes with a Google account | Google-hosted; broad OAuth surface | Possible | Provider-side, not end-to-end | No | **Rejected for 1.0.84: cloud dependency and account scope** |
| Bank / card linking | No | No | Possible | Provider-dependent | No | **Rejected: out of scope and high risk** |
| Remote AI insights | No durable free tier | No, prompts leave the device | Possible | Provider-dependent | No | **Rejected: remote AI APIs are forbidden** |
| Analytics / crash SDKs | Free tiers exist | No, telemetry leaves the device | Not acceptable as default | No | No | **Rejected: no trackers** |

## Why 1.0.84 stays local

- The shipped app stores subscriptions, budget and locale on the device and exports a user-controlled JSON backup.
- Google sign-in is identity-only. The profile and avatar may contact Google; subscriptions and budget are not uploaded.
- There is no sync backend, no account database, no Firebase project and no paid dependency.
- Adding any of the eligible options above needs a separate design for key management, conflict resolution, migration and device QA. None of that can be honestly claimed in 1.0.84.

## Smallest safe follow-up

If the owner wants a differentiator after 1.0.84, the smallest privacy-preserving increment is an **optional passphrase-encrypted export file** with the existing manual export/import flow. It adds no server, no account, no tracker and no recurring cost. It still needs a format version, KDF parameters, recovery guidance, migration tests and device QA before it can ship.
