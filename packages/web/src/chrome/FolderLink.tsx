import { useRef } from 'react';
import { Button, Dialog, Heading, Popover } from 'react-aria-components';
import { Check, CircleX, FolderOpen, FolderSync, LoaderCircle, TriangleAlert, Unplug } from 'lucide-react';
import { useApp, type Store } from '../app/store';
import type { Talks } from '../app/talk';
import type { FolderLink as Link, Lines } from '../model/sync';
import { Tip } from '../ui/Tip';

const TIP: Record<Link['phase'], string> = {
  synced: 'Shows the folder this talk is written to',
  writing: 'Shows the folder this talk is written to',
  conflict: 'Shows both versions to pick one',
  reconnect: 'Allows writing the folder again',
  failed: 'Shows why the folder is not written',
};

/** The folder the talk is synced with, and how that stands; a click opens what the state needs. */
export function FolderLink({ store, talks }: { store: Store; talks: Talks | null }) {
  const link = useApp(store, (s) => s.link);
  const name = useApp(store, (s) => s.name);
  const open = useApp(store, (s) => s.overlay === 'link');
  const ref = useRef<HTMLButtonElement>(null);
  if (!link) return null;
  const { phase } = link;
  if (phase === 'reconnect')
    return (
      <Tip text={TIP.reconnect}>
        <Button className="flink" data-phase="reconnect" onPress={() => void talks?.reconnect()} data-testid="folder">
          <Unplug size={14} aria-hidden />
          <span className="fn">{link.folder}</span>
          <span className="rc">Reconnect folder</span>
        </Button>
      </Tip>
    );
  return (
    <>
      <Tip text={TIP[phase]}>
        <Button
          ref={ref}
          className={`flink${open ? ' on' : ''}`}
          data-phase={phase}
          onPress={() => store.open(open ? null : 'link')}
          aria-label={`${link.folder}: ${phase === 'failed' ? 'not written' : phase}`}
          data-testid="folder"
        >
          <FolderSync size={14} aria-hidden />
          <span className="fn">{link.folder}</span>
          <State phase={phase} />
        </Button>
      </Tip>
      <Popover triggerRef={ref} isOpen={open} onOpenChange={(o) => !o && store.close()} placement="bottom end" className="dd flpop" offset={6}>
        <Dialog aria-label={`Folder ${link.folder}`}>{open && <Details link={link} typ={`${name}.typ`} talks={talks} />}</Dialog>
      </Popover>
    </>
  );
}

function State({ phase }: { phase: Link['phase'] }) {
  if (phase === 'synced') return <Check size={13} className="st" aria-hidden />;
  if (phase === 'writing') return <LoaderCircle size={13} className="st spin" aria-hidden />;
  if (phase === 'conflict') return <TriangleAlert size={13} className="st" aria-hidden />;
  return <CircleX size={13} className="st" aria-hidden />;
}

const CAUSE: Record<NonNullable<Link['failure']>, (typ: string) => string> = {
  denied: () => 'No permission',
  'file-gone': (typ) => `${typ} deleted`,
  'folder-gone': () => 'Folder moved or deleted',
  error: () => 'Not written',
};

const time = (at: number) => new Date(at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function Delta({ l }: { l: Lines }) {
  return (
    <span className="delta">
      <span className="add">+{l.added}</span>
      <span className="rem">−{l.removed}</span>
    </span>
  );
}

function Details({ link, typ, talks }: { link: Link; typ: string; talks: Talks | null }) {
  // A folder that is gone cannot be tried again through its old handle; picking it (or another) again is the way back.
  const gone = link.phase === 'failed' && link.failure === 'folder-gone';
  const other = !gone && (
    <Button className="opt" onPress={() => void talks?.chooseFolder()}>
      <FolderOpen size={14} aria-hidden />
      Choose another folder
    </Button>
  );
  const unlink = (
    <Button className="opt" onPress={() => talks?.unlink()}>
      <Unplug size={14} aria-hidden />
      Unlink folder
    </Button>
  );
  return (
    <>
      <div className="flhead" data-phase={link.phase}>
        <FolderSync size={16} aria-hidden />
        <Heading slot="title" className="fn">
          {link.folder}
        </Heading>
        <span className="chip">
          {link.phase === 'synced' && (link.at ? `Synced ${time(link.at)}` : 'Synced')}
          {link.phase === 'writing' && 'Writing'}
          {link.phase === 'conflict' && 'Changed in both'}
          {link.phase === 'failed' && CAUSE[link.failure ?? 'error'](typ)}
        </span>
      </div>
      {link.phase === 'conflict' && link.conflict && (
        <div className="sides">
          <div className="side">
            <span className="k">In the folder</span>
            <Delta l={link.conflict.file} />
            <Button className="btn" onPress={() => void talks?.resolve('file')}>
              Load the file's version
            </Button>
          </div>
          <div className="side">
            <span className="k">In the editor</span>
            <Delta l={link.conflict.editor} />
            <Button className="btn" onPress={() => void talks?.resolve('editor')}>
              Keep this version
            </Button>
          </div>
        </div>
      )}
      {link.phase === 'failed' && (
        <>
          {link.message && <div className="msg">{link.message}</div>}
          <div className="fla">
            {gone ? (
              <Button className="btn pri" onPress={() => void talks?.chooseFolder()} autoFocus>
                <FolderOpen size={14} aria-hidden />
                Choose another folder
              </Button>
            ) : (
              <Button className="btn pri" onPress={() => void talks?.retry()} autoFocus>
                {link.failure === 'file-gone' ? 'Write it again' : 'Try again'}
              </Button>
            )}
          </div>
        </>
      )}
      <div className="flmore">
        {other}
        {unlink}
      </div>
    </>
  );
}
