import assert from "node:assert/strict";
import { test } from "node:test";
import { clientAuthProvider } from "../src/client-auth-provider.js";
import { initializeClientAuth } from "../src/initialize-client-auth.js";
import { bindTextToImage } from "../src/launch-text-to-image.js";

test("uses delayed sign-in in slot 3, then launches with client auth and both exports", async (t) => {
  const details = {
    clientAccessToken: "mock-token",
    tokenExpiryTimestampMs: Date.now() + 240_000,
    userGuid: "5b93a57b-b37a-4381-9e8d-4c411e43474f",
  };
  const tokenFetch = t.mock.method(globalThis, "fetch", async () => Response.json(details));
  const hostInfo = { clientId: "mock-public-key", appName: "Client auth sample" };
  const button = new EventTarget();
  let initArgs;
  let launchedWith;
  let providerResult;
  const sdkStub = {
    module: {
      createImageFromText(...args) {
        launchedWith = args;
        if (args[0].useClientAuth) providerResult = initArgs[3]();
      },
    },
  };
  const CCEverywhere = {
    async initialize(...args) {
      initArgs = args;
      return sdkStub;
    },
  };

  const sdk = await initializeClientAuth(CCEverywhere, hostInfo);
  assert.deepEqual(initArgs, [hostInfo, { locale: "en-US" }, { mode: "delayed" }, clientAuthProvider]);
  assert.equal(tokenFetch.mock.callCount(), 0);

  const onLaunchError = t.mock.fn();
  bindTextToImage(button, sdk, {}, onLaunchError);
  assert.equal(launchedWith, undefined);
  button.dispatchEvent(new Event("click"));
  assert.equal(launchedWith.length, 2);
  const [appConfig, exportConfig] = launchedWith;
  assert.equal(appConfig.useClientAuth, true);
  assert.equal(appConfig.appVersion, "2");
  assert.equal(Object.hasOwn(appConfig, "promptText"), false);
  assert.deepEqual(exportConfig, [
    { id: "download", label: "Download", action: { target: "download" }, style: { uiType: "button" } },
    { id: "save-modified-asset", label: "Save image", action: { target: "publish" }, style: { uiType: "button" } },
  ]);
  assert.deepEqual(await providerResult, details);
  assert.deepEqual(tokenFetch.mock.calls.map(({ arguments: args }) => args), [
    ["/api/token", { cache: "no-store" }],
  ]);
  assert.equal(onLaunchError.mock.callCount(), 0);
});

test("publishing updates the preview, ignores missing data, and releases a replaced Blob URL", (t) => {
  const button = new EventTarget();
  const preview = { src: "./placeholder.svg", alt: "Placeholder for your saved image." };
  const create = t.mock.method(URL, "createObjectURL", () => "blob:mock-image");
  const revoke = t.mock.method(URL, "revokeObjectURL", () => {});
  let callbacks;
  const sdk = { module: { createImageFromText(config) { callbacks = config.callbacks; } } };
  bindTextToImage(button, sdk, preview, () => assert.fail("Unexpected launch error"));
  button.dispatchEvent(new Event("click"));

  callbacks.onPublish("mock-intent", { asset: [] });
  assert.equal(preview.src, "./placeholder.svg");
  const blob = new Blob(["mock image"], { type: "image/png" });
  callbacks.onPublish("mock-intent", { asset: [{ data: blob }] });
  assert.deepEqual(create.mock.calls[0].arguments, [blob]);
  assert.equal(preview.src, "blob:mock-image");
  assert.equal(preview.alt, "Saved image");
  assert.equal(revoke.mock.callCount(), 0);

  const data = "data:image/png;base64,bW9jay1pbWFnZQ==";
  callbacks.onPublish("mock-intent", { asset: [{ data }] });
  assert.equal(preview.src, data);
  assert.deepEqual(revoke.mock.calls.map(({ arguments: args }) => args), [["blob:mock-image"]]);
});

test("reports launch and module callback errors without forwarding SDK error details", (t) => {
  const button = new EventTarget();
  const report = t.mock.fn();
  const sdk = { module: { createImageFromText({ callbacks }) {
    callbacks.onError(new Error("mock callback failure details"));
    throw new Error("mock launch failure details");
  } } };
  bindTextToImage(button, sdk, {}, report);
  button.dispatchEvent(new Event("click"));
  assert.deepEqual(report.mock.calls.map(({ arguments: args }) => args), [[], []]);
});

test("provider exposes only a safe error for HTTP, malformed response, and network failures", async (t) => {
  const replies = [
    () => new Response("mock upstream details", { status: 503 }),
    () => Response.json({ clientAccessToken: "mock-token" }),
    () => { throw new Error("mock network details"); },
  ];
  t.mock.method(globalThis, "fetch", async () => replies.shift()());
  await assert.rejects(clientAuthProvider(), { message: "Token endpoint returned HTTP 503." });
  await assert.rejects(clientAuthProvider(), { message: "Invalid token endpoint response." });
  await assert.rejects(clientAuthProvider(), { message: "Token endpoint unavailable." });
});
