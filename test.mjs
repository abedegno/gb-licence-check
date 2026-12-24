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

// Hand-encoded independently of the program builder. Page references are to
// RCA 70-35-601 (March 1966), printed pagination. See VERIFICATION.md.
function instruction(...bytes) {
  const cpu = new Machine('00000000000000');
  cpu.memory.set(bytes);
  cpu.cc = 2;
  return cpu;
}

test('LR, AR, SR preserve or update condition codes and wrap signed words (111, 118, 121)', () => {
  const cpu = instruction(0x18, 0x12, 0x1a, 0x13, 0x1b, 0x13, 0x1b, 0x12, 0x1b, 0x13);
  cpu.regs[2] = 0x7fffffff;
  cpu.regs[3] = 1;
  cpu.cc = 1;
  for (const [word, cc] of [[2147483647,1],[-2147483648,3],[2147483647,3],[0,0],[-1,1]]) {
    cpu.step();
    assert.deepEqual([cpu.regs[1], cpu.cc], [word, cc]);
  }
  assert.equal(cpu.pc, 10);
});

test('DR uses a signed double word and truncates towards zero (128)', () => {
  const cpu = instruction(0x1d, 0x46);
  cpu.regs.set([-1, -17, 5], 4);
  cpu.step();
  assert.deepEqual([...cpu.regs.slice(4, 7)], [-2, -3, 5]);
  assert.equal(cpu.cc, 2);
  for (const [pair, high, divisor] of [[0x46,1,1],[0x46,0,0],[0x36,0,1]]) {
    const bad = instruction(0x1d, pair);
    bad.regs[4] = high;
    bad.regs[6] = divisor;
    assert.throws(() => bad.step(), /Invalid register pair|Quotient overflow/);
  }
});

test('IC and STC transfer only the low byte, LA wraps at 24 bits (162–164)', () => {
  const cpu = instruction(0x43,0x12,0x31,0x23, 0x42,0x10,0x01,0x50, 0x41,0x42,0x30,0x01);
  cpu.regs.set([100, 0x12345678, 2, 16]);
  cpu.memory[0x135] = 0xc1;
  cpu.step();
  assert.equal(cpu.regs[1], 0x123456c1);
  cpu.step();
  assert.equal(cpu.memory[0x150], 0xc1);
  cpu.regs[3] = 0xffffff;
  cpu.step();
  assert.deepEqual([cpu.regs[4], cpu.pc, cpu.cc], [2,12,2]);
});

test('BCT decrements before testing and never reads an unused target (180)', () => {
  for (const [count, next] of [[0,32],[1,4],[2,32]]) {
    const cpu = instruction(0x46,0x20,0x00,0x20);
    cpu.regs[2] = count;
    cpu.step();
    assert.deepEqual([cpu.regs[2],cpu.pc,cpu.cc], [count-1,next,2]);
  }
  const cpu = instruction(0x46,0x20,0x30,0x00);
  cpu.regs[2] = 1;
  cpu.regs[3] = 0x1000;
  cpu.step();
  assert.equal(cpu.pc, 4);
});

test('an out-of-range branch target fails on the following instruction fetch', () => {
  const cpu = instruction(0x46,0x20,0x30,0x00);
  cpu.regs[2] = 2;
  cpu.regs[3] = 0x1000;
  cpu.step();
  assert.equal(cpu.pc, 0x1000);
  assert.throws(() => cpu.step(), /Unmapped instruction/);
});
