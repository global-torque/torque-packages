# Changelog

## 0.5.8 - 2026-12-26

- Reissue the required framework release cohort without contract changes.

## 0.5.7 - 2026-12-25

- Added an optional `force` flag to `fetchObjectTree` to request HTTP cache revalidation.

## 0.5.6 - 2026-12-09

- Reissue the required framework release cohort without contract changes.

## 0.5.5 - 2026-12-01

- Reissue with the dependency-maintenance cohort and matching internal dependencies. Public APIs are unchanged.

## 0.5.1 - 2026-12-01

- Uses the verified `@global-torque/sdk` 0.6.2 GitHub Release archive.

## 0.4.17 candidate

- Reissued with the seven-package framework cohort; the offer read-contract
  update is documented below.
- Breaking offer read-contract update: canonical `reg_type`,
  `offer_jurisdiction`, and `offering_mode` values are ordered arrays. The
  temporary SDK/Tahoe read boundary copies valid arrays, converts legacy
  non-empty scalar values to singleton arrays and missing properties to empty
  arrays, and rejects malformed arrays, empty scalars, and other scalar/object
  values. Only its private legacy-validator projection may use the first scalar;
  returned values remain arrays. It is transitional compatibility, not SDK/Tahoe
  activation.

## 0.4.16 candidate

- Expanded the supported Node range to `>=24.21.0`; CI remains on Node 24.21.0.
- Added `fetchMyObjectTree` for the authenticated `/auth/objects/my` filer
  tree, with recursive envelope validation and request cancellation.

## 0.4.15 candidate

- Reissued the framework cohort with the shared UI portal-layer and exact
  dependency pins.
- Moved to `@global-torque/sdk` 0.5.0 from its GitHub release tarball. Eligible
  `ApiClient` POST requests now send the SDK default `Idempotency-Key` header.
  The README section "Default idempotency keys" describes which POST requests
  get the default key. Added the `ApiClient` option `defaultIdempotencyKeys`,
  which defaults to `true`. `createInvestDataApiClient('kratos')` turns it off,
  because the Kratos CORS rules reject the header.

## 0.4.14 candidate

- Reduced the validated redemption lifecycle list decoder to the read-only
  response fields, ignoring removed display and operation payloads.
- Carries forward the offline-aware lifecycle client, Vault lifecycle access,
  and exact-string redemption operations from the 0.4.13 cohort.

## 0.4.13 candidate

- Added a validated, offline-aware redemption lifecycle client with explicit
  network/cache source and synchronization metadata.
- Extended the Vault facade with lifecycle access and exact-string
  redemption, fulfillment, claim, and signing-payload operations.
- Reissued the framework cohort with the shared SDK-backed analytics adapter
  and truthful mutation telemetry contracts.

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
  data contracts and the final `price_update` removal are unchanged.

## 0.4.4 abandoned candidate

- Immutable candidate was superseded before publication; no registry package
  exists.

## 0.4.4 candidate

- Reissued the seven-package cohort after the accepted Invest Shell CSS
  contract recovery; data contracts are unchanged.

## 0.4.3 abandoned candidate

- Immutable candidate tag was retained after a successful candidate run but
  was superseded before publication by the footer-role recovery.

## 0.4.2 abandoned candidate

- Reissued the cohort with the final `price_update` removal retained.

## 0.4.1 abandoned candidate

- Immutable candidate tag was retained but not published after its browser CI
  gate lacked a Chromium installation step.

## 0.4.0 candidate

- Consume the breaking redemption contract without pricing-field projection or
  transitional response fallback.
- Preserve protocol state and the explicit redemption status axis through the
  Vault client.

## 0.3.1 candidate

- Share the selective analytics normalization policy with API client error
  metadata, retaining useful request context while masking credentials.
- Sanitize compatibility URLs and diagnostic headers without discarding bounded
  protocol response bodies or SDK read compatibility behavior.

## 0.3.0 candidate

- Require Node `^24.21.0`; Node 22 is no longer supported.
- Preserve data contracts with the upgraded framework cohort.

## 0.2.4 candidate

- Reissued the framework cohort for the dropdown SFC correction; data
  contracts remain unchanged.

## 0.2.3 candidate

- Reissued the framework cohort after the accepted cross-repository source
  reconciliation; data contracts remain unchanged.

## 0.2.2 candidate

- Reissued the framework candidate for fresh public-release validation; package APIs and runtime source remain unchanged.

## 0.2.0 candidate

- Created the standalone seven-package framework workspace.
- Moved investment validation policy and schema helpers into `invest-core`.
- Kept generic UI validation and URL synchronization at public UI Kit barrels.
- Removed company social destinations from framework-owned social metadata.
