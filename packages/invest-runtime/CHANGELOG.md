# Changelog

## Unreleased

- A native push is read only by its `data.notification_id`. A tap opens the inbox with that ID, and without a valid one the inbox itself. A push in the open app calls `refreshNotifications`, and the Android message does not wait for it. **Breaking:** remove `parseNativePushNotificationPayload`, `getForegroundPushHandling`, `NativePushPayloadParseResult`, `RuntimeNotificationLike` and `RuntimeNotificationsAdapter.formatNotificationHref`. `resolveNativePushTapHref` now takes the push and the inbox URL.
- **Breaking:** remove `ensureInvestmentsLoaded`, `hasInvestment`, `getCurrentInvestmentId`, `isCurrentInvestmentComplete`, `clearCurrentInvestment` and `loadInvestment` from `RuntimeInvestmentAdapter`. No package calls them.

## 0.5.8 - 2026-12-26

- `useProfilesStore` logs out only when loading the user returns 401 or 404 (user not found). A server, network or other HTTP error no longer signs the user out.
- Type the `loadUserProfiles` and `loadInvestment` adapter ports as `Promise<unknown>`. Their callers only await them, so hosts can return their repository calls without a cast.
- The native push parser rejects a full record when its own `id` or an object ID is malformed, such as `"0123"`, or when `data.object_id` and `fields.object_id` differ. The result keeps such a record in `unverifiedRecord`. `resolveNativePushTapHref` routes a tap: a rejected record, or one that names no screen, is looked up in the inbox by a valid `notification_id`, unless that ID names another record; without one the tap opens what the inbox button opens.
- `RuntimeWalletSettingsModel.createLinkExchangeState` accepts a `null` account `mask`, as the wallet API can return it.

## 0.5.7 - 2026-12-25

- Forward the notification ID from Firebase and Android local taps to the authenticated notifications page. Preserve existing full-notification destinations.

## 0.5.6 - 2026-12-09

- `withActionState` keeps only the newest call's result on each state ref, so a late older response or error no longer overwrites newer data. Callers still receive their own result or error. Adds the `responseHeaders` option for offline hydration metadata, `invalidateActionState`, and in-flight invalidation in `createRepositoryStates().resetAll()`.

## 0.5.5 - 2026-12-01

- Update uuid to 14.0.3, compatible transitive dependencies, and the development test toolchain. Native plugin versions and public APIs are unchanged.

## 0.5.3 - 2026-12-01

- Expose the optional `background` user-refresh field through `RuntimeProfileRepositoryStore.getUser`, matching the feature repository and restoring typed host consumption.

## 0.5.1 - 2026-12-01

### Changed

- Native push enrollment preserves explicit consent, `alarm: false`, bundled
  notification suppression, current-session cleanup, and truthful setup or
  subscription failures while passing parsed notifications to the existing
  adapter contract.
- Uses the verified `@global-torque/sdk` 0.6.2 GitHub Release archive for the
  existing WebSocket transport.

## 0.5.0 - 2026-11-27

### Breaking

- `RuntimeNotificationsAdapter.updateNotificationsData` now receives a parsed
  `INotification`. WebSocket routing validates canonical share fields before
  handing the object to feature adapters, while those adapters retain their
  own validation for native-push entry paths.

### Changed

- `./websockets` now uses one lazy `@global-torque/sdk/websocket` client per
  runtime store. The SDK owns native connection attempts, bounded retry,
  heartbeat, JSON parsing, and transport cleanup. The runtime supplies its URL,
  session/offline retry predicate, browser lifecycle, parsed-notification
  routing, and terminal store cleanup without a second retry or heartbeat loop.
- Filer model notification ingestion retains loaded filer trees and invalidation
  versions. It records normalized notification fields only. Explicit filer
  invalidation and initial reads remain unchanged, and model notification
  ingestion does not start a business-data read.

## 0.4.17 candidate

- Android foreground push display now rechecks local notification permission,
  uses non-exact immediate notifications, and ignores stale receipts after
  logout or reinstall.
- Native push enrollment now stays inert without its configured authenticated subscription callback, distinguishes setup and subscription failures from OS permission denial, and exposes readonly linkage state for host retry presentation.
- `usePwaTelemetry` now supports lifecycle-only options for update, offline, and
  service-worker telemetry. Install telemetry still requires the complete install
  option group.
- The shared shell no longer mounts `usePwaInstallPrompt` from its status stack,
  leaving browser `beforeinstallprompt` behavior native until a host opts in.
- Reissued with the seven-package framework cohort. 0.4.17 widens existing EVM
  transaction and notification DTO fields for explicit null evidence, adds
  `IEvmOperationProgressOverlay`, and exposes `latestEvmOperationSnapshot`
  through the public `./websockets` store.
- Publish validated canonical `evm_operation` realtime snapshots while preserving notification adapters, invalidations, reconnect behavior, and legacy alias invalidation.
- Accept provider-shaped nullable receipt evidence and normalize receipt block hashes, token tickers, raw amounts, and pending evidence statuses.
- Accept only the canonical receipt execution status values `unknown`, `success`, and `reverted`; `success` is the accepted provider status.

## 0.4.16 candidate

- Expanded the supported Node range to `>=24.21.0`; CI remains on Node 24.21.0.
- Added the separately invalidated authenticated account filer-tree resource
  to the public filer runtime model.

## 0.4.15 candidate

- Reissued the framework cohort with the shared UI portal-layer and exact
  dependency pins.
- Moved to `@global-torque/sdk` 0.5.0 from its GitHub release tarball. Eligible
  POST requests from context-owned clients now send the SDK default
  `Idempotency-Key` header. The invest-data README section
  "Default idempotency keys" describes which POST requests get the default key.
  `createApiClient('kratos')` turns the default off, because the Kratos CORS
  rules reject the header. `createApiClientForBaseUrl` keeps its signature and
  the default.

## 0.4.14 candidate

- Carries forward the public `createSdkAnalyticsAdapter` factory for wiring
  context-owned SDK analytics into runtime event and error reporting.
- Carries forward shared analytics body normalization and regulated-field
  redaction from the 0.4.13 cohort.

## 0.4.13 candidate

- Add the public `createSdkAnalyticsAdapter` factory so hosts can connect the
  application-context analytics SDK resource to runtime event and error
  reporting without app-local transport duplicates.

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
  runtime contracts and the final `price_update` removal are unchanged.

## 0.4.4 abandoned candidate

- Immutable candidate was superseded before publication; no registry package
  exists.

## 0.4.4 candidate

- Reissued the seven-package cohort after the accepted Invest Shell CSS
  contract recovery; runtime contracts are unchanged.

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
  runtime context and telemetry exports remain unchanged.

## 0.3.1 candidate

- Preserve useful URL, fragment, user, and diagnostic context in analytics and
  reported-error telemetry while redacting known credential fields.
- Keep the internal error envelope bounded for deduplication and transport,
  while sharing core body normalization with runtime analytics events.

## 0.3.0 candidate

- Require Node `^24.21.0`; Node 22 is no longer supported.
- Upgrade VueUse to 15 and adapt the WebSocket heartbeat scheduler while preserving its 60-second cadence. Support both Pinia 3 and 4.

## 0.2.4 candidate

- Reissued the framework cohort for the dropdown SFC correction; runtime
  contracts remain unchanged.

## 0.2.3 candidate

- Reissued the framework cohort after the accepted cross-repository source
  reconciliation; runtime contracts remain unchanged.

## 0.2.2 candidate

- Reissued the framework candidate for fresh public-release validation; package APIs and runtime source remain unchanged.

## 0.2.0 candidate

- Added the exact Node conditional output for the pure PWA policy helper.

- Created the standalone seven-package framework workspace.
- Moved investment validation policy and schema helpers into `invest-core`.
- Kept generic UI validation and URL synchronization at public UI Kit barrels.
- Removed company social destinations from framework-owned social metadata.
