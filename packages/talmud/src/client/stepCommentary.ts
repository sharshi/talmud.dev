/**
 * Which Rashi and Tosafot belong to a highlighted stretch of Gemara.
 *
 * Sefaria links a comment to a whole segment, but a step of the argument can
 * cover only part of one. In a segment the stretch cuts through, a comment is
 * placed by its dibbur hamatchil: it belongs to the stretch that holds the
 * words it opens with.
 */

import {
  type Comm,
  type CommentaryAnchorIndex,
  commentaryPiecesForSegments,
} from './commentaryAnchorIndex';

export interface CommentaryRange {
  start: number;
  end: number;
  /** Word offset within the first segment. */
  tokenStart?: number;
  /** Word offset within the last segment, inclusive. */
  tokenEnd?: number;
}

export interface DafText {
  /** The words of a Gemara segment, in the order token offsets count them. */
  segmentWords: (seg: number) => string[];
  /** A comment's dibbur hamatchil, or '' when it has none marked. */
  dibburHamatchil: (comm: Comm, key: string) => string;
}

interface Token {
  text: string;
  /** Stands for any word that starts with `text`. */
  abbreviated: boolean;
  /** Index of the printed word this came from. */
  word: number;
}

const SECTION_LABEL = /^(?:מתני|גמ)['׳]$/;

/** Split words for comparison. Rashi's text and the Gemara abbreviate
 *  differently, so ע"פ becomes ע' פ', which matches על פי. */
function tokenize(words: readonly string[]): Token[] {
  const out: Token[] = [];
  words.forEach((raw, word) => {
    const bare = raw
      .replace(/[\u0591-\u05C7]/g, '')
      .replace(/''|״/g, '"')
      .replace(/׳/g, "'")
      .replace(/[^א-ת'"]/g, '');
    if (!bare || SECTION_LABEL.test(bare)) return;
    if (/[א-ת]"[א-ת]/.test(bare)) {
      for (const letter of bare.replace(/['"]/g, ''))
        out.push({ text: letter, abbreviated: true, word });
      return;
    }
    const text = bare.replace(/['"]/g, '');
    if (text) out.push({ text, abbreviated: bare.endsWith("'"), word });
  });
  return out;
}

const sameWord = (a: Token, b: Token): boolean =>
  a.text === b.text ||
  (a.abbreviated && b.text.startsWith(a.text)) ||
  (b.abbreviated && a.text.startsWith(b.text));

/** The word of the segment where a dibbur hamatchil starts, or null. The quote
 *  may skip a word or two, so matches are counted in order within a short
 *  window. A phrase that repeats is read as the first one at or after `from`. */
function findWord(segment: readonly Token[], quote: readonly Token[], from: number): number | null {
  if (quote.length === 0) return null;
  let best: { score: number; word: number } | null = null;
  for (let i = 0; i < segment.length; i++) {
    if (!sameWord(segment[i], quote[0])) continue;
    let score = 1;
    let next = i + 1;
    const limit = Math.min(segment.length, i + quote.length + 2);
    for (const q of quote.slice(1)) {
      let j = next;
      while (j < limit && !sameWord(segment[j], q)) j++;
      if (j < limit) {
        score++;
        next = j + 1;
      }
    }
    if (score * 2 < quote.length || (quote.length > 1 && score < 2)) continue;
    const word = segment[i].word;
    if (!best || score > best.score || (score === best.score && best.word < from && word >= from))
      best = { score, word };
  }
  return best?.word ?? null;
}

/** The Rashi and Tosafot on a stretch of Gemara, each listed once. */
export function commentaryPiecesForRange(
  index: CommentaryAnchorIndex,
  range: CommentaryRange,
  text: DafText,
): Record<Comm, string[]> {
  const { start, end, tokenStart, tokenEnd } = range;
  if (tokenStart === undefined && tokenEnd === undefined)
    return commentaryPiecesForSegments(index, start, end);

  const kept: Record<Comm, Set<string>> = { rashi: new Set(), tosafot: new Set() };
  for (let seg = start; seg <= end; seg++) {
    const pieces = commentaryPiecesForSegments(index, seg, seg);
    const first = seg === start ? (tokenStart ?? 0) : 0;
    const last = seg === end ? (tokenEnd ?? Infinity) : Infinity;
    const cut = first > 0 || last !== Infinity;
    const segment = cut ? tokenize(text.segmentWords(seg)) : [];
    for (const comm of ['rashi', 'tosafot'] as const) {
      // Comments run in the order of the text, so one whose words are not found
      // is taken to sit with the comment before it.
      let at = 0;
      for (const key of pieces[comm]) {
        if (cut) {
          const quote = tokenize(text.dibburHamatchil(comm, key).split(/\s+/));
          const found = findWord(segment, quote, at);
          if (found !== null) at = found;
          // A comment printed on another segment has no words here to find.
          else if (Number.parseInt(key, 10) !== seg + 1) {
            kept[comm].add(key);
            continue;
          }
          if (at < first || at > last) continue;
        }
        kept[comm].add(key);
      }
    }
  }
  return { rashi: [...kept.rashi], tosafot: [...kept.tosafot] };
}
