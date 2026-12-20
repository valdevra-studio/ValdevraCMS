import test from 'node:test';
import assert from 'node:assert/strict';
import {
  isNumericCellValue,
  normalizeCalloutData,
  normalizeTableData,
  resolveArticleFormatDisplayLabel,
  tokenizeCodeLine,
} from '../../sdk/specialRendering';

test('tokenizeCodeLine produces lossless tokens across languages', () => {
  const tsLine = `export const score: number = 9.4; // "Masterpiece"`;
  const tokens = tokenizeCodeLine(tsLine, 'typescript');
  assert.equal(tokens.map((t) => t.text).join(''), tsLine);
  assert.ok(tokens.some((t) => t.kind === 'keyword' && t.text === 'export'));
  assert.ok(tokens.some((t) => t.kind === 'keyword' && t.text === 'const'));
  assert.ok(tokens.some((t) => t.kind === 'number' && t.text === '9.4'));
  assert.ok(tokens.some((t) => t.kind === 'comment' && t.text.includes('Masterpiece')));

  const callLine = `const res = renderBlock(EntryModel, "hello");`;
  const callTokens = tokenizeCodeLine(callLine, 'ts');
  assert.equal(callTokens.map((t) => t.text).join(''), callLine);
  assert.ok(callTokens.some((t) => t.kind === 'function' && t.text === 'renderBlock'));
  assert.ok(callTokens.some((t) => t.kind === 'type' && t.text === 'EntryModel'));
  assert.ok(callTokens.some((t) => t.kind === 'string' && t.text === '"hello"'));

  const pyLine = `def build(limit=10): # fetch records`;
  const pyTokens = tokenizeCodeLine(pyLine, 'python');
  assert.equal(pyTokens.map((t) => t.text).join(''), pyLine);
  assert.ok(pyTokens.some((t) => t.kind === 'keyword' && t.text === 'def'));
  assert.ok(pyTokens.some((t) => t.kind === 'comment' && t.text === '# fetch records'));

  const sqlLine = `SELECT title FROM posts WHERE score >= 9 -- top`;
  const sqlTokens = tokenizeCodeLine(sqlLine, 'sql');
  assert.equal(sqlTokens.map((t) => t.text).join(''), sqlLine);
  assert.ok(sqlTokens.some((t) => t.kind === 'keyword' && t.text === 'SELECT'));
  assert.ok(sqlTokens.some((t) => t.kind === 'comment' && t.text === '-- top'));
});

test('normalizeCalloutData handles variants and spoiler defaults cleanly', () => {
  const note = normalizeCalloutData({ variant: 'unknown', text: 'Heads up' });
  assert.equal(note.variant, 'note');
  assert.equal(note.title, 'Editorial Note');
  assert.equal(note.defaultOpen, true);

  const spoiler = normalizeCalloutData({ variant: 'spoiler', title: 'Ending Twist', text: 'Details' });
  assert.equal(spoiler.variant, 'spoiler');
  assert.equal(spoiler.title, 'Ending Twist');
  assert.equal(spoiler.defaultOpen, false);

  const openedSpoiler = normalizeCalloutData({ variant: 'spoiler', defaultOpen: true });
  assert.equal(openedSpoiler.defaultOpen, true);
});

test('normalizeTableData normalizes columns and isNumericCellValue identifies tabular metrics', () => {
  const table = normalizeTableData({
    caption: 'Hardware Comparison',
    headers: ['Device', 'Refresh', 'Price'],
    rows: [
      ['Studio Display', '120Hz'],
      ['OLED Pro', '240Hz', '$1,299', 'Extra'],
    ],
  });
  assert.equal(table.caption, 'Hardware Comparison');
  assert.equal(table.headers.length, 4);
  assert.equal(table.headers[3], 'Column 4');
  assert.equal(table.rows[0]?.length, 4);
  assert.equal(table.rows[0]?.[2], '');
  assert.equal(table.rows[1]?.[3], 'Extra');

  assert.equal(isNumericCellValue('9.4'), true);
  assert.equal(isNumericCellValue('$1,299'), true);
  assert.equal(isNumericCellValue('120Hz'), true);
  assert.equal(isNumericCellValue('-14%'), true);
  assert.equal(isNumericCellValue('Aluminum Chassis'), false);
});

test('resolveArticleFormatDisplayLabel prevents mislabeling non-review articles', () => {
  assert.equal(
    resolveArticleFormatDisplayLabel(
      { enabled: false, hasExplicitNiche: false, articleFormat: 'review' },
      'Typography'
    ),
    'Typography'
  );
  assert.equal(
    resolveArticleFormatDisplayLabel(
      { enabled: false, hasExplicitNiche: false, articleFormat: 'review' },
      ''
    ),
    'Editorial Feature'
  );
  assert.equal(
    resolveArticleFormatDisplayLabel(
      { enabled: true, hasExplicitNiche: true, articleFormat: 'movie' },
      'Movies'
    ),
    'Cinema & Film Review'
  );
});
