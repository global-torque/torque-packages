# Changelog

## 0.5.8 - 2026-12-26

- Reissue the required framework release cohort without contract changes.

## 0.5.6 - 2026-12-09

- Reissue the required framework release cohort without contract changes.

## 0.5.5 - 2026-12-01

- Reissue with matching framework dependencies and updated development Vue/Vite/test tooling. Shell source, styles, and public APIs are unchanged.

## 0.5.4 - 2026-12-01

- Replace pending account-avatar skeletons with centered foreground spinners on background surfaces in the sidebar, mobile account menu, and PWA account overlay. Preserve avatar sizes, host-controlled loading, menu actions, and normal avatar rendering.

## 0.5.2 - 2026-12-01

- `SidebarUser.avatarLoading` and the exported `HeaderAccountAvatar` let hosts display an existing-size account-photo skeleton while a replacement image becomes ready.

## 0.5.1 - 2026-12-01

- Sidebar07 user avatar images use `object-fit: cover` to retain their
  proportions.

## 0.4.17 candidate

- `VPwaStatusStack` now renders update and offline status surfaces without
  mounting the install-prompt composable. Hosts that need install guidance can
  opt into `usePwaInstallPrompt` directly, preserving native browser install
  behavior by default.
- `VPageTopInfoAndTabs` tab panels now size to their content instead of forcing a 1000px desktop minimum height.
- Legacy table width, row border and hover rules now ignore components marked
  with `data-slot`, so semantic tables inside controls such as the calendar do
  not inherit data-table styling.
- Accepts `@global-torque/design-tokens` `>=0.2.1 <0.6.0`
  and tests against 0.5.0.
- The Sidebar07 menu now reads design-tokens purpose classes, such as
  `text-foreground` and `bg-border`, instead of default Tailwind slate and rose
  classes. Hosts that defined `--color-slate-*` overrides for it can delete them.
- The shared styles set `--header-height` and `--footer-height` to `4rem` on
  `:root`. The header bar, its navigation links, the content offset below it
  and the Sidebar07 header read `--header-height`. The Sidebar07 footer reads
  `--footer-height`. The sidebar header and footer are now at least that tall
  and center their content. Before, they took their height from their
  content, so their divider lines did not meet the header bar line or the
  page footer line. A host page footer uses `min-height: var(--footer-height)`,
  so that its top line meets the sidebar footer line.
- "Log out" in the Sidebar07 user menu now uses the brand `--primary` instead
  of the fixed `--destructive` red, so it follows the tenant brand. Its hover
  background also mixes `--primary` instead of `--destructive`.
- `./components` exports `toasterProps` for `<Toaster v-bind="toasterProps" />`.
  It puts the close button at the top right, colors each toast type from the
  design tokens, uses the app font and aligns the icon with the title.

## 0.4.16 candidate

- Expanded the supported Node range to `>=24.21.0`; CI remains on Node 24.21.0.
- Added the optional `VHeaderPWA.brandName` accessible-label override with a
  trimmed application-brand fallback for the PWA header and logo.

- Requires `@global-torque/ui-kit` 0.4.0 and `@global-torque/ui-primitives`
  0.2.0, which are GitHub release tarballs. UI Kit 0.4.0 pins ui-primitives
  0.2.0 exactly, so consumers need a pnpm override that maps
  `@global-torque/ui-primitives` to the 0.2.0 tarball.
- Imports `toast` from `vue-sonner`, now a direct dependency, because the
  ui-primitives `./sonner` entry no longer exports it.
- Accepts `@global-torque/design-tokens` `>=0.2.1 <0.5.0` and tests against
  0.4.0.
- `VGlobalAlert` shows success and warning, and `VOfflineStatusBanner` shows
  its reconnected state, as the standard alert. The icon still shows the
  status.
- `VPageTopInfoAndTabs` sets the line variant on `TabsList`. Its list keeps
  horizontal scrolling with a hidden scrollbar and room for the active-tab
  indicator.
- Sidebar07 uses the standard ui-primitives sidebar behavior: it writes the
  `sidebar_state` cookie, Ctrl/Cmd+B toggles it, a width of 768px or less is
  mobile, and the mobile sheet focuses its first focusable element.
- The contact form subject select shows the standard chevron.
- The Contact Us dialog (`VDialogContactUs`) uses the standard dialog close
  button, so the "X" sits in the top-right corner like in other dialogs. It
  now stays within 90% of the viewport height and scrolls, because the old
  scoped rule never reached the teleported dialog.
- Removed the 18 control and table metric tokens from `styles/geometry.css`.
  ui-primitives 0.2.0 and ui-kit 0.4.0 do not read them.
- Removed the `test:css-browser` script and its `check-css-browser.mjs` check,
  which depended on ui-kit 0.1.4 and ui-primitives 0.1.3 source files. Removed
  `scripts/css-contract-package-roots.mjs` and the `@playwright/test` dev
  dependency, which only that check used.
- Breaking: removed `styles/components.css` and its `./styles/components.css`
  export. Hosts must remove its `@import`. ui-primitives, ui-kit and
  vue-sonner parts now show their standard look.
- Moved the Sidebar07 rules into scoped styles in `Sidebar07Shell.vue`. The
  mobile sheet rules could not match ui-primitives 0.2.0, so they are removed
  and the mobile sidebar shows the standard sheet look.
- Moved the mobile menu veil offset into `VHeaderMobile`, and the markdown
  copy-button and quote images into the legacy `_code.scss` and `_quote.scss`.
- Removed the portal-layer bridge. The header (41), the PWA footer menu (42),
  the PWA status stack (43) and the closed mobile sidebar shadow (43) now sit
  below the ui-primitives overlays at `z-50`.
- Removed `scripts/check-css-contract.mjs` from `test:run`.
- Breaking: removed `styles/geometry.css` and its `./styles/geometry.css`
  export. Hosts must remove its `@import`.
- Shell components and the shared styles read the shadcn variables directly.
  Shadows use the Tailwind scale: `--shadow-sm` for the header bars and code
  group tabs, `--shadow-lg` for `.is--card`, `--shadow-xl` for the PWA footer
  menu and `--shadow-2xl` for the closed mobile sidebar. The host Tailwind
  build must scan the `.vue` files of the torque packages to emit them.
- Muted text on the dark footer (the disclaimer, the bottom row and the menu
  group labels) uses `--background` at 70%, so it stays readable on the
  `--foreground` fill.
- The footer newsletter email field is a light filled field again: the input
  group paints `--background` with a `--background` border, and the typed text
  uses `--foreground`. Invalid and focus states keep the primitive border
  colors.
- Removed the `--ui-*` hooks. Each rule keeps its former fallback value. Only
  the brand logo hooks in `VLogo` remain.
- The `.is--color-*` and `.is--background-*` utilities read the shadcn
  variables. Removed the `--vis-*` and `--stroke` variables, because the
  `invest-widgets` charts now read `--chart-1`, `--chart-2` and
  `--foreground`.
- Removed the alternate icons that only the removed hooks could show: the
  filled `VDropdown` chevron and the second `VDialogContactUs` close icon.
  Removed the `VPageTopInfoAndTabs` overflow edge gradients for the same
  reason; the component no longer tracks the tab list scroll position.
- `VPageTopInfoAndTabs` starts its tab panel 40px under the tabs again from
  768px up, because the ui-primitives 0.2.0 `TabsContent` has no top padding.
  Narrower screens and the `hideTabs` layout are unchanged.
- The header profile menu sizes to its content, at least 14rem wide, and
  aligns to the end of its trigger. It no longer takes the trigger width.
- "Log Out" in the header profile menu uses the same item structure and
  classes as the menu links. `.v-dropdown__item` sets weight 800, full width
  and start alignment, so a link, a div and a button item look the same. The
  Sidebar07 team and user menu items also carry this class.
- Removed 79 `.is--*` classes from the legacy styles, because no host uses
  them: 37 colour and background utilities, `.is--display`,
  `.is--body-italic`, 11 spacing, 5 visibility and 18 layout utilities, and
  the hooks `.is--cols-auto-left`, `.is--cols-auto-right`, `.is--three`,
  `.is--page-content`, `.is--no-padding-bottom` and `.is--side-block__content`.
  Also removed the 11 Sass colour variables and the `_tag.scss` partial that
  only these classes used, the unloaded `_hover.scss`, and the legacy
  `.is--container` rule, whose declarations the later 1280px rule always
  overrode. Templates no longer set `is--no-margin`, `is--body-1`,
  `is--body-2`, `is--gt-desktop-md-hide`, `is--two-col` or `is--secondary`,
  which no stylesheet defines. Every remaining compiled rule is unchanged. A
  host that still uses a removed class must define it.
- The global styles now live in Tailwind's `base` layer, so utilities and
  component classes override them without `!important`. Hosts must load them
  after Tailwind so that they still win over its preflight. `index.scss` emits
  the legacy CSS with `meta.load-css` inside the layer, so it no longer
  forwards the `pwa-scope` mixin. `_reset.scss` and `_link.scss` drop their
  own `@layer base` wrappers, which would otherwise nest as `base.base`. The
  rules, their order and their declarations are unchanged, except that the
  plain link rule becomes `a:where(:not([data-slot="button"]))`. With the
  specificity of a plain `a`, it still loses to the shell's class rules, such
  as `.is--link-2` and `.is--h6__title`, and to the heading `a` rules, and it
  still wins over the preflight `a`. Because layer order reverses for
  `!important`, a shell `!important` declaration now wins over `!important`
  utilities and unlayered app rules.
- The element rules for `p`, `a`, `ol`, `ul` and `li` no longer apply to
  shadcn primitive parts, which carry a `data-slot` attribute. For example,
  `BreadcrumbLink` and `SidebarMenu` keep their own utilities. Each rule uses
  `:where(:not([data-slot]))`, so its specificity is unchanged. The plain link
  rule changes from `a:where(:not([data-slot="button"]))` to
  `a:where(:not([data-slot]))`, so it skips every part, not only buttons.
  Every other compiled rule is unchanged.
- The `VHeaderNavigation` desktop menu links are bold again. The component
  sets weight 800 itself, because the plain link rule now skips
  `NavigationMenuLink`. The triggers and the mobile menu are unchanged.
- `DialogTitle` and `SheetTitle` have the `h2` weight of 900 again, and
  `DialogTitle` its line height: 54px, or 42px at widths up to 767px. In the
  base layer, the `font-medium` utility of both titles and the `leading-none`
  utility of `DialogTitle` won over the `h2` rule. `index.scss` now ends with
  one unlayered rule,
  `:where([data-slot="dialog-title"], [data-slot="sheet-title"])`, that sets
  both values on both titles. It wins over every layered rule, including
  utilities, and with zero specificity it still loses to unlayered app class
  rules. The `h2` rule still sets the size. Every other compiled rule is
  unchanged.
- `TableRow` body rows have the full `--muted` hover tint and the
  `all 0.3s ease` transition of the `tbody tr` rule again. The last body row
  has its 1px top line again. In the base layer, the `hover:bg-muted/50` and
  `transition-colors` utilities of `TableRow` won over that rule. The
  `[&_tr:last-child]:border-0` utility of `TableBody` removed the top line of
  the last body row. A table with one body row and no header lost the line
  above that row. `index.scss` now ends with a second unlayered rule,
  `:where(tbody tr[data-slot="table-row"])`, that sets the top line, the
  transition and the hover background. It wins over every layered rule,
  including utilities. Its specificity is zero, plus one pseudo-class for the
  hover, so app rules with higher specificity still win. Header rows keep the
  primitive look. Every other compiled rule is unchanged.
- Removed the CSS budget check. `css-budget.json`, the `css:budget` script and
  its test are gone, and `test:run` runs only Vitest.

## 0.4.15 candidate

- Added a temporary shell bridge for the published UI package pair so dialogs,
  menus, popovers, tooltips, comboboxes and selects cover the fixed header while
  mobile Sheets retain their lower layer. Remove it only after the released UI
  pair owns the layer and the real-consumer browser gate passes.

## 0.4.14 candidate

- Reissued the cumulative 0.4.13 shell cohort, including alert dismissal,
  branded-logo proportions, sidebar contrast, token fallbacks, and exact pins.

## 0.4.13 candidate

- Improved the global error alert layout and added an accessible close button while preserving click-to-dismiss behavior.
- Restored branded logo proportions and sidebar border/active-chevron contrast
  for the shared shell navigation.
- Switched the shell's four internal runtime edges to exact versions so full-SHA Git subdirectory installs resolve without the workspace protocol; local development continues to link matching workspace packages.
- Switched the success roles to the fixed mint primitives of design-tokens 0.3.1: `--color-status-success`, `--color-positive-strong` and `--color-positive-tint` read `--gt-primitive-color-mint-500`, `-600` and `-100`, and older dictionaries resolve them to `unset`. The skeleton shimmer now follows the host `--primary` and `--background`, and `.text-secondary` outline and ghost buttons read `--ui-color-positive-accent`, then `--secondary`, where they used the success role.

## 0.4.12 candidate

- Reissued the verified installed shell/features CSS contract roots through a
  side-effect-free shared resolver; release contract tests do not launch a
  browser.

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

- Restored the PWA login accent override with the host `--primary` fallback
  for both login text and the login arrow asset.
- Restored footer disclosure and copyright colors through the host
  `--color-text-disabled` token while preserving public UI-role precedence.

## 0.4.7 abandoned candidate

- Superseded before publication after authenticated Platform desktop parity
  exposed invisible footer disclosure and copyright text; no registry package
  exists.

## 0.4.6 candidate

- Restored framework 0.4.0 plus design-tokens 0.2.1 geometry with reviewed
  CSS-wide `unset` primitive terminals and transparent page-overlay fallback.
- Extended static and Chromium coverage for geometry consumers and all three
  token compatibility modes.

## 0.4.5 abandoned candidate

- Superseded before publication by the 0.4.6 geometry recovery.

## 0.4.5 candidate

- Kept the public footer UI-role overrides while restoring the inverse-footer
  fallback that produces the framework 0.4.0/design-tokens 0.2.1 pixels.
- Added explicit absent, 0.2.1, and 0.3.0 token compatibility checks to the
  static and Chromium CSS contracts.

## 0.4.4 abandoned candidate

- Immutable candidate was superseded before publication; no registry package
  exists.

## 0.4.4 candidate

- Corrected generic shadows to derive from the host foreground while keeping
  fixed neutral component-local fallbacks for header and offer details.
- Restored footer and login public-hook defaults and kept the browser contract
  separate from the Node-only package test.

## 0.4.3 abandoned candidate

- Immutable candidate tag was retained after a successful candidate run but
  was superseded before publication by the accepted footer-role recovery.

## 0.4.2 abandoned candidate

- Reissued the cohort with the final `price_update` removal retained.
- Added authenticated primitive fallbacks and neutral-950 control/dialog/
  raised shadow contracts with host override precedence.
- Separated the Node-only static contract from the Chromium browser contract.

## 0.4.1 abandoned candidate

- Immutable candidate tag was retained but not published after its browser CI
  gate lacked a Chromium installation step.

## 0.4.0 candidate

- Reissued the framework cohort for the breaking redemption domain contract;
  shell and navigation exports remain unchanged.

## 0.3.1 candidate

- Reissued the uniform framework cohort while retaining the 0.3.0 dropdown
  full-row activation behavior and role-colour fallback compatibility.
- The local consumer Vite integration now excludes the public UI Kit and
  primitives from dependency optimization alongside framework packages.

## 0.3.0 candidate

- Retain the 0.2.4 dropdown navigation fix for full-row pointer and keyboard activation.

- Require Node `^24.21.0`; Node 22 is no longer supported.
- Support the upgraded framework cohort and both Pinia 3 and 4 with the existing source and asset contracts.
- Colour and shadow values now resolve through shared role variables instead of
  ending in a fixed value. 138 declarations across 52 files in this package,
  `@global-torque/invest-features` and `@global-torque/invest-widgets` are
  affected. `styles/geometry.css` defines those roles and reads its primitives
  from `@global-torque/design-tokens`.
- Hosts must load `@global-torque/design-tokens/css` before
  `styles/geometry.css`, and both before their own styles. A host that sets the
  matching `--ui-*` override hook keeps its value for that declaration. Where
  neither the hook nor both stylesheets are present, the declaration resolves to
  no value: colours inherit and shadows are not painted.
- Re-measured the CSS budget against the new aggregate: 98,507 raw bytes and
  18,177 gzip bytes.

## 0.2.4 candidate

- Corrected `VDropdown` menu item composition so link and router-link entries
  receive primitive menu-item behavior and dismiss the menu after activation.

## 0.2.3 candidate

- Reconciled the offline, install, and update PWA prompts so actions stay
  inline with alert content while retaining typed events and lifecycle state.

## 0.2.2 candidate

- Reissued the framework candidate for fresh public-release validation; package APIs and runtime source remain unchanged.

## 0.2.0 candidate

- Created the standalone seven-package framework workspace.
- Moved investment validation policy and schema helpers into `invest-core`.
- Kept generic UI validation and URL synchronization at public UI Kit barrels.
- Removed company social destinations from framework-owned social metadata.
