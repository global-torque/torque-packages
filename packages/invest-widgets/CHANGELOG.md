# Changelog

## 0.5.8 - 2026-12-26

- Reissue the required framework release cohort without contract changes.

## 0.5.6 - 2026-12-09

- Reissue the required framework release cohort without contract changes.

## 0.5.5 - 2026-12-01

- Reissue with the dependency-maintenance cohort and updated development Vue/Vite/test tooling. Widget source and public APIs are unchanged.

## Unreleased

- `VCommentThread` now renders the shared generic offer-comment `author`
  contract instead of the removed `user` shape.

## 0.4.17 candidate

- Reissued with the seven-package framework cohort and the post-0.4.16
  Sidebar07 design-token purpose-class fix.
- `VCardInfo` loading skeletons show again. They take their width and height
  through `style`, because the ui-primitives `Skeleton` has no size props.
  Before, each skeleton was 0px tall and invisible.
- `DonutChart` shows the hovered segment's value and name in its center
  instead of a floating tooltip, because the tooltip covered the ring. The
  text fades in and out. Removed the `customTooltip` prop.

## 0.4.16 candidate

- Expanded the supported Node range to `>=24.21.0`; CI remains on Node 24.21.0.

- Requires `@global-torque/ui-kit` 0.4.0 and `@global-torque/ui-primitives`
  0.2.0, which are GitHub release tarballs. UI Kit 0.4.0 pins ui-primitives
  0.2.0 exactly, so consumers need a pnpm override that maps
  `@global-torque/ui-primitives` to the 0.2.0 tarball.
- The wallet authorization dialog shows its irreversible-operation warning as
  the standard alert, because ui-primitives 0.2.0 has no `warning` variant.
  The warning icon still shows the status.
- `ProfileSwitchMenuList` styles its status badge padding, weight and color in
  a scoped style, which the removed `invest-shell` `components.css` provided.
- Widgets read the shadcn variables directly instead of the removed
  `invest-shell` `geometry.css` roles. The offer and info cards and the wallet
  OTP form use `--shadow-lg`, and the offer card hover uses `--shadow-xl`.
- Removed the `--ui-*` hooks, including those in the `VSliderAutoplay`,
  `VSliderCards` and `VComment` prop defaults. Each rule keeps its former
  fallback value.
- Charts read the shadcn variables. `defaultColors()` returns `--chart-1` and
  `--chart-2` mixes, and the area chart axis text uses `--foreground`.
- `VSlider` no longer renders the alternate arrow icons that only the removed
  hooks could show. The outline arrows stay.
- `VSocialLinks` renders a string icon as a decorative `span` with a CSS mask
  instead of an `img`, so the icon takes the inherited text color. Before, an
  SVG that paints `currentColor` rendered black and disappeared on the dark
  footer. The root no longer sets `color`; the host surface supplies it. A
  cross-origin icon URL must allow CORS.
- The `VBreadcrumbs` links are primary and bold again. The component sets
  `--primary` and weight 800 itself, because the `invest-shell` plain link
  rule now skips `BreadcrumbLink`. The current page and the separators are
  unchanged.
- `VChartTooltip` keeps its 12px text with weight 500 and an 18px line
  height. Its card sets `text-xs/[18px] font-medium` instead of the
  `invest-shell` `is--small` class. In the base layer, the card's own
  `text-sm` utility wins over `is--small`.

## 0.4.15 candidate
- Reissued the widget cohort against the published UI package pair while the
  Invest Shell carries the removable shared portal-layer bridge.

## 0.4.14 candidate

- Reissued the cumulative 0.4.13 framework cohort with the shared runtime
  analytics boundary and truthful mutation telemetry contracts.

## 0.4.13 candidate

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
  widget contracts and the final `price_update` removal are unchanged.

## 0.4.4 abandoned candidate

- Immutable candidate was superseded before publication; no registry package
  exists.

## 0.4.4 candidate

- Reissued the seven-package cohort after the accepted Invest Shell CSS
  contract recovery; widget contracts are unchanged.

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
  widget providers and assets remain unchanged.

## 0.3.1 candidate

- Reissued the uniform framework cohort for the shared telemetry and request
  context updates; widget APIs, assets, and source behavior remain unchanged.

## 0.3.0 candidate

- Require Node `^24.21.0`; Node 22 is no longer supported.
- Upgrade Unovis to 1.7 without workspace patches; fix nested donut tooltip values that could display NaN.
- Colour and shadow values now resolve through shared role variables instead of
  ending in a fixed value. 138 declarations across 52 files in this package,
  `@global-torque/invest-shell` and `@global-torque/invest-features` are affected.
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

- Reissued the framework cohort for the dropdown SFC correction; widget
  contracts remain unchanged.

## 0.2.3 candidate

- Reconciled the accreditation and KYC alert action presentation so actions
  stay inline with sanitised descriptions while retaining disabled and loading
  behavior.

## 0.2.2 candidate

- Established `@global-torque/invest-widgets@0.2.2` as the full framework
  widgets API and sole owner published from `torque-packages`. It replaces
  curated `@global-torque/invest-widgets@0.1.3` from `vue-ui`; the two APIs are
  not drop-in compatible.
- The framework implementation and runtime behavior remain unchanged from the
  retained `@webdevelop-pro/invest-widgets@0.2.1` source.

## 0.2.0 candidate

- Created the standalone seven-package framework workspace.
- Moved investment validation policy and schema helpers into `invest-core`.
- Kept generic UI validation and URL synchronization at public UI Kit barrels.
- Removed company social destinations from framework-owned social metadata.
