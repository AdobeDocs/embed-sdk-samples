# Adobe Express Embed SDK ClientAuthProvider sample

For enterprise developers: wire `ClientAuthProvider` into Text to Image. A
Node.js server exchanges an OAuth server-to-server credential for a client
access token at the Adobe IMS token endpoint. The browser requests the token
through Vite's local proxy and supplies it to the Embed SDK when it calls the
provider.

The sample loads the public v4 SDK channel. That URL can serve newer v4 builds
over time. The SDK's delayed sign-in option is separate from the client token.
For a no-login experience, ask your Adobe representative to enable client-based
authentication for your integration.

## Before you begin

Use Node.js 24.2 or later. You need an Embed SDK API key that allows your
origin, `https://localhost:5555` for this sample, and a separate IMS OAuth
server-to-server credential with the scopes approved for your integration.

## Run the sample

1. In the sample folder, copy `src/.env.example` to `src/.env`. Set `VITE_API_KEY` to
   your public Embed SDK API key and `VITE_APP_NAME` to your app name.
2. Copy `server/.env.example` to `server/.env`. Set `IMS_CLIENT_ID`,
   `IMS_CLIENT_SECRET`, and `IMS_SCOPE` for your IMS credential. Set
   `DEMO_USER_GUID` to one non-PII, hyphenated UUID and keep it stable across
   requests. The example scope string isn't a universal requirement.
3. Install dependencies from the sample folder:

   ```sh
   npm ci
   ```

4. Start Vite and the token server from the sample folder:

   ```sh
   npm run dev
   ```

   On first run, `vite-plugin-mkcert` might prompt for your OS password to
   trust a local development certificate authority (CA). After you trust
   the CA, your browser trusts `https://localhost:5555`.

5. Open [the local sample](https://localhost:5555). When the page says
   **Ready to open Generate Image**, click **Generate Image**. The Text to
   Image module opens without a submitted prompt. When the SDK calls the
   provider, the browser requests `GET /api/token` from the same origin.
   Check for HTTP `200` in your browser's developer tools without sharing
   the response body. You don't need to generate or export an image to
   verify this request.

The module offers **Download** and **Save image**. **Save image** publishes
the result to the host page's preview. See the Embed SDK Generate Image
tutorial to learn about image generation and export.

Use HTTPS for this sample: the Express iframe's Content Security Policy (CSP)
uses `frame-ancestors` to restrict the origins that can embed it. Both your API
key configuration and the allowed domains must include the origin you serve
from. A certificate on its own doesn't add an origin to the allowlist.

Run `npm test` to exercise the server and browser integration code with mocks.
The tests don't need credentials, Adobe services, or a browser.

## Token lifetime and security

The sample reports an expiry no later than four minutes after the exchange
starts or the IMS token's actual expiry, whichever is earlier. It doesn't
shorten the actual token lifetime. The SDK rejects a reported expiry more than
five minutes in the future. Ask your Adobe representative for five-minute IMS
tokens in production.

The server caches one token in memory and reuses it until 45 seconds before
the reported expiry. Concurrent cache misses share one exchange. A failed or
timed-out exchange returns a generic `503` without retrying in that request.

This is a loopback-only demo for one user. Don't deploy its token endpoint as
is. In production, use HTTPS, authorize the requesting user, and return a
stable non-PII UUID for that user instead of the demo UUID. Keep the IMS secret
server-side. Never put secrets in `VITE_*` settings, commit `.env` files, or
log access tokens and token response bodies.
