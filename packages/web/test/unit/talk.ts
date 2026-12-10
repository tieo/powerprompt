// The measured talk the client is built on, parsed once for every test.
import { parse } from '@powerprompt/syntax';
import clocks from '../../src/fixtures/clocks.json';

export const source: string = clocks.source;
export const doc = parse(source);
export const lineStart = (line: number) => source.split('\n').slice(0, line - 1).join('\n').length + (line > 1 ? 1 : 0);
