import { describe, expect, it } from 'vitest';
import { indexFromPieceKeys } from '../src/client/commentaryAnchorIndex';
import { commentaryPiecesForRange, type DafText } from '../src/client/stepCommentary';

// Sotah 2a: the first line of the Mishnah, and the Rashi printed on it.
const SEGMENTS = [
  `המקנא לאשתו רבי אליעזר אומר מקנא לה על פי שנים ומשקה על פי עד אחד או ע''פ עצמו רבי יהושע אומר מקנא לה על פי שנים ומשקה ע''פ שנים`,
  'כיצד מקנא לה אומר לה בפני שנים',
].map((s) => s.split(' '));
const RASHI: Record<string, string> = {
  '1:1': "מתני' המקנא לאשתו",
  '1:2': 'מקנא לה ע"פ שנים',
  '1:3': `ומשקה ע"פ עד א' או ע"פ עצמו`,
  '1:4': "ר' יהושע אומר",
  '2:1': 'בפני שנים',
};
const text = (rashi = RASHI): DafText => ({
  segmentWords: (seg) => SEGMENTS[seg] ?? [],
  dibburHamatchil: (_, key) => rashi[key] ?? '',
});
const index = indexFromPieceKeys(Object.keys(RASHI), ['1:1']);
const YEHOSHUA = SEGMENTS[0].indexOf('יהושע') - 1;
const rashi = (range: Parameters<typeof commentaryPiecesForRange>[1], t = text()) =>
  commentaryPiecesForRange(index, range, t).rashi;

describe('commentaryPiecesForRange', () => {
  it('takes every comment on a range of whole segments', () => {
    expect(rashi({ start: 0, end: 1 })).toEqual(Object.keys(RASHI));
  });

  it('splits one segment between two steps, across different abbreviations', () => {
    expect(rashi({ start: 0, end: 0, tokenStart: 0, tokenEnd: YEHOSHUA - 1 })).toEqual([
      '1:1',
      '1:2',
      '1:3',
    ]);
    expect(rashi({ start: 0, end: 0, tokenStart: YEHOSHUA, tokenEnd: 27 })).toEqual(['1:4']);
  });

  it('cuts only the first and last segments of a longer step', () => {
    expect(rashi({ start: 0, end: 1, tokenStart: YEHOSHUA })).toEqual(['1:4', '2:1']);
    expect(rashi({ start: 0, end: 1, tokenEnd: 2 })).toEqual(['1:1', '1:2', '1:3', '1:4']);
  });

  it('keeps a comment whose words are not found with the one before it', () => {
    const t = text({ ...RASHI, '1:3': 'גרסינן' });
    expect(rashi({ start: 0, end: 0, tokenStart: 0, tokenEnd: YEHOSHUA - 1 }, t)).toContain('1:3');
    expect(rashi({ start: 0, end: 0, tokenStart: YEHOSHUA }, t)).toEqual(['1:4']);
  });

  it('keeps a comment printed on another segment but linked to this one', () => {
    const linked = {
      segToPieces: new Map([[1, { rashi: [], tosafot: ['1:1'] }]]),
      pieceToSegs: new Map([['tosafot:1:1', [0, 1]]]),
    };
    const got = commentaryPiecesForRange(
      linked,
      { start: 1, end: 1, tokenStart: 3, tokenEnd: 5 },
      text(),
    );
    expect(got.tosafot).toEqual(['1:1']);
  });
});
