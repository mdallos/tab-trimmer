const DEFAULTS = { enabled: true, tabLimit: 30 };

function storageGet(keys) {
  return new Promise(resolve => chrome.storage.local.get(keys, resolve));
}

function storageSet(data) {
  return new Promise(resolve => chrome.storage.local.set(data, resolve));
}

async function getSettings() {
  const data = await storageGet(['enabled', 'tabLimit']);
  return {
    enabled: data.enabled ?? DEFAULTS.enabled,
    tabLimit: Math.max(5, data.tabLimit ?? DEFAULTS.tabLimit),
  };
}

async function getLastActiveTimes() {
  const data = await storageGet(['lastActiveTimes']);
  return data.lastActiveTimes ?? {};
}

// Seed settings on first install only — never overwrite user changes.
chrome.runtime.onInstalled.addListener(async () => {
  const data = await storageGet(['enabled', 'tabLimit']);
  const patch = {};
  if (data.enabled === undefined) patch.enabled = DEFAULTS.enabled;
  if (data.tabLimit === undefined) patch.tabLimit = DEFAULTS.tabLimit;
  if (Object.keys(patch).length) await storageSet(patch);
});

// Record whenever the user switches to a tab.
chrome.tabs.onActivated.addListener(async ({ tabId }) => {
  const times = await getLastActiveTimes();
  times[tabId] = Date.now();
  await storageSet({ lastActiveTimes: times });
});

// Keep storage tidy when a tab closes.
chrome.tabs.onRemoved.addListener(async tabId => {
  const times = await getLastActiveTimes();
  if (tabId in times) {
    delete times[tabId];
    await storageSet({ lastActiveTimes: times });
  }
});

// Core: runs every time a new tab is opened in any window.
chrome.tabs.onCreated.addListener(async newTab => {
  const { enabled, tabLimit } = await getSettings();
  if (!enabled) return;

  // Count unpinned tabs in the same window (the new tab is already included).
  const windowTabs = await new Promise(resolve =>
    chrome.tabs.query({ windowId: newTab.windowId, pinned: false }, resolve)
  );

  if (windowTabs.length <= tabLimit) return;

  const times = await getLastActiveTimes();

  // Rank candidates by last-active time ascending (never-seen tabs sort first).
  const candidates = windowTabs
    .filter(t => t.id !== newTab.id)  // don't immediately close what the user just opened
    .map(t => ({ tab: t, lastActive: times[t.id] ?? 0 }))
    .sort((a, b) => a.lastActive - b.lastActive);

  if (!candidates.length) return;

  const { tab } = candidates[0];

  // Notify only when Chrome hasn't already offloaded the tab.
  if (!tab.discarded) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon48.png'),
      title: 'Tab Trimmer',
      message: `Closed: ${tab.title || tab.url || 'Untitled tab'}`,
    });
  }

  chrome.tabs.remove(tab.id);
});
