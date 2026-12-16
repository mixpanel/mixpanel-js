# AGENTS.md

Guidance for AI coding agents (and humans) working in `mixpanel-browser`, the official Mixpanel JavaScript browser SDK.

## Why this codebase is different

This library runs on third-party websites, and many of them load an auto-updating build from a CDN. A bug here can break a customer's site without them changing anything, which shapes most of the rules below.

- **Never throw from public API calls.** Code that runs on page load, inside a public method, or in a callback must fail quietly. Report real errors with `report_error(msg, err)` on the Mixpanel instance (modules get it passed in as `reportError` / `errorReporter`), not with a bare `console.error`: it also forwards to the customer's `error_reporter` config, so the error reaches whatever error tracking (e.g. Sentry) they've set up. Keep `console` from `src/utils/` for debug-only logging (it respects the `debug` config). Use `safewrap` / `safewrapClass` from `src/utils/` around risky code paths.
- **Backwards compatibility is permanent.** Once a method, config option or behavior is public, it can't be removed. At most it gets deprecated and turned into a no-op, and calling it must still never throw (see `name_tag`).
- **Old browsers matter.** Shipped bundles are ES5. Guard every "modern" Web API (localStorage, sessionStorage, IndexedDB, sendBeacon, Promise, etc.) with feature detection and a fallback. Storage access can throw (privacy modes, blocked third-party storage), so always go through the wrappers.
- **Bundle size matters.** Strictly avoid adding any new 3rd-party production dependencies. Use and extend the existing helpers in `src/utils/` (e.g. the `_` object: `_.each`, `_.extend`, `_.isUndefined`, ...).

## Code style and language constraints

- **Write ES5 in `src/`**: `var`, `function`, prototypal classes, `.bind(this)` for callbacks. No arrow functions, classes, template literals, `let`/`const`, spread or destructuring. The one exception is ES module `import`/`export`, which Rollup resolves at build time.
- **Never touch `window.localStorage` / `window.sessionStorage` directly.** Use `getLocalStorage()` / `getSessionStorage()` from `src/utils/index.js` and the wrappers in `src/storage/`. ESLint enforces this.
- Formatting in `src/`: 4-space indent, single quotes, semicolons, unix line endings. `camelcase` is enforced for identifiers but not properties, and public API names are `snake_case`.
- Tests (`tests/unit`, `tests/browser`) are modern JS and follow a different lint profile: 2-space indent and **backtick** string quotes.
- Run `npm run lint` (or `npm run lint-fix`) before you're done.

## Closure Compiler and the public API

Production bundles are minified with Google Closure Compiler in ADVANCED mode:

- Dot-access names (`foo.bar`) **get renamed**. Bracket-string names (`foo['bar']`) **are preserved**.
- Public methods are exported explicitly by bracket assignment. See the `// EXPORTS (for closure compiler)` block at the bottom of `src/mixpanel-core.js` (`MixpanelLibProto['track'] = MixpanelLibProto.track;`) and similar blocks in `mixpanel-people.js`, `mixpanel-group.js`, `src/flags/index.js`, etc.
- **Every new public method needs an export line**, or it disappears from the minified build. Any property name that crosses the boundary (config keys read from user input, server response fields, `window` globals) must use bracket-string access or be declared in `src/externs.js`.
- Things often work in the dev build and break only in the minified build. The `minified` browser-test suite exists to catch this.

When you add or change public API, also:

1. Update the TypeScript declarations (`src/index.d.ts` and the loader `.d.ts` files in `src/loaders/`), and exercise the new API in `examples/typescript/src/`. CI compiles those examples against the built bundles (`npm run build-dist` runs `tsc` there), which is what catches declaration mistakes.
2. Add new config options to `DEFAULT_CONFIG` in `src/mixpanel-core.js` with a safe, backwards-compatible default (new features are normally off by default).
3. Add a `CHANGELOG.md` entry if the change is notable.

## Architecture overview

Top-level files in `src/` are the core library: `mixpanel-core.js` (the `MixpanelLib` instance: init, track, identify, config, the Closure export block), plus people, groups, persistence and the core-side recorder control. Subdirectories group everything else by concern:

```
src/
  consent/             opt-in/opt-out and consent modes
  transport/           batched, persisted request sending
  storage/             storage wrappers and cross-tab locking
  utils/               shared helpers (the `_` object, console, safewrap, ...)
  autocapture/         automatic event capture (bundled in core)
  recorder/            session replay (async module)
  targeting/           event targeting rules (async module)
  flags/               feature flags (has its own CLAUDE.md)
  visual-experiments/  visual experiments runtime
  loaders/             build entry points (see below)
packages/
  openfeature-web-provider/  separate TypeScript package with its own build/tests
```

### Entry points and bootstrapping (`src/loaders/`)

- **Snippet / script-tag build** (`loader-globals.js`): customers paste `mixpanel-jslib-snippet.js` into their HTML, which creates a stub `mixpanel` object and queues calls until the full library loads. `init_from_snippet()` in `mixpanel-core.js` then replays the queue. Any change to call semantics has to keep working when calls are replayed from that queue.
- **npm module build** (`loader-module.js`): recorder and targeting are bundled in. Alternatives:
  - `loader-module-core.js`: no recorder or targeting.
  - `loader-module-with-async-modules.js`: loads recorder and targeting on demand, like the snippet build.
- **Async modules** (recorder, targeting) are built as separate content-hashed bundles. Their filenames are injected into `src/config.js` placeholders (`__MP_RECORDER_FILENAME__`, ...) at build time by `rollup.config.mjs`. Don't hardcode these names. Keep each async module's directory (`recorder/`, `targeting/`) limited to code in that bundle; core-side code that drives it (e.g. `recorder-manager.js`) lives outside.
- Multiple named instances are supported (`mixpanel.init(token, config, 'name')`), so avoid module-level mutable state that assumes a single instance.

### Persistence

| Data | Storage | Source |
| --- | --- | --- |
| Super properties, identity | Cookie (default) or localStorage | `mixpanel-persistence.js` |
| Request queues for events, people (`/engage`) and groups | localStorage | `transport/request-batcher.js` / `transport/request-queue.js` |
| Session recording queue | IndexedDB | `transport/request-batcher.js` |
| Recording registry (cross-tab) | IndexedDB | `recorder/recording-registry.js` |
| Tab ID | sessionStorage | `mixpanel-core.js` |
| Consent / opt-in-out decision | `opt_out_tracking_persistence_type` (localStorage by default); under `consent_mode: 'require_consent'`, the same store as `persistence` | `consent/opt-out-flag.js`, `consent/opt-out-flag-decisions.js`, `consent/decisions.js` |

`disable_persistence: true` must disable all of the above **except the consent decision**, and new SDK data storage has to respect it. Consent choices are stored separately on purpose and are not gated by `disable_persistence`, so a visitor's opt-out sticks even when other persistence is off. Don't route consent writes through `MixpanelPersistence` or gate them on `disable_persistence`.

## Build

```bash
npm install
npm run build           # fast dev build (unminified) -> build/
npm run build-watch     # rebuild on change
npm run build-full      # dev + minified (Closure) bundles
```

- `build/` is the scratch output and isn't committed.
- `dist/` and the root `mixpanel.js` / `mixpanel.min.js` are **release artifacts generated by maintainers**. Don't edit or regenerate them in feature PRs.
- Don't bump the version in `package.json` or `src/config.js` (`LIB_VERSION`). Maintainers do that at release time.

## Testing

Add or update tests with every behavior change. There are two main layers.

### Unit tests (`tests/unit/`): Mocha + Chai + Sinon in Node with jsdom

```bash
npm test                                   # lint + all unit tests
BABEL_ENV=test npx mocha --require babel-core/register tests/unit/<file>.js   # single file
```

- One file per module (e.g. `tests/unit/request-queue.js` tests `src/transport/request-queue.js`). Import source modules directly from `../../src/...`.
- Shared helpers live in `tests/unit/test-utils/` (mock lib, fake IndexedDB, consent gate, locks, rrweb mocks). Reuse them instead of re-mocking.
- Use `sinon.useFakeTimers()` for anything time-based, and always restore timers, stubs and storage in `afterEach`. A leaked timer or handle keeps Mocha running and fails CI on timeout.
- Use these for logic that doesn't need a real browser: queueing, persistence, consent, utils, targeting and so on.

### Browser integration tests (`tests/browser/`): WebdriverIO + Mocha in real browsers

```bash
npm run build-watch        # terminal 1
npm run integration-test   # terminal 2: headless Chrome, dev build, watch mode
npm run integration-test:full   # dev + minified + CommonJS builds (needs build-watch:full)
```

- Suites live in `tests/browser/client/suites/`. Each exports a function that receives the `mixpanel` instance and defines `describe`/`it` blocks.
- **To add a suite:** create the file, export the test function, and add it to `ALL_TESTS` in `tests/browser/client/index.js`.
- Use a fresh random token and a named instance per test, and clean up with `clearAllLibInstances` (see `suites/track.js`).
- The same suites run against the dev, minified and CommonJS builds. That's how Closure renaming bugs get caught, so check that new public API works in the `minified` run.
- **Iterating:** leave `npm run build-watch` and `npm run integration-test` running. The second command runs WebdriverIO in watch mode against headless Chrome, so you don't need to open a browser. WebdriverIO only reruns when a spec entry file (`tests/browser/*.spec.ts`) changes. Rebuilt library or suite bundles don't trigger a rerun, because `filesToWatch` is disabled due to an upstream WebdriverIO bug. After `build-watch` finishes, `touch tests/browser/dev.spec.ts` to rerun the headless suite.
- **Debugging:** `INSPECT=1 npm run integration-test` lets you attach Chrome DevTools to the headless run via `chrome://inspect`. You can also start `npm run test-server` and open `http://localhost:3001/tests/new/dev` (or `/minified`, `/module-cjs`) in a regular browser. See `tests/browser/README.md`.
- Use these for anything that depends on real DOM, storage, network, cross-tab or loader behavior.

### Legacy QUnit tests (`tests/test.js`, `tests/*.html`)

These are kept for existing coverage only. **Don't add new tests here.** Add them to the unit or browser suites instead.

### `packages/openfeature-web-provider`

This is a TypeScript package with its own `npm test` (Mocha + ts-node). Run it from that directory when you change the package or the flags API it depends on.

## Checklist before finishing a change

- [ ] `npm test` passes (lint + unit).
- [ ] Browser integration tests cover the change if it touches DOM, storage, network or loaders, and they pass in the dev and minified builds.
- [ ] No ES2015+ syntax in `src/`, and modern Web APIs are feature-detected.
- [ ] New public methods are exported in the Closure export block and typed in `.d.ts`.
- [ ] New config options have backwards-compatible defaults in `DEFAULT_CONFIG`.
- [ ] Nothing can throw into the host page.
- [ ] `dist/`, the version number and release files are untouched.
