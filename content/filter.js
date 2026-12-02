(() => {
  const ready = "data-spoiler-filter-ready";
  const hidden = "data-spoiler-filter-hidden";
  const notice = "data-spoiler-filter-notice";
  const textAttributes = ["alt", "title", "aria-label"];
  const ignored = `head, script, style, noscript, template, textarea, [${notice}]`;
  const card = [
    "li", "article", "tr", "[role='listitem']", "[role='article']", "[role='row']",
    "shreddit-post", "shreddit-comment", ".Post",
    "ytd-rich-item-renderer", "ytd-compact-video-renderer",
    "ytd-video-renderer", "ytd-grid-video-renderer", "ytd-reel-item-renderer",
    "yt-lockup-view-model", "ytd-playlist-video-renderer", "ytd-comment-thread-renderer",
    "ytm-shorts-lockup-view-model", "ytm-shorts-lockup-view-model-v2"
  ].join(", ");
  const boundary = "html, body, main, section, ul, ol, table, [role='main'], [role='list'], [role='feed']";
  const cardClass = /(?:^|[-_])(?:card|tile|feed-item|list-item|result-item)(?:$|[-_])/i;
  const inline = "a, abbr, b, bdi, bdo, cite, code, em, i, label, mark, q, s, small, span, strong, sub, sup, time, u, wbr";
  const replacements = new Map();
  const watchedRoots = new WeakSet();
  const observer = new MutationObserver(handleChanges);
  const observation = {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: textAttributes
  };
  let keywords = new Set();
  let rules = [];
  let hasCompoundRules = false;
  let initialSettingsLoaded = false;
  const settings = { enabled: true, keywords: [] };
  const changedSettings = new Set();
  let shadowStyles;

  function parentOf(element) {
    return element.parentElement || element.getRootNode().host || null;
  }

  function isNotice(node) {
    return node.nodeType === Node.ELEMENT_NODE && node.hasAttribute(notice);
  }

  function containerFor(element) {
    let fallback = element;
    let item;
    for (let current = element; current && !current.matches(boundary); current = parentOf(current)) {
      if (current.matches(card)) return current;
      if (current.matches("a[href], h1, h2, h3, h4, p, blockquote, figure, button")) {
        fallback = current;
      }
      if (!item && (Array.from(current.classList).some((name) => cardClass.test(name)) ||
          current.parentElement?.matches("ul, ol, [role='list'], [role='feed']") ||
          isRepeatedMediaItem(current))) {
        item = current;
      }
    }
    return item || fallback;
  }

  function isRepeatedMediaItem(element) {
    if (!element.matches("div") || !element.querySelector("img, picture, video")) return false;
    return [element.previousElementSibling, element.nextElementSibling].some((sibling) =>
      sibling?.localName === "div" && !isNotice(sibling) &&
      sibling.querySelector("img, picture, video")
    );
  }

  function findKeywords(value, found) {
    const text = value.toLowerCase().replace(/\s+/gu, " ");
    for (const keyword of keywords) {
      if (text.includes(keyword)) found.add(keyword);
    }
  }

  function matchingKeywords(element) {
    const found = new Set();
    for (const name of textAttributes) {
      const value = element.getAttribute(name);
      if (value) findKeywords(value, found);
    }

    let run = "";
    for (const child of element.childNodes) {
      if (child.nodeType === Node.TEXT_NODE) {
        run += child.data;
      } else if (child.nodeType === Node.ELEMENT_NODE && !isNotice(child)) {
        if (child.matches(inline) && !child.querySelector(boundary + ", article, div, li")) {
          run += child.textContent;
        } else {
          if (run) findKeywords(run, found);
          run = "";
        }
      }
    }
    if (run) findKeywords(run, found);
    return found;
  }

  function watchShadow(root) {
    if (!watchedRoots.has(root)) {
      if (!shadowStyles) {
        shadowStyles = new CSSStyleSheet();
        shadowStyles.replaceSync(`
          [${hidden}] { display: none !important; }
          [${notice}] { display: block !important; padding: 10px 12px; background: #f4eefc;
            color: #302540; font: 14px/1.45 system-ui, sans-serif; overflow-wrap: anywhere; }
        `);
      }
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, shadowStyles];
      watchedRoots.add(root);
    }
    observer.observe(root, observation);
  }

  function collect(node, matches) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.matches(ignored)) return;
      check(node, matches);
      const shadow = node.shadowRoot || (node instanceof HTMLElement && extensionShadowRoot(node));
      if (shadow) {
        watchShadow(shadow);
        collect(shadow, matches);
      }
    }
    for (let child = node.firstElementChild; child; child = child.nextElementSibling) {
      collect(child, matches);
    }
  }

  function extensionShadowRoot(element) {
    if (!chrome.runtime?.id) return;
    try {
      return chrome.dom?.openOrClosedShadowRoot(element);
    } catch (error) {
      if (error.message !== "Extension context invalidated.") throw error;
      observer.disconnect();
    }
  }

  function check(element, matches) {
    if (element.matches(`${ignored}, ${boundary}`)) return;
    const found = matchingKeywords(element);
    if (!found.size) return;
    const target = containerFor(element);
    if (!matches.has(target)) matches.set(target, found);
    else for (const keyword of found) matches.get(target).add(keyword);
  }

  function showNotice(target, message) {
    const placeholder = document.createElement(
      target.localName === "li" ? "li" : target.localName === "tr" ? "tr" : "div"
    );
    placeholder.setAttribute(notice, "");
    if (target.hasAttribute("slot")) placeholder.slot = target.slot;
    if (target.localName === "tr") {
      const cell = placeholder.insertCell();
      cell.colSpan = Math.max(1, target.cells.length);
      cell.textContent = message;
    } else {
      placeholder.textContent = message;
    }
    target.setAttribute(hidden, "");
    target.before(placeholder);
    replacements.set(target, placeholder);
  }

  function applyMatches(matches) {
    const matchingRules = new Map();
    for (const [target, found] of matches) {
      const labels = rules.filter(({ terms }) => terms.every((term) => found.has(term)))
        .map(({ label }) => label);
      if (labels.length) matchingRules.set(target, labels);
    }
    for (const [target, labels] of matchingRules) {
      if (!target.isConnected || replacements.has(target)) continue;
      let ancestor = parentOf(target);
      while (ancestor && !matchingRules.has(ancestor) && !replacements.has(ancestor)) {
        ancestor = parentOf(ancestor);
      }
      if (!ancestor) {
        showNotice(target, "This element may contain spoilers. Keywords: " + labels.join(", "));
      }
    }
  }

  function restore(target) {
    replacements.get(target).remove();
    replacements.delete(target);
    target.removeAttribute(hidden);
  }

  function handleChanges(records) {
    // Chrome can leave this observer running in open tabs after an extension reload.
    if (!chrome.runtime?.id) {
      observer.disconnect();
      return;
    }
    const changed = new Set();
    const added = new Set();
    const rescan = new Set();
    for (const record of records) {
      if (record.type === "childList") {
        const nodes = [...record.addedNodes, ...record.removedNodes];
        if (nodes.every(isNotice)) continue;
        for (const node of record.addedNodes) {
          if (node.nodeType === Node.ELEMENT_NODE && !isNotice(node)) added.add(node);
        }
      }
      const element = record.target.nodeType === Node.ELEMENT_NODE
        ? record.target : record.target.parentElement || record.target.host;
      if (element?.isConnected && !element.closest(ignored)) changed.add(element);
    }
    if (!keywords.size || (!changed.size && !added.size)) return;

    for (const target of replacements.keys()) {
      const placeholder = replacements.get(target);
      if (!target.isConnected || target.previousSibling !== placeholder) {
        restore(target);
        if (target.isConnected) rescan.add(target);
      }
    }
    const matches = new Map();
    const checked = new Set();
    for (const element of changed) {
      for (let current = element; current && !checked.has(current); current = parentOf(current)) {
        checked.add(current);
        if (replacements.has(current)) {
          restore(current);
          rescan.add(current);
        }
        check(current, matches);
        if (current.matches(boundary)) break;
      }
    }
    for (const node of [...added, ...rescan]) {
      if (node.isConnected && !node.closest(ignored)) collect(node, matches);
    }
    if (hasCompoundRules) {
      // A changed term can complete a rule with text elsewhere in the same item.
      for (const target of [...matches.keys()]) collect(target, matches);
    }
    applyMatches(matches);
  }

  function fullScan() {
    const matches = new Map();
    if (document.body && keywords.size) collect(document.body, matches);
    applyMatches(matches);
  }

  function reveal() {
    document.documentElement?.setAttribute(ready, "");
  }

  function setKeywords(labels) {
    const validLabels = Array.isArray(labels)
      ? labels.filter((value) => typeof value === "string" && value.trim()) : [];
    rules = validLabels.map((label) => ({
      label,
      terms: label.trim().toLowerCase().replace(/\s+/gu, " ").split(/(?<=\S) \+ (?=\S)/u)
    }));
    keywords = new Set(rules.flatMap(({ terms }) => terms));
    hasCompoundRules = rules.some(({ terms }) => terms.length > 1);
    for (const target of replacements.keys()) restore(target);
    if (keywords.size) {
      observer.observe(document, observation);
      fullScan();
    } else {
      observer.disconnect();
    }
    if (!keywords.size || document.readyState !== "loading") reveal();
  }

  function applySettings() {
    initialSettingsLoaded = true;
    setKeywords(settings.enabled === false ? [] : settings.keywords);
  }

  document.addEventListener("DOMContentLoaded", () => {
    if (!initialSettingsLoaded) return;
    try {
      fullScan();
    } finally {
      reveal();
    }
  }, { once: true });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (!changes.enabled && !changes.keywords) return;
    for (const key of Object.keys(settings)) {
      if (!changes[key]) continue;
      if (!initialSettingsLoaded) changedSettings.add(key);
      settings[key] = changes[key].newValue;
    }
    if (initialSettingsLoaded) applySettings();
  });

  chrome.storage.local.get(Object.keys(settings)).catch(() => ({})).then((stored) => {
    for (const key of Object.keys(settings)) {
      if (!changedSettings.has(key) && key in stored) settings[key] = stored[key];
    }
    changedSettings.clear();
    applySettings();
    if (!document.documentElement) {
      document.addEventListener("DOMContentLoaded", reveal, { once: true });
    }
  });
})();
