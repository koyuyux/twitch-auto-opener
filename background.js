const CHECK_ALARM_NAME = "check-twitch-streamers";
const CHECK_INTERVAL_MINUTES = 1;

let isChecking = false;

/**
 * Normalizes a Twitch channel name or URL into a lowercase username.
 * Returns null if the input is invalid.
 */
function normalizeUsername(rawInput) {
  if (!rawInput || typeof rawInput !== "string") {
    return null;
  }

  let value = rawInput.trim().toLowerCase();
  if (!value) {
    return null;
  }

  // Handle full or protocol-less Twitch URLs like https://www.twitch.tv/gaules or twitch.tv/gaules/
  value = value.replace(/^(?:https?:\/\/)?(?:www\.|m\.)?twitch\.tv\//i, "");
  value = value.replace(/^@/, "");
  value = value.split(/[/?#]/)[0];

  // Twitch usernames: 4-25 alphanumeric or underscore characters (allow 1-25 to be permissive)
  if (!/^[a-z0-9_]{1,25}$/.test(value)) {
    return null;
  }

  return value;
}

/**
 * Ensures the 1-minute alarm is registered.
 */
async function ensureAlarm() {
  const existing = await browser.alarms.get(CHECK_ALARM_NAME);
  if (!existing) {
    browser.alarms.create(CHECK_ALARM_NAME, {
      periodInMinutes: CHECK_INTERVAL_MINUTES
    });
  }
}

/**
 * Initializes default storage values if missing.
 */
async function ensureStorageDefaults() {
  const data = await browser.storage.local.get(["streamers", "enabled", "notify"]);
  const updates = {};

  if (!Array.isArray(data.streamers)) {
    updates.streamers = [];
  }
  if (typeof data.enabled !== "boolean") {
    updates.enabled = true;
  }
  if (typeof data.notify !== "boolean") {
    updates.notify = true;
  }

  if (Object.keys(updates).length > 0) {
    await browser.storage.local.set(updates);
  }
}

/**
 * Checks whether a Twitch channel is currently live by inspecting its public page.
 */
async function checkStreamerLive(username) {
  const url = `https://www.twitch.tv/${encodeURIComponent(username)}`;
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
    credentials: "omit"
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }

  const html = await response.text();
  const isLive = /"isLiveBroadcast"\s*:\s*true/i.test(html);
  return isLive;
}

/**
 * Finds an open tab already showing the streamer's channel, if any.
 */
function findChannelTab(openTabs, username) {
  const targetPrefix = `https://www.twitch.tv/${username}`;
  return openTabs.find((tab) => {
    if (!tab.url) return false;
    const normalizedUrl = tab.url.toLowerCase().split(/[?#]/)[0].replace(/\/+$/, "");
    return normalizedUrl === targetPrefix;
  }) || null;
}

/**
 * Brings a tab and its window to the foreground.
 */
async function focusTab(tab) {
  if (!tab) return;
  await browser.tabs.update(tab.id, { active: true });
  if (typeof tab.windowId === "number" && browser.windows?.update) {
    try {
      await browser.windows.update(tab.windowId, { focused: true });
    } catch {
      // Ignore if window focus is not permitted
    }
  }
}

/**
 * Checks all configured streamers and opens tabs for those who just went live.
 */
async function checkAllStreamers({ force = false } = {}) {
  if (isChecking) {
    return;
  }

  isChecking = true;
  try {
    await ensureStorageDefaults();
    const { streamers, enabled, notify } = await browser.storage.local.get([
      "streamers",
      "enabled",
      "notify"
    ]);

    if ((!enabled && !force) || !Array.isArray(streamers) || streamers.length === 0) {
      return;
    }

    const openTabs = await browser.tabs.query({ url: "*://*.twitch.tv/*" });
    const updatedStreamers = [];

    for (const streamer of streamers) {
      const nextState = { ...streamer };

      try {
        const currentlyLive = await checkStreamerLive(streamer.username);
        const transitionedToLive = currentlyLive && !streamer.isLive;

        if (transitionedToLive) {
          const existingTab = findChannelTab(openTabs, streamer.username);

          if (existingTab) {
            await browser.tabs.reload(existingTab.id);
            await focusTab(existingTab);
          } else {
            const newTab = await browser.tabs.create({
              url: `https://www.twitch.tv/${streamer.username}`,
              active: true
            });
            await focusTab(newTab);
          }

          if (notify) {
            await browser.notifications.create(`live-${streamer.username}-${Date.now()}`, {
              type: "basic",
              iconUrl: browser.runtime.getURL("icons/icon.svg"),
              title: `${streamer.username} entrou ao vivo!`,
              message: `Abrindo a transmissão em twitch.tv/${streamer.username}`
            });
          }

          nextState.lastOpened = Date.now();
        }

        nextState.isLive = currentlyLive;
        nextState.lastChecked = Date.now();
        nextState.error = null;
      } catch (err) {
        nextState.lastChecked = Date.now();
        nextState.error = err instanceof Error ? err.message : "Erro ao verificar";
      }

      updatedStreamers.push(nextState);
    }

    await browser.storage.local.set({ streamers: updatedStreamers });
  } finally {
    isChecking = false;
  }
}

browser.runtime.onInstalled.addListener(async () => {
  await ensureStorageDefaults();
  await ensureAlarm();
  await checkAllStreamers();
});

browser.runtime.onStartup.addListener(async () => {
  await ensureStorageDefaults();
  await ensureAlarm();
  await checkAllStreamers();
});

browser.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === CHECK_ALARM_NAME) {
    await checkAllStreamers();
  }
});

browser.runtime.onMessage.addListener((message) => {
  if (!message || typeof message.type !== "string") {
    return undefined;
  }

  if (message.type === "CHECK_NOW") {
    return checkAllStreamers({ force: true }).then(() => ({ ok: true }));
  }

  if (message.type === "ADD_STREAMER") {
    return (async () => {
      await ensureStorageDefaults();
      const username = normalizeUsername(message.username);
      if (!username) {
        return { ok: false, error: "Nome de canal inválido." };
      }

      const { streamers } = await browser.storage.local.get("streamers");
      if (streamers.some((s) => s.username === username)) {
        return { ok: false, error: "Este streamer já está na lista." };
      }

      const next = [
        ...streamers,
        {
          username,
          isLive: false,
          lastChecked: null,
          lastOpened: null,
          error: null
        }
      ];

      await browser.storage.local.set({ streamers: next });
      await checkAllStreamers({ force: true });
      return { ok: true, username };
    })();
  }

  if (message.type === "REMOVE_STREAMER") {
    return (async () => {
      await ensureStorageDefaults();
      const { streamers } = await browser.storage.local.get("streamers");
      const next = streamers.filter((s) => s.username !== message.username);
      await browser.storage.local.set({ streamers: next });
      return { ok: true };
    })();
  }

  return undefined;
});

// Ensure alarm and 60s interval are active while the persistent background page runs
ensureAlarm();
setInterval(() => {
  checkAllStreamers();
}, CHECK_INTERVAL_MINUTES * 60 * 1000);
