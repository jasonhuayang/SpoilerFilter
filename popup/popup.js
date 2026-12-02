const form = document.querySelector("form");
const input = document.querySelector("textarea");
const save = document.querySelector("button");
const status = document.querySelector("#keyword-status");
const toggle = document.querySelector("#enabled");
const toggleStatus = document.querySelector("#toggle-status");

async function loadSettings() {
  try {
    const { keywords = [], enabled = true } = await chrome.storage.local.get(["keywords", "enabled"]);
    input.value = keywords.join("\n");
    toggle.checked = enabled !== false;
    toggle.disabled = false;
    input.disabled = false;
    save.disabled = false;
  } catch {
    toggleStatus.textContent = "Could not load filter settings.";
  }
}

toggle.addEventListener("change", async () => {
  const enabled = toggle.checked;
  toggle.disabled = true;
  toggleStatus.textContent = "";
  try {
    await chrome.storage.local.set({ enabled });
  } catch {
    toggle.checked = !enabled;
    toggleStatus.textContent = "Could not update spoiler filtering.";
  } finally {
    toggle.disabled = false;
  }
});

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const unique = new Map();
  for (const line of input.value.split("\n")) {
    const keyword = line.trim().replace(/\s+/gu, " ");
    if (keyword && !unique.has(keyword.toLowerCase())) {
      unique.set(keyword.toLowerCase(), keyword);
    }
  }

  save.disabled = true;
  input.disabled = true;
  try {
    const keywords = [...unique.values()];
    await chrome.storage.local.set({ keywords });
    input.value = keywords.join("\n");
    status.textContent = "Saved.";
  } catch {
    status.textContent = "Could not save keywords.";
  } finally {
    save.disabled = false;
    input.disabled = false;
  }
});

input.addEventListener("input", () => { status.textContent = ""; });
loadSettings();
