// atlas-snippet:start:server-token-endpoint
import { createServer } from "node:http";

const IMS_TOKEN_URL = "https://ims-na1.adobelogin.com/ims/token/v3";
const MAX_REPORTED_LIFETIME_MS = 4 * 60_000;
const CACHE_MARGIN_MS = 45_000;
const UUID = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export function createTokenServer({
  clientId,
  clientSecret,
  scope,
  userGuid,
  fetchIms = fetch,
  now = Date.now,
}) {
  if (!clientId || !clientSecret || !scope || !UUID.test(userGuid ?? "")) {
    throw new Error("Configure the IMS credentials, scope, and demo user UUID.");
  }

  let cached;
  let inFlight;

  async function mintToken() {
    const requestedAt = now();
    const response = await fetchIms(IMS_TOKEN_URL, {
      method: "POST",
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        grant_type: "client_credentials",
        scope,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(10_000),
    });
    if (!response.ok) {
      await response.body?.cancel();
      throw new Error("IMS token exchange failed.");
    }

    const { access_token, expires_in } = await response.json();
    if (typeof access_token !== "string" || !access_token ||
        !Number.isFinite(expires_in) || expires_in <= 0) {
      throw new Error("Invalid IMS token response.");
    }

    // Measure from request start so exchange latency can't extend the deadline.
    const tokenExpiryTimestampMs = requestedAt +
      Math.min(expires_in * 1_000, MAX_REPORTED_LIFETIME_MS);
    if (tokenExpiryTimestampMs <= now()) {
      throw new Error("IMS token expired during the exchange.");
    }
    return { clientAccessToken: access_token, tokenExpiryTimestampMs, userGuid };
  }

  async function getDetails() {
    if (cached && cached.tokenExpiryTimestampMs - now() > CACHE_MARGIN_MS) {
      return cached;
    }
    inFlight ??= mintToken()
      .then((details) => (cached = details))
      .finally(() => { inFlight = undefined; });
    return inFlight;
  }

  return createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    // This local-only check is not user authorization.
    if (request.headers.host !== `127.0.0.1:${request.socket.localPort}` ||
        request.headers["sec-fetch-site"] === "cross-site") {
      response.writeHead(403).end(JSON.stringify({ error: "Forbidden" }));
      return;
    }
    if (request.method !== "GET" || request.url !== "/api/token") {
      response.writeHead(404).end(JSON.stringify({ error: "Not found" }));
      return;
    }

    try {
      const details = await getDetails();
      response.end(JSON.stringify(details));
    } catch {
      response.writeHead(503).end(JSON.stringify({ error: "Token unavailable" }));
    }
  });
}

if (import.meta.main) {
  createTokenServer({
    clientId: process.env.IMS_CLIENT_ID,
    clientSecret: process.env.IMS_CLIENT_SECRET,
    scope: process.env.IMS_SCOPE,
    userGuid: process.env.DEMO_USER_GUID,
  }).listen(3000, "127.0.0.1", () => {
    console.log("Token server listening on http://127.0.0.1:3000");
  });
}
// atlas-snippet:end:server-token-endpoint
