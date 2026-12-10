# powerprompt for VS Code

The live preview of a powerprompt talk (`.typ`) beside VS Code's own text editor, generated through the models VS
Code offers (GitHub Copilot, or any other vendor's chat models), with no CLI installed. The screens, their states and
what every input does are in `spec/ui.yaml` (the `vscode` section).

- **Open Preview to the Side**: the button in a `.typ` editor's title bar, or the command palette. The preview follows
  the text editor's cursor; words you type show on the stage at once; a change that needs a model updates its scenes
  after you stop typing.
- **Text and preview**: a `.typ` opens in the text editor; *Reopen Editor With…* switches between the text editor and
  the powerprompt preview.
- **Models**: Settings in the preview's menu picks a model per action (patch, scene redesign, final generation) from
  the models VS Code lists. A Copilot seat has no per-call price, so every cost shows as *included*.
- **Results** are kept beside the talk in `.powerprompt/` (one JSON per scene version) as soon as a run made them.
  The `.typ` itself is saved by VS Code, so undo, git and dirty state are VS Code's own.

## Remote SSH

The extension runs where the workspace is (`extensionKind: workspace, ui`): on the remote host in a Remote SSH window,
locally otherwise. The preview's page, the parser and the player's frame load from the extension's own files; nothing
loads from the network. Models are reached through `vscode.lm`, which Copilot serves in remote windows too.

Install on a work machine over Remote SSH:

1. Get `powerprompt.vsix` (`nix build .#vscode-extension`, or `pnpm package` in this folder).
2. Copy it to the Windows machine that runs VS Code (or to the remote host; either works).
3. In the Remote SSH window: Extensions view, the `…` menu, *Install from VSIX…*, pick the file. VS Code installs it on
   the remote host, since that is where the workspace is.
4. Open a `.typ` and press the preview button in the editor's title bar.

## How it is built

| part | what |
|------|------|
| `src/extension.ts` | activation: the custom editor, the Open Preview command, the model list |
| `src/preview.ts` | the custom editor: the webview page with its CSP, the document and cursor to the preview, the cursor, undo, redo and save back, `.powerprompt/` files read and written through `vscode.workspace.fs` |
| `src/lm.ts` | `vscode.lm`: the models VS Code lists, and chat calls translated from and to the OpenAI shape the client's generator speaks (system and tool messages, tool calls, pictures) |
| `../web/src/vscode.tsx` | the client in the webview: the web client's preview with the VS Code host (`../web/src/host/vscode.ts`) |
| `../web/src/host/protocol.ts` | the messages between the two |

The webview runs the web client itself (`packages/web`), built in its `vscode` mode; the host interface in
`packages/web/src/host` is the only difference: where the source comes from (VS Code's document), where cursor moves
and saves go (VS Code's text editor), and how a model is called (`vscode.lm` through the extension). The editor column
of the web workspace is empty here and is where the UI editor goes.

## Build and test

```sh
pnpm install
node ../web/scripts/syntax.mjs     # the parser's wasm build (or nix build .#pp-syntax-wasm)
pnpm --filter @powerprompt/player build
pnpm build                         # dist/extension.js and media/
pnpm package                       # powerprompt.vsix (vsce from the dev shell or nixpkgs)
node test/run.mjs [name filter]    # end-to-end in VSCodium under a virtual display
```

The end-to-end tests run VSCodium from the repository's pinned nixpkgs under `xvfb-run`, act through the VS Code API
in the extension host, and read the preview's webview over the window's DevTools protocol with Playwright. Their models
come from a stub provider (`test/stub-lm`) registered through VS Code's own `registerLanguageModelChatProvider`, so
the extension reaches them through `vscode.lm` exactly as it reaches Copilot's. Screenshots land in `.test/shots`.

Open finding: in about half the full runs, a press on Regenerate or a step thumbnail in the preview has no effect;
at pointer down the webview's document loses focus although the button is the element under the pointer. The suite
logs it with that evidence (`press` in `test/suite/index.cjs`); its cause, and whether a real mouse hits it, is open.

The player's frame runs as srcdoc: a webview's frame cannot load a page from the extension's files (its navigation
does not pass the webview's resource loader). The webview's CSP allows the frame's runtime by its hash and scene
code's `new Function`, which stays inside the frame's opaque origin.

To debug in a Remote SSH window: open this folder, run `pnpm build`, and start *Run Extension* with
`--extensionDevelopmentPath` pointing here; the extension host runs on the remote host, the webview's DevTools open
from *Developer: Open Webview Developer Tools*.
