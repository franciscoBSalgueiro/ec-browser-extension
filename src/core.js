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
  const TERMINAL_RESULT = /^(?:1\s*[-–]\s*0|0\s*[-–]\s*1|½\s*[-–]\s*½|1\/2\s*[-–]\s*1\/2)$/;
  const GAME_OVER_TEXT =
    /game\s*over|you\s*(?:won|lost)|checkmate|resigned|timed?\s*out|abandon|stalemate|draw by|insufficient material|repetition/i;
  const REVIEW_LABEL =
    /game\s*(?:review|report)|review|report|analysis|отч[её]т|разбор|анализ/i;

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
      root: "#board-layout-main, .board-layout-main, .analysis-layout-main, #board-layout-sidebar, .board-layout-sidebar",
      complete: [
        ".game-over-modal-content",
        "[data-cy='game-over-modal']",
        "[data-cy*='game-over']",
        ".game-over-modal",
        ".game-over-component",
        ".game-over-header-component",
        "[class*='game-over-modal']",
        "[role='dialog']",
      ],
      modal:
        ".game-over-modal-content, [data-cy='game-over-modal'], [data-cy*='game-over'], .game-over-modal, .game-over-component, [class*='game-over-modal']",
      result:
        ".game-controls-component .game-result, .game-controls-component .result-component, #live-game-tab-scroll-container .result-row .game-result",
      dialogResult: ".result, .game-result, [class*='result']",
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
        ".round__app .rcontrols",
        ".analyse__underboard .analyse__panel",
        ".analyse__underboard",
        ".analyse__tools",
      ],
    },
  };

  function visible(element, ignoreAriaHidden = false) {
    if (!element?.isConnected) return false;
    for (
      let node = element;
      node instanceof element.ownerDocument.defaultView.Element;
      node = node.parentElement
    ) {
      if (node.hidden) return false;
      if (!ignoreAriaHidden && node.getAttribute("aria-hidden") === "true") return false;
      const style = node.ownerDocument.defaultView.getComputedStyle(node);
      if (
        style.display === "none" ||
        style.visibility === "hidden" ||
        style.visibility === "collapse"
      ) return false;
    }
    return true;
  }

  function firstVisible(root, selector) {
    return Array.from(root.querySelectorAll(selector)).find(visible) || null;
  }

  function terminalResult(root, selector, ignoreAriaHidden = false) {
    return (
      Array.from(root.querySelectorAll(selector)).find(
        (element) =>
          TERMINAL_RESULT.test(element.textContent.trim()) && visible(element, ignoreAriaHidden),
      ) || null
    );
  }

  function gameOverHint(element) {
    return /game.?over/i.test(
      `${element.className} ${
        element.getAttribute("data-cy") || ""
      } ${element.getAttribute("data-test-element") || ""}`,
    );
  }

  function modalContainer(element) {
    const leaf = element.matches(
      "button, a[href], [role='button'], .game-over-header-component",
    );
    const start = leaf ? element.parentElement : element;
    return start?.closest(selectors.chess.modal) || start || element;
  }

  function completionModal(document) {
    for (const selector of selectors.chess.complete) {
      for (const element of document.querySelectorAll(selector)) {
        if (!visible(element, true)) continue;
        if (selector === "[role='dialog']") {
          if (!gameOverHint(element) && !GAME_OVER_TEXT.test(element.textContent.slice(0, 500))) {
            continue;
          }
        } else if (
          !gameOverHint(element) &&
          !terminalResult(element, selectors.chess.dialogResult, true)
        ) {
          continue;
        }
        return modalContainer(element);
      }
    }
    return null;
  }

  function controlTarget(document, config) {
    for (const selector of config.controls) {
      const target = firstVisible(document, selector);
      if (target) return target;
    }
    return null;
  }

  function isControl(element) {
    if (!element.matches("button, a[href], [role='button']")) return false;
    if (element.closest("[data-en-croissant='analyze']")) return false;
    return visible(element, true);
  }

  function controlArea(element) {
    const rect = element.getBoundingClientRect();
    return Math.max(0, rect.width) * Math.max(0, rect.height);
  }

  function actionRow(container) {
    const controls = Array.from(
      container.querySelectorAll("button, a[href], [role='button']"),
    ).filter(isControl);
    if (controls.length < 2) return null;
    const groups = new Map();
    for (const control of controls) {
      const parent = control.parentElement;
      if (!parent) continue;
      const group = groups.get(parent) || [];
      group.push(control);
      groups.set(parent, group);
    }
    let best = null;
    let bestScore = 0;
    for (const [parent, group] of groups) {
      if (group.length < 2) continue;
      if (!group.some((control) => control.getBoundingClientRect().width >= 100)) continue;
      const score = group.reduce((sum, control) => sum + controlArea(control), 0);
      if (score > bestScore) {
        best = parent;
        bestScore = score;
      }
    }
    return best;
  }

  function reviewControl(row, gameUrl) {
    const controls = Array.from(
      row.querySelectorAll("button, a[href], [role='button']"),
    ).filter(isControl);
    return (
      controls.find((control) => {
        const href = control.getAttribute("href");
        return href ? canonicalGameUrl(href, row.baseURI) === gameUrl : false;
      }) ||
      controls.find((control) => REVIEW_LABEL.test(control.textContent)) ||
      null
    );
  }

  function chessGameId(document) {
    for (const selector of [
      "wc-chess-board[game-id]",
      "wc-chess-board[data-game-id]",
      "chess-board[game-id]",
      "chess-board[data-game-id]",
      "[data-game-id]",
      "[game-id]",
    ]) {
      for (const element of document.querySelectorAll(selector)) {
        if (!visible(element, true)) continue;
        const id = element.getAttribute("game-id") || element.getAttribute("data-game-id") || "";
        if (/^[1-9]\d*$/.test(id)) return id;
      }
    }
    return null;
  }

  function completedChessGameUrl(document, page, modal) {
    const gameUrl = canonicalGameUrl(page.href);
    const analysisRoute = /^\/analysis(?:\/game(?:\/(?:live|daily)\/\d+)?)?\/?$/.test(
      page.pathname,
    );
    const historicalGame =
      /^\/game\/(?:live|daily)\/\d+(?:\/analysis)?\/?$/.test(page.pathname) &&
      firstVisible(
        document,
        ".analysis-layout-main, .analysis-controls-component, .review-buttons-component",
      );
    const completion = modal || terminalResult(document, selectors.chess.result);
    if (!analysisRoute && !historicalGame && !completion) return null;
    if (gameUrl) return gameUrl;
    if (!completion || !/^\/(?:play\/(?:online|daily)|live)\/?$/.test(page.pathname)) {
      return null;
    }
    const scope = completion.closest("#live-game-tab-scroll-container") || completion;
    const candidates = new Set();
    for (const anchor of scope.querySelectorAll("a[href]")) {
      if (!visible(anchor, true)) continue;
      const candidate = canonicalGameUrl(anchor.getAttribute("href"), page.href);
      if (candidate?.startsWith("https://www.chess.com/")) candidates.add(candidate);
    }
    if (candidates.size === 1) return candidates.values().next().value;
    const id = chessGameId(document);
    if (!id) return null;
    const type =
      page.pathname.includes("daily") || page.searchParams.get("gameType") === "daily"
        ? "daily"
        : "live";
    return `https://www.chess.com/game/${type}/${id}`;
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

    if (site === "chess") {
      const modal = completionModal(document);
      const gameUrl = completedChessGameUrl(document, page, modal);
      if (!gameUrl) return null;
      if (modal) {
        const row = actionRow(modal);
        if (row) {
          const review = reviewControl(row, gameUrl);
          if (review) {
            let anchor = review;
            const parent = anchor.parentElement;
            if (parent && parent !== row && row.contains(parent)) anchor = parent;
            return { site, gameUrl, target: anchor, placement: "modal-row", position: "after" };
          }
          return { site, gameUrl, target: row, placement: "modal-row", position: "before" };
        }
        return { site, gameUrl, target: modal, placement: "modal", position: "append" };
      }
      if (!firstVisible(document, config.root)) return null;
      const target = controlTarget(document, config);
      return target ? { site, gameUrl, target, placement: "controls", position: "append" } : null;
    }

    if (!firstVisible(document, config.root)) return null;
    const gameUrl = completedLichessGameUrl(document, page);
    if (!gameUrl) return null;
    const target = controlTarget(document, config);
    return target ? { site, gameUrl, target, placement: "controls", position: "append" } : null;
  }

  globalThis.EnCroissantExtension = Object.freeze({ canonicalGameUrl, deepLink, getContext });
})();
