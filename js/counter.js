/* ==========================================================================
   来客数カウンター（Abacus API オンライン共有集計 ＋ ローカル自動フォールバック）
   - 累計来訪者数（6桁オドメーター表示 + フッター表示）
   - 本日の来訪者数（JST 日付キー）
   - 百物語で吹き消された累計蝋燭数
   ========================================================================== */

(function () {
  "use strict";

  const API_BASE = "https://abacus.jasoncameron.dev";
  const NAMESPACE = "pg-darksan.github.io";
  const TOTAL_KEY = "kaidan-total-visits";
  const CANDLE_KEY = "kaidan-candles-blown";
  const SESSION_FLAG = "kaidan.visit_counted.v1";
  const LOCAL_STORE_KEY = "kaidan.local_counter.v1";
  const FETCH_TIMEOUT_MS = 4500;

  function getJstDateKey() {
    const now = new Date();
    const jst = new Date(now.getTime() + 9 * 60 * 60 * 1000);
    const y = jst.getUTCFullYear();
    const m = String(jst.getUTCMonth() + 1).padStart(2, "0");
    const d = String(jst.getUTCDate()).padStart(2, "0");
    return `kaidan-day-${y}-${m}-${d}`;
  }

  function safeStorageGet(storage, key) {
    try {
      return storage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeStorageSet(storage, key, val) {
    try {
      storage.setItem(key, val);
    } catch (_) {}
  }

  function readLocalState(todayKey) {
    const raw = safeStorageGet(window.localStorage, LOCAL_STORE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed.total === "number") {
          return {
            total: parsed.total,
            todayKey: parsed.todayKey === todayKey ? todayKey : todayKey,
            today: parsed.todayKey === todayKey && typeof parsed.today === "number" ? parsed.today : 0,
            candles: typeof parsed.candles === "number" ? parsed.candles : 0
          };
        }
      } catch (_) {}
    }
    return { total: 0, todayKey, today: 0, candles: 0 };
  }

  function writeLocalState(st) {
    safeStorageSet(window.localStorage, LOCAL_STORE_KEY, JSON.stringify(st));
  }

  async function fetchCounterEndpoint(action, key) {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS) : null;
    try {
      const url = `${API_BASE}/${action}/${encodeURIComponent(NAMESPACE)}/${encodeURIComponent(key)}`;
      const res = await fetch(url, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: controller ? controller.signal : undefined
      });
      if (res.status === 404 && action === "get") {
        return { notFound: true };
      }
      if (!res.ok) return null;
      const data = await res.json().catch(() => null);
      if (!data || typeof data.value !== "number") return null;
      return { value: data.value };
    } catch (_) {
      return null;
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  function renderOdometer(el, value) {
    if (!el) return;
    const safeVal = Math.max(0, Math.floor(Number(value) || 0));
    const digits = String(safeVal).padStart(6, "0").split("");
    el.innerHTML =
      digits.map((ch) => `<span class="odometer-digit">${ch}</span>`).join("") +
      `<span class="odometer-unit">名</span>`;
    el.setAttribute("aria-label", `累計来訪者 ${safeVal.toLocaleString("ja-JP")} 名`);
  }

  function updateDom({ total, today, candles, mode }) {
    const heroOdometer = document.getElementById("visitor-odometer");
    const heroToday = document.getElementById("visitor-today-value");
    const statusBadge = document.getElementById("visitor-status-badge");
    const footerTotal = document.getElementById("footer-visitor-total");
    const footerToday = document.getElementById("footer-visitor-today");
    const candleGlobal = document.getElementById("ritual-global-candles");

    renderOdometer(heroOdometer, total);

    if (heroToday) {
      heroToday.textContent = `${Math.max(0, Math.floor(today || 0)).toLocaleString("ja-JP")} 名`;
    }
    if (footerTotal) {
      footerTotal.textContent = Math.max(0, Math.floor(total || 0)).toLocaleString("ja-JP");
    }
    if (footerToday) {
      footerToday.textContent = Math.max(0, Math.floor(today || 0)).toLocaleString("ja-JP");
    }
    if (candleGlobal && typeof candles === "number") {
      candleGlobal.textContent = `累計消灯: ${candles.toLocaleString("ja-JP")} 本`;
    }
    if (statusBadge) {
      if (mode === "online") {
        statusBadge.textContent = "オンライン共有集計";
        statusBadge.classList.remove("is-local");
      } else {
        statusBadge.textContent = "ローカル計測モード";
        statusBadge.classList.add("is-local");
      }
    }
  }

  let currentMode = "online";
  let currentCandles = 0;

  async function initVisitorCounter() {
    const todayKey = getJstDateKey();
    const alreadyCounted = safeStorageGet(window.sessionStorage, SESSION_FLAG) === todayKey;
    const visitAction = alreadyCounted ? "get" : "hit";

    const [totalRes, todayRes, candleRes] = await Promise.all([
      fetchCounterEndpoint(visitAction, TOTAL_KEY),
      fetchCounterEndpoint(visitAction, todayKey),
      fetchCounterEndpoint("get", CANDLE_KEY)
    ]);

    // If GET returned 404 on a brand new key, initialize via HIT once
    let resolvedTotal = totalRes && typeof totalRes.value === "number" ? totalRes.value : null;
    if (totalRes && totalRes.notFound) {
      const initRes = await fetchCounterEndpoint("hit", TOTAL_KEY);
      if (initRes && typeof initRes.value === "number") resolvedTotal = initRes.value;
    }

    let resolvedToday = todayRes && typeof todayRes.value === "number" ? todayRes.value : null;
    if (todayRes && todayRes.notFound) {
      const initDay = await fetchCounterEndpoint("hit", todayKey);
      if (initDay && typeof initDay.value === "number") resolvedToday = initDay.value;
    }

    const resolvedCandles =
      candleRes && typeof candleRes.value === "number" ? candleRes.value : 0;

    if (resolvedTotal !== null) {
      currentMode = "online";
      currentCandles = resolvedCandles;
      if (!alreadyCounted) {
        safeStorageSet(window.sessionStorage, SESSION_FLAG, todayKey);
      }
      // Keep local mirror updated as a graceful offline snapshot
      writeLocalState({
        total: resolvedTotal,
        todayKey,
        today: resolvedToday !== null ? resolvedToday : 1,
        candles: resolvedCandles
      });
      updateDom({
        total: resolvedTotal,
        today: resolvedToday !== null ? resolvedToday : 1,
        candles: resolvedCandles,
        mode: "online"
      });
      return;
    }

    // Graceful offline / blocked fallback using localStorage
    currentMode = "local";
    const local = readLocalState(todayKey);
    if (!alreadyCounted) {
      local.total = Math.max(1, local.total + 1);
      local.today = Math.max(1, local.today + 1);
      writeLocalState(local);
      safeStorageSet(window.sessionStorage, SESSION_FLAG, todayKey);
    } else if (local.total === 0) {
      local.total = 1;
      local.today = 1;
      writeLocalState(local);
    }
    currentCandles = local.candles;
    updateDom({
      total: local.total,
      today: local.today,
      candles: local.candles,
      mode: "local"
    });
  }

  async function incrementCandleCount() {
    const todayKey = getJstDateKey();
    const candleGlobal = document.getElementById("ritual-global-candles");
    currentCandles += 1;
    if (candleGlobal) {
      candleGlobal.textContent = `累計消灯: ${currentCandles.toLocaleString("ja-JP")} 本`;
    }

    if (currentMode === "online") {
      const res = await fetchCounterEndpoint("hit", CANDLE_KEY);
      if (res && typeof res.value === "number") {
        currentCandles = res.value;
        if (candleGlobal) {
          candleGlobal.textContent = `累計消灯: ${currentCandles.toLocaleString("ja-JP")} 本`;
        }
      }
    }

    const local = readLocalState(todayKey);
    local.candles = Math.max(local.candles + 1, currentCandles);
    writeLocalState(local);
  }

  window.KaidanCounter = {
    init: initVisitorCounter,
    incrementCandle: incrementCandleCount
  };
})();
