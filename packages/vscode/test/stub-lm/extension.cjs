// Language models for the end-to-end tests, registered through VS Code's own provider API, so the extension under
// test reaches them through vscode.lm exactly as it reaches Copilot's. They answer a patch with an edit of the
// current render, a redesign with one render tool call and then "done", the critic with a verdict, and record what
// they were sent. `stub.set` changes the models offered and makes the next requests fail.
const vscode = require('vscode');

const MODELS = ['stub-haiku-1', 'stub-sonnet-1', 'stub-opus-1'];

exports.activate = (context) => {
  let offered = MODELS;
  let fail = null;
  const changed = new vscode.EventEmitter();
  const seen = [];
  const info = (id) => ({ id, name: id, family: id, version: '1', maxInputTokens: 200000, maxOutputTokens: 32000, capabilities: { imageInput: true, toolCalling: true } });
  context.subscriptions.push(
    vscode.lm.registerLanguageModelChatProvider('stub', {
      onDidChangeLanguageModelChatInformation: changed.event,
      provideLanguageModelChatInformation: () => offered.map(info),
      provideTokenCount: async (_m, text) => (typeof text === 'string' ? text.length : 100),
      async provideLanguageModelChatResponse(model, messages, options, progress) {
        const parts = messages.flatMap((m) => m.content);
        const text = parts.filter((p) => p instanceof vscode.LanguageModelTextPart).map((p) => p.value).join('\n');
        const record = {
          model: model.id,
          tools: (options.tools ?? []).map((t) => t.name),
          images: parts.filter((p) => p instanceof vscode.LanguageModelDataPart && p.mimeType.startsWith('image/')).length,
          toolResults: parts.filter((p) => p instanceof vscode.LanguageModelToolResultPart).length,
          kind: '',
        };
        seen.push(record);
        if (fail) throw vscode.LanguageModelError.Blocked(fail);
        if (record.tools.length) {
          if (record.toolResults) {
            record.kind = 'redesign-done';
            progress.report(new vscode.LanguageModelTextPart('done'));
            return;
          }
          record.kind = 'redesign-render';
          const at = text.indexOf('Scene:\n') + 'Scene:\n'.length;
          const scene = JSON.parse(text.slice(at, text.indexOf('\n\nDesign the scene', at)));
          const steps = Math.max(1, Array.isArray(scene.states) ? scene.states.length : (scene.states ?? 1));
          progress.report(new vscode.LanguageModelToolCallPart('call-1', 'render', { render: { steps, html: '<main class="stub"></main>', css: 'main.stub{position:absolute;inset:0;background:#123}' } }));
          return;
        }
        if (text.includes('Current render:')) {
          record.kind = 'patch';
          const current = JSON.parse(text.slice(text.indexOf('Current render:') + 'Current render:'.length).trim());
          const css = String(current.css ?? '');
          const search = css.slice(0, 40);
          progress.report(new vscode.LanguageModelTextPart(JSON.stringify({ edits: [{ field: 'css', search, replace: search + '/*stub patch*/' }] })));
          return;
        }
        record.kind = 'critic';
        progress.report(new vscode.LanguageModelTextPart(JSON.stringify({ composition: 8, typography: 8, hierarchy: 8, motion: null, followsLook: 8, notGeneric: 8, note: 'stub', fixes: [] })));
      },
    }),
    vscode.commands.registerCommand('stub.set', (o) => {
      if (o && 'models' in o) {
        offered = o.models;
        changed.fire();
      }
      if (o && 'fail' in o) fail = o.fail;
    }),
    vscode.commands.registerCommand('stub.seen', () => seen.splice(0)),
  );
};
