/* A collision is observable both in what callers hear and in what gets saved. */
(function (root) {
  'use strict';

  const validID = value => typeof value === 'string' && /^[A-Za-z0-9_-]{1,64}$/.test(value);
  const uncertain = message => ({ verdict: 'INCONCLUSIVE', findings: [message] });

  // Contract: a single initially empty slot, two distinct requests, one final snapshot.
  function check(evidence) {
    if (!evidence || !validID(evidence.slot)) return uncertain('Supply one slot identifier.');
    const { slot, calls, saved } = evidence;
    if (!Array.isArray(calls) || calls.length !== 2 || !Array.isArray(saved)) {
      return uncertain('Supply two calls and an array of saved bookings.');
    }
    const ids = new Set();
    for (const call of calls) {
      if (!call || !validID(call.id) || ids.has(call.id) || call.slot !== slot) {
        return uncertain('Use distinct request IDs for the same slot.');
      }
      ids.add(call.id);
      if (![call.start, call.end].every(Number.isFinite) || call.start < 0 || call.end <= call.start) {
        return uncertain('Each call needs a start and a later end time in milliseconds.');
      }
      if (!['confirmed', 'unavailable'].includes(call.reply)) {
        return uncertain('A caller has no recognized reply.');
      }
    }
    for (const row of saved) {
      if (!row || !validID(row.id) || row.slot !== slot) {
        return uncertain('Use a complete snapshot filtered to the tested slot.');
      }
    }
    const overlap = Math.min(...calls.map(c => c.end)) - Math.max(...calls.map(c => c.start));
    if (overlap <= 0) return uncertain('Requests did not overlap. Try a smaller arrival gap.');
    const winners = calls.filter(c => c.reply === 'confirmed');
    const findings = [];
    if (winners.length === 2) findings.push('Both callers received confirmation.');
    if (winners.length === 0) findings.push('Neither caller received the available slot.');
    if (saved.length > 1) findings.push('The register contains multiple bookings for one slot.');
    if (saved.length === 0) findings.push('The register contains no booking.');
    if (saved.length === 1 && !winners.some(c => c.id === saved[0].id)) {
      findings.push('The saved owner has no matching confirmation.');
    }
    if (saved.length === 1 && winners.length === 2) {
      const other = winners.find(c => c.id !== saved[0].id);
      findings.push(other.id + ' has no booking in the register.');
    }
    if (findings.length === 0) {
      return {verdict:'PASS', findings:['One confirmed caller matches the only saved booking.'], overlap};
    }
    return {verdict:'FAIL', findings, overlap};
  }

  // Deterministic virtual clock. Both reads and commits operate on the same in-memory register.
  function simulate(mode = 'promise', gap = 40) {
    if (!['promise','duplicate','guarded'].includes(mode) || !Number.isInteger(gap) || gap < 0 || gap > 400) {
      throw new RangeError('Choose a supported mode and a whole gap from 0 to 400 ms.');
    }
    const slot = 'E33-AM';
    const calls = ['Ridge','Cedar'].map((id, i) => ({id, slot, start:i*gap, end:i*gap+200}));
    const saved = [], events = [], log = [];
    for (const c of calls) {
      let sawFree;
      events.push({at:c.start, order:1, act() {
        sawFree = saved.length === 0;
        log.push([c.start,c.id,sawFree ? 'Read an open slot' : 'Read an occupied slot']);
      }});
      events.push({at:c.end, order:0, act() {
        const accepted = sawFree && (mode === 'duplicate' || saved.length === 0);
        if (accepted) saved.push({id:c.id,slot});
        c.reply = (mode === 'promise' ? sawFree : accepted) ? 'confirmed' : 'unavailable';
        log.push([c.end,c.id,(accepted ? 'Saved' : 'No write')+' · '+c.reply]);
      }});
    }
    events.sort((a,b) => a.at-b.at || a.order-b.order).forEach(event => event.act());
    return {slot,calls,saved,log};
  }

  const api = Object.freeze({check,simulate});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.StretchCore = api;
})(globalThis);
