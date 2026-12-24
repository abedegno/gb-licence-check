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

import { assemble } from './docs/usercode.js';

test('Usercode reproduces every byte of the demonstration', () => {
  const listing = program.map(row => (row.address === 4 ? 'LOOP ' : '     ') + row.asm).join('\n');
  const image = assemble(listing);
  assert.deepEqual([...image.bytes], program.flatMap(row => row.bytes));
  assert.equal(image.codeEnd, image.bytes.length);
});

test('EMAS DXB index, explicit base, aligned literal and branch aliases', () => {
  const image = assemble(`LINK EQU 15
     IC 2,0(1)
     IC 2,0(0,1)
     N 2,=F'-2'
     BZ DONE
DONE BR LINK`);
  assert.deepEqual([...image.bytes], [
    0x43,0x21,0,0, 0x43,0x20,0x10,0, 0x54,0x20,0,24,
    0x47,0x80,0,16, 7,0xff, 0,0,0,0,0,0, 255,255,255,254
  ]);
  const cpu = new Machine(image);
  cpu.regs[1] = 512;
  cpu.regs[15] = image.codeEnd;
  cpu.memory[512] = 9;
  for (let i=0; i<5; i++) cpu.step();
  assert.ok(cpu.done);
  assert.equal(cpu.regs[2],8);
});

test('EX changes CLC length for one execution only', () => {
  const image = assemble(`     EX 4,CMP
CMP  CLC 0(1,1),0(2)`);
  const cpu = new Machine(image);
  cpu.regs[1]=100;
  cpu.regs[2]=200;
  cpu.regs[4]=1;
  cpu.memory[201]=255;
  cpu.step();
  assert.equal(cpu.cc,1);
  cpu.step();
  assert.equal(cpu.cc,0);
  assert.ok(cpu.done);
});

test('LM and SRDA prepare signed register pairs', () => {
  const cpu = new Machine(assemble(' LM 2,3,0(2)\n SRDA 2,32'));
  cpu.regs[2]=128;
  new DataView(cpu.memory.buffer).setInt32(128,-13);
  cpu.step();
  cpu.step();
  assert.deepEqual([cpu.regs[2],cpu.regs[3],cpu.cc],[-1,-13,1]);
});

test('Usercode reports invalid input with source line numbers', () => {
  for (const line of [' B NOPE',' LA 1,4096',' LR 16,0',' LM 1,2,0(1,2)','A EQU 3',' BAD 1']){
    assert.throws(()=>assemble('A EQU *\n'+line),/Line 2/);
  }
});

test('USING selects a forward base and DROP restores the previous one', () => {
  const image = assemble(`MOD START
    DC A(FIN-MOD)
    USING CODE,12
CODE LA 1,ITEM
    USING AREA,4
    L 2,ITEM
    DROP 4
    ST 2,ITEM
    ORG CODE+20
AREA DS 1F
ITEM DC F'-1'
FIN DS 0D
    END`);
  assert.deepEqual([...image.bytes.slice(0,16)],[
    0,0,0,32, 0x41,0x10,0xc0,24, 0x58,0x20,0x40,4, 0x50,0x20,0xc0,24
  ]);
  assert.equal(new DataView(image.bytes.buffer).getInt32(28),-1);
});

test('EX propagates a byte through overlapping MVC with a zero length template', () => {
  const image = assemble(`     EX 2,MOVE
MOVE MVC 101(0,0),100(0)`);
  const cpu = new Machine(image);
  cpu.memory[100]=65;
  cpu.regs[2]=3;
  cpu.step();
  assert.deepEqual([...cpu.memory.slice(100,106)],[65,65,65,65,65,0]);
  assert.equal(cpu.memory[5],0);
});

test('LTORG preserves first use order and aligns each literal', () => {
  const image=assemble(`    SH 1,=H'12'
    N 2,=F'-2'
    SH 3,=H'12'
    LTORG`);
  assert.deepEqual([...image.literals.values()],[16,20]);
  assert.deepEqual([...image.bytes.slice(16)],[0,12,0,0,255,255,255,254]);
});

test('BAL captures status and the following address before branching', () => {
  const cpu = new Machine(assemble(' BAL 15,8(12)\n B 0\n BR 15'));
  cpu.cc=2;
  cpu.step();
  assert.equal(cpu.regs[15]>>>0,0xa0000004);
  assert.equal(cpu.pc,8);
  cpu.step();
  assert.equal(cpu.pc,4);
});

test('Compiler halfword operations truncate, sign extend and shift logically', () => {
  const cpu = new Machine(assemble(' STH 1,100\n AH 2,100\n SRL 2,1'));
  cpu.regs[1]=0x1fffe;
  cpu.step();
  cpu.step();
  assert.equal(cpu.regs[2],-2);
  cpu.step();
  assert.equal(cpu.regs[2],0x7fffffff);
});

test('BXLE increments before signed comparison and preserves the condition code', () => {
  const image = assemble('LOOP BXLE 1,2,LOOP');
  assert.deepEqual([...image.bytes], [0x87, 0x12, 0, 0]);
  const cpu = new Machine(image);
  cpu.cc = 3;
  cpu.regs[1] = -3;
  cpu.regs[2] = 2;
  cpu.regs[3] = -1;
  cpu.step();
  assert.deepEqual([cpu.regs[1], cpu.pc, cpu.cc], [-1, 0, 3]);
  cpu.step();
  assert.deepEqual([cpu.regs[1], cpu.pc, cpu.cc], [1, 4, 3]);
});

import {readFileSync} from 'node:fs';
import {imp, examples} from './docs/imp-browser.js';

test('Pages examples match the source files and compile in the packaged engine', () => {
  for (const [name, source] of Object.entries(examples)) {
    assert.equal(source, readFileSync(new URL('examples/'+name+'.imp',import.meta.url),'utf8'));
  }
  const run = source => imp.execute(imp.compile(source).bytes).output;
  assert.equal(run(examples.hello),'Hello, Swansea!');
  assert.equal(run(examples.squares),'Sum of squares = 385');
  assert.equal(run(examples.squares.replace('1,1,10','1,1,3')),'Sum of squares = 14');
  assert.throws(()=>imp.compile(examples.squares.replace('1,1,10','1,0,10')),/cycle bounds/);
});

test('Pages checksum goes through MINPERM and stops after 584 steps', () => {
  const p=imp.compile(examples.checksum);
  assert.deepEqual([p.bytes.length,p.steps,p.grammarSteps],[580,5158,30]);
  const it=imp.run(p.bytes,'EXAMP002290QZ9',p.slots);
  let step=0, prints=0;
  for (;;) {
    const frame=it.next();
    assert.equal(frame.value.cpu.steps,step);
    if(frame.done){
      assert.equal(frame.value.output,'GF');
      assert.equal(frame.value.values.TOTAL,26552);
      assert.deepEqual([step,prints,frame.value.reads,frame.value.divisions],[584,2,14,3]);
      break;
    }
    if(frame.value.cpu.pc===imp.addressOf('P14'))prints++;
    step++;
  }
  assert.throws(()=>imp.execute(p.bytes,'SHORT'),/End of input/);
});

test('Pages IMP output agrees with the calculator at every residue', () => {
  const p=imp.compile(examples.checksum);
  const seen=new Set();
  let seed=523;
  for(let i=0;i<12000&&seen.size<523;i++){
    let s='';
    for(let j=0;j<14;j++){
      seed=(Math.imul(seed,1664525)+1013904223)>>>0;
      s+=(seed>>>16).toString(36).slice(-1).toUpperCase();
    }
    const run=imp.execute(p.bytes,s,p.slots);
    assert.equal(run.output,checkLetters(s));
    seen.add(run.values.REM);
  }
  assert.equal(seen.size,523);
});
