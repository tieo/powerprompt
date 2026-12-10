import { useState, type RefObject } from 'react';
import { Autocomplete, Dialog, Header, Input, Keyboard, Menu as AriaMenu, MenuItem, MenuSection, Popover, SearchField } from 'react-aria-components';
import { Search } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import { ALL, GROUPS, matches, search, type ActionId } from '../model/actions';
import { ACTION_ICON } from '../ui/icons';

export interface Actions {
  run: (id: ActionId) => void;
  enabled: (id: ActionId) => boolean;
  value: (id: ActionId) => string | null;
}

/** Every action, grouped, with its shortcut, dropping from the talk name; Ctrl+K opens the same panel. Its search field
 *  takes typing at once. */
export function Menu({ store, trigger, actions }: { store: Store; trigger: RefObject<HTMLElement | null>; actions: Actions }) {
  const overlay = useApp(store, (s) => s.overlay);
  const open = overlay === 'menu' || overlay === 'palette';
  return (
    <Popover triggerRef={trigger} isOpen={open} onOpenChange={(o) => !o && store.close()} placement="bottom start" className="menu" offset={4} data-testid="menu">
      <Dialog aria-label="Actions">
        <MenuBody key={overlay} store={store} actions={actions} />
      </Dialog>
    </Popover>
  );
}

/** Values too long for the row's end (a model and its cost) sit on a second line under the label. */
const DETAIL = new Set<ActionId>(['regenerate', 'final-generation', 'models']);

function Label({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  const i = q ? text.toLowerCase().indexOf(q) : -1;
  if (i < 0) return <span className="lbl">{text}</span>;
  return (
    <span className="lbl">
      {text.slice(0, i)}
      <mark>{text.slice(i, i + q.length)}</mark>
      {text.slice(i + q.length)}
    </span>
  );
}

function MenuBody({ store, actions }: { store: Store; actions: Actions }) {
  const [query, setQuery] = useState('');
  const hits = search(query).length;
  return (
    <Autocomplete inputValue={query} onInputChange={setQuery} filter={matches}>
      <SearchField className="q" aria-label="Search actions" autoFocus>
        <Search size={16} aria-hidden />
        <Input placeholder="Search actions" />
        <Keyboard className="kbd">Ctrl K</Keyboard>
      </SearchField>
      <AriaMenu
        className={query.trim() ? 'res' : 'cols'}
        aria-label="Actions"
        disabledKeys={ALL.filter((a) => !actions.enabled(a.id)).map((a) => a.id)}
        onAction={(id) => {
          store.close();
          actions.run(id as ActionId);
        }}
        renderEmptyState={() => (
          <div className="empty">
            No action holds “{query.trim()}”
          </div>
        )}
      >
        {GROUPS.map((g) => (
          <MenuSection key={g.name} id={g.name} className="grp">
            <Header className="gh">{g.name}</Header>
            {g.actions.map((a) => {
              const I = ACTION_ICON[a.icon];
              const v = actions.value(a.id);
              return (
                <MenuItem key={a.id} id={a.id} textValue={a.label} className={`it${v && DETAIL.has(a.id) ? ' two' : ''}`}>
                  <I size={15} className="i" aria-hidden />
                  {v && DETAIL.has(a.id) ? (
                    <span className="lbl">
                      <Label text={a.label} query={query} />
                      <span className="det">{v}</span>
                    </span>
                  ) : (
                    <>
                      <Label text={a.label} query={query} />
                      {v && <span className="val">{v}</span>}
                    </>
                  )}
                  {a.keys && <Keyboard className="kbd">{a.keys}</Keyboard>}
                </MenuItem>
              );
            })}
          </MenuSection>
        ))}
      </AriaMenu>
      <div className="foot">
        <span>{query.trim() ? `${hits} of ${ALL.length}` : `${ALL.length} actions`}</span>
      </div>
    </Autocomplete>
  );
}
