# PR and branch archive — 2026-12-26

## Result of the cleanup

- Open Draft PRs before cleanup: 24.
- Open PRs after cleanup: **one — PR #37**, the selected Red Orbit / donut-first implementation.
- Closed without merging: 23 older, stacked, or competing Draft PRs listed below.
- No changes were made to `main`; no PR was merged.
- Closing a PR does not delete its head branch or erase its commit history. The branches remain available for recovery.

## Closed PRs

| PR | Previous head branch | Previous base branch | Reason archived |
|---:|---|---|---|
| #36 | `ux/lopyra-home-side-list-final` | `work/lopyra-ci-qa-gates` | Competing side-list UI; not the selected donut-first UI. |
| #35 | `ui-stitch-apk` | `ui-modern` | Superseded Stitch side-list iteration. |
| #34 | `ui-modern` | `ui-card-layout` | Superseded side-list redesign, stacked on another UI draft. |
| #33 | `ui-card-layout` | `main` | Earlier card/7-day-strip design, superseded by PR #37. |
| #32 | `design/lopyra-trackizer-experience` | `ui/framework7` | Framework7/Trackizer visual experiment. |
| #31 | `ui/framework7` | `main` | Framework7 shell experiment; not the selected architecture. |
| #30 | `work/lopyra-ci-qa-gates` | `work/lopyra-completion-readiness` | Large QA workflow stacked on older UI/auth branches; preserve as reference, rebuild only the needed gates on the canonical path. |
| #29 | `work/lopyra-completion-readiness` | `fix/lopyra-google-return-diagnostic` | Backup/privacy/release-doc follow-up stacked on old auth/UI work; preserve for selective future porting. |
| #28 | `fix/lopyra-google-return-diagnostic` | `ux/lopyra-framework7-modern-simple` | Google fallback patch stacked on old Framework7 UI; preserve for auth investigation, not as the integration base. |
| #27 | `ux/lopyra-framework7-modern-simple` | `integration/lopyra-ui-auth` | Older customer UI path, superseded. |
| #22 | `integration/lopyra-ui-auth` | `design/lopyra-yellow-black-direct` | Earlier combined UI/auth candidate, superseded by PR #37 and the focused auth investigation. |
| #20 | `experiment/framework7-lopyra` | `design/lopyra-yellow-black-direct` | Framework7 prototype branch. |
| #18 | `design/lopyra-yellow-black-direct` | `design/lopyra-orange-shift-figma` | Old visual system. |
| #17 | `design/lopyra-orange-shift-figma` | `design/lopyra-orange-black` | Old visual system. |
| #16 | `design/human-crafted-lopyra` | `feat/orbit-finance-ui` | Rejected visual direction. |
| #14 | `docs/ai-workflow-policy-lopyra` | `feat/orbit-finance-ui` | Old stacked AI policy draft; its useful rules are consolidated into root `AGENTS.md`. |
| #12 | `feat/orbit-finance-ui` | `design/orbit-finance-redesign` | Earlier Pocket Atlas/Orbit design stack. |
| #10 | `design/orbit-finance-redesign` | `integration/lopyra-1.0.84-candidate` | Unselected design brief. |
| #9 | `integration/lopyra-1.0.84-candidate` | `hardening/1.0.84-release-gates` | Old 1.0.84 integration stack; not a canonical baseline. |
| #8 | `feature/provider-management-links` | `hardening/1.0.84-release-gates` | Optional provider-management feature; preserve for later product review. |
| #7 | `feature/ui-spending-snapshot` | `hardening/1.0.84-release-gates` | Optional spending UI feature; not required for the selected scope. |
| #6 | `hardening/auth-native-registry` | `hardening/1.0.84-release-gates` | Native auth lifecycle experiment requiring device QA; preserve for reference. |
| #5 | `hardening/1.0.84-release-gates` | `main` | Older release hardening candidate; do not use without a fresh release audit. |

## Duplicate branch pointers

These branch names point to identical commit SHAs and are redundant refs (the commits are not duplicated):

| Commit SHA | Branches |
|---|---|
| `e10ae53b3ec082b1a21ddd2b706d6957aa837518` | `design/lopyra-copilot-pass`, `feat/orbit-finance-ui` |
| `72274db50b08e2daf06176567740709783b3ba3f` | `design/lopyra-orange-shift-figma`, `design/lopyra-yellow-black` |
| `c71afa431b36597215c9b6d23aec47c161105767` | `design/lopyra-trackizer-inspired-black-yellow`, `design/lopyra-yellow-black-direct`, `experiment/framework7-lopyra-oh2` |
| `86b4e8dae51b504f9bc2bde4597dbbf34e8a8fa3` | `experiment/framework7-lopyra`, `experiment/framework7-lopyra-redesign` |
| `c0e83c643c606b6498e93b1b6d62a59df236a830` | `ui-modern`, `ui-stitch-final` |
| `c71b35f62e0e1832bdac5b8a023b54f2f01a7b86` | `ux/lopyra-simple-home-side-list`, `work/lopyra-completion-readiness` |
| `54823cea6a443b68c43618ea55bff7920768d2bd` | `work/lopyra-ci-qa-gates`, `work/lopyra-side-panel-experience` |

## Branch cleanup limitation

The connected GitHub tools available for this task support reading branches and creating/updating refs, but do not expose a branch-delete action. Therefore the 45 refs visible after this cleanup have **not** been deleted. Delete only the obsolete branch pointers after checking that no open PR, active CI run, or unique unmerged commit still depends on them. Duplicate-SHA groups are the safest first candidates for manual deletion (keep one ref per SHA). Do not delete `main`, `ui-one-page`, `engineering-cleanup`, `android-persistent-signing`, `phase-2-core`, or `phase-2-backup-import` as part of this archive pass.
