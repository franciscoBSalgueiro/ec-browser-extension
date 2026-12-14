(() => {
  "use strict";
  const key = "__enCroissantContentScript";
  if (globalThis[key]) return;
  const { getContext, deepLink } = globalThis.EnCroissantExtension;
  const label = "Analyze in En Croissant";
  const logo = chrome.runtime.getURL("icons/48.png");
  const buttons = new Map();
  let timer = null;
  let interval = null;
  let observer = null;
  let running = false;

  function removeAll() {
    for (const button of buttons.values()) button.remove();
    buttons.clear();
  }

  function ownsNode(node) {
    for (const button of buttons.values()) if (button.contains(node)) return true;
    return false;
  }

  function activate(event) {
    const button = event.currentTarget;
    const current = getContext(document, location.href);
    if (!current || !event.isTrusted) {
      event.preventDefault();
      if (!current) reconcile();
      return;
    }
    button.href = deepLink(current.gameUrl);
    event.stopPropagation();
  }

  // chess.com suffixes its design-system classes with a build hash
  // (cc-button-component_08ae8e4): borrow it from the page's own buttons.
  function chessHash(element, prefix) {
    const pattern = new RegExp(`(?:^|\\s)${prefix}_([0-9a-z]+)(?:\\s|$)`);
    for (const root of [element, document]) {
      for (const node of root.querySelectorAll(`[class*="${prefix}_"]`)) {
        const match = node.getAttribute("class").match(pattern);
        if (match) return match[1];
      }
    }
    return null;
  }

  // Same markup as chess.com's own secondary buttons (see "Rematch").
  function chessButton(button, kind, target) {
    const buttonHash = chessHash(target, "cc-button-component");
    const iconHash = chessHash(target, "cc-icon-glyph");
    const cc = (name, hash = buttonHash) => (hash ? `${name}_${hash}` : name);
    const size = kind === "modal" ? "large" : "x-large";
    const full = kind === "sidebar";
    button.className = [
      cc("cc-button-component"),
      cc("cc-button-secondary"),
      cc(`cc-button-${size}`),
      ...(full ? [cc("cc-button-full")] : []),
      // Lay the modal button out like the row of secondary actions below it.
      ...(kind === "modal" ? ["game-over-secondary-actions-row-component"] : []),
    ].join(" ");
    Object.assign(button.dataset, {
      align: "center",
      disabled: "false",
      fullWidth: String(full),
      loading: "false",
      minWidth: "false",
      selectedBorder: "false",
      size,
      variant: "secondary",
    });
    if (kind === "sidebar") {
      const icon = document.createElement("span");
      icon.setAttribute("aria-hidden", "true");
      icon.className = [
        cc("cc-icon-glyph", iconHash),
        cc("cc-icon-size-32", iconHash),
        cc("cc-button-icon"),
      ].join(" ");
      const image = document.createElement("img");
      image.src = logo;
      image.alt = "";
      image.width = image.height = 32;
      icon.append(image);
      button.append(icon);
      // Matches the gap chess.com leaves between stacked sidebar buttons.
      button.style.marginTop = "8px";
    }
    const text = document.createElement("span");
    text.className = cc("cc-button-one-line");
    text.textContent = label;
    button.append(text);
  }

  function createButton(kind, target) {
    const button = document.createElement("a");
    button.dataset.enCroissant = "analyze";
    if (kind === "lichess-follow-up") {
      // Same as lichess' own "Analysis board" link next to it.
      button.className = "fbt";
      button.textContent = label;
    } else if (kind === "lichess") {
      button.className = "button button-metal";
      button.textContent = label;
      // Span the whole underboard, separated from the panels above it.
      button.style.display = "block";
      button.style.marginTop = "1em";
    } else {
      chessButton(button, kind, target);
    }
    button.title = "Open this game in the En Croissant desktop app (installation required)";
    button.setAttribute("aria-label", label);
    button.addEventListener("click", activate);
    button.addEventListener("auxclick", activate);
    return button;
  }

  function place(button, { element, insert }) {
    if (insert === "afterFirstChild") {
      const first = Array.from(element.children).find((child) => child !== button);
      if (!first) {
        if (button.parentElement !== element) element.append(button);
      } else if (first.nextElementSibling !== button) {
        first.after(button);
      }
    } else if (button.parentElement !== element) {
      element.append(button);
    }
  }

  function reconcile() {
    timer = null;
    const context = getContext(document, location.href);
    if (!context) {
      removeAll();
      return;
    }
    const href = deepLink(context.gameUrl);
    const live = new Set(context.targets.map((target) => target.element));
    for (const [element, button] of buttons) {
      if (!live.has(element)) {
        button.remove();
        buttons.delete(element);
      }
    }
    for (const target of context.targets) {
      let button = buttons.get(target.element);
      if (!button || button.dataset.kind !== target.kind) {
        button?.remove();
        button = createButton(target.kind, target.element);
        button.dataset.kind = target.kind;
        buttons.set(target.element, button);
      }
      if (button.getAttribute("href") !== href) button.setAttribute("href", href);
      place(button, target);
    }
  }

  function schedule() {
    if (running && timer === null) timer = setTimeout(reconcile, 100);
  }

  function start() {
    if (running) return;
    running = true;
    observer = new MutationObserver((records) => {
      if (records.some((record) => !ownsNode(record.target))) schedule();
    });
    observer.observe(document.documentElement, {
      childList: true,
      subtree: true,
      characterData: true,
      attributes: true,
      attributeFilter: ["class", "hidden", "aria-hidden", "href", "style"],
    });
    interval = setInterval(() => {
      if (!document.hidden) schedule();
    }, 1000);
    reconcile();
  }

  function stop() {
    running = false;
    observer?.disconnect();
    clearInterval(interval);
    clearTimeout(timer);
    timer = null;
    removeAll();
  }

  addEventListener("popstate", schedule);
  addEventListener("hashchange", schedule);
  addEventListener("pagehide", stop);
  addEventListener("pageshow", start);
  document.addEventListener("visibilitychange", schedule);
  globalThis[key] = { stop };
  start();
})();
