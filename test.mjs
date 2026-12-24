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

import {Machine, program, input, output} from './docs/machine.js';

function execute(s) {
  const cpu=new Machine(s);
  while(!cpu.done && cpu.steps<150) cpu.step();
  assert.equal(cpu.done,true);
  assert.equal(cpu.steps,program.length+13*5);
  assert.equal(cpu.letters,checkLetters(s));
  return cpu;
}
test('machine executes the worked example from encoded memory',()=>{
  const cpu=execute('EXAMP002290QZ9');
  assert.equal(cpu.memory[input],0xc5);
  assert.equal(cpu.regs[5],26552);
  assert.equal(cpu.regs[7],121);
  assert.deepEqual([...cpu.regs.slice(8,10)],[6,5]);
  assert.deepEqual([...cpu.memory.slice(output,output+2)],[0xc7,0xc6]);
  const corrupt=new Machine('EXAMP002290QZ9');
  corrupt.memory[0]=0xff;
  assert.throws(()=>corrupt.step(),/Unsupported/);
});
test('emulator agrees with calculator for all 523 residues',()=>{
  const seen=new Set();
  let seed=523;
  for(let i=0;i<12000 && seen.size<523;i++){
    let s='';
    for(let j=0;j<14;j++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      s+=(seed>>>16).toString(36).slice(-1).toUpperCase();
    }
    seen.add(execute(s).regs[7]);
  }
  assert.equal(seen.size,523);
});
