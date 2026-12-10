// powerprompt in VS Code: the preview of a .typ talk as a custom editor beside VS Code's text editor (Open Preview to
// the Side, or Reopen Editor With…), generating through the models VS Code offers. It runs where the workspace is,
// a Remote SSH host included, or locally.
import * as vscode from 'vscode';
import { Models } from './lm';
import { PreviewProvider, VIEW_TYPE } from './preview';

export function activate(context: vscode.ExtensionContext) {
  const log = vscode.window.createOutputChannel('powerprompt', { log: true });
  const models = new Models();
  const provider = new PreviewProvider(context, models, log);
  context.subscriptions.push(
    log,
    models,
    vscode.window.registerCustomEditorProvider(VIEW_TYPE, provider, { webviewOptions: { retainContextWhenHidden: true } }),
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
  return { provider, models };
}

export function deactivate() {}
