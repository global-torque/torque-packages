# Invest Features

Public feature API for app-owned investment routes.

`@global-torque/invest-features` exposes reusable feature components,
widgets, stores, composables, and contracts that route pages compose from
`apps/dashboard` and `apps/invest`.

The package is the stable app-facing feature API. Its reusable implementations
are owned here or re-exported from a lower package; the former compatibility
package has been retired.

Open-ended offer details render `latest_finalized_nav.nav_usdc_raw` as a dedicated USDC NAV block using the fixed six-decimal NAV contract, independent of the asset token metadata. The presentation includes a normalized ISO timestamp when `valuation_as_of` is valid and is regenerated with each package cohort that changes this contract.

Session refresh displays the active session email as read-only text and confirms it with the existing password. Authentication errors leave the compact dialog available for retry.

Password login preserves local return paths and absolute HTTP(S) return URLs within the application's configured Dashboard origin and mount. Dashboard URLs with credentials or a different origin, port, or mount fall back to the existing profile destination. Invitation returns keep precedence.

## Ownership

- Dashboard and public invest route-level `View*.vue` pages live in apps.
- Reusable domain-aware feature UI, stores, composables, and ViewModels may be
  exported here when apps need stable public entry points.
- Extracted domain-aware widgets are re-exported from
  `@global-torque/invest-widgets`; feature barrels should not reintroduce
  widget implementations.
- App-specific route tables, layouts, redirects, and final page composition stay
  in the owning app.
- Static/public route pages such as contact, terms, resource-center, KYC,
  authentication, and offer-detail views are app-owned; there is no
  `@global-torque/invest-features/static` route-page facade.
- Profile formatting exposes `isAccreditationReasonableBelief` separately from
  `isAccreditationApproved`; reasonable belief never implies verified status.

## Public Subpaths

- `.`
- `./accreditation`
- `./auth`
- `./dashboard`
- `./kyc`
- `./lifecycle`
- `./notifications`
- `./notifications/model`
- `./offers`
- `./profiles`
- `./wallet`

Widget exports in `./accreditation`, `./kyc`, `./notifications`, `./profiles`,
and `./wallet` come from `@global-torque/invest-widgets`.

## User reads

`useRepositoryProfiles().getUser(options)` runs one read at a time:

- Plain reads that start before any user is loaded share the running request, so a page load fetches `/auth/user` once.
- Any other read during a running one starts after it. Waiting reads with the same options share one request.
- A user or profile write during a read makes that read fetch again.
- After `resetAll`, an earlier read writes nothing. A read that still waits fails without a request.
- Each request fails after 30 seconds, so a hung one cannot hold the next forever. A read that sends more than one request, after a write or a network retry, can take longer.

`background: true` refreshes an already loaded user without raising the shared page-loading flag. Initial loads still raise it. `preserveDataOnError: true` keeps the loaded user when the read fails. `authoritative: true` skips the browser and offline caches. Avatar workflows use their own loading state while confirming the new image reference.

## Notification list

`useNotifications()` owns the notification list:

- `loadAll()` loads the list and rejects on failure. A call during a load returns the rows of one more load that starts after it. If all rows are marked as read during a load, that load fetches again. Each request fails after 30 seconds.
- `loadData()` loads the list only when a signed-in user has no loaded list, no load runs, and the last load did not fail.
- `retryLoad()` loads the list again after a failure and keeps the error in `getAllState`.
- `isListLoaded` is true once an answer is applied. A live notification alone does not set it.
- `isLoadFailed` is true when the last load failed and there are no loaded rows to show.
- `formattedNotifications` is read-only and computed from `getAllState.data`. Change rows with `updateNotificationsData`, `markAsReadById` and `markAllAsRead`.

## Runtime notification contract

`updateNotificationsData` receives a parsed `INotification` from the runtime,
not a raw transport string, and keeps the canonical-share field guard. Matching notification
IDs replace the existing row, and internal notifications remain outside the
visible feed and unread count.

## Notification destinations

`NotificationFormatter` picks one `destination` per notification, such as
`profile.wallet` with its `profileId`. `buttonHref` is built from that
destination. A host can pass `resolveNotificationHref` to
`installInvestmentFeatureLifecycle`, so its router builds the URL, including
the native push fallback link. Without a resolver, or when it returns nothing
or throws, the configured app links are used. A destination without a valid ID is `notifications`.

## Notification table composition

`VNotificationTable` accepts optional `row-actions` and `after-row` slots.
Both receive `{ item: IFormattedNotification }`. `row-actions` renders in the
item action area. `after-row` renders immediately after that item row. Its
consumer must provide one complete `TableRow` with one `TableCell` using
`colspan="2"`. Small notification tables do not render either slot.

## Offer regulatory arrays

The `./offers` repository and its `invest-core` formatter consume the canonical
`IOffer` regulatory arrays and preserve their values and order through cache
signatures, repository state, and formatted offers. Investor eligibility stays
an independent field and is not derived from the selected routes. SDK/Tahoe
activation and consumer rollout remain separate from this package source.

Offer comments use `GET /public/comment` with the generic `offer.offer` target
and post the same target to `/auth/comment`. The repository validates the
returned author-bearing DTO before publishing comment state. Successful posts
clear the form but do not reload the public list while moderation is pending.

## Boundary Rules

- Do not export route-level page components from this package.
- Do not import apps, app aliases, app route tables, VitePress config, or
  app-owned assets.
- Do not read `import.meta.env` directly.
- Keep package dependency direction acyclic; use runtime ports rather than
  application imports for reusable coordination.
- Do not restore compatibility aliases, private deep exports, or dependencies
  on the retired common package.

## Example

```ts
import {
  DashboardSummary,
  DashboardTabTypes,
} from '@global-torque/invest-features/dashboard';
```
