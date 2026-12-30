# Changelog

## Unreleased

- Add the notification fields that producers send: `profile.Type`, `fields.funding_type` and `fields.offer`.
- `IUser.image_link_id` also accepts `number` and `null`, which the OpenAPI `user_UserRetrieveResponse` returns.

## 0.5.8 - 2026-12-26

- Add `NotificationDestination` and `IFormattedNotification.destination`. **Breaking:** remove the unused `IFormattedNotification.buttonTo`, `objectId` and `profileId`.
- Type `IPlaidLinkExchange.accounts` as `IPlaidBankAccountSummary[]`, as in the OpenAPI `wallet_swaggerBankAccountSummary`. `mask`, `subtype` and `official_name` can be `null`.
- Notification input types match the real records. `fields.profile` is the new partial `INotificationProfile`, `fields.type` is optional, `fields.profile_id` can be a string, and `data.object_id` can be a string or missing. Code that reads these fields as complete values must check them first.
- Add optional `turnkey_policy_time` to `IEvmWalletAuthorizeStartResponse`, as in the OpenAPI `evm_WalletAuthorizationStartResponse`.

## 0.5.7 - 2026-12-25

- Add `reasonable_belief` to the accreditation status contract and expose a distinct `isAccreditationReasonableBelief` formatted-profile flag.

## 0.5.6 - 2026-12-09

- Reissue the required framework release cohort without contract changes.

## 0.5.5 - 2026-12-01

- Reissue the required framework release cohort without domain contract changes.

## 0.5.1 - 2026-12-01

- Widened Ory session identity and device metadata contracts for omitted,
  optional, and explicit-null provider metadata without changing essential
  session, identity, traits, or device identifier requirements.
- Breaking offer response update: `IOffer.valuation`, `IOffer.amount_raised`,
  and `IOffer.target_raise` are exact decimal strings.
- Breaking offer comment update: `IOfferComment` now carries its generic
  `content_type`, string `object_id`, identifier, and `author`; the former
  `user` shape and offer-specific payload identifier are removed.

## 0.4.17 candidate

- Reissued with the seven-package framework cohort and widened existing EVM
  transaction and notification DTO fields for explicit null evidence.
- Breaking offer contract update: `IOffer.reg_type`, `IOffer.offer_jurisdiction`,
  and `IOffer.offering_mode` are ordered `string[]` fields under their existing
  names. Scalar consumers must migrate; array values and order are preserved.
- Expanded `IEvmTransactionDataResponse` with nullable operation-progress
  evidence fields and exported receipt/action evidence enum types. Receipt
  execution status values are `unknown`, `success`, and `reverted`; `success`
  is the canonical accepted value.
- Added the normalized realtime `IEvmOperationProgressOverlay` contract for authenticated EVM operation notifications.

## 0.4.16 candidate

- Expanded the supported Node range to `>=24.21.0`; CI remains on Node 24.21.0.

## 0.4.15 candidate

- Reissued the framework cohort with the shared UI portal-layer and exact
  dependency pins; domain contracts are unchanged.

## 0.4.14 candidate

- Reduced `RedemptionLifecycleItem` to the read-only list fields and removed
  display, operation, finality, token-display, and operation-scope contracts.
- Preserved the business/protocol status and vault status-reason string values
  while carrying forward the cumulative 0.4.13 domain contracts.

## 0.4.13 candidate

- Added typed redemption lifecycle contracts for business and protocol status,
  vault reasons, operation finality, and exact raw-amount presentation.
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
  domain contracts and the final `price_update` removal are unchanged.

## 0.4.4 abandoned candidate

- Immutable candidate was superseded before publication; no registry package
  exists.

## 0.4.4 candidate

- Reissued the seven-package cohort after the accepted Invest Shell CSS
  contract recovery; domain contracts are unchanged.

## 0.4.3 abandoned candidate

- Immutable candidate tag was retained after a successful candidate run but
  was superseded before publication by the footer-role recovery.

## 0.4.2 abandoned candidate

- Reissued the cohort with the final `price_update` removal retained.

## 0.4.1 abandoned candidate

- Immutable candidate tag was retained but not published after its browser CI
  gate lacked a Chromium installation step.

## 0.4.0 candidate

- Make redemption status required with the canonical five-value status union.
- Remove `pricing_status` and `priced_request_effect_id` from redemption
  contracts.
- Export the canonical redemption digest helper and fixtures.

## 0.3.1 candidate

- Reissued the uniform framework cohort for the telemetry and request-context
  updates; domain contracts and source exports remain unchanged.

## 0.3.0 candidate

- Require Node `^24.21.0`; Node 22 is no longer supported.
- Preserve source exports and domain contracts with the upgraded framework cohort.

## 0.2.4 candidate

- Reissued the framework cohort for the dropdown SFC correction; domain
  contracts remain unchanged.

## 0.2.3 candidate

- Reissued the framework cohort after the accepted cross-repository source
  reconciliation; domain contracts remain unchanged.

## 0.2.2 candidate

- Reissued the framework candidate for fresh public-release validation; package APIs and runtime source remain unchanged.

## 0.2.0 candidate

- Created the standalone seven-package framework workspace.
- Moved investment validation policy and schema helpers into `invest-core`.
- Kept generic UI validation and URL synchronization at public UI Kit barrels.
- Removed company social destinations from framework-owned social metadata.
