import assert from 'node:assert/strict';
import {
  DEFAULT_PALETTE,
  combinePalettes,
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

const warm = ['#eab020', '#eab020', '#eab020'] as const;
const cool = ['#207ac0', '#207ac0', '#207ac0'] as const;
const green = ['#609c50', '#609c50', '#609c50'] as const;
assert.deepEqual(combinePalettes([]), DEFAULT_PALETTE);
assert.deepEqual(combinePalettes([warm]), warm);
const combined = combinePalettes([warm, cool, green]);
assert.deepEqual(new Set(combined), new Set([warm[0], cool[0], green[0]]));
assert.deepEqual(combined, combinePalettes([green, warm, cool]));
assert.ok(combinePalettes([warm, cool]).includes(warm[0]));
assert.ok(combinePalettes([warm, cool]).includes(cool[0]));
console.log(
  'OK : palette globale multicolore, ordre des images sans influence, suppression et palette vide.',
);
