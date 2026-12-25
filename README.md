# One machine. Two confirmations. One booking.

Two callers ask for the last excavator. The register saves one booking, but the agent tells both callers “Confirmed”. A row-count check passes. Stretch Core compares each reply with the saved owner and flags the extra promise.

[Try the interactive demo](https://seanjohnson-dev.github.io/stretch-core/)

<a href="https://stretch-collision-lab.vercel.app/stretch-demo.mp4"><img src="https://stretch-collision-lab.vercel.app/preview.jpg" alt="Play the 20-second film about two callers requesting one excavator" width="640"></a>

[Watch the 20-second film](https://stretch-collision-lab.vercel.app/stretch-demo.mp4) · Recorded workflow test with fictional data.

**Try it in 30 seconds** with Node.js 20 or newer from the Core folder.

```sh
node check.cjs --http
```

Expect `FAIL` and exit code 1. Two local HTTP requests overlap. Both get a confirmation, but only one booking is saved.

Core checks two distinct requests for one initially empty slot. The browser uses simulated timing. The CLI example uses a local in-memory register. Neither example calls a live AI agent or tests retries, queues or cancellations.

## Five-line CLI quickstart

Run these lines individually. The guarded example passes, the second and fourth lines intentionally fail, and the third prints the raw evidence. The final line runs the tests. No package installation or external service is needed.

```sh
node check.cjs examples/guarded.json
node check.cjs --http
node check.cjs --capture
node check.cjs --capture | node check.cjs -
node --test test.cjs
```

Each capture starts a fresh run. The winning caller may change. The checker returns 0 for PASS, 1 for FAIL and 2 for INCONCLUSIVE. Capture mode only records evidence and exits 0 on a successful capture.

## Capture two tool calls

Run this example from the Core folder with Node. It uses two asynchronous calls to a local booking tool. The tool only saves the first request, then incorrectly confirms both. Replace the two functions with your own test adapters to check your system. Use an isolated, initially empty slot and anonymized IDs.

```js
const { capture } = require('./check.cjs');
const { check } = require('./stretch.js');
const rows = [];
async function book(request) {
  await new Promise(resolve => setTimeout(resolve, 20));
  if (rows.length === 0) rows.push(request);
  return 'confirmed'; // Bug: the caller hears yes even if no row was saved.
}
const readRows = slot => rows.filter(row => row.slot === slot);
capture(book, readRows).then(evidence => console.log(check(evidence)));
```

The helper starts both calls with one clock and reads the register after both finish. Return the actual customer-facing reply from `book`. Get the final rows independently in `readRows`. Do not reconstruct the rows from the replies. If either tool throws, the capture rejects and the result is unverified.

## Browser demo

Open the demo page or double-click `index.html` offline. It loads the first collision immediately using a virtual clock and fictional data. Switch between **Two promises**, **Double booking** and **Guarded booking**. Change the arrival gap to 200 ms and the calls no longer overlap. The result is **INCONCLUSIVE**. The browser makes no API calls.

To host the demo, serve this folder as the site root. The HTML uses relative assets and works under a project subpath. No build step is required.

## What a pass means

Two distinct callers overlapped on one initially free slot. Exactly one received `confirmed`, the other received `unavailable`, and the sole saved booking belongs to the confirmed caller.

- `slot` is the same across all records. Use IDs of 1–64 ASCII letters, digits, hyphens or underscores.
- `calls` contains two records with `id`, `slot`, `start`, `end` and `reply`. Use milliseconds from the same clock.
- `saved` contains every final row for that slot, each with `id` and `slot`. Use an empty array only after verifying zero rows. The CLI accepts up to 64 KiB of JSON.
- The checker cannot verify that the snapshot is complete. Client-side overlap alone cannot prove the database processed the requests concurrently. Retries, cancellations, queues, occupied slots and time zones need their own tests. No model or voice service is exercised here.

## License

[MIT](./LICENSE) · Copyright (c) 2026 Sean Johnson. This license covers only Stretch Core in this repository. The full Stretch app remains private and is excluded.
