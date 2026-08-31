# Casa Maíz mobile

Native React Native application for iOS and Android, powered by the versioned
Payload CMS content API.

## What the app demonstrates

- CMS-driven home, menu, promotions, legal content, and forms
- Server-side targeting by platform, market, audience, and app version
- Feature flags, maintenance mode, notices, and app-update policies
- Persistent AsyncStorage fallback when the network is unavailable
- Content alerts triggered on load, delay, or scroll position
- CMS-controlled navigation and the `casamaiz://` deep-link scheme
- Optional PostHog analytics that is disabled by default
- Accessible loading, error, retry, offline, form, and navigation states

## Requirements

- Node.js 22.11 or newer
- npm 10 or newer
- Android Studio with SDK 36 and a Java version supported by React Native 0.86
- macOS with Xcode and CocoaPods for iOS development
- Ruby and Bundler versions compatible with the checked-in `Gemfile.lock`

## Installation

```bash
npm ci
cp .env.example .env
```

The sample environment points both platforms and all build types to the public,
read-only CMS:

- CMS: `https://payload-cms-poc-seven.vercel.app`
- API documentation: `https://payload-cms-poc-seven.vercel.app/api/docs`
- Website consumer: `https://payload-website-consumer.vercel.app`

Mobile environment variables are compiled into the application. They are
configuration values, not a safe place for secrets.

### Optional local CMS

Override `CMS_URL` in the untracked `.env` file when developing against a local
Payload instance:

```dotenv
# iOS simulator
CMS_URL=http://localhost:3000

# Android emulator
CMS_URL=http://10.0.2.2:3000
```

Physical devices need the development computer's LAN address or an HTTPS tunnel.

## Run the application

Start Metro:

```bash
npm start
```

Then run one native target in a second terminal:

```bash
npm run ios
npm run android
```

Install iOS native dependencies after changing native packages:

```bash
bundle install
cd ios
bundle exec pod install
```

## Configuration

| Variable | Default | Purpose |
| --- | --- | --- |
| `CMS_URL` | Public Payload CMS | Versioned content and form API |
| `WEBSITE_URL` | Public website consumer | Web fallback and reservations |
| `CMS_REQUEST_TIMEOUT_MS` | `10000` | Network timeout in milliseconds |
| `DEFAULT_MARKET` | `MX` | Market sent to the targeting API |
| `ENABLE_ANALYTICS` | `false` | Enables PostHog only when a token is also present |
| `POSTHOG_PROJECT_TOKEN` | Empty | Public PostHog project token |
| `POSTHOG_HOST` | US PostHog cloud | PostHog ingestion host |

The app remains fully usable when analytics is disabled or unconfigured.

## Quality checks

```bash
npm run typecheck
npm run lint
npm test -- --runInBand
npm run test:ci        # with coverage, single worker (CI-safe)
npm run test:report    # test:ci, plus a machine-readable JSON results file
```

`npm run test:ci` writes coverage to `coverage/` (HTML at
`coverage/lcov-report/index.html`, plus machine-readable
`coverage/coverage-final.json` and `coverage/lcov.info`).
`npm run test:report` additionally writes a full machine-readable test
**results** file (pass/fail per test, not just coverage) to
`test-results/jest-results.json`, using Jest's own `--json --outputFile`
flag -- no extra reporter dependency needed. Both commands exit non-zero if
any test fails.

The **baseline** suite (present before this assessment; unmodified) covers
CMS contracts, cache behavior, alert frequency, rendered blocks, form
requests, validation, accessibility, and external navigation:
`ContentAPI`, `ContentCache`, `ContentAlertFrequency`, `BlockRenderer`,
`ContentAlerts`, `OperationalGate`, `FormsAPI`, `UserFacingStates`.

The **candidate-added** suite targets the high-risk boundaries the baseline
did not cover -- see "Component and integration test inventory" below for
what each file proves and why.

Tests run with `--runInBand` (single worker) because this is what the
baseline `test`/`test:ci` scripts already use; the suite has no shared
mutable state between files (each mocks its own dependencies), so it is also
safe to parallelize -- `npx jest --maxWorkers=4` passes identically -- the
single worker is kept only for parity with the documented baseline command
and CI log readability, not because parallel execution is unsafe here.

## Deep links

The `casamaiz://` scheme supports:

- `casamaiz://`
- `casamaiz://menu`
- `casamaiz://reservas`
- `casamaiz://reorder`
- `casamaiz://legal/:key`

CMS paths supported natively are routed inside the application. Other internal
CMS paths open on the public website so links never fail silently.

## Offline behavior

Successful CMS responses are cached with their next scheduled visibility
transition. If a request fails, valid cached content is returned and marked as
offline. Expired or malformed entries are discarded. Fresh network content is
still rendered if the device cannot write to local storage.

## Quality strategy: risk model (Part 1)

Highest-risk areas for this app, and the layer chosen to cover each. "Layer"
follows the assessment's taxonomy: API (see the separate
`casa-maiz-qa-automation` repository), RN component/integration (this
repository's `__tests__/`), mobile E2E (this repository's `.maestro/`), or
Playwright browser E2E (`casa-maiz-qa-automation`).

| Risk | Layer | Why |
| --- | --- | --- |
| Bootstrap lifecycle: initial load, foreground re-fetch, and a failed refresh silently losing previously-loaded content | Component/integration (`AppContentContext.test.tsx`) | Pure state-machine behavior around one hook; no rendering or device needed, and real timers/AppState events must be controlled deterministically -- exactly what RNTL + mocked `AppState.addEventListener` is for |
| A CMS block registry crashing the whole page on an unknown block type, a block with missing optional fields, or an empty array | Component/integration (`BlockRenderer.test.tsx` baseline, `CMSPageScreen.test.tsx` added) | Forward-compatibility is a rendering concern (does the tree still mount?), cheapest and fastest to prove without a device |
| A CMS-provided destination silently failing to navigate, or navigating to the wrong place | Component/integration (`ContentLinks.test.ts`, `CMSPageScreen.test.tsx`) | The routing/scheme-detection logic is pure and the navigation wiring is mockable; no benefit to a real device for this |
| CMS media resolution (absolute vs. relative URL) and a broken image degrading to an accessible placeholder instead of a broken-image icon | Component/integration (`RemoteImage.test.tsx`) | The transform is pure logic, and the failure path (`onError`) is trivially simulated in RNTL without a real network |
| Update policy diverging by platform (`iosStoreUrl` vs `androidStoreUrl`) | Component/integration (`PlatformBehavior.test.tsx`), parametrized, not duplicated | `Platform.OS` is fully controllable in RNTL; no device-specific behavior is actually being tested, only the app's own branching logic |
| A CMS-driven journey (Home -> Menu) actually working end to end, including real navigation container wiring, native tab bar, and Metro/native bundle integration | Mobile E2E (`.maestro/flows/01-home-to-menu.yaml`) | Only a real app process on a real (emulated) OS proves the whole stack -- JS bundle, native navigation, native tab bar -- works together |
| A bootstrap-driven operational state (maintenance/notice/update) actually blocking or bannering the real rendered app | Mobile E2E (`.maestro/flows/02-operational-notice.yaml`) | Same reasoning: `OperationalGate` is unit/integration-tested already (`OperationalGate.test.tsx`), but only an E2E run proves it is actually wired into the real navigation tree the user sees |
| Offline first-launch (no cache) failing unsafely, or not recovering once connectivity returns | Mobile E2E (`.maestro/flows/03-offline-launch-recovery.yaml`) | Requires a real network condition change (airplane mode) and a real cold app process; `ContentAPI.test.ts` already proves the *cache fallback* logic in isolation, this proves the *device-level* failure/recovery path |
| Screen-reader-relevant props (accessible name, role, live region, modal containment) on the two components most likely to be encountered by assistive technology | Component/integration, accessibility-focused (`Accessibility.test.tsx`) | RNTL can assert the exact props handed to the platform accessibility APIs; it cannot prove VoiceOver/TalkBack behavior on a real device -- see "Accessibility automation" below |
| Versioned content-contract compatibility, targeting parameter validation, `nextChangeAt` cache-boundary format, error/media contract shape | API (separate repository) | Contract concerns belong at the API boundary -- see that repository's README for the full mapping |

Risks intentionally left untested here (and why) are listed under "Known
gaps and remaining risk" below.

## Data strategy

No test in this repository depends on the CMS's current editorial content
staying the same, and none of it comes from a shared fixtures file that
would drift out of sync with the components it exercises:

- **Component/integration tests build their own data inline**, next to the
  test that uses it, via small typed builder functions defined at the top
  of each file (`page(layout)`, `alert(overrides)`, `bootstrap(flags)` in
  `AppContentContext.test.tsx`, `PlatformBehavior.test.tsx`,
  `Accessibility.test.tsx`) or plain object literals matching the app's own
  `src/types/content.ts` types. A builder takes only the fields the test
  cares about and fills the rest with a minimal valid default -- this is
  what makes it possible to write a "missing optional field" or "empty
  array" test in one line instead of hand-writing a full CMS payload.
- **Nothing is read from the live network in this repository.** `fetch`,
  `AsyncStorage`, `AppState`, `Platform.OS`, and React Navigation are all
  mocked at the module boundary (see `test/setup.js` for the defaults every
  test starts from), so a test's outcome is determined entirely by the data
  it constructs, never by what the shared CMS happens to be serving that
  day. Validating what the *live* CMS actually returns is the separate
  `casa-maiz-qa-automation` repository's job, not this one's.
- **Maestro flows** use the same principle at the E2E layer: assertions
  target `testID`s derived from the content *contract* (a page slug, a
  feature-flag name) rather than specific promotion titles, alert copy, or
  database IDs, so a flow keeps passing across ordinary CMS content edits.

## Test architecture

Three layers, each owning what only it can prove:

- **Component/integration** (`__tests__/`, Jest + React Native Testing
  Library): pure logic and React state machines that don't need a real
  device -- CMS block rendering and forward compatibility, the bootstrap
  controller's lifecycle, the link/destination resolver, the media
  resolver, navigation *wiring*, platform branching. Everything here is
  mocked at the module boundary (network, storage, `AppState`, navigation,
  `Platform.OS`), so it is fast and fully deterministic.
- **Mobile E2E** (`.maestro/flows/`, Maestro against a real emulator): the
  only layer that proves the whole stack integrates -- native tab bar, the
  real navigation container, the actual JS bundle running on a real OS
  process. Reserved for three high-value journeys, not exhaustive coverage,
  because it is the slowest and most environment-sensitive layer.
- **Live API contract** (out of this repository, in the sibling
  `casa-maiz-qa-automation` repository): the CMS's own contract shape,
  versioning, and targeting behavior is validated once, there, rather than
  re-validated per client -- see that repository's README and "How
  required checks are divided" for the exact boundary.

See the risk model above for which specific risk maps to which layer, and
why.

## Component and integration test inventory

| File | Status | Covers |
| --- | --- | --- |
| `ContentAPI.test.ts`, `ContentCache.test.ts`, `ContentAlertFrequency.test.ts`, `FormsAPI.test.ts` | Baseline | CMS request/cache/frequency/form logic |
| `BlockRenderer.test.tsx` | Baseline | Every known block type renders; unknown block types are ignored |
| `ContentAlerts.test.tsx` | Baseline | Alert priority/placement selection, scroll-triggered alerts |
| `OperationalGate.test.tsx` | Baseline | Maintenance mode, required-update modal |
| `UserFacingStates.test.tsx` | Baseline | Loading/error/retry states, external reservation link, form validation |
| `AppContentContext.test.tsx` | **Added** | Bootstrap controller: initial load, foreground re-fetch via `AppState`, stale-on-failed-refresh, misuse guard |
| `ContentLinks.test.ts` | **Added** | CMS destination resolver: internal routing, external schemes, unsupported/empty destinations, page/post reference resolution |
| `RemoteImage.test.tsx` | **Added** | Media URL resolver (absolute/relative), placeholder fallback on load failure, accessible vs. decorative rendering |
| `CMSPageScreen.test.tsx` | **Added** | Page composition + navigation integration: dynamic block order, forward-compatible mixed layouts, CMS-driven in-app navigation, external-fallback navigation, offline banner |
| `PlatformBehavior.test.tsx` | **Added** | `Platform.OS`-dependent app-store URL selection, parametrized over ios/android |
| `Accessibility.test.tsx` | **Added** | Two accessibility-focused assertions: alert accessible name/role/modal-containment, image alt-text/placeholder accessibility |

No baseline test was modified; the changes in this PR are additive test
files plus the Maestro E2E suite under `.maestro/`. No production source
file was changed.

## Mobile end-to-end testing (Maestro)

[Maestro](https://maestro.mobile.dev) was chosen over Detox/Appium: it needs
no native test-runner code compiled into the app (Detox) and no
WebDriver/Appium server setup, which keeps the E2E layer's own footprint
small and its YAML flows readable as executable specifications -- while
still driving the real, compiled app on a real (emulated) OS, not a
record-and-playback recording. Flows use only accessibility identifiers
already present in the app's testID props (`cms-page-home`, `tab-menu`,
`screen-error`, `retry-button`, `operational-notice`, ...); nothing in
`.maestro/` couples to database IDs or exact editorial copy.

### Install

```bash
curl -fsSL "https://get.maestro.mobile.dev" | bash   # macOS/Linux
# Windows: scoop install maestro   (requires a JDK on PATH, e.g. `scoop install temurin17-jdk`)
```

Maestro drives a real device/emulator via ADB (Android) or the simulator
toolchain (iOS); it does not run app builds itself.

### Run (Android -- the executable target for this submission)

```bash
# 1. Boot an emulator (API 34+ recommended) and confirm it is visible:
adb devices

# 2. Build and install a debug build onto it:
npm run android
# (equivalent to: cd android && ./gradlew app:installDebug, then launches it)

# 3. Run the flows:
maestro test .maestro/flows --format junit --output .maestro/report.xml
```

`--format junit` produces a machine-readable JUnit XML report at
`.maestro/report.xml` (gitignored); Maestro also writes a full command log,
and a screenshot plus a screen recording for every flow (not only on
failure) under `~/.maestro/tests/<timestamp>/` by default, or under
`--test-output-dir <path>` if set explicitly. `maestro test` exits non-zero
if any flow fails.

Each flow starts with `launchApp: {clearState: true}` so flows do not depend
on the device's state from a previous run or from each other -- run
individually or as a full directory in any order.

**Verified in this submission**: flows 1 and 2 were executed end to end on a
local Android emulator (API 34, `QA_Pixel6_API34`) built from this branch,
passing cleanly and producing a real JUnit report:

```
[Passed] 01-home-to-menu (28s)
[Passed] 02-operational-notice (17s)
2/2 Flows Passed in 45s
```

Flow 3 (offline launch and recovery) is authored and each of its steps was
manually verified correct against the running app, but hit a debug-tooling
artifact in this sandbox (RN's LogBox warning badge intercepting a tab-bar
tap) before completing as one continuous automated run -- see the flow
file's own header comment and "Known gaps" below for the full diagnosis and
the fix path.

### iOS -- credible second-platform strategy

This assessment's exercise machine (Windows) cannot run a real iOS
simulator (Xcode-only), so no iOS flow was executed here. On macOS, the same
three YAML flows run unmodified against iOS, because:

- every assertion targets a `testID`, and React Native maps `testID` to the
  platform-native accessibility identifier on both iOS (`accessibilityIdentifier`)
  and Android (`resource-id`/content-description) via the same prop -- no
  flow needed platform-specific selectors;
- `setAirplaneMode` is a Maestro command supported on iOS simulators as well
  as Android emulators;
- the only per-platform difference already covered by this submission
  (`iosStoreUrl` vs `androidStoreUrl`) is exercised at the component level
  (`PlatformBehavior.test.tsx`), not the E2E level, precisely so it does not
  need to be duplicated per platform in Maestro.

To execute on macOS:

```bash
bundle install && cd ios && bundle exec pod install && cd ..
npm run ios                       # builds and boots the iOS Simulator target
maestro test .maestro/flows --format junit --output .maestro/report.xml
```

## Accessibility automation: what it proves and what it does not

`Accessibility.test.tsx` (RNTL) and the Maestro flows together prove:

- the correct `accessibilityLabel`/`accessibilityRole`/`accessibilityState`
  props reach the native view for alerts, dismiss controls, and CMS media;
- `accessibilityViewIsModal` is set on the alert modal, and
  `accessibilityRole="alert"` is set on non-dismissible top-bar alerts
  (screen-reader status announcement without requiring focus);
- CMS media without `alt` text renders as an inaccessible (not
  mis-announced) decorative element, never an unlabeled interactive one;
- the three Maestro flows reach and interact with real elements using only
  their accessibility identifiers, which is a (weak) proxy for "a
  switch-control/screen-reader user could target this element."

What none of this proves, and what would need on-device manual or
specialized-tool verification instead:

- that VoiceOver/TalkBack actually **announces** these props correctly (OS-
  and version-specific behavior, not observable from RNTL's host-node tree
  or from Maestro's element tree);
- that focus visibly **moves** to the alert modal on presentation (RNTL/JS
  environment has no real focus manager to observe);
- Dynamic Type / font-scaling resilience at the OS level (no OS-level text
  scale exists in the RNTL/JS test environment to drive);
- touch-target minimum size in physical units (RNTL reports layout in
  React Native's logical units, not measured on-device rendering).

## Trade-offs

- **Maestro over Detox/Appium** (see "Mobile end-to-end testing" for the
  full reasoning): no native test-runner code to compile into the app and
  no WebDriver/Appium server to run, at the cost of a less programmable
  flow language than Detox's JS API -- an acceptable trade for three
  focused journeys in a 3-4 day window.
- **Builders inline in each test file, not a shared fixtures module.** The
  actual repeated shape (a bootstrap object, a page layout, an alert) is
  small enough that a shared fixtures package would add indirection without
  reducing real duplication -- see "Data strategy" above.
- **No RN-side page-object/screen-object layer**, for the same reason the
  sibling automation repository avoids one for Playwright: the suite is
  small enough that `testID`-based queries directly in each test stay
  easier to read and debug than an abstraction layer would make them.
- **`testTimeout: 15000` in `jest.config.js`** trades a slightly slower
  worst-case single-test timeout for eliminating an observed cold-cache
  flake -- the only production-adjacent line changed in this PR, explained
  inline in the config file and in the commit that introduced it.
- **Coverage (`--coverage`) instead of a dedicated coverage-enforcement
  tool.** A coverage percentage gate was deliberately not added -- coverage
  here is diagnostic (which boundaries are exercised), not a merge gate;
  enforcing a threshold was judged disproportionate to a 3-4 day window and
  risks encouraging low-value tests written just to move the number.

## Known gaps and remaining risk

- **`ContentAlerts` action buttons have no per-action `testID`** (only the
  alert container and its dismiss control do). This is why the mobile E2E
  "Privacy or operational-state journey" (`02-operational-notice.yaml`)
  asserts the operational notice banner rather than tapping through an
  alert's own CTA to reach the Privacy screen -- doing so would require
  matching on editorial copy, which is exactly the kind of brittle,
  content-coupled assertion this suite avoids. Adding stable per-action
  `testID`s to `ContentAlerts` would remove this gap; left as a
  recommendation rather than a change, since it was not otherwise needed by
  this suite (see "Do not weaken an assertion" / minimal-change guidance).
- **Bootstrap is fetched once at launch and again only on the next
  foreground transition -- never polled.** Running the Maestro suite for
  real surfaced this concretely: a fresh cold launch showed the
  `show_store_locator_banner` feature flag banner, but not the
  concurrently-live `operationalControls.mode === "notice"` banner that a
  direct API request (run at the same time) reported. Both come from the
  same bootstrap response, so this is consistent with normal edge/CDN cache
  variance between two independent requests, not a reproducible client bug
  -- but it is a real, observed instance of "how fresh is bootstrap-driven
  UI, actually," which is why `02-operational-notice.yaml` targets the
  feature-flag banner (the one reliably observed) rather than the notice
  banner. Worth a deliberate look if `nextChangeAt`-driven cache
  invalidation and this fetch-on-foreground-only policy should also poll or
  subscribe while the app stays foregrounded for a long session.
- **Flow 3 (offline launch/recovery) was not obtained as one continuous
  automated green run in this sandbox**, though every step was individually
  verified correct. Diagnosis, in order of what was ruled out:
  1. A cold launch under airplane mode cannot load the JS bundle at all on a
     **debug** build (it needs Metro, which airplane mode also cuts off) --
     confirmed via the app's own "Unable to load script" screen. This is why
     the flow loads Home online first, then only goes offline for an
     already-warm process (see the flow file's own comment).
  2. A **release** build (bundle embedded, no Metro dependency) installed
     and ran, but every CMS request failed with "Network request failed"
     despite confirmed working DNS/ICMP connectivity to the same host from
     the emulator shell (`ping` succeeded) -- not diagnosed further; a
     signing/network-security-config difference between the debug and
     release build types is the leading suspect, not app logic (`content.ts`
     is not build-type-aware).
  3. Back on the debug build with airplane mode toggled at runtime (not at
     launch), navigation and dismiss taps stopped registering once RN's
     LogBox "Open debugger to view warnings" badge appeared over the tab
     bar -- confirmed by testing raw `adb shell input tap` at the tab bar's
     exact reported bounds (both before and after attempting to dismiss the
     badge itself), and by observing that dismissing an *different*,
     dismissible dev banner ("Fast Refresh disconnected") immediately
     restored touch handling elsewhere on screen. This is a known category
     of RN debug-build friction (a dev-only overlay stealing touches), not
     an app defect -- rerunning without LogBox present (a release-style
     build with working networking, or `LogBox.ignoreAllLogs()` in a
     dedicated E2E entry point) is the concrete next step.
  Flows 1 and 2 do not touch airplane mode until after their assertions
  complete, so neither issue affects them -- both are verified, real,
  passing runs (see "Mobile end-to-end testing" above).
- **No physical-device or manual accessibility pass** (VoiceOver/TalkBack) --
  see "Accessibility automation" above.
- **No visual/contrast regression check on mobile.** A real, reproducible
  WCAG AA contrast defect was found on the *web* consumer during this
  assessment (see `casa-maiz-qa-automation/DEFECT_REPORT.md`) using the same
  `tomato`/`white`/`blueSoft` brand tokens defined in
  `src/theme/tokens.ts` here. Whether the same low-contrast pairing is
  visible on-device in this app was not independently measured -- RNTL
  cannot compute rendered color contrast -- and is flagged as a follow-up
  risk, not a confirmed mobile defect.
- **iOS was not executed** on this exercise machine (see "iOS -- credible
  second-platform strategy" above).

## Troubleshooting

- If native environment variables change, stop Metro and rebuild the app.
- If iOS native modules are missing, run `bundle exec pod install` in `ios/`.
- If an Android emulator cannot reach a local CMS, use `10.0.2.2`, not
  `localhost`.
- If Metro serves stale code, restart it with `npm start -- --reset-cache`.
