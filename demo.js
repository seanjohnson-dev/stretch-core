'use strict';
const byId=id=>document.getElementById(id);
const engine=window.StretchCore;
let mode='promise',last=engine.simulate();
function item(tag,text){
  const el=document.createElement(tag);
  el.textContent=text;
  return el;
}
function run(){
  const gap=Number(byId('gap').value);
  byId('ms').textContent=gap+' ms';
  last=engine.simulate(mode,gap);
  const report=engine.check(last);
  byId('verdict').textContent=report.verdict;
  byId('verdict').className=report.verdict.toLowerCase();
  byId('headline').textContent=report.findings[0];
  const facts=byId('facts');
  facts.replaceChildren();
  for(const call of last.calls){
    const block=document.createElement('div');
    block.append(item('small',call.id+' · '+call.start+' ms'),item('strong',call.reply));
    facts.append(block);
  }
  const register=document.createElement('div');
  register.append(item('small','Saved · '+last.saved.length+' / 1'),item('strong',last.saved.map(r=>r.id).join(' + ')||'Empty'));
  facts.append(register);
  const explanations={
    promise:'The second write was blocked, but the reply used an earlier availability check.',
    duplicate:'Both callers checked availability before either booking was saved.',
    guarded:'Each reply follows the write result. Only the caller who secured the slot hears yes.'
  };
  byId('why').textContent=report.overlap ?
    [report.overlap+' ms overlap.',...report.findings.slice(1),explanations[mode]].join(' ') :
    'These calls ran one after the other. Set the arrival gap below 200 ms to test a collision.';
  byId('events').hidden=false;
  byId('trace').replaceChildren(...last.log.map(([time,id,note])=>item('li',time+' ms · '+id+' · '+note)));
  byId('run').textContent='Run again →';
}
for(const button of document.querySelectorAll('[data-mode]')){
  button.addEventListener('click',()=>{
    mode=button.dataset.mode;
    for(const b of document.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed',String(b===button));
    run();
  });
}
byId('gap').addEventListener('input',run);
byId('run').addEventListener('click',run);
function loadExample(){
  const {slot,calls,saved}=last;
  byId('data').value=JSON.stringify({slot,calls,saved},null,2);
  byId('custom').textContent='';
}
byId('data').addEventListener('input',()=>{byId('custom').textContent=''});
byId('copy').addEventListener('click',loadExample);
byId('audit').addEventListener('click',()=>{
  let text;
  try {
    const r=engine.check(JSON.parse(byId('data').value));
    text=r.verdict+' · '+r.findings.join(' ');
  } catch {text='INCONCLUSIVE · Check that the pasted text is valid JSON.';}
  byId('custom').textContent=text;
});
loadExample();
run();
