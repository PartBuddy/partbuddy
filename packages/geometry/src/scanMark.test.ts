import { expect, it } from 'vitest';

import { markedWith } from './scanMark';

it('adds to what is marked and takes off it', () => {
  const [some, more] = [Uint32Array.of(1, 4), Uint32Array.of(4, 0)];
  expect([...markedWith(6, null, some, 'add')]).toEqual([1, 4]);
  expect([...markedWith(6, some, more, 'add')]).toEqual([0, 1, 4]);
  expect([...markedWith(6, some, more, 'off')]).toEqual([1]);
  expect(markedWith(6, some, some, 'off')).toHaveLength(0);
});
