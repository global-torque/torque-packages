# Changelog

## 0.5.6 - 2026-12-09

- `withActionState` in `invest-runtime` accepts only the newest request for each state, and resets stop in-flight requests from writing. `invest-features` stores use the same helper, and the offer store shares identical in-flight reads.
- Reissue all seven packages because the tag workflow requires a matching cohort.

## 0.5.5 - 2026-12-01

- Accept the compatible dependency updates from PRs #33, #34, #35, #37, #38, #42, #43, and #44. The final lockfile resolves Happy DOM 21.0.4, re2js 2.10.0, undici 8.14.0, Vite 8.4.0, markdown-it 15.0.3, glob 13.0.7, source-map-js 1.3.0, and brace-expansion 5.1.2.
- Update the development Vue/compiler/renderer cohort to 3.5.46, plugin-vue to 6.0.11, vue-tsc to 3.3.14, and Vitest to 5.0.5. Update uuid to 14.0.3, the existing fast-uri override to 3.1.9, the VitePress Vite override to 6.4.6, and compatible ws resolutions.
- Reissue all seven packages because the tag workflow requires a matching cohort. Public framework APIs and application deployments are unchanged.
- Defer native Capacitor/Firebase major upgrades, TypeScript 7, Pinia 4, jsdom 31, and unrelated minor migrations. Remaining audit findings in fixed SDK/Firebase dependency paths and older tooling require owner updates or separate compatibility work; this release does not claim a clean dependency audit.

## 0.5.1 - 2026-12-01

### Changed

- Reissues the seven-package cohort with optional Ory metadata contracts, exact
  offer-decimal fixtures, and proportion-preserving Sidebar07 avatar images.
- Native push retains explicit consent, `alarm: false`, bundled-push
  suppression, current-session cleanup, truthful enrollment failures, and
  parsed `INotification` hydration through the existing notification adapter.
- `invest-data` and `invest-runtime` require the verified
  `@global-torque/sdk` 0.6.2 GitHub Release transport archive.

## 0.5.0 - 2026-11-27

### Breaking

- Runtime and feature notification adapters now receive parsed `INotification`
  objects instead of raw transport strings.

### Changed

- `invest-data` and `invest-runtime` require the published
  `@global-torque/sdk` 0.6.1 GitHub Release transport archive.

## 0.4.17 candidate

- Reissues the seven-package cohort from 0.4.16 with the merged post-tag
  Sidebar07 changes. No 0.4.16 tag or release bytes are replaced.
- 0.4.17 widens existing EVM transaction and notification DTO fields for
  explicit null evidence, adds `IEvmOperationProgressOverlay`, and exposes
  `latestEvmOperationSnapshot` through the public `./websockets` store.
- `invest-shell` accepts `@global-torque/design-tokens` `>=0.2.1 <0.6.0`
  and tests against 0.5.0.
- The `invest-shell` Sidebar07 menu now reads design-tokens purpose classes,
  such as `text-foreground` and `bg-border`, instead of default Tailwind slate
  and rose classes. Hosts that defined `--color-slate-*` overrides for it can
  delete them.
- `invest-widgets` `VCardInfo` loading skeletons show again. They take their
  width and height through `style`, because the ui-primitives `Skeleton` has
  no size props. Before, each skeleton was 0px tall and invisible.
- Breaking public contract change: `invest-widgets` `DonutChart` replaces the
  floating tooltip with a center readout and removes `customTooltip`.
- The `invest-shell` header bar and Sidebar07 header share `--header-height`,
  so their divider lines meet. The Sidebar07 footer reads `--footer-height`.
  Both are `4rem` on `:root`. A host page footer uses
  `min-height: var(--footer-height)` to meet the sidebar footer line.
- "Log out" in the `invest-shell` Sidebar07 user menu now uses the brand
  `--primary` instead of the fixed `--destructive` red, so it follows the
  tenant brand. Its hover background also mixes `--primary` instead of
  `--destructive`.
- `invest-shell` `./components` exports `toasterProps` for
  `<Toaster v-bind="toasterProps" />`. It puts the close button at the top
  right, colors each toast type from the design tokens, uses the app font and
  aligns the icon with the title.

## 0.4.16 candidate

- Expanded the supported Node range to `>=24.21.0`; CI and release workflows
  remain pinned to Node 24.21.0.

- `invest-features`, `invest-widgets` and `invest-shell` now require
  `@global-torque/ui-kit` 0.4.0 and `@global-torque/ui-primitives` 0.2.0. Both
  are GitHub release tarballs, not npm packages. UI Kit 0.4.0 pins
  ui-primitives 0.2.0 exactly, so consumers need a pnpm override that maps
  `@global-torque/ui-primitives` to the 0.2.0 tarball. `invest-features` and
  `invest-shell` import `toast` from `vue-sonner`, now a direct dependency,
  because the ui-primitives `./sonner` entry no longer exports it.
- `invest-shell` accepts `@global-torque/design-tokens` `>=0.2.1 <0.5.0` and
  tests against 0.4.0.
- Alerts show success and warning as the standard alert, because
  ui-primitives 0.2.0 has only the `default` and `destructive` variants. The
  icon still shows the status.
- Line tabs set `variant="line"` on `TabsList`, because `Tabs` and
  `VUrlSyncedTabs` no longer accept a variant. `VPageTopInfoAndTabs` and the
  offer details tabs keep horizontal scrolling with a hidden scrollbar.
- Sidebar07 uses the standard ui-primitives sidebar behavior: it writes the
  `sidebar_state` cookie, Ctrl/Cmd+B toggles it, a width of 768px or less is
  mobile, and the mobile sheet focuses its first focusable element.
- Removed the 18 control and table metric tokens from
  `invest-shell/styles/geometry.css`. ui-primitives 0.2.0 and ui-kit 0.4.0 do
  not read them.
- Removed the `invest-shell` `test:css-browser` check, its CI job, its release
  step and report variable, and the `@playwright/test` dev dependency that
  only it used. It depended on ui-kit 0.1.4 and ui-primitives 0.1.3 source
  files.
- Breaking: removed `invest-shell/styles/components.css` and its
  `./styles/components.css` export. Hosts must remove its `@import`.
  ui-primitives, ui-kit and vue-sonner parts now show their standard look.
  The rules that styled shell or app classes moved into their owners:
  Sidebar07 into scoped styles in `Sidebar07Shell.vue`, the profile badge
  into `ProfileSwitchMenuList`, the mobile menu veil offset into
  `VHeaderMobile`, and the markdown copy and quote images into the legacy
  `_code.scss` and `_quote.scss`. The mobile Sidebar07 sheet shows the
  standard sheet look.
- Removed the temporary portal-layer bridge at z-index 1100. Fixed shell
  layers now sit below the ui-primitives overlays at `z-50`: the floating
  offer button at 40, the header at 41, the PWA footer menu at 42, and the
  PWA status stack and closed mobile sidebar shadow at 43.
- `OffersDocuments` and `VNotificationTable` show the ui-kit default search
  and clear icons instead of custom icon pairs.
- The `invest-shell` Contact Us dialog (`VDialogContactUs`) uses the
  standard dialog close button, so the "X" sits in the top-right corner like
  in other dialogs. It now stays within 90% of the viewport height and
  scrolls, because the old scoped rule never reached the teleported dialog.
- Removed the `invest-shell` `check-css-contract.mjs` check.
- Breaking: removed `invest-shell/styles/geometry.css` and its
  `./styles/geometry.css` export. Hosts must remove its `@import`.
- Components and the shared styles read the shadcn variables directly, such
  as `--foreground`, `--muted-foreground`, `--border` and `--success`.
  Shadows use the Tailwind `--shadow-sm` to `--shadow-2xl` scale, so the host
  Tailwind build must scan the `.vue` files of the torque packages.
- Removed the `--ui-*` hooks from `invest-features`, `invest-widgets` and
  `invest-shell`. Each rule keeps its former fallback value. Only the brand
  logo hooks remain.
- The `.is--color-*` and `.is--background-*` utilities and the charts read
  the shadcn variables. Charts use `--chart-1` and `--chart-2`.
- Removed the alternate icons and the tab overflow edges that only the
  removed hooks could show. The visible outline icons stay.
- The page tabs (from 768px up) and the offer details tabs start their panel
  40px under the tabs again, because the ui-primitives 0.2.0 `TabsContent`
  has no top padding. The header profile menu sizes to its content and
  aligns to the end of its trigger.
- Removed 79 `.is--*` classes from the `invest-shell` legacy styles. No host
  of the shell styles uses them. Also removed the unloaded `_hover.scss` and
  the legacy `.is--container` rule, which the later 1280px rule always
  overrode. Templates in `invest-shell`, `invest-features` and
  `invest-widgets` drop seven class names that no stylesheet defines. Every
  remaining compiled rule is unchanged. A host that still uses a removed class
  must define it.
- The `invest-shell` global styles now live in Tailwind's `base` layer, so
  utilities and component classes override them without `!important`. Hosts
  must load them after Tailwind so that they still win over its preflight.
  The rules, their order and their declarations are unchanged, except that
  the plain link rule becomes `a:where(:not([data-slot="button"]))`, so the
  shell's class rules still win over it. Because layer order reverses for
  `!important`, a shell `!important` declaration now wins over `!important`
  utilities and unlayered app rules. `invest-features` `OffersDetails`
  therefore sets its inline side card margin in its own style instead of
  overriding `is--margin-top-40`.
- The `invest-shell` element rules for paragraphs, links and lists no longer
  apply to shadcn primitive parts, which carry a `data-slot` attribute. Each
  rule uses `:where(:not([data-slot]))`, so its specificity is unchanged. The
  plain link rule now skips every part, not only buttons. Every other
  compiled rule is unchanged.
- `invest-shell` `VHeaderNavigation` makes its desktop menu links bold again,
  and `invest-widgets` `VBreadcrumbs` makes its links primary and bold again.
  The plain link rule now skips `NavigationMenuLink` and `BreadcrumbLink`, so
  each component sets this look itself.
- `invest-shell` dialog and sheet titles have the `h2` weight of 900 again,
  and dialog titles its line height: 54px, or 42px at widths up to 767px. In
  the base layer, the `font-medium` utility of both titles and the
  `leading-none` utility of `DialogTitle` won over the `h2` rule. One
  unlayered rule with zero specificity sets both values on both titles.
  Every other compiled rule is unchanged.
- `invest-widgets` `VChartTooltip` keeps its 12px text after the shell styles
  moved into the base layer. In that layer, the `text-sm` utility of its card
  won over `is--small` and set 14px text with a 20px line height. The card now
  sets `text-xs/[18px] font-medium` instead of `is--small`: 12px, weight 500
  and an 18px line height, as before.
- `invest-shell` table body rows have the full `--muted` hover tint and the
  `all 0.3s ease` transition again. The last body row has its 1px top line
  again. In the base layer, the `hover:bg-muted/50` and `transition-colors`
  utilities of `TableRow` won over the `tbody tr` rule. The
  `[&_tr:last-child]:border-0` utility of `TableBody` removed the top line of
  the last body row. A table with one body row and no header lost the line
  above that row. One unlayered rule with zero specificity sets the three
  values on `TableRow` body rows. Header rows keep the primitive look. Every
  other compiled rule is unchanged.
- Removed the `invest-shell` CSS budget check. `css-budget.json`, the
  `css:budget` script and its test are gone, and `test:run` runs only Vitest.

## 0.4.15 candidate
- Reissued the seven-package cohort with the shared UI portal-layer contract:
  dialogs and ordinary portaled surfaces default to `--ui-dialog-z-index` at
  `1100`, select supports `--ui-select-popup-z-index`, and the shell carries a
  temporary bridge for the published `@global-torque/ui-primitives@0.1.3` and
  `@global-torque/ui-kit@0.1.4` packages. Mobile Sheets remain at their
  existing layer. Remove the bridge only after the released UI pair and the
  real-consumer browser gate prove the shared ownership.
- Behavior change: moved `invest-data` and `invest-runtime` to
  `@global-torque/sdk` 0.5.0, whose transport sends a default `Idempotency-Key`
  header on eligible POST requests. Added the `ApiClient` option
  `defaultIdempotencyKeys`. The Kratos clients from
  `createInvestDataApiClient('kratos')` and `createApiClient('kratos')` turn the
  default off, because the Kratos CORS rules reject the header.

## 0.4.14 candidate

- Reduced the read-only redemption lifecycle contract to its returned status,
  amount, and timestamp fields; removed display and operation payload types and
  parsers without compatibility aliases.
- Carries forward the 0.4.13 SDK-backed runtime analytics adapter, regulated
  identity/payment redaction, finalized NAV, shell, and generated Node changes.
- Corrected the tagged npm publication path to address local tarballs and clear
  `NODE_AUTH_TOKEN` so trusted OIDC publication can run without a bootstrap
  token.

## 0.4.13 candidate

- Added typed redemption lifecycle contracts for business/protocol status,
  operation finality, vault reasons, and exact raw-amount presentation.
- Added a validated, offline-aware redemption lifecycle client and extended
  the Vault facade with access, lifecycle, and signing-payload operations.
- Switched core formatter imports to ESM Lodash and tracked the generated Node
  entrypoints used by native ESM and VitePress consumers.
- Refreshed finalized USDC NAV cache and offer presentation with the fixed
  six-decimal display contract.
- Improved shell alert dismissal, sidebar active-state contrast, branded logo
  proportions, and success-role/skeleton fallbacks across token cohorts.
- Added the public SDK-backed runtime analytics adapter so Invest and Dashboard
  hosts share one context-owned transport boundary.
- Extended shared analytics body normalization to redact regulated identity and
  payment fields while preserving business telemetry values.
- Synchronized the seven-package cohort and exact internal dependency pins for
  the `framework-v0.4.13` release candidate.

## 0.4.12 candidate

- Reissued the seven-package cohort with a side-effect-free shared resolver for
  independent installed shell/features CSS contract roots. Release contract
  tests validate the resolver without launching a browser; dedicated browser
  gates retain the full Chromium checks.

## 0.4.11 abandoned candidate

- Immutable tag `framework-v0.4.11` points to tag object
  `3394c545ea6ff3d5cd677fb66b9d369ad952f6c6` and peeled commit
  `8841e200282ed93d9f4a90ee5231a2ff716cb392`; CI run `35574140527` and
  candidate run `35574298182` failed because `test:release` launched the
  browser contract before Playwright/dependency installation. The dedicated
  CSS-browser job itself passed, no hosted candidate artifact was produced,
  and no GitHub release or npm package exists. The tag is never moved, deleted,
  or reused. The immutable tagged source ledger also paired
  `global-torque/dashboard.webdevelop.biz` with the `torque-packages` source
  revision `82fe93868d28682211ea21867badcdeb85879970`; no artifact or receipt
  escaped because the candidate failed.

## 0.4.10 abandoned candidate

- Immutable tag `framework-v0.4.10` points to tag object
  `ffe335f89e9be5101a2ee5bdf428218126890193` and peeled commit
  `7650c04a5173e4fd644146771829ff252bb2eae7`; candidate run `35571502342`
  and artifact `10626585626` passed the absent-token npm path, but the
  corresponding pnpm strict-layout path failed with `ENOENT` for an undeclared
  sibling package. The 0.2.1 and 0.3.0 paths did not run. No GitHub release or
  npm package exists and the tag is never moved,
  deleted, or reused.

## 0.4.9 abandoned candidate

- Immutable tag `framework-v0.4.9` points to tag object
  `f27b758babff4d270c46bbd7d22cf7f9a4626792` and peeled commit
  `46d035c8d8eb604fd14007e121e192aee60c8e9a`; candidate run `35570182365`
  and artifact `10625980830` succeeded, but the immutable release ledger
  misstated public evidence as authenticated and conflated the observed
  offer-card difference with the inferred `VHeaderBar` sibling. No GitHub
  release or npm package exists and the tag is never moved, deleted, or reused.

## 0.4.8 abandoned candidate

- Immutable tag `framework-v0.4.8` points to tag object
  `a0822cde56b6f266687e5c2bfe820b5668963851` and peeled commit
  `e18d59ced772fe868703e452df30b07c6887e4c9`; candidate run `35565129065`
  succeeded, but the required public Investor mobile offer parity gate on
  `/tahoe-e2e-fund-766pk7` found 2 differing pixels / 4 channel-level deltas
  in the offer-card shadow; source review found the same fallback defect in
  `VHeaderBar`. No GitHub release or npm package exists; the tag is never
  moved, deleted, or reused.

## 0.4.8 candidate

- Restored the PWA login accent override with the host `--primary` fallback,
  preserving the 0.4.0 visual contract while retaining the 0.4.6 geometry
  recovery and final `price_update` removal.
- Restored the 0.4.0 footer disclosure and copyright colors through the host
  `--color-text-disabled` token while preserving public UI-role precedence.

## 0.4.7 abandoned candidate

- Immutable tag `framework-v0.4.7` points to tag object
  `5741d64dc590a631ab7f54da1a4b19e7c91f0123` and peeled commit
  `b60c4ec7ef46ee29d83d201fc381977c30279e1c`; candidate run `35562211887`
  succeeded, but authenticated Platform desktop parity exposed invisible footer
  disclosure and copyright text. No GitHub release or npm package exists and
  the tag is never moved, deleted, or reused.

## 0.4.6 candidate

- Restored the framework 0.4.0 plus design-tokens 0.2.1 computed geometry by
  replacing direct primitive palette literals with reviewed CSS-wide `unset`
  terminals and a transparent page-overlay terminal.
- Expanded static and Chromium characterization for legal/resource text,
  borders, overlays, header/offer shadows, desktop/PWA footer roles, and the
  absent, authenticated 0.2.1, and authenticated 0.3.0 token modes.

## 0.4.5 abandoned candidate

- Immutable tag `framework-v0.4.5` points to tag object
  `ccb001fca49fe95b08899417137775fb9fdbf005` and peeled commit
  `cf8002b4ec4316914c952821bd4003fd5ce8ec5e`; candidate run `35552606823`
  succeeded, but the candidate was superseded before publication after visual
  parity exposed framework geometry fallback differences. No GitHub release or
  npm package exists and the tag is never moved, deleted, or reused.

## 0.4.5 candidate

- Restored the inverse-footer disabled-text fallback used by the 0.4.0
  framework with design-tokens 0.2.1 while retaining public UI-role
  overrides, price-update contract changes, and the 0.4.4 shadow fixes.
- Added absent, authenticated 0.2.1, and authenticated 0.3.0 token-matrix
  coverage to the static and Chromium CSS contracts.

## 0.4.4 abandoned candidate

- Immutable candidate tag `framework-v0.4.4` points to tag object
  `ea01e06fb017c45b4a0fa68e2e52f4b066a7bbba` and peeled commit
  `a4096405224dba6cd440129a70c90f8da373d4df`; candidate run `35547808990`
  succeeded. No GitHub release or npm package exists; the tag is never moved,
  deleted, or reused.

## 0.4.4 candidate

- Corrected generic control, dialog, and raised shadows to derive from the
  foreground while preserving the fixed neutral fallback for header and offer
  details surfaces.
- Restored footer and login accent/text defaults through public UI hooks.

## 0.4.3 abandoned candidate

- Corrected generic shadows and restored footer/login public-hook defaults, but
  the immutable candidate was superseded before publication by the accepted
  footer-role recovery.
- Immutable tag `framework-v0.4.3` points to tag object
  `d2def7e456f4e9fe7506e568b4c2d4eb1527a280` and peeled commit
  `1bf1fe05171ba370df506cb3e475775ce765e220`; candidate run `35544840055`
  succeeded. No GitHub release or npm package exists and the tag is never
  moved, deleted, or reused.

## 0.4.2 abandoned candidate

- Reissued the seven-package cohort with the final `price_update` removal
  retained and no transitional pricing-field compatibility.
- Restored authenticated design-token literal fallbacks in Invest Shell and
  made control, dialog and raised shadows use neutral-950 with UI/semantic
  override precedence.
- Isolated the Chromium CSS contract from the Node-only package test and bound
  its retained report to the candidate receipt.
- Immutable tag `framework-v0.4.2` points to tag object
  `78eabe922bfe704eb60848722f27496917d94b64` and peeled commit
  `775532c37599f34f6ef3c929d7d033605dafb309`; candidate run `35540413330`
  succeeded, but the candidate was superseded before publication. No GitHub
  release or npm package exists and the tag is never moved, deleted, or reused.

## 0.4.1 abandoned candidate

- Immutable tag `framework-v0.4.1` was retained for audit but not published;
  candidate runs `35539361132` and `35539386904` failed because Chromium was
  not installed before the Invest Shell browser contract.

## 0.4.0 candidate

- Breaking redemption contract: business status is now required and limited to
  `pending`, `approved`, `denied`, `cancelled`, or `completed`.
- Removed redemption-only pricing fields and the transitional response
  compatibility shim; protocol state and decision metadata remain independent.
- Added shared canonical redemption digest fixtures and strict domain exports.

## 0.3.1 candidate

- Reissued the uniform seven-package cohort with the reviewed telemetry,
  request-context, demo-account, and local Vite integration updates.
- Analytics now retains useful user, business, URL, and diagnostic context while
  redacting known credential fields; data and runtime error paths share that
  policy.
- Preserved the 0.3.0 dependency graph, Node 24.21.0/pnpm 12.4.2 toolchain,
  dropdown behavior, role-colour fallback, and release ownership contracts.

## 0.3.0 candidate

- Retain the 0.2.4 dropdown navigation fix for full-row pointer and keyboard activation.

- Require Node `^24.21.0` and pnpm 12.4.2; remove Node 22 support.
- Upgrade Vitest 5, jsdom 30, Markdown 15, VueUse 15, Pinia 4 and Unovis 1.7;
  retain tested Pinia 3 consumer support and TypeScript 6.0.3.
- Preserve Markdown 14 host plugin compatibility and WebSocket heartbeat timing;
  fix donut tooltip values and symlink-path link recovery.
- Remove unused ESLint and obsolete Unovis patches; expand real browser, SSR,
  hydration, HMR, chart and session-cookie consumer verification.
- See `docs/dependency-migration-results.md` for staged evidence and limitations.

## 0.2.4 candidate

- Corrected `VDropdown` menu item composition so link and router-link entries
  receive the primitive menu-item behavior and dismiss the menu after activation.
- Prepared a uniform seven-package framework cohort at `0.2.4`; the prior
  `0.2.3` candidate remains retained for recovery.

## 0.2.3 candidate

- Reconciled the five shared PWA and alert SFC fixes from the accepted
  cross-repository source update, preserving typed props/events and existing
  loading, disabled, sanitisation, and PWA lifecycle behavior.
- Prepared a uniform seven-package framework cohort at `0.2.3`; the prior
  `0.2.2` candidate remains retained for recovery.

## 0.2.2 candidate

- Reissued the seven-package framework candidate under the `@global-torque/*`
  namespace at `0.2.2`; framework implementation and runtime behavior remain
  unchanged from the retained `0.2.1` source.
- `@global-torque/invest-widgets@0.2.2` is the full framework widgets API and
  sole owner published from `torque-packages`. It replaces curated
  `@global-torque/invest-widgets@0.1.3` from `vue-ui`; the two APIs are not
  drop-in compatible.

## 0.2.0 candidate

- Created the standalone seven-package framework workspace.
- Moved investment validation policy and schema helpers into `invest-core`.
- Kept generic UI validation and URL synchronization at public UI Kit barrels.
- Removed company social destinations from framework-owned social metadata.
