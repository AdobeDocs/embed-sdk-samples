import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { createTokenServer } from "../server/server.js";

const userGuid = "5b93a57b-b37a-4381-9e8d-4c411e43474f";
const scope = "openid,AdobeID,firefly_api,ff_apis";

async function listen(t, server) {
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise((resolve) => {
    server.close(resolve);
    server.closeAllConnections();
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

async function fixture(t, reply) {
  let time = 1_800_000_000_000;
  const exchanges = [];
  const ims = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    exchanges.push({
      method: req.method,
      type: req.headers["content-type"],
      form: Object.fromEntries(new URLSearchParams(Buffer.concat(chunks).toString())),
    });
    await reply(res, exchanges.length);
  });
  const mockImsUrl = await listen(t, ims);
  const server = createTokenServer({
    clientId: "mock-client-id",
    clientSecret: "mock-client-secret",
    scope,
    userGuid,
    now: () => time,
    fetchIms: (url, options) => {
      assert.equal(url, "https://ims-na1.adobelogin.com/ims/token/v3");
      return fetch(mockImsUrl, options);
    },
  });
  const baseUrl = await listen(t, server);
  return {
    server,
    exchanges,
    url: `${baseUrl}/api/token`,
    advance: (ms) => { time += ms; },
  };
}

function sendToken(res, n, expiresIn = 86_400) {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify({ access_token: `mock-token-${n}`, expires_in: expiresIn }));
}

async function readDetails(url) {
  const response = await fetch(url);
  assert.equal(response.status, 200);
  assert.equal(response.headers.get("cache-control"), "no-store");
  return response.json();
}

async function assertUnavailable(response) {
  assert.equal(response.status, 503);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.deepEqual(await response.json(), { error: "Token unavailable" });
}

test("shares one mint across overlapping calls, then refreshes at the 45-second boundary", async (t) => {
  const release = Promise.withResolvers();
  const bothArrived = Promise.withResolvers();
  const f = await fixture(t, async (res, n) => {
    await release.promise;
    sendToken(res, n);
  });
  let received = 0;
  f.server.on("request", () => { if (++received === 2) bothArrived.resolve(); });
  const first = readDetails(f.url);
  const second = readDetails(f.url);
  await bothArrived.promise;
  release.resolve();
  const [a, b] = await Promise.all([first, second]);
  assert.deepEqual(a, b);
  assert.deepEqual(a, {
    clientAccessToken: "mock-token-1",
    tokenExpiryTimestampMs: 1_800_000_240_000,
    userGuid,
  });
  assert.deepEqual(f.exchanges, [{
    method: "POST",
    type: "application/x-www-form-urlencoded;charset=UTF-8",
    form: {
      client_id: "mock-client-id",
      client_secret: "mock-client-secret",
      grant_type: "client_credentials",
      scope,
    },
  }]);

  f.advance(194_999);
  assert.deepEqual(await readDetails(f.url), a);
  assert.equal(f.exchanges.length, 1);
  f.advance(1);
  assert.deepEqual(await readDetails(f.url), {
    clientAccessToken: "mock-token-2",
    tokenExpiryTimestampMs: 1_800_000_435_000,
    userGuid,
  });
  assert.equal(f.exchanges.length, 2);
});

test("does not extend an earlier IMS expiry or reuse a token inside the margin", async (t) => {
  const f = await fixture(t, (res, n) => sendToken(res, n, 30));
  assert.equal((await readDetails(f.url)).tokenExpiryTimestampMs, 1_800_000_030_000);
  assert.equal((await readDetails(f.url)).userGuid, userGuid);
  assert.equal(f.exchanges.length, 2);
});

test("redacts an upstream error, never retries immediately, and allows a later request", async (t) => {
  const f = await fixture(t, (res, n) => {
    if (n === 1) res.writeHead(429).end("mock upstream details must not reach the caller");
    else sendToken(res, n);
  });
  await assertUnavailable(await fetch(f.url));
  assert.equal(f.exchanges.length, 1);
  await readDetails(f.url);
  assert.equal(f.exchanges.length, 2);
});

test("rejects malformed or expired token responses", async (t) => {
  const f = await fixture(t, (res, n) => {
    if (n === 1) res.end("not JSON");
    else sendToken(res, n, 0);
  });
  await assertUnavailable(await fetch(f.url));
  await assertUnavailable(await fetch(f.url));
  assert.equal(f.exchanges.length, 2);
});

test("redacts a stalled exchange and uses the one upstream request", async (t) => {
  const f = await fixture(t, () => { /* Leave the mock response pending. */ });
  await assertUnavailable(await fetch(f.url));
  assert.equal(f.exchanges.length, 1);
});

test("rejects a cross-site browser request before exchanging credentials", async (t) => {
  const f = await fixture(t, (res, n) => sendToken(res, n));
  const denied = await fetch(f.url, { headers: { "Sec-Fetch-Site": "cross-site" } });
  assert.equal(denied.status, 403);
  assert.equal(denied.headers.get("cache-control"), "no-store");
  assert.equal(f.exchanges.length, 0);
});
