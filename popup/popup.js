const form = document.querySelector("form");
const input = document.querySelector("textarea");
const save = document.querySelector("button");
const status = document.querySelector("[role=status]");

async function loadKeywords() {
  try {
    const { keywords = [] } = await chrome.storage.local.get("keywords");
    input.value = keywords.join("\n");
    input.disabled = false;
    save.disabled = false;
  } catch {
    status.textContent = "Could not load keywords.";
  }
}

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
loadKeywords();
