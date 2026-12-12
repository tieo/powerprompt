import type { Store } from '../app/store';
import { Editor } from './Editor';
import { EditPane } from './Script';

/** Only the standalone client owns a text editor. VS Code supplies its own document and undo history. */
export function editorHost(store: Store) {
  return { side: <EditPane store={store}><Editor store={store} /></EditPane> };
}
