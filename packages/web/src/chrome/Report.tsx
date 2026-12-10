import { useEffect, useRef, useState } from 'react';
import { Button, Dialog, Form, Input, ModalOverlay, Modal, TextField } from 'react-aria-components';
import { useApp, type Store } from '../app/store';
import { closeReport, reportProblem, sendNote, useProblemReport } from '../report/problem';
import { Check, CircleCheck, CircleX, Copy, LoaderCircle } from '../ui/icons';
import { Tip } from '../ui/Tip';

/** Report a problem: the report went at the click; this shows how it stands, its id, and takes an optional note. */
export function Report({ store }: { store: Store }) {
  const open = useApp(store, (s) => s.overlay === 'report');
  const r = useProblemReport();
  const [note, setNote] = useState('');
  const [copied, setCopied] = useState(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const noteSent = r.phase === 'sent' && r.note === 'sent';
  // The note field goes once its note is sent; focus moves to Close, so Esc still reaches the dialog.
  useEffect(() => {
    if (noteSent) closeRef.current?.focus();
  }, [noteSent]);
  useEffect(() => {
    if (!open) {
      setNote('');
      setCopied(false);
    }
  }, [open]);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(t);
  }, [copied]);
  const close = () => {
    store.close();
    closeReport();
  };
  return (
    <ModalOverlay isOpen={open} onOpenChange={(o) => !o && close()} isDismissable className="scrim">
      <Modal className="dlg small report" data-testid="report">
        <Dialog aria-label="Report a problem">
          <div className="rp-state" role="status" data-phase={r.phase}>
            {r.phase === 'sending' || r.phase === 'idle' ? (
              <>
                <LoaderCircle size={16} className="spin acc" aria-hidden />
                <span>Sending</span>
              </>
            ) : r.phase === 'sent' ? (
              <>
                <CircleCheck size={16} className="ok" aria-hidden />
                <span>
                  Sent · <code data-testid="report-id">{r.id.slice(0, 8)}</code>
                </span>
                <Tip text={copied ? 'Copied' : 'Copy the report id'}>
                  <Button className="ib" aria-label="Copy the report id" onPress={() => void navigator.clipboard?.writeText(r.id).then(() => setCopied(true), () => undefined)}>
                    {copied ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
                  </Button>
                </Tip>
              </>
            ) : (
              <>
                <CircleX size={16} className="err" aria-hidden />
                <span className="msg">{r.message}</span>
                <Button className="btn" onPress={() => void reportProblem(store)}>
                  Try again
                </Button>
              </>
            )}
          </div>
          {r.phase === 'sent' &&
            (r.note === 'sent' ? (
              <div className="rp-note sent">
                <Check size={14} aria-hidden />
                <span>{note}</span>
              </div>
            ) : (
              <Form
                className="rp-note"
                onSubmit={(e) => {
                  e.preventDefault();
                  void sendNote(note);
                }}
              >
                <TextField className="inp" value={note} onChange={setNote} aria-label="Note" autoFocus isDisabled={r.note === 'sending'}>
                  <Input placeholder="What went wrong (optional)" />
                </TextField>
                <Button type="submit" className="btn pri" isDisabled={!note.trim() || r.note === 'sending'}>
                  {r.note === 'sending' ? <LoaderCircle size={14} className="spin" aria-hidden /> : 'Send note'}
                </Button>
                {typeof r.note === 'object' && <span className="msg err">{r.note.failed}</span>}
              </Form>
            ))}
          <div className="actions">
            <Button className="btn ghost" slot="close" ref={closeRef}>
              Close
            </Button>
          </div>
        </Dialog>
      </Modal>
    </ModalOverlay>
  );
}
