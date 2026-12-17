import "./style.css";
import "@spectrum-web-components/styles/typography.css";
import "@spectrum-web-components/theme/express/theme-light.js";
import "@spectrum-web-components/theme/express/scale-medium.js";
import "@spectrum-web-components/theme/sp-theme.js";
import "@spectrum-web-components/button/sp-button.js";
import "@spectrum-web-components/button-group/sp-button-group.js";
import "@spectrum-web-components/divider/sp-divider.js";

import { initializeClientAuth } from "./initialize-client-auth.js";
import { bindTextToImage } from "./launch-text-to-image.js";

const button = document.querySelector("#generateBtn");
const preview = document.querySelector("#savedImage");
const status = document.querySelector("#status");

async function start() {
  const hostInfo = {
    clientId: import.meta.env.VITE_API_KEY,
    appName: import.meta.env.VITE_APP_NAME,
  };
  if (!hostInfo.clientId || !hostInfo.appName) {
    status.textContent = "Set VITE_API_KEY and VITE_APP_NAME in src/.env.";
    return;
  }

  await import("https://cc-embed.adobe.com/sdk/v4/CCEverywhere.js");
  const sdk = await initializeClientAuth(window.CCEverywhere, hostInfo);

  bindTextToImage(button, sdk, preview, () => {
    status.textContent = "Generate Image encountered an error.";
  });
  status.textContent = "Ready to open Generate Image.";
  button.disabled = false;
}

start().catch(() => {
  status.textContent = "Could not initialize the Adobe Express Embed SDK.";
});
