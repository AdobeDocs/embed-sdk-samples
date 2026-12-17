// atlas-snippet:start:browser-client-auth-provider
export async function clientAuthProvider() {
  const response = await fetch("/api/token", { cache: "no-store" }).catch(() => {
    throw new Error("Token endpoint unavailable.");
  });
  if (!response.ok) {
    throw new Error(`Token endpoint returned HTTP ${response.status}.`);
  }

  const { clientAccessToken, tokenExpiryTimestampMs, userGuid } =
    (await response.json().catch(() => null)) ?? {};
  if (typeof clientAccessToken !== "string" || !clientAccessToken ||
      !Number.isFinite(tokenExpiryTimestampMs) ||
      typeof userGuid !== "string" || !userGuid) {
    throw new Error("Invalid token endpoint response.");
  }
  return { clientAccessToken, tokenExpiryTimestampMs, userGuid };
}
// atlas-snippet:end:browser-client-auth-provider
