#!/usr/bin/env node
'use strict';

const { readFileSync, statSync } = require('node:fs');
const { createServer } = require('node:http');
const { once } = require('node:events');
const { check, simulate } = require('./stretch.js');

const limit = 64 * 1024;

// Pass in two tools. book must return the actual reply, readRows the final owners.
async function capture(book, readRows, slot = 'E33-AM') {
  const calls = await Promise.all(['Ridge', 'Cedar'].map(async id => {
    const start = performance.now();
    const reply = await book({ id, slot });
    return { id, slot, start, end: performance.now(), reply };
  }));
  return { slot, calls, saved: await readRows(slot) };
}

// Local HTTP fixture. Wait for both requests before answering either of them.
// A failed reservation still gets "confirmed" to demonstrate the bug.
async function httpExample() {
  const rows = [];
  const waiting = new Map();
  const server = createServer((req, res) => {
    const match = /^\/(Ridge|Cedar)$/.exec(req.url);
    if (req.method !== 'POST' || !match || waiting.has(match[1])) {
      res.writeHead(400).end();
      return;
    }
    const id = match[1];
    waiting.set(id, res);
    if (!rows.length) rows.push({ id, slot: 'E33-AM' });
    if (waiting.size === 2) {
      for (const response of waiting.values()) response.end('confirmed');
    }
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  try {
    const base = 'http://127.0.0.1:' + server.address().port;
    return await capture(async ({ id }) => {
      const res = await fetch(base + '/' + id, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000)
      });
      if (!res.ok) throw Error('No receipt');
      return res.text();
    }, slot => rows.filter(row => row.slot === slot));
  } finally {
    server.close();
    server.closeAllConnections();
  }
}

async function readInput(file) {
  if (file !== '-') {
    const stat = statSync(file);
    if (!stat.isFile() || stat.size > limit) throw Error('Invalid input file');
    return JSON.parse(readFileSync(file, 'utf8'));
  }
  const chunks = [];
  let size = 0;
  for await (const chunk of process.stdin) {
    size += chunk.length;
    if (size > limit) throw Error('Input too large');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

async function main(args) {
  if (args.length > 1) throw Error('Expected one argument');
  const [arg] = args;
  const input = arg === '--capture' || arg === '--http' ? await httpExample()
    : arg === undefined ? simulate() : await readInput(arg);
  if (arg === '--capture') {
    console.log(JSON.stringify(input, null, 2));
    return;
  }
  const report = check(input);
  console.log(JSON.stringify(report, null, 2));
  process.exitCode = { PASS: 0, FAIL: 1, INCONCLUSIVE: 2 }[report.verdict];
}

module.exports = { capture };
if (require.main === module) {
  main(process.argv.slice(2)).catch(() => {
    const message = ['--http', '--capture'].includes(process.argv[2])
      ? 'The local HTTP pair did not complete. Check loopback access.'
      : 'Expected one JSON file or - for standard input, up to 64 KiB.';
    console.log(JSON.stringify({ verdict: 'INCONCLUSIVE', findings: [message] }));
    process.exitCode = 2;
  });
}
