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

Install on a work machine over Remote SSH: hand a coding agent in that VS Code window the line from
[INSTALL.md](../../INSTALL.md); it downloads the build from the `latest` GitHub release and installs it with
`code --install-extension`. `node scripts/release-vsix.mjs` (repository root) publishes the current build there. By
hand: *Install from VSIX…* in the Extensions view's `…` menu, in the Remote SSH window, installs on the remote host.
Then open a `.typ` and press the preview button in the editor's title bar.
