(() => {
  "use strict";

  const CHESS_HOSTS = new Set(["chess.com", "www.chess.com"]);
  const LICHESS_RESERVED_PATHS = new Set([
    "analysis",
    "training",
    "practice",
    "insights",
    "features",
    "password",
    "streamer",
    "timeline",
    "patron",
    "signup",
    "account",
    "security",
  ]);

  function parseUrl(value, base) {
    try {
      const url = new URL(value, base);
      if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
      return url;
    } catch {
      return null;
    }
  }
  function canonicalGameUrl(value, base) {
    const url = parseUrl(value, base);
    if (!url) return null;
    if (CHESS_HOSTS.has(url.hostname)) {
      const path = url.pathname.replace(/\/$/, "");
      const match =
        path.match(/^\/(?:analysis\/)?game\/(live|daily)\/([1-9]\d*)(?:\/analysis)?$/) ||
        path.match(/^\/(live|daily)\/game\/([1-9]\d*)$/) ||
        path.match(/^\/play\/(online|daily)\/game\/([1-9]\d*)$/);
      if (match) {
        const type = match[1] === "online" ? "live" : match[1];
        return `https://www.chess.com/game/${type}/${match[2]}`;
      }
      if (/^\/(?:analysis(?:\/game)?|play\/(?:online|daily)|live)\/?$/.test(path)) {
        const ids = url.searchParams.getAll("gameId");
        if (ids.length === 1 && /^[1-9]\d*$/.test(ids[0])) {
          const type =
            path.includes("daily") || url.searchParams.get("gameType") === "daily"
              ? "daily"
              : "live";
          return `https://www.chess.com/game/${type}/${ids[0]}`;
        }
      }
    } else if (url.hostname === "lichess.org") {
      const match = url.pathname.match(
        /^\/(?:game\/)?([a-zA-Z0-9]{8})(?:[a-zA-Z0-9]{4})?(?:\/(?:white|black)(?:\/analysis)?)?\/?$/,
      );
      if (match && !LICHESS_RESERVED_PATHS.has(match[1])) return `https://lichess.org/${match[1]}`;
    }
    return null;
  }

  function deepLink(value) {
    const canonical = canonicalGameUrl(value);
    return canonical ? `encroissant://import?url=${encodeURIComponent(canonical)}` : null;
  }

  const selectors = {
    chess: {
      root: "#board-layout-main, .board-layout-main, .analysis-layout-main, #board-layout-sidebar, .board-layout-sidebar, .sidebar-component, .board-modal-component",
      complete:
        ".board-modal-component .game-over-modal-shell-content, .game-over-modal-shell-container, .game-over-modal-content, .game-over-modal, [data-cy='game-over-modal'], .game-over-component, .game-over-header-component",
      result:
        ".game-controls-component .game-result, .game-controls-component .result-component, #live-game-tab-scroll-container .result-row .game-result",
      modal: ".board-modal-component .game-over-modal-shell-buttons",
      controls: [
        ".game-review-buttons-component",
        ".review-buttons-component",
        ".analysis-controls-component",
        ".game-controls-component",
        ".board-layout-sidebar",
        "#board-layout-sidebar",
      ],
    },
    lichess: {
      root: ".round__app, main.analyse, .analyse__app",
      result: ".round__app .result, main.analyse .result, .analyse__app .result, .game__meta .result",
      controls: [
        ".round__app .rcontrols .follow-up",
        ".round__app .rcontrols",
        ".analyse__underboard .analyse__panel",
        ".analyse__underboard",
        ".analyse__tools",
      ],
    },
  };
  function visible(element) {
    if (!element?.isConnected) return false;
    for (
      let node = element;
      node instanceof element.ownerDocument.defaultView.Element;
      node = node.parentElement
    ) {
      if (node.hidden || node.getAttribute("aria-hidden") === "true") return false;
      const style = node.ownerDocument.defaultView.getComputedStyle(node);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        style.visibility === "collapse"
      ) return false;
    }
    return true;
  }

  function firstVisible(document, selector) {
    return Array.from(document.querySelectorAll(selector)).find(visible) || null;
  }

  function terminalResult(document, selector) {
    return (
      Array.from(document.querySelectorAll(selector)).find(
        (element) =>
          /^(?:1\s*[-–]\s*0|0\s*[-–]\s*1|½\s*[-–]\s*½|1\/2\s*[-–]\s*1\/2)$/.test(
            element.textContent.trim(),
          ) && visible(element),
      ) || null
    );
  }

  // chess.com also serves games at /game/<id>, without saying whether they
  // are live or daily: read the type from the game's own links (e.g. the
  // "Game Review" link /analysis/game/live/<id>), defaulting to live.
  function typelessChessGameUrl(document, page, id) {
    const candidates = new Set();
    for (const anchor of document.querySelectorAll("a[href*='/game/']")) {
      const candidate = canonicalGameUrl(anchor.getAttribute("href"), page.href);
      if (candidate?.startsWith("https://www.chess.com/") && candidate.endsWith(`/${id}`)) {
        candidates.add(candidate);
      }
    }
    return candidates.size === 1
      ? candidates.values().next().value
      : `https://www.chess.com/game/live/${id}`;
  }

  function completedChessGameUrl(document, page) {
    const gameUrl = canonicalGameUrl(page.href);
    const analysisRoute = /^\/analysis(?:\/game(?:\/(?:live|daily)\/\d+)?)?\/?$/.test(
      page.pathname,
    );
    const historicalGame =
      /^\/game\/(?:(?:live|daily)\/)?\d+(?:\/analysis)?\/?$/.test(page.pathname) &&
      firstVisible(
        document,
        ".analysis-layout-main, .analysis-controls-component, .review-buttons-component, .game-review-buttons-component",
      );
    const completion =
      firstVisible(document, selectors.chess.complete) ||
      terminalResult(document, selectors.chess.result);
    if (!analysisRoute && !historicalGame && !completion) return null;
    if (gameUrl) return gameUrl;
    const typeless = page.pathname.match(/^\/game\/([1-9]\d*)\/?$/);
    if (typeless) return typelessChessGameUrl(document, page, typeless[1]);
    if (!completion || !/^\/(?:play\/(?:online|daily)|live)\/?$/.test(page.pathname)) {
      return null;
    }
    const controls = completion.closest("#live-game-tab-scroll-container") || completion;
    const candidates = new Set();
    for (const anchor of controls.querySelectorAll("a[href]")) {
      if (!visible(anchor)) continue;
      const candidate = canonicalGameUrl(anchor.getAttribute("href"), page.href);
      if (candidate?.startsWith("https://www.chess.com/")) candidates.add(candidate);
    }
    return candidates.size === 1 ? candidates.values().next().value : null;
  }

  function completedLichessGameUrl(document, page) {
    if (!terminalResult(document, selectors.lichess.result)) return null;
    return canonicalGameUrl(page.href);
  }

  function getContext(document, href) {
    const page = parseUrl(href);
    if (!page) return null;
    const site = CHESS_HOSTS.has(page.hostname)
      ? "chess"
      : page.hostname === "lichess.org"
        ? "lichess"
        : null;
    if (!site) return null;
    const config = selectors[site];
    if (!firstVisible(document, config.root)) return null;
    const gameUrl =
      site === "chess"
        ? completedChessGameUrl(document, page)
        : completedLichessGameUrl(document, page);
    if (!gameUrl) return null;

    const targets = [];
    if (config.modal) {
      for (const element of document.querySelectorAll(config.modal)) {
        if (visible(element)) targets.push({ element, kind: "modal", insert: "afterFirstChild" });
      }
    }
    for (const selector of config.controls) {
      const element = firstVisible(document, selector);
      if (element) {
        const kind =
          site === "chess" ? "sidebar" : element.matches(".follow-up") ? "lichess-follow-up" : "lichess";
        targets.push({ element, kind, insert: "append" });
        break;
      }
    }
    return targets.length ? { site, gameUrl, targets } : null;
  }

  globalThis.EnCroissantExtension = Object.freeze({ canonicalGameUrl, deepLink, getContext });
})();
