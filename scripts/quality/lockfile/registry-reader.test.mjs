// Tooling tests of the reader of npm's registry (design D7 of ci-pipeline). They give it answers and a wait of
// their own, so none of them calls the network or waits. They prove a gate, so they carry no trace tag.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createRegistryReader } from './registry-reader.mjs';

const CART = { name: 'cart', version: '1.0.0' };
const ANSWER = { ...CART, license: 'MIT' };

/** @typedef {() => Response | Promise<Response>} Respond answers a request, or rejects */

/** @type {(status: number) => Respond} */
const status = (code) => () => Response.json({ text: 'a secret' }, { status: code });
/** @type {Respond} */
const published = () => Response.json(ANSWER);
/** @type {Respond} */
const unreachable = () => Promise.reject(Object.assign(new TypeError('a secret'), { cause: { code: 'ECONNRESET' } }));

/**
 * @param {Respond[]} responses one for each request, and the last one for any other
 * @returns {{ read: ReturnType<typeof createRegistryReader>, addresses: string[], waits: number[] }} a reader that
 *   gets them, what it asked for, and how long it waited
 */
function readerOf(responses) {
  /** @type {string[]} */
  const addresses = [];
  /** @type {number[]} */
  const waits = [];
  const read = createRegistryReader({
    fetch: async (address) => {
      addresses.push(String(address));
      return responses[Math.min(addresses.length, responses.length) - 1]();
    },
    wait: async (ms) => {
      waits.push(ms);
    },
  });
  return { read, addresses, waits };
}

/** @param {string} reason */
const failure = (reason) => `cart@1.0.0: npm's registry gives no answer that this check can use (${reason})`;

test('it asks for each version by its address, and gives the answers', async () => {
  const scoped = { name: '@shop/log', version: '2.0.0-rc.1' };
  const { read, addresses, waits } = readerOf([published, () => Response.json(scoped)]);
  assert.deepEqual(await read([CART, scoped]), { answers: new Map([['cart@1.0.0', ANSWER], ['@shop/log@2.0.0-rc.1', scoped]]), failures: [] });
  assert.deepEqual(addresses, ['https://registry.npmjs.org/cart/1.0.0', 'https://registry.npmjs.org/@shop%2Flog/2.0.0-rc.1']);
  assert.deepEqual(waits, []);
});

test('without versions it asks for nothing', async () => {
  const { read, addresses } = readerOf([published]);
  assert.deepEqual([await read([]), addresses], [{ answers: new Map(), failures: [] }, []]);
});

/** @type {[name: string, respond: Respond][]} */
const TEMPORARY_FAULTS = [
  ['a network error', unreachable],
  ['an answer that breaks off', () => new Response(new ReadableStream({ start: (stream) => stream.error(new TypeError('terminated')) }))],
  ...[408, 420, 429, 500, 503].map((code) => /** @type {[string, Respond]} */ ([`status ${code}`, status(code)])),
];

for (const [name, respond] of TEMPORARY_FAULTS) {
  test(`after ${name} it asks again, after 10 seconds and after 60`, async () => {
    const { read, addresses, waits } = readerOf([respond, respond, published]);
    assert.deepEqual(await read([CART]), { answers: new Map([['cart@1.0.0', ANSWER]]), failures: [] });
    assert.deepEqual([addresses.length, waits], [3, [10_000, 60_000]]);
  });
}

/** @type {[name: string, respond: Respond, reason: string, requests: number][]} */
const FAILURES = [
  ['a version that the registry does not have', status(404), 'status 404', 1],
  ['a request that the registry refuses', status(403), 'status 403', 1],
  ['a third try that fails', status(503), 'status 503', 3],
  ['a registry that nobody reaches', unreachable, 'ECONNRESET', 3],
  ['an answer that is no JSON', () => new Response('<p>a secret</p>'), 'SyntaxError', 1],
  ['an answer about nothing', () => Response.json(null), 'it is about another package', 1],
  ['an answer about another package', () => Response.json({ ...ANSWER, name: 'a secret' }), 'it is about another package', 1],
  ['an answer about another version', () => Response.json({ ...ANSWER, version: 'a secret' }), 'it is about another version', 1],
];

for (const [name, respond, reason, requests] of FAILURES) {
  test(`${name} is a failure, which quotes nothing of the answer`, async () => {
    const { read, addresses } = readerOf([respond]);
    assert.deepEqual(await read([CART]), { answers: new Map(), failures: [failure(reason)] });
    assert.equal(addresses.length, requests);
  });
}

test('a request gets ten seconds, and one that takes longer is asked again', async (t) => {
  const { timeout } = AbortSignal;
  // The clock of the test runs a thousand times faster.
  const limits = t.mock.method(AbortSignal, 'timeout', (/** @type {number} */ ms) => timeout.call(AbortSignal, ms / 1000));
  const read = createRegistryReader({
    fetch: (address, { signal }) => new Promise((resolve, reject) => {
      const alive = setInterval(() => {}, 1000);
      signal.addEventListener('abort', () => {
        clearInterval(alive);
        reject(signal.reason);
      });
    }),
    wait: async () => {},
  });
  assert.deepEqual((await read([CART])).failures, [failure('TimeoutError')]);
  assert.deepEqual(limits.mock.calls.map(({ arguments: [ms] }) => ms), [10_000, 10_000, 10_000]);
});

/** @param {number} count */
const versions = (count) => Array.from({ length: count }, (_, index) => ({ name: `p${index}`, version: '1.0.0' }));

test('it sends twelve requests at a time', async () => {
  let open = 0;
  let most = 0;
  const read = createRegistryReader({
    fetch: async (address) => {
      open += 1;
      most = Math.max(most, open);
      await new Promise((resolve) => setImmediate(resolve));
      open -= 1;
      return Response.json({ name: String(address).split('/').at(-2), version: '1.0.0' });
    },
    wait: async () => {},
  });
  const { answers, failures } = await read(versions(30));
  assert.deepEqual([answers.size, failures, most], [30, [], 12]);
});

test('after the first version without an answer it asks for no other one, nor again for one that waits', async () => {
  /** @type {string[]} */
  const asked = [];
  const read = createRegistryReader({
    fetch: async (address) => {
      asked.push(String(address).split('/').at(-2));
      if (asked.length === 12) {
        // The other eleven already wait for their second try.
        await new Promise((resolve) => setImmediate(resolve));
        return Response.json('Not Found', { status: 404 });
      }
      return Response.json('Busy', { status: 503 });
    },
    wait: (ms, signal) => new Promise((resolve, reject) => {
      signal.addEventListener('abort', () => reject(signal.reason));
    }),
  });
  assert.deepEqual(await read(versions(30)), {
    answers: new Map(), failures: ["p11@1.0.0: npm's registry gives no answer that this check can use (status 404)"],
  });
  assert.deepEqual(asked, versions(12).map(({ name }) => name));
});

test('it keeps the answers that came before the failure', async () => {
  const later = async () => {
    await new Promise((resolve) => setImmediate(resolve));
    return status(404)();
  };
  const { read } = readerOf([published, later]);
  const { answers, failures } = await read([CART, { name: 'gone', version: '1.0.0' }]);
  assert.deepEqual([[...answers.keys()], failures.length], [['cart@1.0.0'], 1]);
});

test('of several versions without an answer, it gives only the first one', async () => {
  const { read } = readerOf([status(404)]);
  assert.deepEqual((await read(versions(3))).failures, ["p0@1.0.0: npm's registry gives no answer that this check can use (status 404)"]);
});

test('at the end it lets go of every response, read or not, so none keeps the process alive', async () => {
  /** @type {AbortSignal[]} */
  const signals = [];
  const read = createRegistryReader({
    fetch: async (address, { signal }) => {
      signals.push(signal);
      return signals.length === 1 ? status(503)() : published();
    },
    wait: async () => {},
  });
  assert.deepEqual((await read([CART])).failures, []);
  assert.deepEqual(signals.map(({ aborted }) => aborted), [true, true]);
});

test('a fault of the wait itself is an error, and no answer', async () => {
  const read = createRegistryReader({ fetch: async () => status(503)(), wait: () => Promise.reject(new Error('no clock')) });
  await assert.rejects(read([CART]), new Error('no clock'));
});
