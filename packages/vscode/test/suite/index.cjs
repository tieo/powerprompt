// The extension's end-to-end tests, run in VS Code's extension host by test/run.mjs: each acts through the VS Code
// API (open, move the cursor, edit, undo) or on the preview itself, and reads what the preview shows from its
// webview's DOM over the window's DevTools protocol. Spec: spec/ui.yaml, vscode.
const vscode = require('vscode');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const TALK = vscode.Uri.file(process.env.PP_TALK);
const DIR = path.dirname(process.env.PP_TALK);
const STUB_MODELS = ['stub-haiku-1', 'stub-sonnet-1', 'stub-opus-1'];

async function until(fn, what, ms = 20_000) {
  const t0 = Date.now();
  let last;
  for (;;) {
    try {
      const v = await fn();
      if (v) return v;
    } catch (e) {
      last = e;
    }
    if (Date.now() - t0 > ms) throw new Error(`${what}: not within ${ms / 1000} s${last ? ` (${last.message.split('\n')[0]})` : ''}`);
    await new Promise((r) => setTimeout(r, 100));
  }
}

const lineOf = (doc, text) => {
  const i = doc.getText().indexOf(text);
  assert.ok(i >= 0, `the talk holds "${text}"`);
  return doc.positionAt(i).line;
};
const textEditor = () => vscode.window.visibleTextEditors.find((e) => e.document.uri.fsPath === TALK.fsPath);
const scriptTabs = () => vscode.window.tabGroups.all.flatMap((g) => g.tabs.filter((t) => t.input instanceof vscode.TabInputCustom && t.input.viewType === 'powerprompt.script'));
const previewTabs = () => vscode.window.tabGroups.all.flatMap((g) => g.tabs.filter((t) => t.input instanceof vscode.TabInputCustom && t.input.viewType === 'powerprompt.preview'));
const versions = (scene) => {
  const dir = path.join(DIR, '.powerprompt/scenes', scene);
  return fs.existsSync(dir) ? fs.readdirSync(dir).sort().map((f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'))) : [];
};

/** Lines of the run, to stdout and to .test/shots/log.txt, which outlives a window whose output goes nowhere. */
const log = (line) => {
  console.log(line);
  fs.appendFileSync(path.join(process.env.PP_SHOTS, 'log.txt'), line + '\n');
};

exports.run = async function run() {
  log(`suite started in VS Code ${vscode.version}`);
  const { chromium } = require(process.env.PP_PLAYWRIGHT);
  const browser = await until(() => chromium.connectOverCDP(`http://127.0.0.1:${process.env.PP_CDP_PORT}`), 'the window answers over DevTools');
  const page = await until(() => browser.contexts().flatMap((c) => c.pages()).find((p) => p.url().includes('workbench')), 'the workbench page');
  await page.setViewportSize({ width: 1600, height: 1000 }).catch(() => {});
  // The webview's own errors and warnings go into the log, so a failure shows its cause.
  page.on('console', (m) => (m.type() === 'error' || m.type() === 'warning') && log(`    console ${m.type()}: ${m.text().slice(0, 300)}`));
  page.on('pageerror', (e) => log(`    page error: ${e.message.slice(0, 300)}`));
  const shot = (name) => page.screenshot({ path: path.join(process.env.PP_SHOTS, `${name}.png`) });

  // VS Code asks once whether this extension may use another extension's models; a person allows it.
  const consent = setInterval(async () => {
    const allow = page.locator('.monaco-dialog-box .monaco-button', { hasText: /^Allow/ });
    if (await allow.count().catch(() => 0)) await allow.first().click().catch(() => {});
  }, 300);

  /** The preview's frame in the webview, once its stage is there. */
  const preview = () =>
    until(async () => {
      for (const f of page.frames()) if (await f.locator('[data-testid=stage][data-ready]').count().catch(() => 0)) return f;
    }, 'the preview shows its stage');
  const stage = async () => (await preview()).locator('[data-testid=stage]');
  const label = async () => (await stage()).getAttribute('aria-label');
  /** The words the stage's player frame shows. */
  const stageText = async () => {
    const el = await (await stage()).locator('iframe').first().elementHandle();
    const f = await el.contentFrame();
    return f.locator('body').innerText();
  };
  const cursorTo = async (line, col = 0, anchorLine) => {
    const ed = textEditor();
    const at = new vscode.Position(line, col);
    ed.selection = new vscode.Selection(anchorLine == null ? at : new vscode.Position(anchorLine, 0), at);
  };
  /** The stage on truetime, by the text editor's cursor. */
  const onTruetime = async () => {
    await cursorTo(lineOf(textEditor().document, 'a single horizontal interval bar') + 1);
    await until(async () => /^Scene truetime/.test(await label()), 'stage on truetime');
  };
  /**
   * Clicks like a person (pointer down, then up) and logs it when the webview's document lost focus at pointer down,
   * which leaves the press without effect: an open finding (packages/vscode/README.md), logged with what lay under
   * the pointer so a failing run carries its evidence.
   */
  const press = async (loc, what) => {
    const f = await preview();
    await loc.hover();
    await page.mouse.down();
    if (!(await f.evaluate(() => document.hasFocus())))
      log(`    ${what}: the webview lost focus at pointer down; under the pointer: ${await loc.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        return at === el || el.contains(at) ? 'the button itself' : at ? at.outerHTML.slice(0, 300) : 'nothing';
      })}`);
    await page.mouse.up();
  };
  const stub = (o) => vscode.commands.executeCommand('stub.set', o);
  const seen = () => vscode.commands.executeCommand('stub.seen');

  const tests = [
    [
      'Open Preview to the Side: the preview beside the text editor, focus stays in the text editor',
      async () => {
        const doc = await vscode.workspace.openTextDocument(TALK);
        await vscode.window.showTextDocument(doc, vscode.ViewColumn.One);
        const opened = Date.now();
        await vscode.commands.executeCommand('powerprompt.openPreview');
        await until(() => previewTabs().length === 1, 'a preview tab');
        assert.equal(previewTabs()[0].group.viewColumn, vscode.ViewColumn.Two);
        assert.equal(vscode.window.activeTextEditor?.document.uri.fsPath, TALK.fsPath);
        await preview();
        const slide = (await stage()).frameLocator('iframe');
        const title = slide.locator('.ct-title .pp-ch').first();
        await title.waitFor({ state: 'visible' });
        await until(() => title.evaluate((el) => {
          const r = el.getBoundingClientRect();
          const line = el.closest('.ct-title').getBoundingClientRect();
          return el.checkVisibility({ opacityProperty: true }) && r.top < line.bottom && r.bottom > line.top &&
            r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
        }), 'the title has entered the slide');
        const titleMs = Date.now() - opened;
        // The title has its own entrance animation. Read the player's paint timestamp from its frame clock.
        const paintMs = await title.evaluate((_, start) => {
          const paint = performance.getEntriesByName('first-contentful-paint', 'paint')[0];
          return paint && Math.round(performance.timeOrigin + paint.startTime - start);
        }, opened);
        assert.ok(paintMs > 0, 'the slide frame reported a first contentful paint');
        log(`    player first contentful paint after ${paintMs} ms, title visible after ${titleMs} ms including CDP polling`);
        const parser = await (await preview()).evaluate(() => performance.getEntriesByType('resource')
          .filter((e) => e.name.includes('pp_syntax_bg') && e.name.endsWith('.wasm'))
          .map((e) => e.initiatorType));
        assert.deepEqual(parser, ['link'], 'the parser starts with the page and the module reuses that request');
        await shot('open');
      },
    ],
    [
      'visible fit after zoom and resize in a preview beside the editor',
      async () => {
        const f = await preview();
        const player = await f.locator('[data-testid=stage] iframe').elementHandle();
        const measure = () => f.evaluate(() => {
          const pane = document.querySelector('.pv').getBoundingClientRect();
          const stage = document.querySelector('[data-testid=stage]').getBoundingClientRect();
          return { zoom: devicePixelRatio, width: innerWidth, height: innerHeight, pane: pane.height,
            slide: stage.width, fits: stage.left >= pane.left - 1 && stage.right <= pane.right + 1 &&
              stage.bottom <= pane.bottom + 1 && Math.abs(stage.height - stage.width * 9 / 16) < 1 };
        });
        const initial = await measure();
        const check = async (changed) => {
          // Electron changes the pixel ratio before the workbench finishes laying out its editor groups.
          // Compare against the last settled size, never an intermediate frame from the previous command.
          const size = await until(async () => {
            const m = await measure();
            return changed(m) && m.pane >= m.height - 48 && Math.abs(m.slide - (m.width - 32)) < 2 && m.fits && m;
          }, 'the live slide fits the full preview pane');
          log('    fit ' + JSON.stringify(size));
          assert.ok(await player.evaluate((el) => el.isConnected));
          return size;
        };
        try {
          const rail = f.getByTestId('neighbours');
          await rail.locator('iframe').first().waitFor({ state: 'attached' });
          await rail.evaluate((el) => {
            const frames = [...el.querySelectorAll('iframe')];
            const observer = new MutationObserver(() => {
              if (!el.hasAttribute('aria-busy')) return;
              const current = [...el.querySelectorAll('iframe')];
              el.dataset.retained = String(current.length === frames.length && current.every((frame, i) => frame === frames[i]));
              observer.disconnect();
            });
            observer.observe(el, { attributes: true, attributeFilter: ['aria-busy'] });
          });
          await cursorTo(lineOf(textEditor().document, 'Wait out'));
          await until(async () => (await stageText()).includes('Wait out'), 'the selected words');
          assert.equal(await rail.getAttribute('data-retained'), 'true', 'the outgoing rail keeps its players during the scene change');
          let before = initial;
          for (const action of ['zoomIn', 'zoomIn', 'zoomOut']) {
            await vscode.commands.executeCommand('workbench.action.' + action);
            before = await check((m) => action === 'zoomIn'
              ? m.zoom > before.zoom && m.height < before.height
              : m.zoom < before.zoom && m.height > before.height);
          }
          await vscode.commands.executeCommand('workbench.action.zoomReset');
          await check((m) => Math.abs(m.zoom - initial.zoom) < 0.01 && Math.abs(m.height - initial.height) < 4);
          await page.setViewportSize({ width: 900, height: 500 });
          await check((m) => m.height < 500);
          assert.equal(await label(), 'Scene truetime, step 2');
          assert.ok((await stageText()).includes('Wait out'));
        } finally {
          await vscode.commands.executeCommand('workbench.action.zoomReset');
          await page.setViewportSize({ width: 1600, height: 1000 });
        }
      },
    ],
    [
      'Open Preview to the Side again: the open preview shows, no second one',
      async () => {
        await vscode.commands.executeCommand('powerprompt.openPreview');
        await new Promise((r) => setTimeout(r, 500));
        assert.equal(previewTabs().length, 1);
      },
    ],
    [
      'a .typ opens in the text editor; the preview is the Reopen Editor With option',
      async () => {
        const text = vscode.window.tabGroups.all.flatMap((g) => g.tabs).filter((t) => t.input instanceof vscode.TabInputText && t.input.uri.fsPath === TALK.fsPath);
        assert.equal(text.length, 1);
        // The grammar this extension contributes: a .typ is Typst, highlighted in VS Code's own text editor.
        assert.equal(textEditor().document.languageId, 'typst');
        await shot('text-highlighted');
        const pkg = vscode.extensions.all.find((x) => x.packageJSON.name === 'powerprompt').packageJSON;
        assert.equal(pkg.contributes.customEditors[0].priority, 'option');
      },
    ],
    [
      'move cursor: the stage shows the scene and step under it',
      async () => {
        const doc = textEditor().document;
        const truetime = lineOf(doc, 'a single horizontal interval bar');
        await cursorTo(truetime + 5);
        await until(async () => (await label()) === 'Scene truetime, step 2', 'stage on truetime step 2');
        const t0 = Date.now();
        await cursorTo(lineOf(doc, 'a hierarchy builds top down') - 3);
        await until(async () => /^Scene ntp, step \d$/.test(await label()), 'stage on ntp');
        log(`    stage reached ntp ${Date.now() - t0} ms after the cursor moved (CDP polling included)`);
        await shot('cursor');
      },
    ],
    [
      'move cursor to another scene: the client times each move by its own cursor move',
      async () => {
        const doc = textEditor().document;
        const f = await preview();
        const truetime = lineOf(doc, 'a single horizontal interval bar') + 1;
        const ntp = lineOf(doc, 'a hierarchy builds top down') - 3;
        await cursorTo(truetime);
        await until(async () => /^Scene truetime/.test(await label()), 'stage on truetime');
        await f.evaluate(() => (window.pp.metrics.moveMs.length = 0));
        const wall = [];
        for (let i = 0; i < 6; i++) {
          const t0 = Date.now();
          await cursorTo(i % 2 ? truetime : ntp);
          await until(async () => (await f.evaluate(() => window.pp.metrics.moveMs.length)) > i, 'the player stood on the other scene', 10_000);
          wall.push(Date.now() - t0);
        }
        const ms = (await f.evaluate(() => window.pp.metrics.moveMs)).map(Math.round);
        // The client's own measure of each move fits inside the time this test waited for it.
        ms.forEach((m, i) => assert.ok(m <= wall[i] + 20, `move ${i}: the client measured ${m} ms, the test waited ${wall[i]} ms`));
        log(`    scene changes by cursor: ${ms.join(' ')} ms (the test waited ${wall.join(' ')} ms)`);
      },
    ],
    [
      'select text: the stage follows the selection start, either direction',
      async () => {
        const doc = textEditor().document;
        const a = lineOf(doc, 'a single horizontal interval bar') + 5;
        const b = lineOf(doc, 'a hierarchy builds top down');
        await cursorTo(b, 0, a);
        await until(async () => (await label()) === 'Scene truetime, step 2', 'stage on the start of a forward selection');
        await cursorTo(lineOf(doc, 'a hierarchy builds top down') - 3);
        await until(async () => /^Scene ntp/.test(await label()), 'stage on ntp');
        await cursorTo(a, 0, b);
        await until(async () => (await label()) === 'Scene truetime, step 2', 'stage on the start of a backward selection');
      },
    ],
    [
      'type in the text editor: the words reach the stage; undo takes them back',
      async () => {
        const ed = textEditor();
        const at = ed.document.positionAt(ed.document.getText().indexOf('Wait out the uncertainty'));
        await ed.edit((e) => e.insert(at, 'Really '));
        ed.selection = new vscode.Selection(at, at);
        await until(async () => (await stageText()).includes('Really Wait out'), 'the typed word on the stage');
        await shot('typed');
        await vscode.window.showTextDocument(ed.document, vscode.ViewColumn.One);
        await vscode.commands.executeCommand('undo');
        await until(async () => !(await stageText()).includes('Really'), 'the undone word gone from the stage');
      },
    ],
    [
      'click a step thumbnail: VS Code’s cursor moves to its #state',
      async () => {
        const doc = textEditor().document;
        const scene = lineOf(doc, 'a single horizontal interval bar');
        await cursorTo(scene + 5);
        await until(async () => (await label()) === 'Scene truetime, step 2', 'stage on truetime');
        const f = await preview();
        await press(f.locator('.strip .th').first(), 'step thumbnail');
        await until(() => textEditor().selection.active.line === scene + 1, `cursor on line ${scene + 2}, the first #state (is on ${textEditor().selection.active.line + 1})`);
      },
    ],
    [
      'models from VS Code: listed in Settings, a model per action picked by family, cost included',
      async () => {
        const f = await preview();
        await until(async () => (await f.evaluate(() => window.pp.get().access?.state)) === 'ready', 'the models listed');
        await f.evaluate(() => window.pp.open('settings'));
        const state = f.locator('[data-testid=host-models][data-state=ready]');
        await until(() => state.isVisible(), 'the models state in Settings');
        assert.match(await state.innerText(), /VS Code · 3 models/);
        assert.deepEqual(await f.evaluate(() => window.pp.get().settings.models), { patch: 'stub-haiku-1', redesign: 'stub-sonnet-1', final: 'stub-opus-1' });
        const est = await f.locator('.settings .mrow .est').allInnerTexts();
        assert.ok(est.length === 3 && est.every((t) => t.includes('included')), `estimates say included: ${est.join(' | ')}`);
        assert.equal(await f.locator('.settings .money').count(), 0, 'no daily limit for a seat');
        await shot('settings');
        await page.keyboard.press('Escape');
        await until(async () => !(await state.isVisible()), 'Settings closed');
      },
    ],
    [
      'a look change: patched through vscode.lm, kept in .powerprompt beside the talk',
      async () => {
        await seen();
        const before = versions('truetime').length;
        const ed = textEditor();
        const at = ed.document.positionAt(ed.document.getText().indexOf('the bar shrinks to its typical width') + 'the bar shrinks'.length);
        await ed.edit((e) => e.insert(at, ' slowly'));
        const v = await until(() => versions('truetime')[before], 'a new version of truetime on disk', 40_000);
        assert.equal(v.way, 'patch');
        assert.equal(v.model, 'stub-haiku-1');
        assert.equal(v.included, true);
        assert.equal(v.costUsd, 0);
        assert.match(v.result.css, /\/\*stub patch\*\//);
        const calls = await seen();
        assert.ok(calls.some((c) => c.kind === 'patch' && c.model === 'stub-haiku-1'), JSON.stringify(calls));
        await shot('patched');
      },
    ],
    [
      'Regenerate: a redesign through vscode.lm with the render tool and the pictures',
      async () => {
        await onTruetime();
        await seen();
        const before = versions('truetime').length;
        const f = await preview();
        await press(f.getByRole('button', { name: 'Regenerate', exact: true }), 'Regenerate');
        const v = await until(() => versions('truetime')[before], 'a new version of truetime on disk', 60_000).catch(async (e) => {
          log(`    updates ${JSON.stringify(await f.evaluate(() => window.pp.get().updates))}; stub saw ${JSON.stringify(await seen())}`);
          throw e;
        });
        assert.equal(v.way, 'redesign');
        assert.equal(v.model, 'stub-sonnet-1');
        assert.equal(v.included, true);
        assert.match(v.result.html, /class="stub"/);
        const calls = await seen();
        const kinds = calls.map((c) => c.kind);
        assert.deepEqual(kinds, ['redesign-render', 'critic', 'redesign-done'], JSON.stringify(calls));
        assert.deepEqual(calls[0].tools.sort(), ['compute', 'render']);
        assert.ok(calls[1].images > 0, 'the critic saw the step pictures');
        assert.equal(calls[2].toolResults, 1, 'the render answered as a tool result');
        assert.ok(calls[2].images > 0, 'the designer saw the step pictures');
        await shot('redesigned');
      },
    ],
    [
      'the model refuses: the scene shows the failure in VS Code’s words, the last result stays',
      async () => {
        await stub({ fail: 'stub refuses this request' });
        try {
          await onTruetime();
          const f = await preview();
          const before = versions('truetime').length;
          await press(f.getByRole('button', { name: 'Regenerate', exact: true }), 'Regenerate');
          await until(async () => (await f.evaluate(() => window.pp.get().updates.scenes.truetime?.phase)) === 'failed', 'the update failed').catch(async (e) => {
            log(`    updates ${JSON.stringify(await f.evaluate(() => window.pp.get().updates))}; stub saw ${JSON.stringify(await seen())}`);
            throw e;
          });
          const msg = await f.evaluate(() => window.pp.get().updates.scenes.truetime.message);
          assert.match(msg, /stub refuses this request/);
          const chip = f.locator('[data-testid=update-chip]');
          await until(() => chip.isVisible(), 'the failure chip on the stage');
          await shot('refused');
          assert.equal(versions('truetime').length, before);
        } finally {
          await stub({ fail: null });
        }
      },
    ],
    [
      'no model in VS Code: the state with the reason, back to ready by itself when models come',
      async () => {
        await stub({ models: [] });
        try {
          const f = await preview();
          const none = f.locator('[data-testid=host-models][data-state=none]');
          await until(() => none.isVisible(), 'the no-model state');
          const text = await none.innerText();
          assert.match(text, /No language model in VS Code/);
          assert.match(text, /GitHub Copilot Chat/);
          await shot('no-model');
        } finally {
          await stub({ models: STUB_MODELS });
        }
        const f = await preview();
        await until(async () => (await f.evaluate(() => window.pp.get().access?.state)) === 'ready', 'ready again');
        assert.equal(await f.locator('[data-testid=host-models]').count(), 0);
      },
    ],
    [
      'Ctrl+S in the preview: VS Code saves the document',
      async () => {
        const doc = textEditor().document;
        assert.ok(doc.isDirty, 'edited and unsaved');
        const f = await preview();
        await (await stage()).focus();
        await f.locator('[data-testid=stage]').press('Control+s');
        await until(() => !doc.isDirty, 'the document saved');
        assert.match(fs.readFileSync(TALK.fsPath, 'utf8'), /the bar shrinks slowly/);
      },
    ],
    [
      'Edit in the Script (UI): the script with the preview in the text editor’s column; typing in it edits the document',
      async () => {
        await vscode.window.showTextDocument(await vscode.workspace.openTextDocument(TALK), vscode.ViewColumn.One);
        await vscode.commands.executeCommand('powerprompt.editAsUi', TALK);
        await until(() => scriptTabs().length === 1, 'a script tab');
        await until(() => previewTabs().length === 0, 'the preview beside it closed');
        const f = await until(async () => {
          for (const fr of page.frames()) if (await fr.locator('.sc-script').count().catch(() => 0)) return fr;
        }, 'the script shows');
        await f.evaluate(() => window.pp.goTo({ scene: 'truetime', step: 1 }));
        const field = f.locator('.sc-row.cur textarea').last();
        await field.click();
        await field.press('End');
        await field.pressSequentially(' Really.');
        const doc = (await vscode.workspace.openTextDocument(TALK));
        await until(() => doc.getText().includes('then commit. Really.'), 'the document holds the typing');
        await shot('script');
      },
    ],
    [
      'Text in the script’s switch: VS Code’s text editor on the talk with the preview beside it',
      async () => {
        const f = await until(async () => {
          for (const fr of page.frames()) if (await fr.locator('.sc-script').count().catch(() => 0)) return fr;
        }, 'the script shows');
        await f.getByRole('radio', { name: 'Text' }).click();
        await until(() => scriptTabs().length === 0 && !!textEditor() && previewTabs().length === 1, 'text editor and preview').catch((e) => {
          const tabs = vscode.window.tabGroups.all.map((g) => `${g.viewColumn}: ${g.tabs.map((t) => t.input?.viewType ?? (t.input instanceof vscode.TabInputText ? 'text' : '?')).join(', ')}`);
          log(`    tabs ${tabs.join(' | ')}; text editor ${!!textEditor()}`);
          throw e;
        });
      },
    ],
    [
      'Claude Code installed: its models are listed beside VS Code’s and a call runs through its program, tool calls included',
      async () => {
        const ext = vscode.extensions.all.find((x) => x.packageJSON.name === 'powerprompt').exports;
        process.env.POWERPROMPT_CLAUDE = process.env.PP_STUB_CLAUDE;
        try {
          const st = await ext.models.refresh();
          assert.ok(st.models.includes('claude-code-sonnet'), JSON.stringify(st.models));
          const f = await preview();
          await until(async () => ((await f.evaluate(() => window.pp.get().access?.models)) ?? []).includes('claude-code-opus'), 'the preview lists them');
          const cts = new vscode.CancellationTokenSource();
          const tools = [{ type: 'function', function: { name: 'render', description: 'Renders a step', parameters: { type: 'object', properties: { step: { type: 'number' } } } } }];
          const pic = 'data:image/png;base64,' + Buffer.from('x').toString('base64');
          const a = await ext.chat({ model: 'claude-code-sonnet', messages: [{ role: 'system', content: 'Design.' }, { role: 'user', content: [{ type: 'text', text: 'Scene words' }, { type: 'image_url', image_url: { url: pic } }] }], tools }, cts.token);
          assert.equal(a.message.tool_calls?.[0]?.function.name, 'render');
          assert.deepEqual(JSON.parse(a.message.tool_calls[0].function.arguments), { step: 1 });
          const seen = JSON.parse(fs.readFileSync(path.join(path.dirname(process.env.PP_STUB_CLAUDE), 'seen.json'), 'utf8'));
          assert.deepEqual(seen.blocks, ['text', 'image']);
          assert.ok(seen.args.includes('sonnet') && seen.args.includes('--no-session-persistence'), JSON.stringify(seen.args));
          const b = await ext.chat({ model: 'claude-code-sonnet', messages: [{ role: 'user', content: 'Scene words' }, a.message, { role: 'tool', tool_call_id: a.message.tool_calls[0].id, content: 'rendered' }], tools }, cts.token);
          assert.equal(b.message.content, 'done from the stub');
          assert.equal(b.usage.output, 5);
        } finally {
          process.env.POWERPROMPT_CLAUDE = 'none';
          await ext.models.refresh();
        }
      },
    ],
    [
      'VS Code’s color theme: the preview follows it',
      async () => {
        const f = await preview();
        const cfg = vscode.workspace.getConfiguration('workbench');
        await cfg.update('colorTheme', 'Default Light Modern', vscode.ConfigurationTarget.Global);
        await until(async () => (await f.evaluate(() => document.documentElement.dataset.theme)) === 'light', 'light preview');
        await shot('light');
        await cfg.update('colorTheme', 'Default Dark Modern', vscode.ConfigurationTarget.Global);
        await until(async () => (await f.evaluate(() => document.documentElement.dataset.theme)) === 'dark', 'dark preview');
      },
    ],
  ];

  const filter = process.env.PP_FILTER;
  const rows = [];
  try {
    for (const [name, fn] of tests) {
      if (filter && !filter.split('|').some((f) => name.includes(f))) continue;
      const t0 = Date.now();
      try {
        await fn();
        rows.push({ name, ok: true, ms: Date.now() - t0 });
        log(`  ok    ${name} (${Date.now() - t0} ms)`);
      } catch (e) {
        rows.push({ name, ok: false, ms: Date.now() - t0, error: e.message });
        log(`  FAIL  ${name}\n        ${e.message.split('\n').join('\n        ')}`);
        await shot(`fail-${rows.length}`).catch(() => {});
      }
    }
  } finally {
    clearInterval(consent);
    fs.writeFileSync(path.join(process.env.PP_SHOTS, 'results.json'), JSON.stringify(rows, null, 1));
    await browser.close().catch(() => {});
  }
  const failed = rows.filter((r) => !r.ok).length;
  log(`${rows.length - failed} passed, ${failed} failed`);
  if (failed) throw new Error(`${failed} failed`);
};
