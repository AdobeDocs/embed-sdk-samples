// atlas-snippet:start:initialize-client-auth
import { clientAuthProvider } from "./client-auth-provider.js";

export function initializeClientAuth(CCEverywhere, hostInfo) {
  const configParams = { locale: "en-US" };
  return CCEverywhere.initialize(
    hostInfo,
    configParams,
    { mode: "delayed" },
    clientAuthProvider,
  );
}
// atlas-snippet:end:initialize-client-auth
