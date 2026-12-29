# Changelog

## 0.5.8 - 2026-12-26

- Add `notifications/ids` with `toNotificationId`, `isEmptyNotificationId` and `readNotificationObjectId`, the ID rules shared by the notification formatter and the native push parser.

## 0.5.7 - 2026-12-25

- Add distinct, non-verified text and alert presentation for `reasonable_belief`.

## 0.5.6 - 2026-12-09

- Reissue the required framework release cohort without contract changes.

## 0.5.5 - 2026-12-01

- Update markdown-it to 15.0.3 and the matching domain-types dependency to 0.5.5. Public APIs are unchanged.

## 0.4.17 candidate

- Reissued with the seven-package framework cohort; the offer contract update is
  documented below.
- Breaking offer contract update: `isRegD506cOffer` accepts the ordered route
  array and returns true when it contains `US_REG_D_506C`; `OfferFormatter`
  preserves canonical regulatory arrays and their order instead of projecting a
  scalar value.

## 0.4.16 candidate

- Expanded the supported Node range to `>=24.21.0`; CI remains on Node 24.21.0.

## 0.4.15 candidate

- Reissued the framework cohort with the shared UI portal-layer and exact
  dependency pins; core contracts are unchanged.

## 0.4.14 candidate

- Carries forward the ESM Lodash imports, generated Node exports, exact cohort
  dependency, and regulated identity/payment analytics redaction from 0.4.13.

## 0.4.13 candidate

- Replace CommonJS Lodash deep imports with ESM `lodash-es` imports so published TypeScript sources load without CommonJS interop in native ESM consumers.
- Pin `@global-torque/domain-types` to cohort `0.4.13` so Git-subpath installs resolve without workspace links while preserving deliberate future cohort coupling.
- Track the three generated `dist/node` entrypoints owned by `pnpm run build:node` so Git-subpath Node/VitePress consumers resolve the existing public exports.
- Extend the shared analytics body normalization policy to redact regulated identity and payment fields in event and error telemetry.

## 0.4.12 candidate

- Reissued the cohort with a side-effect-free shared CSS contract root resolver;
  release contract tests do not launch a browser.

## 0.4.11 abandoned candidate

- CI run `35574140527` and candidate run `35574298182` launched the browser
  contract before Playwright/dependency installation; no hosted candidate
  artifact, GitHub release, or npm package exists. The immutable tagged source
  ledger paired dashboard.webdevelop.biz with torque-packages sourceRevision
  `82fe93868d28682211ea21867badcdeb85879970`; no artifact or receipt escaped.

## 0.4.10 abandoned candidate

- Immutable candidate passed the absent-token npm path, but the corresponding
  pnpm strict-layout path failed with `ENOENT` for an undeclared sibling
  package; the 0.2.1 and 0.3.0 paths did not run; no registry package exists.

## 0.4.9 abandoned candidate

- Immutable candidate was superseded because the immutable release ledger
  misstated public evidence as authenticated and conflated the observed
  offer-card difference with the inferred `VHeaderBar` sibling; no registry
  package exists.

## 0.4.8 abandoned candidate

- Immutable candidate was superseded before publication after the required
  public Investor mobile offer parity gate on
  `/tahoe-e2e-fund-766pk7` found 2 differing pixels / 4 channel-level deltas
  in the offer-card shadow; source review found the same fallback defect in
  `VHeaderBar`; no registry package exists.

## 0.4.8 candidate

- Reissued the seven-package cohort with the PWA login and footer compatibility
  corrections.

## 0.4.7 abandoned candidate

- Superseded before publication after authenticated Platform desktop parity
  exposed invisible footer disclosure and copyright text; no registry package
  exists.

## 0.4.6 candidate

- Reissued the seven-package cohort with the Invest Shell geometry recovery and
  complete token compatibility characterization.

## 0.4.5 abandoned candidate

- Superseded before publication by the 0.4.6 geometry recovery.

## 0.4.5 candidate

- Reissued the seven-package cohort with the inverse-footer compatibility fix;
  core contracts and the final `price_update` removal are unchanged.

## 0.4.4 abandoned candidate

- Immutable candidate was superseded before publication; no registry package
  exists.

## 0.4.4 candidate

- Reissued the seven-package cohort after the accepted Invest Shell CSS
  contract recovery; core contracts are unchanged.

## 0.4.3 abandoned candidate

- Immutable candidate tag was retained after a successful candidate run but
  was superseded before publication by the footer-role recovery.

## 0.4.2 abandoned candidate

- Reissued the cohort with the final `price_update` removal retained.

## 0.4.1 abandoned candidate

- Immutable candidate tag was retained but not published after its browser CI
  gate lacked a Chromium installation step.

## 0.4.0 candidate

- Reissued the framework cohort for the breaking redemption domain contract;
  analytics and policy exports remain unchanged.

## 0.3.1 candidate

- Retain user, business, numeric, URL, and diagnostic analytics values while
  redacting exact known credential fields across objects, JSON, FormData, and
  URLSearchParams.
- Preserve duplicate form values, circular/binary markers, and method-specific
  request-body normalization without mutating caller data.

## 0.3.0 candidate

- Require Node `^24.21.0`; Node 22 is no longer supported.
- Upgrade Markdown to 15 and retain typed table-plugin compatibility with Markdown 14 hosts.

## 0.2.4 candidate

- Reissued the framework cohort for the dropdown SFC correction; core
  contracts remain unchanged.

## 0.2.3 candidate

- Reissued the framework cohort after the accepted cross-repository source
  reconciliation; core contracts remain unchanged.

## 0.2.2 candidate

- Reissued the framework candidate for fresh public-release validation; package APIs and runtime source remain unchanged.

## 0.2.0 candidate

- Added exact Node conditional outputs for the three pure static configuration helpers.

- Created the standalone seven-package framework workspace.
- Moved investment validation policy and schema helpers into `invest-core`.
- Kept generic UI validation and URL synchronization at public UI Kit barrels.
- Removed company social destinations from framework-owned social metadata.
