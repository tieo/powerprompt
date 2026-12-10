// Messages between the host page and the player's frame. Every message carries `ch: 'pp'`; commands carry a request
// number `rid` the reply repeats.
export const CH = 'pp';

export type Command =
  | { cmd: 'load'; doc: unknown; results: unknown; options: unknown }
  | { cmd: 'next' }
  | { cmd: 'prev' }
  | { cmd: 'first' }
  | { cmd: 'last' }
  | { cmd: 'go'; scene: number | string; step: number; at?: number }
  | { cmd: 'play' }
  | { cmd: 'pause' }
  | { cmd: 'seek'; t: number }
  | { cmd: 'tick'; ms: number }
  | { cmd: 'still'; scene: number | string; step: number; t: number }
  | { cmd: 'update'; doc: unknown; results?: unknown }
  | { cmd: 'position' }
  | { cmd: 'inspect' }
  | { cmd: 'measure' }
  | { cmd: 'capture'; scale?: number }
  | { cmd: 'checkDrawing'; id: string }
  | { cmd: 'key'; key: string };

export type ToFrame = { ch: typeof CH; rid: number } & Command;

export type FromFrame =
  | { ch: typeof CH; event: 'boot' }
  | { ch: typeof CH; event: 'state' | 'fault' | 'warning'; data: unknown }
  | { ch: typeof CH; reply: number; ok: true; value: unknown }
  | { ch: typeof CH; reply: number; ok: false; error: string };
