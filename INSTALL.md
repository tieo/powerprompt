# Installing the VS Code extension

This page is written for a coding agent (GitHub Copilot's agent mode, Claude Code, any other) to carry out in the
user's VS Code. The user's whole part is to paste one line:

> Install the powerprompt VS Code extension by following https://github.com/tieo/powerprompt/blob/main/INSTALL.md

## Steps for the agent

Run these in the terminal of the VS Code window the extension is for. In a Remote SSH window that is the remote
host's terminal, which is where the extension has to be installed, because it runs where the workspace is.

1. Download the current build. It is a public GitHub release asset, so no sign-in is needed:

   ```sh
   curl -fsSL -o powerprompt.vsix https://github.com/tieo/powerprompt/releases/download/latest/powerprompt.vsix
   ```

   Behind a corporate proxy that re-signs TLS, point `curl` at the company CA bundle with `--cacert <bundle>`;
   never switch certificate checking off.

2. Install it with VS Code's own command line. In a remote terminal `code` is the remote CLI that VS Code puts on
   `PATH` only in VS Code's integrated terminal; from another shell, find it with
   `find ~/.vscode-server -path '*remote-cli/code' | head -1` and call that path.

   ```sh
   code --install-extension powerprompt.vsix --force
   ```

3. Check that it is installed. The output has to list `tieo.powerprompt`:

   ```sh
   code --list-extensions --show-versions | grep tieo.powerprompt
   ```

4. Tell the user to run *Developer: Reload Window* (the extension is active after it), then open a `.typ` file and
   press the preview button in the editor's title bar.

The extension needs VS Code 1.106 or newer. It generates through the models VS Code offers (`vscode.lm`, GitHub
Copilot among them) and through the Claude Code extension when that is installed beside it; nothing else has to be set
up.

## Updating

Run the same steps again; `--force` replaces the installed version.
