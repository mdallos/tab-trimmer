const DEFAULTS = { enabled: true, tabLimit: 30 };
const BADGE_BLUE  = '#1a73e8';
const BADGE_RED   = '#d93025';
const BADGE_GRAY  = '#999999';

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

// --- Badge ---

async function updateBadge(windowId) {
  if (!windowId || windowId === chrome.windows.WINDOW_ID_NONE) return;
  const [tabs, { enabled, tabLimit }] = await Promise.all([
    new Promise(resolve => chrome.tabs.query({ windowId, pinned: false }, resolve)),
    getSettings(),
  ]);
  const count = tabs.length;
  const color = !enabled ? BADGE_GRAY
              : count >= tabLimit ? BADGE_RED
              : BADGE_BLUE;
  chrome.action.setBadgeText({ text: String(count) });
  chrome.action.setBadgeBackgroundColor({ color });
}

async function updateBadgeForFocusedWindow() {
  const win = await new Promise(resolve =>
    chrome.windows.getLastFocused(resolve)
  );
  if (win && win.id !== chrome.windows.WINDOW_ID_NONE) {
    updateBadge(win.id);
  }
}

// Recolor badge immediately when the user changes settings in the popup.
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'local' && ('enabled' in changes || 'tabLimit' in changes)) {
    updateBadgeForFocusedWindow();
  }
});

chrome.windows.onFocusChanged.addListener(windowId => {
  if (windowId !== chrome.windows.WINDOW_ID_NONE) {
    updateBadge(windowId);
  }
});

// --- On-demand cleanup ---

async function cleanupNow(windowId) {
  const { tabLimit } = await storageGet(['tabLimit']);
  const limit = Math.max(5, tabLimit ?? DEFAULTS.tabLimit);

  const tabs = await new Promise(resolve =>
    chrome.tabs.query({ windowId, pinned: false }, resolve)
  );
  if (!tabs.length) return;

  const times = await getLastActiveTimes();
  const sorted = tabs
    .map(t => ({ tab: t, lastActive: times[t.id] ?? 0 }))
    .sort((a, b) => a.lastActive - b.lastActive);

  const excess = tabs.length - limit;
  const toClose = excess > 0 ? sorted.slice(0, excess) : sorted.slice(0, 1);

  const notifiable = toClose.filter(({ tab }) => !tab.discarded);
  if (notifiable.length === 1) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon48.png'),
      title: 'Tab Trimmer',
      message: `Closed: ${notifiable[0].tab.title || notifiable[0].tab.url || 'Untitled tab'}`,
    });
  } else if (notifiable.length > 1) {
    chrome.notifications.create({
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icons/icon48.png'),
      title: 'Tab Trimmer',
      message: `Closed ${notifiable.length} tabs`,
    });
  }

  for (const { tab } of toClose) {
    chrome.tabs.remove(tab.id);
  }

  updateBadge(windowId);
}

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (msg.type === 'CLEANUP_NOW') {
    cleanupNow(msg.windowId).then(() => sendResponse({ done: true }));
    return true;
  }
});

// --- Seed settings on first install ---

chrome.runtime.onInstalled.addListener(async () => {
  const data = await storageGet(['enabled', 'tabLimit']);
  const patch = {};
  if (data.enabled === undefined) patch.enabled = DEFAULTS.enabled;
  if (data.tabLimit === undefined) patch.tabLimit = DEFAULTS.tabLimit;
  if (Object.keys(patch).length) await storageSet(patch);
  updateBadgeForFocusedWindow();
});

// --- Tab lifecycle ---

chrome.tabs.onActivated.addListener(async ({ tabId, windowId }) => {
  const times = await getLastActiveTimes();
  times[tabId] = Date.now();
  await storageSet({ lastActiveTimes: times });
  updateBadge(windowId);
});

chrome.tabs.onRemoved.addListener(async (tabId, { windowId }) => {
  const times = await getLastActiveTimes();
  if (tabId in times) {
    delete times[tabId];
    await storageSet({ lastActiveTimes: times });
  }
  updateBadge(windowId);
});

// Core: runs every time a new tab is opened in any window.
chrome.tabs.onCreated.addListener(async newTab => {
  updateBadge(newTab.windowId);

  const { enabled, tabLimit } = await getSettings();
  if (!enabled) return;

  const windowTabs = await new Promise(resolve =>
    chrome.tabs.query({ windowId: newTab.windowId, pinned: false }, resolve)
  );

  if (windowTabs.length <= tabLimit) return;

  const times = await getLastActiveTimes();

  const candidates = windowTabs
    .filter(t => t.id !== newTab.id)
    .map(t => ({ tab: t, lastActive: times[t.id] ?? 0 }))
    .sort((a, b) => a.lastActive - b.lastActive);

  if (!candidates.length) return;

  const { tab } = candidates[0];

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
