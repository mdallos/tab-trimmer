const enabledEl    = document.getElementById('enabled');
const tabLimitEl   = document.getElementById('tabLimit');
const limitRowEl   = document.getElementById('limitRow');
const statusEl     = document.getElementById('status');
const cleanupBtnEl = document.getElementById('cleanupBtn');

let saveTimer = null;

// Load saved settings on open.
chrome.storage.local.get(['enabled', 'tabLimit'], data => {
  enabledEl.checked = data.enabled ?? true;
  tabLimitEl.value  = data.tabLimit ?? 30;
  updateDimState();
});

function updateDimState() {
  limitRowEl.classList.toggle('dimmed', !enabledEl.checked);
}

function showSaved() {
  statusEl.textContent = '✓ Saved';
  statusEl.classList.remove('hidden');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => statusEl.classList.add('hidden'), 1500);
}

function save() {
  const limit = parseInt(tabLimitEl.value, 10);
  if (!Number.isFinite(limit) || limit < 5) return;
  chrome.storage.local.set({ enabled: enabledEl.checked, tabLimit: limit }, showSaved);
}

enabledEl.addEventListener('change', () => {
  updateDimState();
  save();
});

tabLimitEl.addEventListener('change', save);
tabLimitEl.addEventListener('keydown', e => {
  if (e.key === 'Enter') { tabLimitEl.blur(); save(); }
});

cleanupBtnEl.addEventListener('click', () => {
  cleanupBtnEl.disabled = true;
  chrome.windows.getCurrent(win => {
    chrome.runtime.sendMessage({ type: 'CLEANUP_NOW', windowId: win.id }, () => {
      cleanupBtnEl.disabled = false;
    });
  });
});
