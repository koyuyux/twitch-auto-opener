const addForm = document.getElementById("add-form");
const streamerInput = document.getElementById("streamer-input");
const addBtn = document.getElementById("add-btn");
const feedbackEl = document.getElementById("feedback");
const streamerListEl = document.getElementById("streamer-list");
const emptyStateEl = document.getElementById("empty-state");
const countEl = document.getElementById("count");
const toggleEnabledEl = document.getElementById("toggle-enabled");
const toggleNotifyEl = document.getElementById("toggle-notify");
const checkNowBtn = document.getElementById("check-now-btn");
const statusTextEl = document.getElementById("status-text");

function setFeedback(message, isSuccess = false) {
  feedbackEl.textContent = message || "";
  feedbackEl.classList.toggle("success", Boolean(isSuccess));
}

function formatTime(timestamp) {
  if (!timestamp) return "Aguardando";
  const date = new Date(timestamp);
  return date.toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function renderStreamers(streamers) {
  streamerListEl.innerHTML = "";
  countEl.textContent = String(streamers.length);

  if (streamers.length === 0) {
    emptyStateEl.style.display = "block";
    return;
  }

  emptyStateEl.style.display = "none";

  // Show live streamers first, then alphabetical
  const sorted = [...streamers].sort((a, b) => {
    if (a.isLive !== b.isLive) return a.isLive ? -1 : 1;
    return a.username.localeCompare(b.username);
  });

  for (const streamer of sorted) {
    const li = document.createElement("li");
    li.className = "streamer-item";

    const info = document.createElement("div");
    info.className = "streamer-info";

    const dot = document.createElement("span");
    dot.className = "dot";
    if (streamer.error) {
      dot.classList.add("error");
      dot.title = streamer.error;
    } else if (streamer.isLive) {
      dot.classList.add("live");
      dot.title = "Ao vivo";
    } else {
      dot.title = "Offline";
    }

    const meta = document.createElement("div");
    meta.className = "streamer-meta";

    const link = document.createElement("a");
    link.className = "streamer-name";
    link.href = `https://www.twitch.tv/${streamer.username}`;
    link.textContent = streamer.username;
    link.addEventListener("click", async (e) => {
      e.preventDefault();
      await browser.tabs.create({ url: link.href, active: true });
    });

    const sub = document.createElement("span");
    sub.className = "streamer-sub";
    if (streamer.error) {
      sub.textContent = `Erro (${streamer.error})`;
    } else if (streamer.lastChecked) {
      const stateLabel = streamer.isLive ? "Ao vivo" : "Offline";
      sub.textContent = `${stateLabel} • ${formatTime(streamer.lastChecked)}`;
    } else {
      sub.textContent = "Aguardando verificação";
    }

    meta.appendChild(link);
    meta.appendChild(sub);
    info.appendChild(dot);
    info.appendChild(meta);

    const removeBtn = document.createElement("button");
    removeBtn.type = "button";
    removeBtn.className = "remove-btn";
    removeBtn.title = `Remover ${streamer.username}`;
    removeBtn.textContent = "×";
    removeBtn.addEventListener("click", async () => {
      await browser.runtime.sendMessage({
        type: "REMOVE_STREAMER",
        username: streamer.username
      });
      setFeedback("");
    });

    li.appendChild(info);
    li.appendChild(removeBtn);
    streamerListEl.appendChild(li);
  }
}

async function loadState() {
  const { streamers = [], enabled = true, notify = true } = await browser.storage.local.get([
    "streamers",
    "enabled",
    "notify"
  ]);

  toggleEnabledEl.checked = enabled;
  toggleNotifyEl.checked = notify;
  statusTextEl.textContent = enabled ? "Monitoramento ativo" : "Pausado";
  renderStreamers(streamers);
}

addForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  const raw = streamerInput.value.trim();
  if (!raw) return;

  addBtn.disabled = true;
  setFeedback("");

  try {
    const res = await browser.runtime.sendMessage({
      type: "ADD_STREAMER",
      username: raw
    });

    if (res && res.ok) {
      streamerInput.value = "";
      setFeedback(`"${res.username}" adicionado!`, true);
    } else {
      setFeedback((res && res.error) || "Não foi possível adicionar.");
    }
  } catch (err) {
    setFeedback("Erro ao se comunicar com a extensão.");
  } finally {
    addBtn.disabled = false;
    streamerInput.focus();
  }
});

toggleEnabledEl.addEventListener("change", async () => {
  const enabled = toggleEnabledEl.checked;
  await browser.storage.local.set({ enabled });
  statusTextEl.textContent = enabled ? "Monitoramento ativo" : "Pausado";
});

toggleNotifyEl.addEventListener("change", async () => {
  await browser.storage.local.set({ notify: toggleNotifyEl.checked });
});

checkNowBtn.addEventListener("click", async () => {
  checkNowBtn.disabled = true;
  statusTextEl.textContent = "Verificando...";

  try {
    await browser.runtime.sendMessage({ type: "CHECK_NOW" });
    statusTextEl.textContent = "Verificação concluída";
  } catch {
    statusTextEl.textContent = "Erro ao verificar";
  } finally {
    checkNowBtn.disabled = false;
  }
});

browser.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "local") {
    loadState();
  }
});

loadState();
