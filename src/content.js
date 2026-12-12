(() => {
  "use strict";
  const key = "__enCroissantContentScript";
  if (globalThis[key]) return;
  const { getContext, deepLink } = globalThis.EnCroissantExtension;
  const label = "Analyze in En Croissant";
  let button = null;
  let timer = null;
  let interval = null;
  let observer = null;
  let running = false;

  function removeButton() {
    button?.remove();
    button = null;
  }

  function place(context) {
    const target = context.target;
    if (context.position === "before") {
      if (button.parentElement !== target.parentElement || button.nextElementSibling !== target) {
        target.before(button);
      }
    } else if (context.position === "after") {
      if (
        button.parentElement !== target.parentElement ||
        button.previousElementSibling !== target
      ) {
        target.after(button);
      }
    } else if (button.parentElement !== target) {
      target.append(button);
    }
  }

  function align(context) {
    if (context.placement !== "modal-row" || context.position !== "before") {
      button.style.removeProperty("--ec-inset-left");
      button.style.removeProperty("--ec-inset-right");
      return;
    }
    const row = context.target;
    const parent = row.parentElement;
    if (!parent) return;
    const parentStyle = getComputedStyle(parent);
    const parentRect = parent.getBoundingClientRect();
    const contentLeft =
      parentRect.left +
      (parseFloat(parentStyle.paddingLeft) || 0) +
      (parseFloat(parentStyle.borderLeftWidth) || 0);
    const contentRight =
      parentRect.right -
      (parseFloat(parentStyle.paddingRight) || 0) -
      (parseFloat(parentStyle.borderRightWidth) || 0);
    const rects = Array.from(row.querySelectorAll("button, a[href], [role='button']"))
      .filter((element) => element.getClientRects().length > 0)
      .map((element) => element.getBoundingClientRect());
    if (!rects.length) return;
    const left = `${Math.round(Math.max(0, Math.min(...rects.map((rect) => rect.left)) - contentLeft))}px`;
    const right = `${Math.round(Math.max(0, contentRight - Math.max(...rects.map((rect) => rect.right))))}px`;
    if (button.style.getPropertyValue("--ec-inset-left") !== left) {
      button.style.setProperty("--ec-inset-left", left);
    }
    if (button.style.getPropertyValue("--ec-inset-right") !== right) {
      button.style.setProperty("--ec-inset-right", right);
    }
  }

  function reconcile() {
    timer = null;
    const context = getContext(document, location.href);
    if (!context) {
      removeButton();
      return;
    }
    if (!button) {
      button = document.createElement("a");
      button.dataset.enCroissant = "analyze";
      const logo = document.createElement("span");
      logo.className = "ec-analyze__logo";
      logo.setAttribute("aria-hidden", "true");
      const text = document.createElement("span");
      text.className = "ec-analyze__label";
      text.textContent = label;
      button.append(logo, text);
      button.title = "Open this game in the En Croissant desktop app (installation required)";
      button.setAttribute("aria-label", label);
      const activate = (event) => {
        const current = getContext(document, location.href);
        if (!current || !event.isTrusted) {
          event.preventDefault();
          if (!current) reconcile();
          return;
        }
        button.href = deepLink(current.gameUrl);
        event.stopPropagation();
      };
      button.addEventListener("click", activate);
      button.addEventListener("auxclick", activate);
    }
    const className =
      context.site === "lichess"
        ? "ec-analyze ec-analyze--lichess button button-metal"
        : `ec-analyze ec-analyze--chess cc-button-component cc-button-secondary${
            context.placement === "modal" || context.placement === "modal-row"
              ? " ec-analyze--chess-modal"
              : ""
          }`;
    if (button.className !== className) button.className = className;
    if (button.dataset.ecPlacement !== context.placement) {
      button.dataset.ecPlacement = context.placement;
    }
    const href = deepLink(context.gameUrl);
    if (button.getAttribute("href") !== href) button.setAttribute("href", href);
    place(context);
    align(context);
  }

  function schedule() {
    if (running && timer === null) timer = setTimeout(reconcile, 100);
  }

  function start() {
    if (running) return;
    running = true;
    observer = new MutationObserver((records) => {
      if (records.some((record) => !button?.contains(record.target))) schedule();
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
    removeButton();
  }

  addEventListener("popstate", schedule);
  addEventListener("hashchange", schedule);
  addEventListener("pagehide", stop);
  addEventListener("pageshow", start);
  document.addEventListener("visibilitychange", schedule);
  globalThis[key] = { stop };
  start();
})();
