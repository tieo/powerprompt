# @powerprompt/web

The web client: the talk's source in an editor beside a live preview of its scenes. The screens, their states and
what every input does are in `spec/ui.yaml`; the decided look is `mocks/web/direction-f.html`.

The build is static files with relative URLs only, so it runs under any host name and base path. Models are reached
through a relative `v1` endpoint (OpenAI compatible) unless the settings name another.

## Parts

| folder | what |
|--------|------|
| `src/model` | decisions as plain functions: where the cursor is (`locate`), what an edit needs (`edit`), each scene's update as a step function of state and event (`updates`), estimates from past runs, the action list, the preview layout, settings |
| `src/app` | the store (all state and every change to it), the app shell with its shortcuts, saving and opening talks |
| `src/editor` | CodeMirror 6 with Typst's Lezer grammar (`codemirror-lang-typst/lezer`), the gutter rail, problem chips and the scrollbar marks |
| `src/stage` | the stage, step thumbnails and neighbouring scenes, each a `@powerprompt/player` instance; `sync.ts` keeps the stage on the spot under the cursor |
| `src/screens` | workspace, overview, present, settings, first run |
| `src/host` | what differs per host: the model source (`ModelSource`: the endpoint, or the models VS Code offers), the VS Code webview's bridge and its messages (`vscode.ts`, `protocol.ts`) |
| `src/storage` | a talk as files (`<name>.typ` and `.powerprompt/`), on disk through the File System Access API, in IndexedDB, as a zip |
| `src/fixtures` | the measured talk from `mocks/web/data.json` and the states generation and checks will produce later |
| `src/playground` | every component in every state (`playground.html`) |
| `src/report` | error reporting to GlitchTip with the Sentry SDK, the layout checks, the app's steps as breadcrumbs, Report a problem, and the replay of a report's state |

A talk opened from a folder or saved to one stays synced with it where the browser has folder access (Chromium):
`src/app/talk.ts` writes the changed files about 1 s after the last change and takes `<name>.typ` changed outside
into the editor (`FileSystemObserver` where the browser has it, else a check every 2 s while the tab shows); what a
read of the file means is `reconcile` in `src/model/sync.ts`. Elsewhere the talk stays in IndexedDB with zips.

Errors and wrong layouts report themselves (spec/ui.yaml, reporting) to the DSN in `report.json` beside `index.html`
(`{"dsn": "https://<key>@<glitchtip host>/<project>"}`). The build ships it empty (`{}`), so a page without reporting
asks for it without a 404; a deployment answers it with its own DSN. Without a DSN nothing is sent and the Sentry SDK
is never fetched. Each event carries the app's state in Sentry's state context (`contexts.state.state.value`), and
`node test/browser.mjs run test/replay.mjs <event.json>` opens the built client in that state at the reported window
size and saves a screenshot beside the file. The build names its commit from `PP_BUILD` or git.

Generation plugs in through `Generator` in `src/model/generate.ts`: `store.generator` runs a scene's patch or
redesign and answers with its result, cost and time. Without one, scenes that need a model stay out of date.

The same client runs in VS Code's webview (`vscode.html`, `src/vscode.tsx`, built with `pnpm build:vscode` into
`dist-vscode` for `packages/vscode`): VS Code's text editor holds the source, so the workspace shows the preview alone,
and the models come from VS Code (`store.access`), their cost "included".

## Fixtures

`?fixture=working,problem` opens the measured talk in those states (`working`, `problem`, `failed`, `limit`, `fresh`,
`full`), leaving the browser's own talk and settings alone. `&line=155` puts the cursor on a line, `&open=menu`
(`palette`, `settings`, `scenes`, `link`), `&screen=overview` (`present`) and `&problem=gps-cut` open those, and
`&link=synced` (`writing`, `conflict`, `reconnect`, `failed:file-gone` and the other causes) shows the talk linked
to a folder in that state, and `&generator=fake&ms=4000` answers runs after 4 s with the current result (`&fail=<message>` fails them).
`?talk=example` opens the measured talk as a talk of its own.

## Build and test

```sh
pnpm install
node scripts/syntax.mjs      # the parser's wasm build at .syntax (nix build .#pp-syntax-wasm)
pnpm --filter @powerprompt/player build
pnpm build                   # dist/: index.html and playground.html
pnpm test                    # vitest: the model, storage, and the stage following the cursor (fast-check)
pnpm test:e2e                # Playwright: the inputs of spec/ui.yaml on the workspace and the menu
pnpm test:layout             # the layout check at 390, 1100 and 1680 wide, light and dark, very full fixture
```

The browser jobs take Playwright and its browsers from the Nix store (`test/browser.mjs`). `node
scripts/fixtures.mjs` rebuilds `src/fixtures/clocks.json` from `mocks/web/data.json`.
