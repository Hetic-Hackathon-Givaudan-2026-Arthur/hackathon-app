import assert from 'node:assert/strict';
import {
  DEFAULT_PALETTE,
  extractPalette,
} from '../src/features/experience/palette.ts';

const px = (...colors: number[][]) => new Uint8ClampedArray(colors.flat());
assert.deepEqual(
  extractPalette(px([255, 255, 255, 255], [0, 0, 0, 255], [90, 30, 50, 0])),
  DEFAULT_PALETTE,
);
assert.deepEqual(
  extractPalette(
    px([120, 70, 30, 255], [120, 70, 30, 255], [10, 100, 150, 255]),
  ),
  ['#78461e', '#0a6496', '#0a6496'],
);
assert.deepEqual(extractPalette(px([80, 130, 60, 255])), [
  '#50823c',
  '#50823c',
  '#50823c',
]);
assert.equal(
  extractPalette(
    px([110, 70, 40, 255], [115, 72, 42, 255], [20, 120, 190, 255]),
  )[0],
  '#714729',
);
console.log(
  'OK : palette dominante, exclusion des pixels transparents/noirs/blancs, couleur unique et quantification.',
);
