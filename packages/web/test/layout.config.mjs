// The layout check (test/layout-check.mjs) of every screen, with the very full fixture: a talk twice as long as any
// real one, a long name, a scene with nine steps, and every update state and problem at once.
import { serve } from './serve.mjs';

const full = '?fixture=full';
export default {
  start: () => serve(),
  paths: [
    `${full}&line=42`,
    `${full}&line=390`,
    `${full}&line=42&problem=gps-cut`,
    `${full}&open=menu`,
    `${full}&open=palette`,
    `${full}&open=settings`,
    `${full}&open=scenes`,
    `${full}&screen=overview`,
    `${full}&screen=present`,
    '?fixture=fresh',
    '?fixture=limit',
    '?fixture=limit&open=updates',
    `${full}&line=42&open=regenerate`,
    `${full}&open=spend`,
    `${full}&open=final`,
    '?fixture=versions&screen=versions',
    `${full}&link=conflict&open=link`,
    `${full}&link=reconnect`,
    '?fixture=limit,working&link=failed:error&open=link',
  ],
  waitFor: '.app',
  before: async (page) => {
    // The players and the timed opens settle.
    await page.waitForTimeout(1500);
  },
  cards: '.card-open',
  regions: [
    ['.top', '.body'],
    ['.ed', '.pv'],
    ['.pres .cur', '.pres .side'],
    ['.pres .stg.big', '.pres .side'],
  ],
  siblings: ['.vside > *', '.cmp > *', '.vmain > *', '.pv > *', '.rail .row > *', '.strip > *', '.cards > *', '.top > *', '.sh > *', '.menu .cols > *'],
  cutAllowed: '.flink .fn, .flhead .fn, .br .nm, .rw .k, .rw .n, .vit .t, .mbtn .nm, .ssel .nm, .tn .nm, .card .nm, .cst, .menu .it .lbl, .menu .it .val, .stchip .msg, .stchip .est, .rad .id, .chl .l, .pres .sn, .slist .nm, .cm-line',
  hold: `${full}&line=42`,
};
