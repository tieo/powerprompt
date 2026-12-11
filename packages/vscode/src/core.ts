// The extension's core, loaded by extension.ts. powerprompt in VS Code: the preview of a .typ talk as a custom editor beside VS Code's text editor (Open Preview to
// the Side, or Reopen Editor With…), generating through the models VS Code offers. It runs where the workspace is,
// a Remote SSH host included, or locally.
import * as vscode from 'vscode';
import { Models, chat } from './lm';
import { PreviewProvider, SCRIPT_TYPE, VIEW_TYPE, runsInProgress } from './preview';

export { runsInProgress };

/** Starts everything the extension does; what it registers goes into `subs`, so a rebuilt core can replace it. */
export function start(context: vscode.ExtensionContext, subs: vscode.Disposable[]) {
  const log = vscode.window.createOutputChannel('powerprompt', { log: true });
  const models = new Models(context.globalState);
  const provider = new PreviewProvider(context, models, log);
  const script = new PreviewProvider(context, models, log, 'script');
  const target = (uri?: vscode.Uri) => uri ?? vscode.window.activeTextEditor?.document.uri ?? activeCustomUri();
  subs.push(
    log,
    models,
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, { webviewOptions: { retainContextWhenHidden: true } }),
    vscode.window.registerCustomEditorProvider(SCRIPT_TYPE, script, { webviewOptions: { retainContextWhenHidden: true } }),
    // UI: the talk in the script beside its preview, in the column it is in.
    vscode.commands.registerCommand('powerprompt.editAsUi', async (uri?: vscode.Uri) => {
      const t = target(uri);
      if (!t) return void vscode.window.showWarningMessage('Open a .typ talk first.');
      const col = vscode.window.activeTextEditor?.viewColumn ?? vscode.ViewColumn.Active;
      // The preview beside it shows the same as the script's own right side, so it closes.
      const side = provider.panels.get(t.toString());
      side?.dispose();
      await vscode.commands.executeCommand('vscode.openWith', t, SCRIPT_TYPE, { viewColumn: col });
    }),
    // Text: VS Code's own text editor on the talk, with the preview beside it.
    vscode.commands.registerCommand('powerprompt.editAsText', async (uri?: vscode.Uri) => {
      const t = target(uri);
      if (!t) return;
      const panel = script.panels.get(t.toString());
      const col = panel?.viewColumn ?? vscode.ViewColumn.Active;
      await vscode.commands.executeCommand('vscode.openWith', t, 'default', { viewColumn: col });
      panel?.dispose();
      await vscode.commands.executeCommand('vscode.openWith', t, VIEW_TYPE, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true });
    }),
    vscode.commands.registerCommand('powerprompt.openPreview', async (uri?: vscode.Uri) => {
      const target = uri ?? vscode.window.activeTextEditor?.document.uri;
      if (!target) return void vscode.window.showWarningMessage('Open a .typ talk first.');
      const open = provider.panels.get(target.toString());
      if (open) return open.reveal(open.viewColumn, true);
      await vscode.commands.executeCommand('vscode.openWith', target, VIEW_TYPE, { viewColumn: vscode.ViewColumn.Beside, preserveFocus: true });
    }),
  );
  void models.refresh();
  // What the end-to-end tests read; nothing else uses it.
  return { provider, script, models, chat };
}

/** The talk of the custom editor in front, where no text editor is active. */
function activeCustomUri(): vscode.Uri | undefined {
  const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input;
  return input instanceof vscode.TabInputCustom ? input.uri : undefined;
}
