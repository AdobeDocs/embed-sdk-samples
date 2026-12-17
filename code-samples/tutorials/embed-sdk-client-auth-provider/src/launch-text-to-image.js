// atlas-snippet:start:launch-text-to-image
export function bindTextToImage(button, sdk, preview, onError) {
  const { module } = sdk;
  let previewUrl;
  const appConfig = {
    // Let this module request the client token from your provider.
    useClientAuth: true,
    appVersion: "2",
    featureConfig: {
      "community-wall": true,
      "fast-mode": false,
      "custom-models": false,
    },
    promptInputPlaceholder: "A lighthouse on a rocky coast at sunrise",
    callbacks: {
      onPublish(_intent, publishParams) {
        const data = publishParams?.asset?.[0]?.data;
        if (!(typeof data === "string" && data) && !(data instanceof Blob)) return;
        const previousUrl = previewUrl;
        previewUrl = data instanceof Blob ? URL.createObjectURL(data) : undefined;
        preview.src = previewUrl ?? data;
        preview.alt = "Saved image";
        if (previousUrl) URL.revokeObjectURL(previousUrl);
      },
      onError: () => onError(),
    },
  };
  const exportConfig = [
    {
      id: "download",
      label: "Download",
      action: { target: "download" },
      style: { uiType: "button" },
    },
    {
      id: "save-modified-asset",
      label: "Save image",
      action: { target: "publish" },
      style: { uiType: "button" },
    },
  ];
  button.addEventListener("click", () => {
    try {
      module.createImageFromText(appConfig, exportConfig);
    } catch {
      onError();
    }
  });
}
// atlas-snippet:end:launch-text-to-image
