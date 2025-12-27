import {
  findMatchingBlockedSite,
  updateStats,
  getSettings,
  getCurrentTabUrl,
  extractDomain,
  addUnlockLog,
  shouldBlockSite,
  shouldUseStrictMode,
  type UnlockMethod,
} from "@/lib/storage";

export default defineBackground(() => {
  console.log("[distacted] Background script initialized");

  // Programmatically inject content script only on blocked sites
  browser.webNavigation.onCommitted.addListener(async (details) => {
    // Only handle main frame navigation
    if (details.frameId !== 0) return;

    try {
      const site = await findMatchingBlockedSite(details.url);
      if (site && await shouldBlockSite(site)) {
        console.log("[distacted] Injecting content script for:", details.url);
        await browser.scripting.executeScript({
          target: { tabId: details.tabId },
          files: ["/content-scripts/content.js"],
        });
        await browser.scripting.insertCSS({
          target: { tabId: details.tabId },
          files: ["/content-scripts/content.css"],
        });
      }
    } catch (error) {
      console.error("[distacted] Failed to inject content script:", error);
    }
  });

  // Handle messages from content scripts and popup
  browser.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    (async () => {
      try {
        switch (message.type) {
          case "CHECK_BLOCKED": {
            const url = message.url as string;
            const site = await findMatchingBlockedSite(url);
            if (site && await shouldBlockSite(site)) {
              const settings = await getSettings();
              const strictCheck = await shouldUseStrictMode(site);
              sendResponse({
                blocked: true,
                site,
                statsEnabled: settings.statsEnabled,
                strictMode: strictCheck.strict,
                strictReason: strictCheck.reason,
              });
            } else {
              sendResponse({ blocked: false, site: null, statsEnabled: false, strictMode: false });
            }
            break;
          }

          case "LOG_UNLOCK": {
            const { siteId, siteName, url, unlockMethod } = message as {
              siteId: string;
              siteName: string;
              url: string;
              unlockMethod: UnlockMethod;
            };
            await addUnlockLog({ siteId, siteName, url, unlockMethod });
            sendResponse({ success: true });
            break;
          }

          case "UPDATE_STATS": {
            const { siteId, update } = message as {
              siteId: string;
              update: {
                incrementVisit?: boolean;
                incrementPassed?: boolean;
                addTime?: number;
              };
            };
            await updateStats(siteId, update);
            sendResponse({ success: true });
            break;
          }

          case "GET_SETTINGS": {
            const settings = await getSettings();
            sendResponse({ settings });
            break;
          }

          case "GET_CURRENT_TAB_URL": {
            const url = await getCurrentTabUrl();
            const domain = url ? extractDomain(url) : "";
            sendResponse({ url, domain });
            break;
          }

          default:
            sendResponse({ error: "Unknown message type" });
        }
      } catch (error) {
        console.error("[distacted] Message handler error:", error);
        sendResponse({ error: String(error) });
      }
    })();

    return true;
  });
});
