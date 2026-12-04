const OFFSCREEN_URL = 'offscreen.html';

function setBadge(text, color = '#2e7d32') {
  chrome.action.setBadgeText({ text });
  chrome.action.setBadgeBackgroundColor({ color });
}

async function hasOffscreen() {
  const ctx = await chrome.runtime.getContexts({ contextTypes: ['OFFSCREEN_DOCUMENT'] });
  return ctx.length > 0;
}

async function startListening() {
  if (!(await hasOffscreen())) {
    await chrome.offscreen.createDocument({
      url: OFFSCREEN_URL,
      reasons: ['USER_MEDIA'],
      justification: 'Continuous speech recognition for voice navigation',
    });
  }
  await chrome.storage.local.set({ enabled: true });
  setBadge('ON');
  chrome.action.setTitle({ title: 'Voice Navigator: listening (click to turn off)' });
}

async function stopListening() {
  if (await hasOffscreen()) await chrome.offscreen.closeDocument();
  await chrome.storage.local.set({ enabled: false });
  setBadge('');
  chrome.action.setTitle({ title: 'Voice Navigator: click to turn on' });
}

chrome.action.onClicked.addListener(async () => {
  (await hasOffscreen()) ? stopListening() : startListening();
});

chrome.runtime.onInstalled.addListener((d) => {
  if (d.reason === 'install') chrome.runtime.openOptionsPage();
});

chrome.runtime.onStartup.addListener(async () => {
  const { enabled } = await chrome.storage.local.get('enabled');
  if (enabled) startListening();
});

function applyStatus({ state, detail }) {
  if (state === 'listening') {
    setBadge('ON');
    chrome.action.setTitle({ title: 'Voice Navigator: listening (click to turn off)' });
  } else if (state === 'paused') {
    setBadge('zZ', '#757575');
    chrome.action.setTitle({ title: 'Voice Navigator: paused (say "wake up")' });
  } else if (state === 'error') {
    setBadge('ERR', '#c62828');
    chrome.action.setTitle({ title: 'Voice Navigator error: ' + detail });
    if (detail === 'not-allowed') chrome.runtime.openOptionsPage();
  }
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (sender.id !== chrome.runtime.id || !msg) return;
  if (msg.type === 'command') handleCommand(msg.cmd, msg.heard);
  else if (msg.type === 'status') applyStatus(msg);
});

/* ---------------- command execution ---------------- */

async function activeTab() {
  const [t] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  return t;
}

async function sendToTab(tabId, msg) {
  try {
    await chrome.tabs.sendMessage(tabId, msg);
    return true;
  } catch {
    // Tab was open before install (no content script yet) -> inject on demand.
    try {
      await chrome.scripting.executeScript({ target: { tabId }, files: ['content.js'] });
      await chrome.tabs.sendMessage(tabId, msg);
      return true;
    } catch {
      return false; // restricted page (chrome://, Web Store, PDF viewer...)
    }
  }
}

const attempt = async (fn) => { try { await fn(); } catch { /* ignore */ } };
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

async function handleCommand(cmd, heard) {
  const tab = await activeTab();
  if (!tab) return;

  switch (cmd.name) {
    case 'tab_next':
    case 'tab_prev': {
      const tabs = (await chrome.tabs.query({ lastFocusedWindow: true })).sort((a, b) => a.index - b.index);
      const i = tabs.findIndex((t) => t.active);
      const j = (i + (cmd.name === 'tab_next' ? 1 : -1) + tabs.length) % tabs.length;
      await chrome.tabs.update(tabs[j].id, { active: true });
      break;
    }
    case 'tab_n': {
      const tabs = (await chrome.tabs.query({ lastFocusedWindow: true })).sort((a, b) => a.index - b.index);
      const t = tabs[cmd.arg - 1];
      if (t) await chrome.tabs.update(t.id, { active: true });
      break;
    }
    case 'tab_close': await chrome.tabs.remove(tab.id); break;
    case 'tab_new': await chrome.tabs.create({}); break;
    case 'tab_reopen': await attempt(() => chrome.sessions.restore()); break;
    case 'back': await attempt(() => chrome.tabs.goBack(tab.id)); break;
    case 'forward': await attempt(() => chrome.tabs.goForward(tab.id)); break;
    case 'reload': await chrome.tabs.reload(tab.id); break;
    case 'zoom': {
      if (cmd.arg === 'reset') { await chrome.tabs.setZoom(tab.id, 0); break; }
      const z = await chrome.tabs.getZoom(tab.id);
      await chrome.tabs.setZoom(tab.id, clamp(z + (cmd.arg === 'in' ? 0.2 : -0.2), 0.25, 5));
      break;
    }
    case 'search':
      await chrome.tabs.update(tab.id, { url: 'https://www.google.com/search?q=' + encodeURIComponent(cmd.arg) });
      break;
    default:
      await sendToTab(tab.id, { type: 'page', cmd });
  }

  // Visual feedback on whichever tab is now in front.
  const now = await activeTab();
  if (now && heard) sendToTab(now.id, { type: 'toast', text: '🎤 ' + heard.slice(0, 60) });
}
