// Loads the extension's core (core.ts, built to dist/core.js). Installed from a source checkout (its folder in the
// extensions directory links to packages/vscode), each build loads the new core in place: the build writes
// .build-id last, the core's registrations are disposed, the rebuilt core starts, and the open previews reopen on it.
// Restarting VS Code's extension host instead would also restart every other extension in the window.
import { realpathSync, watch } from 'node:fs';
import { join } from 'node:path';
import * as vscode from 'vscode';

const TYPES = ['powerprompt.preview', 'powerprompt.script'];
type Core = { start(context: vscode.ExtensionContext, subs: vscode.Disposable[]): unknown; runsInProgress?: () => number };

export function activate(context: vscode.ExtensionContext) {
  const file = join(context.extensionPath, 'dist', 'core.js');
  let subs: vscode.Disposable[] = [];
  let core: Core | null = null;
  const load = () => {
    delete require.cache[require.resolve(file)];
    core = require(file) as Core;
    return core.start(context, subs);
  };
  const api = load();
  context.subscriptions.push({ dispose: () => subs.splice(0).forEach((d) => d.dispose()) });
  let timer: ReturnType<typeof setTimeout> | undefined;
  if (realpathSync(context.extensionPath) !== context.extensionPath) {
    const w = watch(context.extensionPath, (_, name) => {
      if (name !== '.build-id') return;
      clearTimeout(timer);
      timer = setTimeout(() => void reload(), 300);
    });
    context.subscriptions.push({ dispose: () => w.close() });
  }
  async function reload() {
    // Reopening a preview cancels its runs, so a new build waits until none is going.
    if ((core?.runsInProgress?.() ?? 0) > 0) {
      timer = setTimeout(() => void reload(), 5000);
      return;
    }
    const open = vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.input instanceof vscode.TabInputCustom && TYPES.includes(t.input.viewType));
    const again = open.map((t) => ({ uri: (t.input as vscode.TabInputCustom).uri, type: (t.input as vscode.TabInputCustom).viewType, column: t.group.viewColumn }));
    await vscode.window.tabGroups.close(open, true);
    subs.splice(0).forEach((d) => d.dispose());
    try {
      load();
    } catch (e) {
      void vscode.window.showErrorMessage(`powerprompt: the rebuilt extension did not start: ${e instanceof Error ? e.message : String(e)}`);
      return;
    }
    for (const a of again) await vscode.commands.executeCommand('vscode.openWith', a.uri, a.type, { viewColumn: a.column, preserveFocus: true });
  }
  // What the end-to-end tests read, from the core that started first.
  return api;
}

export function deactivate() {}
