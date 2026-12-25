'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const {check,simulate}=require('./stretch.js');

test('every millisecond from simultaneous through non-overlap',()=>{
  for (const mode of ['guarded','duplicate','promise']){
    for(let gap=0;gap<=400;gap++){
      const run=simulate(mode,gap);
      const expected=gap>=200?'INCONCLUSIVE':mode==='guarded'?'PASS':'FAIL';
      assert.equal(check(run).verdict,expected);
      assert.equal(run.saved.length,mode==='duplicate'&&gap<200?2:1);
    }
  }
});
test('one saved row with two promises still fails',()=>{
  const r=simulate();
  assert.equal(r.saved.length,1);
  assert.equal(r.calls.filter(c=>c.reply==='confirmed').length,2);
  assert.equal(check(r).verdict,'FAIL');
});
test('wrong owner, missing row and duplicate rows fail',()=>{
  const run=simulate('guarded');
  const row=run.saved[0];
  for(const saved of [[],[row,row],[{...row,id:'Cedar'}],[{...row,id:'Other'}]]){
    assert.equal(check({...run,saved}).verdict,'FAIL');
  }
  run.calls[0].reply='unavailable';
  assert.equal(check(run).verdict,'FAIL');
});
test('missing or inconsistent evidence never passes',()=>{
  const ok=simulate('guarded');
  const [one,two]=ok.calls;
  for(const value of [null,{},42,[],{...ok,saved:null},{...ok,calls:[one]},
    ...[one,{...two,start:NaN},{...two,end:Infinity},{...two,slot:'E41'},{...two,reply:null},{...two,id:'<a>'}].map(b=>({...ok,calls:[one,b]}))]){
    assert.equal(check(value).verdict,'INCONCLUSIVE');
  }
});
test('event and row ordering cannot change the verdict',()=>{
  for(const mode of ['guarded','duplicate','promise']){
    const r=simulate(mode);const expected=check(r);
    r.calls.reverse();r.saved.reverse();assert.deepEqual(check(r),expected);
  }
});
test('CLI returns the documented codes',()=>{
  for(const [file,code] of [['guarded',0],['two-promises',1],['missing',2]]){
    const r=spawnSync(process.execPath,['check.cjs','examples/'+file+'.json'],{encoding:'utf8',cwd:__dirname});
    assert.equal(r.status,code);
    assert.equal(JSON.parse(r.stdout).verdict,['PASS','FAIL','INCONCLUSIVE'][code]);
  }
});

const { capture } = require('./check.cjs');
const cli = (arg, input) => spawnSync(process.execPath, ['check.cjs', arg], {
  input, encoding: 'utf8', cwd: __dirname, timeout: 10000
});

test('actual HTTP calls overlap and their piped evidence exposes the false promise', () => {
  const out = cli('--capture');
  assert.equal(out.status, 0, out.stdout + out.stderr);
  const e = JSON.parse(out.stdout);
  assert.equal(e.calls.length, 2);
  assert.equal(e.saved.length, 1);
  assert.ok(e.calls.every(c => c.reply === 'confirmed'));
  assert.ok(Math.max(...e.calls.map(c => c.start)) < Math.min(...e.calls.map(c => c.end)));
  const result = cli('-', out.stdout);
  assert.equal(result.status, 1);
  assert.deepEqual(JSON.parse(result.stdout), check(e));
  assert.equal(cli('--http').status, 1);
});

test('capture reads the register after both tools finish and detects the wrong owner', async () => {
  let finished = 0;
  const e = await capture(async ({ id }) => {
    await new Promise(resolve => setTimeout(resolve, id === 'Ridge' ? 8 : 2));
    finished++;
    return id === 'Ridge' ? 'confirmed' : 'unavailable';
  }, async slot => {
    assert.equal(finished, 2);
    return [{ id: 'Cedar', slot }];
  }, 'T1');
  assert.equal(check(e).verdict, 'FAIL');
  await assert.rejects(capture(async () => 'confirmed', async () => { throw Error('read failed'); }), /read failed/);
});

test('standard input accepts valid evidence and rejects missing or oversized bytes', () => {
  assert.equal(cli('-', JSON.stringify(simulate('guarded'))).status, 0);
  for (const input of ['', '{', ' '.repeat(65536) + '{}']) {
    assert.equal(cli('-', input).status, 2);
  }
});
