import test from 'node:test';
import assert from 'node:assert/strict';
import { generate, check, checkLetters } from './docs/licence.js';

// Synthetic vectors independently calculated with Python's cp037 codec.
test('EBCDIC ranges, both month conventions and padding', () => {
  assert.equal(generate({surname:'Example', initials:'qz', birthDate:'2000-02-29', monthOffset:0}), 'EXAMP002290QZ9GF');
  assert.equal(generate({surname:'X-Y', initials:'A', birthDate:'1991-07-31', monthOffset:50, discriminator:'8'}), 'XY999957311A98EC');
  assert.equal(checkLetters('TEST9991231AB9'), 'MN');
});
test('accepts formatted input and detects changes', () => {
  assert.equal(check('examp 002290 qz9-gf').matches, true);
  assert.equal(check('EXAMP002290QZ9FG').matches, false);
  assert.equal(check('EXAMP002290ZQ9GF').matches, false);
  assert.equal(check('XY999957311A98EC').discriminator, '8');
});
test('rejects impossible dates, ambiguous characters and unsupported shapes', () => {
  for (const input of ['EXAMP002290QZ9GF01','EXAMP002300QZ9GF','EXAMP013010QZ9GF','EXAMP002290QZ9IO','EXAMP002290QZ0GF','']) {
    assert.throws(() => check(input));
  }
  const valid = {surname:'Example', initials:'QZ', birthDate:'2000-02-29', monthOffset:0};
  for (const change of [{birthDate:'1900-02-29'},{surname:''},{initials:'123'},{monthOffset:5},{discriminator:'0'}]) {
    assert.throws(() => generate({...valid,...change}));
  }
});
