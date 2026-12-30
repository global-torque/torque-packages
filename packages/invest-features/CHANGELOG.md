# Changelog

## Unreleased

- The notification list shows a failed first load with a retry, keeps its rows during a refresh, and loads fully when a live notification comes first. Live updates and reads that happen during a load are kept. `useNotifications()` adds `isListLoaded`, `isLoadFailed` and `retryLoad`, and `formattedNotifications` is now read-only.
- `loadAll` and `useRepositoryProfiles().getUser` run one request at a time. A call during a request gets one more request that starts after it, and waiting calls share it. Only plain user reads before any user is loaded share the running request. A user or profile write during a user read makes it fetch again, and so does "mark all as read" during a list load. Each request now fails after 30 seconds.
- `loadData` no longer loads an empty list again after it was loaded.

## 0.5.8 - 2026-12-26

- `useRepositoryProfiles().getUser` shares one request between plain reads that start before any user is loaded, so a page load fetches `/auth/user` once. A read after a user or profile change never joins an older one. Reads after the user is loaded still always fetch.
- Notifications choose one typed `destination` and build `buttonHref` from it. A host can pass `resolveNotificationHref` to `installInvestmentFeatureLifecycle` to build the URL from its own routes; other hosts keep the configured links. The profile comes from the nested profile or `profile_id`; a wallet or investment ID is no longer used as a profile ID, and a malformed or conflicting profile ID opens Notifications. The object ID is read from `fields.object_id`, or from `data.object_id` when `fields` has none. When either one is malformed or the two differ, an action that takes its ID from them opens Notifications. **Breaking:** `buttonTo`, `objectId` and `profileId` are removed from formatted notifications. Use `buttonHref` for the link, and check `destination.name` before reading its `params`:

  ```ts
  // Before
  open(item.buttonTo);
  if (item.isNotificationInvestment) load(item.profileId, item.objectId);

  // After
  open(item.buttonHref);
  if (item.destination.name === 'investment.timeline') {
    load(item.destination.params.profileId, item.destination.params.id);
  }
  ```
- Notification actions use the object ID as the profile ID only when `data.obj` is `profile`, and open Notifications when it conflicts with the named profile. The notifications cache also reformats a record when `data.obj` or `data.object_id` changes, and View All links through the host destination resolver.
- The notification button text follows the destination. A profile record of a new user says "See More Details" and opens Account, and a button that opens Notifications says "More Info", also for documents.

## 0.5.7 - 2026-12-25

- Format `reasonable_belief` profiles with a distinct status flag while keeping `isAccreditationApproved` false.

## 0.5.6 - 2026-12-09

- Feature stores use the runtime `withActionState`, so the newest request wins in the feature repositories that use it. The offer store shares one in-flight request between identical `getOffers` and `getOfferOne` calls and drops its manual comment request counter.
- `useRepositoryAuth().getSession` handles a 401 inside the request, so only the newest session read can mark the user signed out. Accreditation `getAll` applies offline metadata only for the newest read.
- `resetAll` in the auth repository and the notifications store, and `resetProfileData` in the profiles store, stop requests still in flight from writing the previous user's data.
- Preserve configured Dashboard return URLs after password login, including query and hash, while retaining invitation precedence and local-return validation.

## 0.5.5 - 2026-12-01

- Update markdown-it to 15.0.3, uuid to 14.0.3, matching framework dependencies, and development tooling. Public APIs are unchanged.

## 0.5.2 - 2026-12-01

- Add an optional background user refresh so avatar confirmation does not replace unrelated page content with loading skeletons.

## 0.5.0 - 2026-11-27

### Breaking

- `updateNotificationsData` now receives parsed `INotification` objects instead
  of raw transport strings. The notification store retains canonical-share field
  validation, ID replacement, and the internal-feed boundary.

### Changed
- `VNotificationTable` now accepts additive `row-actions` and `after-row`
  slots with an `IFormattedNotification` item scope. Small tables suppress both
  slots. `after-row` consumers provide their complete two-column table row.
- Session refresh displays the active session email as read-only text and
  confirms it with the existing password, keeping the compact dialog available
  for retry after authentication errors.
- Offer comments use the generic `offer.offer` target and validate public and
  create response DTOs before state succeeds. Posted comments clear the form
  without reloading the moderation-filtered public list.

## 0.4.17 candidate

- Reissued with the seven-package framework cohort; the offer contract update is
  documented below.
- Breaking offer contract update: the `./offers` repository and formatter path
  consume and preserve ordered `reg_type`, `offer_jurisdiction`, and
  `offering_mode` arrays under their existing names. Investor eligibility remains
  independent and is not route-derived; SDK/Tahoe activation and rollout are
  separate concerns.
- Center the semantic investment profile type heading and its Individual, Entity,
  and Trust chooser cards.
- Normalize same-app KYC navigation against the router history base to avoid
  duplicate dashboard path segments while preserving query and redirect values.

## 0.4.16 candidate

- Expanded the supported Node range to `>=24.21.0`; CI remains on Node 24.21.0.

- Requires `@global-torque/ui-kit` 0.4.0 and `@global-torque/ui-primitives`
  0.2.0, which are GitHub release tarballs. UI Kit 0.4.0 pins ui-primitives
  0.2.0 exactly, so consumers need a pnpm override that maps
  `@global-torque/ui-primitives` to the 0.2.0 tarball.
- Imports `toast` from `vue-sonner`, now a direct dependency, because the
  ui-primitives `./sonner` entry no longer exports it.
- Offer details set the line tab variant on `TabsList`, because
  `VUrlSyncedTabs` no longer accepts a variant. The pill and line tab lists
  scroll horizontally with a hidden scrollbar again, so the tabs no longer
  overflow narrow phones.
- `OffersDocuments` and `VNotificationTable` show the ui-kit default search
  and clear icons. The custom icon pairs depended on the removed
  `invest-shell` `components.css`.
- The floating offer details button sits at z-index 40, below the
  ui-primitives overlays at `z-50`.
- Components read the shadcn variables directly instead of the removed
  `invest-shell` `geometry.css` roles. Auth forms use `--shadow-lg`, and the
  notification header, badge and active tab and the offer side card use
  `--shadow-sm`.
- Removed the `--ui-*` hooks. Each rule keeps its former fallback value.
- Removed the alternate icons that only the removed hooks could show: the
  filled password icons in the log-in and sign-up forms, the filled sign-up
  checkbox mark, the second notification sheet close icon and the second
  notification filter icon.
- The offer details tab panels start 40px under the tabs again, because the
  ui-primitives 0.2.0 `TabsContent` has no top padding. Tab panels nested
  inside them are unchanged.
- The inline offer details side card (below 980px) sets its own top margin:
  40px, and 24px below 768px. It no longer uses `is--margin-top-40` with an
  `!important` override, which stopped working once the `invest-shell` styles
  moved into the `base` layer. The desktop side card is unchanged.

## 0.4.15 candidate
- Reissued the feature cohort against the published UI package pair while the
  Invest Shell carries the removable shared portal-layer bridge.

## 0.4.14 candidate

- Reissued the cumulative 0.4.13 feature cohort, including finalized NAV cache
  selection, fixed six-decimal USDC presentation, and exact package pins.

## 0.4.13 candidate

- Refresh finalized NAV cache selection for offer details and render finalized
  USDC NAV with the fixed six-decimal contract in a dedicated responsive
  semantic block, preserving pending and malformed-record behavior.
- Pin internal investment-package dependencies to the exact published cohort so Git subpath consumers can install the package without workspace resolution; regenerate these pins with each cohort release.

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
  feature contracts and the final `price_update` removal are unchanged.

## 0.4.4 abandoned candidate

- Immutable candidate was superseded before publication; no registry package
  exists.

## 0.4.4 candidate

- Reissued the seven-package cohort after the accepted Invest Shell CSS
  contract recovery; feature contracts are unchanged.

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
  feature ViewModels consume the new status axis through public exports.

## 0.3.1 candidate

- Capture demo-account credentials and the default redirect at provider setup so
  availability and authentication use one stable configuration snapshot.
- Preserve explicit redirect query parameters and the existing auth/session,
  loading, and error handling behavior.

## 0.3.0 candidate

- Require Node `^24.21.0`; Node 22 is no longer supported.
- Upgrade Markdown and VueUse integrations; support Pinia 3 and 4 through public package exports.
- Colour and shadow values now resolve through shared role variables instead of
  ending in a fixed value. 138 declarations across 52 files in this package,
  `@global-torque/invest-shell` and `@global-torque/invest-widgets` are affected.
- Those roles are defined by `@global-torque/invest-shell` in
  `styles/geometry.css`, which reads its primitives from
  `@global-torque/design-tokens`. This package does not depend on
  `@global-torque/invest-shell`, so a host that installs it alone must load
  `@global-torque/design-tokens/css` and then
  `@global-torque/invest-shell/styles/geometry.css` itself, before its own
  styles. A host that sets the matching `--ui-*` override hook keeps its value
  for that declaration. Where neither the hook nor both stylesheets are present,
  the declaration resolves to no value: colours inherit and shadows are not
  painted.

## 0.2.4 candidate

- Reissued the framework cohort for the dropdown SFC correction; feature
  contracts remain unchanged.

## 0.2.3 candidate

- Reissued the framework cohort after the accepted cross-repository source
  reconciliation; feature contracts remain unchanged.

## 0.2.2 candidate

- Reissued the framework candidate for fresh public-release validation; package APIs and runtime source remain unchanged.

## 0.2.0 candidate

- Created the standalone seven-package framework workspace.
- Moved investment validation policy and schema helpers into `invest-core`.
- Kept generic UI validation and URL synchronization at public UI Kit barrels.
- Removed company social destinations from framework-owned social metadata.
