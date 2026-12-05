/* ==========================================================================
   百鬼夜話 — 日本怪談アーカイブ メインアプリケーション
   ========================================================================== */

(function () {
  "use strict";

  const STORIES = window.KAIDAN_STORIES || [];
  const CATEGORIES = window.KAIDAN_CATEGORIES || {};
  const TIMELINE = window.KAIDAN_TIMELINE || [];
  const GLOSSARY = window.KAIDAN_GLOSSARY || [];
  const WHISPERS = window.KAIDAN_CANDLE_WHISPERS || [];
  const QUIZ = window.KAIDAN_QUIZ || [];

  const KEYS = {
    theme: "kaidan.theme.v1",
    read: "kaidan.read.v1",
    bookmarks: "kaidan.bookmarks.v1",
    vertical: "kaidan.vertical.v1",
    fontSize: "kaidan.fontsize.v1"
  };

  function safeGet(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (_) {
      return null;
    }
  }

  function safeSet(key, val) {
    try {
      window.localStorage.setItem(key, val);
    } catch (_) {}
  }

  function loadIdSet(key) {
    const raw = safeGet(key);
    if (!raw) return new Set();
    try {
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? new Set(arr) : new Set();
    } catch (_) {
      return new Set();
    }
  }

  function saveIdSet(key, set) {
    safeSet(key, JSON.stringify(Array.from(set)));
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  /* ---------- App State ---------- */
  const state = {
    category: "all",
    query: "",
    minScare: 0,
    sortBy: "default",
    onlyBookmarks: false,
    onlyUnread: false,
    readIds: loadIdSet(KEYS.read),
    bookmarkIds: loadIdSet(KEYS.bookmarks),
    activeStoryId: null,
    isVertical: safeGet(KEYS.vertical) === "1",
    fontSize: safeGet(KEYS.fontSize) || "md",
    litCandles: new Array(10).fill(true),
    lastWhisperIdx: -1,
    activeEraId: TIMELINE[0] ? TIMELINE[0].id : null,
    glossaryQuery: "",
    quizIndex: 0,
    quizScore: 0,
    quizAnswered: false,
    quizFinished: false
  };

  const FONT_SIZES = {
    sm: "0.94rem",
    md: "1.05rem",
    lg: "1.18rem"
  };

  /* ---------- Toast ---------- */
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      el.classList.remove("is-visible");
    }, 2600);
  }

  /* ---------- Theme Toggle ---------- */
  function initTheme() {
    const btn = document.getElementById("theme-toggle-btn");
    const label = document.getElementById("theme-toggle-label");
    if (!btn) return;

    function syncLabel() {
      const isWashi = document.documentElement.getAttribute("data-theme") === "washi";
      if (label) label.textContent = isWashi ? "宵闇へ" : "和紙へ";
      btn.setAttribute("aria-label", isWashi ? "宵闇（ダーク）モードへ切替" : "和紙（ライト）モードへ切替");
      btn.setAttribute("title", isWashi ? "宵闇（ダーク）モードへ切替" : "和紙（ライト）モードへ切替");
    }

    syncLabel();
    btn.addEventListener("click", () => {
      const isWashi = document.documentElement.getAttribute("data-theme") === "washi";
      const next = isWashi ? "yoiyami" : "washi";
      if (next === "washi") {
        document.documentElement.setAttribute("data-theme", "washi");
      } else {
        document.documentElement.removeAttribute("data-theme");
      }
      safeSet(KEYS.theme, next);
      syncLabel();
      showToast(next === "washi" ? "和紙モード（明）に切り替えました" : "宵闇モード（暗）に切り替えました");
    });
  }

  /* ---------- Progress Pill ---------- */
  function updateProgress() {
    const el = document.getElementById("read-progress-text");
    if (el) {
      el.textContent = `${state.readIds.size} / ${STORIES.length}`;
    }
  }

  /* ---------- Category Tabs ---------- */
  function renderCategoryTabs() {
    const container = document.getElementById("category-tabs");
    if (!container) return;

    const counts = { all: STORIES.length };
    STORIES.forEach((s) => {
      counts[s.category] = (counts[s.category] || 0) + 1;
    });

    container.innerHTML = Object.entries(CATEGORIES)
      .map(([key, info]) => {
        const active = state.category === key;
        return `
          <button
            type="button"
            class="filter-tab"
            data-cat="${escapeHtml(key)}"
            aria-pressed="${active ? "true" : "false"}"
          >
            <span>${escapeHtml(info.label)}</span>
            <span class="filter-count">${counts[key] || 0}</span>
          </button>`;
      })
      .join("");

    container.querySelectorAll(".filter-tab").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.category = btn.getAttribute("data-cat") || "all";
        renderCategoryTabs();
        renderStories();
      });
    });
  }

  /* ---------- Filter & Render Stories ---------- */
  function getFilteredStories() {
    const q = state.query.trim().toLowerCase();
    let list = STORIES.filter((story) => {
      if (state.category !== "all" && story.category !== state.category) return false;
      if (state.minScare > 0 && story.scareLevel < state.minScare) return false;
      if (state.onlyBookmarks && !state.bookmarkIds.has(story.id)) return false;
      if (state.onlyUnread && state.readIds.has(story.id)) return false;
      if (q) {
        const hay = [
          story.title,
          story.reading,
          story.era,
          story.region,
          story.summary,
          story.commentary,
          ...(story.motifs || []),
          ...(story.story || [])
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (state.sortBy === "scare-desc") {
      list = list.slice().sort((a, b) => b.scareLevel - a.scareLevel);
    } else if (state.sortBy === "scare-asc") {
      list = list.slice().sort((a, b) => a.scareLevel - b.scareLevel);
    }
    return list;
  }

  function renderFlames(level) {
    let html = "";
    for (let i = 1; i <= 5; i += 1) {
      html += `<span class="${i <= level ? "" : "dim"}" aria-hidden="true">★</span>`;
    }
    return html;
  }

  function renderStories() {
    const grid = document.getElementById("stories-grid");
    const summaryEl = document.getElementById("results-summary");
    if (!grid) return;

    const list = getFilteredStories();

    if (summaryEl) {
      summaryEl.textContent = `${list.length} 話を表示中（全 ${STORIES.length} 話収録）`;
    }

    if (list.length === 0) {
      grid.innerHTML = `
        <div class="empty-state">
          <p style="margin:0 0 12px;font-family:var(--font-serif);font-size:1.05rem;">条件に一致する怪談が見つかりませんでした。</p>
          <button type="button" class="btn btn-sm" id="reset-filters-inline">絞り込み条件をリセット</button>
        </div>`;
      const resetInline = document.getElementById("reset-filters-inline");
      if (resetInline) resetInline.addEventListener("click", resetFilters);
      return;
    }

    grid.innerHTML = list
      .map((s) => {
        const catInfo = CATEGORIES[s.category] || { short: s.category };
        const isRead = state.readIds.has(s.id);
        const isBookmarked = state.bookmarkIds.has(s.id);
        return `
          <article class="story-card${isRead ? " is-read" : ""}" data-story-id="${escapeHtml(s.id)}" tabindex="0" role="button" aria-label="${escapeHtml(s.title)}を読む">
            <div class="story-card-top">
              <div class="story-num-cat">
                <span class="story-num">${escapeHtml(s.number)}</span>
                <span class="cat-badge cat-${escapeHtml(s.category)}">${escapeHtml(catInfo.short)}</span>
              </div>
              <button
                type="button"
                class="story-bookmark-btn${isBookmarked ? " is-active" : ""}"
                data-bookmark-id="${escapeHtml(s.id)}"
                aria-label="${isBookmarked ? "しおりを外す" : "しおりに挟む"}"
                title="${isBookmarked ? "しおりを外す" : "しおりに挟む"}"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="${isBookmarked ? "currentColor" : "none"}" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <path d="M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z"></path>
                </svg>
              </button>
            </div>
            <h3 class="story-card-title">${escapeHtml(s.title)}</h3>
            <p class="story-card-reading">${escapeHtml(s.era)} ・ ${escapeHtml(s.region)}</p>
            <p class="story-card-summary">${escapeHtml(s.summary)}</p>
            <div class="story-card-tags">
              ${(s.motifs || [])
                .slice(0, 3)
                .map((m) => `<span class="motif-tag">#${escapeHtml(m)}</span>`)
                .join("")}
            </div>
            <div class="story-card-foot">
              <span class="scare-meter" aria-label="恐怖度 ${s.scareLevel} / 5">
                <span>恐怖度</span>
                <span class="scare-flames">${renderFlames(s.scareLevel)}</span>
              </span>
              <span>
                ${isRead ? '<span class="read-chip">読了</span>' : `約${s.readMinutes}分`}
              </span>
            </div>
          </article>`;
      })
      .join("");

    grid.querySelectorAll(".story-card").forEach((card) => {
      const id = card.getAttribute("data-story-id");
      card.addEventListener("click", (e) => {
        const bmBtn = e.target.closest("[data-bookmark-id]");
        if (bmBtn) {
          e.stopPropagation();
          toggleBookmark(id);
          return;
        }
        openStory(id);
      });
      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          if (e.target.closest("[data-bookmark-id]")) return;
          e.preventDefault();
          openStory(id);
        }
      });
    });
  }

  function resetFilters() {
    state.category = "all";
    state.query = "";
    state.minScare = 0;
    state.sortBy = "default";
    state.onlyBookmarks = false;
    state.onlyUnread = false;

    const searchInput = document.getElementById("story-search");
    const scareSelect = document.getElementById("scare-filter");
    const sortSelect = document.getElementById("sort-select");
    const bmToggle = document.getElementById("toggle-bookmarks-btn");
    const unreadToggle = document.getElementById("toggle-unread-btn");
    const clearBtn = document.getElementById("search-clear-btn");

    if (searchInput) searchInput.value = "";
    if (clearBtn) clearBtn.hidden = true;
    if (scareSelect) scareSelect.value = "0";
    if (sortSelect) sortSelect.value = "default";
    if (bmToggle) bmToggle.setAttribute("aria-pressed", "false");
    if (unreadToggle) unreadToggle.setAttribute("aria-pressed", "false");

    renderCategoryTabs();
    renderStories();
  }

  function toggleBookmark(id) {
    if (!id) return;
    if (state.bookmarkIds.has(id)) {
      state.bookmarkIds.delete(id);
      showToast("しおりを外しました");
    } else {
      state.bookmarkIds.add(id);
      showToast("しおりに挟みました");
    }
    saveIdSet(KEYS.bookmarks, state.bookmarkIds);
    renderStories();
    if (state.activeStoryId === id) syncReaderButtons();
  }

  function toggleRead(id, forceRead) {
    if (!id) return;
    const next = typeof forceRead === "boolean" ? forceRead : !state.readIds.has(id);
    if (next) {
      state.readIds.add(id);
    } else {
      state.readIds.delete(id);
    }
    saveIdSet(KEYS.read, state.readIds);
    updateProgress();
    renderStories();
    if (state.activeStoryId === id) syncReaderButtons();
  }

  /* ---------- Story Reader Modal ---------- */
  function syncReaderButtons() {
    const id = state.activeStoryId;
    if (!id) return;
    const bmBtn = document.getElementById("reader-bookmark-btn");
    const readBtn = document.getElementById("reader-read-btn");
    const verticalBtn = document.getElementById("reader-vertical-btn");

    if (bmBtn) {
      const active = state.bookmarkIds.has(id);
      bmBtn.textContent = active ? "しおり済み" : "しおりに挟む";
      bmBtn.classList.toggle("btn-candle", active);
    }
    if (readBtn) {
      const read = state.readIds.has(id);
      readBtn.textContent = read ? "読了済み ✓" : "読了にする";
    }
    if (verticalBtn) {
      verticalBtn.textContent = state.isVertical ? "横書きに戻す" : "縦書きで読む";
      verticalBtn.classList.toggle("btn-candle", state.isVertical);
    }
  }

  function applyReaderTypography() {
    const prose = document.getElementById("reader-prose");
    if (!prose) return;
    prose.classList.toggle("is-vertical", state.isVertical);
    prose.style.setProperty("--reader-font-size", FONT_SIZES[state.fontSize] || FONT_SIZES.md);
    if (state.isVertical) {
      prose.scrollLeft = prose.scrollWidth;
      prose.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  function openStory(id) {
    const story = STORIES.find((s) => s.id === id);
    const modal = document.getElementById("reader-modal");
    const scrollBox = document.getElementById("reader-scroll");
    if (!story || !modal || !scrollBox) return;

    state.activeStoryId = story.id;
    toggleRead(story.id, true);

    const catInfo = CATEGORIES[story.category] || { label: story.category };
    const idx = STORIES.findIndex((s) => s.id === story.id);
    const prevStory = STORIES[(idx - 1 + STORIES.length) % STORIES.length];
    const nextStory = STORIES[(idx + 1) % STORIES.length];

    const relatedHtml = (story.relatedIds || [])
      .map((rid) => STORIES.find((s) => s.id === rid))
      .filter(Boolean)
      .map(
        (rel) =>
          `<button type="button" class="btn btn-sm btn-ghost" data-jump-story="${escapeHtml(rel.id)}">${escapeHtml(rel.title)}</button>`
      )
      .join("");

    scrollBox.innerHTML = `
      <div class="reader-title-block">
        <div class="reader-meta-row">
          <span class="story-num">${escapeHtml(story.number)}</span>
          <span class="cat-badge cat-${escapeHtml(story.category)}">${escapeHtml(catInfo.label)}</span>
          <span>${escapeHtml(story.era)}</span>
          <span>・</span>
          <span>${escapeHtml(story.region)}</span>
          <span>・</span>
          <span class="scare-meter">恐怖度 <span class="scare-flames">${renderFlames(story.scareLevel)}</span></span>
        </div>
        <h2 class="reader-title" id="reader-modal-title">${escapeHtml(story.title)}</h2>
        <p class="reader-reading">${escapeHtml(story.reading)}</p>
      </div>

      <div class="reader-prose" id="reader-prose">
        ${story.story.map((p) => `<p>${escapeHtml(p)}</p>`).join("")}
      </div>

      <section class="reader-commentary" aria-label="背景と解説">
        <h3>背景と民俗・文学解説</h3>
        <p>${escapeHtml(story.commentary)}</p>
        <dl class="anatomy-grid">
          <div class="anatomy-item">
            <dt>怪異の契機</dt>
            <dd>${escapeHtml(story.anatomy.trigger)}</dd>
          </div>
          <div class="anatomy-item">
            <dt>舞台・境界</dt>
            <dd>${escapeHtml(story.anatomy.setting)}</dd>
          </div>
          <div class="anatomy-item">
            <dt>禁忌・物語構造</dt>
            <dd>${escapeHtml(story.anatomy.taboo)}</dd>
          </div>
          <div class="anatomy-item">
            <dt>主な出典・系譜</dt>
            <dd>${escapeHtml(story.anatomy.source)}</dd>
          </div>
        </dl>
      </section>

      ${
        relatedHtml
          ? `<div class="reader-related"><h4>あわせて読みたい関連怪談</h4><div class="related-chips">${relatedHtml}</div></div>`
          : ""
      }
    `;

    const prevBtn = document.getElementById("reader-prev-btn");
    const nextBtn = document.getElementById("reader-next-btn");
    if (prevBtn) {
      prevBtn.textContent = `← ${prevStory.number}`;
      prevBtn.setAttribute("data-target-id", prevStory.id);
    }
    if (nextBtn) {
      nextBtn.textContent = `${nextStory.number} →`;
      nextBtn.setAttribute("data-target-id", nextStory.id);
    }

    scrollBox.querySelectorAll("[data-jump-story]").forEach((btn) => {
      btn.addEventListener("click", () => {
        openStory(btn.getAttribute("data-jump-story"));
      });
    });

    // Enable smooth horizontal scroll via vertical wheel in vertical-rl mode
    const proseEl = document.getElementById("reader-prose");
    if (proseEl) {
      proseEl.addEventListener(
        "wheel",
        (e) => {
          if (!state.isVertical) return;
          if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
            e.preventDefault();
            proseEl.scrollLeft -= e.deltaY;
          }
        },
        { passive: false }
      );
    }

    modal.hidden = false;
    document.body.style.overflow = "hidden";
    scrollBox.scrollTop = 0;

    syncReaderButtons();
    applyReaderTypography();

    try {
      window.history.replaceState(null, "", `#story=${encodeURIComponent(story.id)}`);
    } catch (_) {}
  }

  function closeStory() {
    const modal = document.getElementById("reader-modal");
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    document.body.style.overflow = "";
    state.activeStoryId = null;
    try {
      if (window.location.hash.startsWith("#story=")) {
        window.history.replaceState(null, "", window.location.pathname + window.location.search);
      }
    } catch (_) {}
  }

  function initReaderControls() {
    const modal = document.getElementById("reader-modal");
    if (!modal) return;

    modal.querySelectorAll("[data-close-reader]").forEach((btn) => {
      btn.addEventListener("click", closeStory);
    });
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeStory();
    });

    const verticalBtn = document.getElementById("reader-vertical-btn");
    if (verticalBtn) {
      verticalBtn.addEventListener("click", () => {
        state.isVertical = !state.isVertical;
        safeSet(KEYS.vertical, state.isVertical ? "1" : "0");
        syncReaderButtons();
        applyReaderTypography();
      });
    }

    const fontSelect = document.getElementById("reader-fontsize-select");
    if (fontSelect) {
      fontSelect.value = state.fontSize;
      fontSelect.addEventListener("change", () => {
        state.fontSize = fontSelect.value;
        safeSet(KEYS.fontSize, state.fontSize);
        applyReaderTypography();
      });
    }

    const bmBtn = document.getElementById("reader-bookmark-btn");
    if (bmBtn) {
      bmBtn.addEventListener("click", () => toggleBookmark(state.activeStoryId));
    }

    const readBtn = document.getElementById("reader-read-btn");
    if (readBtn) {
      readBtn.addEventListener("click", () => {
        if (!state.activeStoryId) return;
        const wasRead = state.readIds.has(state.activeStoryId);
        toggleRead(state.activeStoryId, !wasRead);
        showToast(wasRead ? "未読に戻しました" : "読了として記録しました");
      });
    }

    const copyBtn = document.getElementById("reader-copy-btn");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const url = window.location.href;
        try {
          await navigator.clipboard.writeText(url);
          showToast("この怪談のURLをコピーしました");
        } catch (_) {
          showToast("URLコピーに対応していない環境です");
        }
      });
    }

    const prevBtn = document.getElementById("reader-prev-btn");
    const nextBtn = document.getElementById("reader-next-btn");
    if (prevBtn) {
      prevBtn.addEventListener("click", () => {
        const target = prevBtn.getAttribute("data-target-id");
        if (target) openStory(target);
      });
    }
    if (nextBtn) {
      nextBtn.addEventListener("click", () => {
        const target = nextBtn.getAttribute("data-target-id");
        if (target) openStory(target);
      });
    }

    document.addEventListener("keydown", (e) => {
      if (modal.hidden) return;
      if (e.key === "Escape") {
        closeStory();
      } else if (e.key === "ArrowRight" && !e.target.matches("input,select,textarea")) {
        const target = nextBtn && nextBtn.getAttribute("data-target-id");
        if (target) openStory(target);
      } else if (e.key === "ArrowLeft" && !e.target.matches("input,select,textarea")) {
        const target = prevBtn && prevBtn.getAttribute("data-target-id");
        if (target) openStory(target);
      }
    });
  }

  /* ---------- Interactive Hyakumonogatari 10-Candle Ritual ---------- */
  function renderCandles(smokingIndex = -1) {
    const stage = document.getElementById("ritual-stage");
    const row = document.getElementById("candle-row");
    const counterText = document.getElementById("ritual-counter-text");
    const whisperHead = document.getElementById("ritual-whisper-head");
    const whisperBody = document.getElementById("ritual-whisper-body");
    const blowNextBtn = document.getElementById("ritual-blow-next-btn");
    if (!row || !stage) return;

    const litCount = state.litCandles.filter(Boolean).length;
    const blownCount = state.litCandles.length - litCount;

    stage.style.setProperty("--ritual-light", String(litCount / state.litCandles.length));
    stage.classList.toggle("is-pitch-dark", litCount === 0);

    if (counterText) {
      counterText.textContent =
        litCount === 0
          ? "すべての灯火が消えました（0 / 10 本）"
          : `残りの灯火：${litCount} / 10 本`;
    }

    if (blowNextBtn) {
      blowNextBtn.disabled = litCount === 0;
    }

    row.innerHTML = state.litCandles
      .map((isLit, i) => {
        const num = i + 1;
        const smoking = i === smokingIndex ? " is-smoking" : "";
        return `
          <button
            type="button"
            class="candle-btn${isLit ? "" : " is-out"}${smoking}"
            data-candle-idx="${i}"
            aria-label="第${num}の蝋燭（${isLit ? "点灯中・クリックで吹き消す" : "消灯済み"}）"
            ${isLit ? "" : "disabled"}
          >
            <span class="candle-smoke" aria-hidden="true"></span>
            <span class="candle-flame" aria-hidden="true"></span>
            <span class="candle-wick" aria-hidden="true"></span>
            <span class="candle-wax" aria-hidden="true"></span>
            <span class="candle-stand" aria-hidden="true"></span>
            <span class="candle-num">${num}</span>
          </button>`;
      })
      .join("");

    row.querySelectorAll(".candle-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const idx = Number(btn.getAttribute("data-candle-idx"));
        extinguishCandle(idx);
      });
    });

    if (whisperHead && whisperBody) {
      if (blownCount === 0) {
        whisperHead.textContent = "百物語・体験の座（蝋燭をクリックして吹き消してください）";
        whisperBody.textContent =
          "十本の和蝋燭が揺らめいています。一本吹き消すごとに座敷の明かりが落ち、江戸から現代へ続く怪談の作法と断片が浮かび上がります。";
      } else {
        const whisper = WHISPERS[Math.min(blownCount - 1, WHISPERS.length - 1)];
        whisperHead.textContent = whisper.title;
        whisperBody.textContent = whisper.text;
      }
    }
  }

  function extinguishCandle(idx) {
    if (!state.litCandles[idx]) return;
    state.litCandles[idx] = false;
    renderCandles(idx);
    if (window.KaidanCounter && typeof window.KaidanCounter.incrementCandle === "function") {
      window.KaidanCounter.incrementCandle();
    }
  }

  function initRitual() {
    renderCandles();
    const blowNextBtn = document.getElementById("ritual-blow-next-btn");
    const relightBtn = document.getElementById("ritual-relight-btn");

    if (blowNextBtn) {
      blowNextBtn.addEventListener("click", () => {
        const nextIdx = state.litCandles.findIndex(Boolean);
        if (nextIdx !== -1) extinguishCandle(nextIdx);
      });
    }
    if (relightBtn) {
      relightBtn.addEventListener("click", () => {
        state.litCandles = new Array(10).fill(true);
        renderCandles();
        showToast("十本の和蝋燭を再び灯しました");
      });
    }
  }

  /* ---------- Historical Timeline ---------- */
  function renderTimeline() {
    const nav = document.getElementById("timeline-nav");
    const detail = document.getElementById("timeline-detail");
    if (!nav || !detail || !TIMELINE.length) return;

    nav.innerHTML = TIMELINE.map((era) => {
      const selected = era.id === state.activeEraId;
      return `
        <button
          type="button"
          class="era-btn"
          role="tab"
          aria-selected="${selected ? "true" : "false"}"
          data-era-id="${escapeHtml(era.id)}"
        >
          <span class="era-btn-period">${escapeHtml(era.period)}</span>
          <span class="era-btn-name">${escapeHtml(era.name)}</span>
        </button>`;
    }).join("");

    nav.querySelectorAll(".era-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        state.activeEraId = btn.getAttribute("data-era-id");
        renderTimeline();
      });
    });

    const active = TIMELINE.find((e) => e.id === state.activeEraId) || TIMELINE[0];
    detail.innerHTML = `
      <span class="timeline-era-tag">${escapeHtml(active.period)}</span>
      <h3 class="timeline-heading">${escapeHtml(active.name)}</h3>
      <p class="timeline-subtitle">${escapeHtml(active.subtitle)}</p>
      <p class="timeline-text">${escapeHtml(active.body)}</p>
      <div class="timeline-works">
        <h4>この時代を象徴する書物・出来事</h4>
        <ul>
          ${active.works.map((w) => `<li>${escapeHtml(w)}</li>`).join("")}
        </ul>
      </div>
    `;
  }

  /* ---------- Glossary ---------- */
  function renderGlossary() {
    const grid = document.getElementById("glossary-grid");
    if (!grid) return;

    const q = state.glossaryQuery.trim().toLowerCase();
    const list = GLOSSARY.filter((item) => {
      if (!q) return true;
      return `${item.term} ${item.reading} ${item.type} ${item.desc}`.toLowerCase().includes(q);
    });

    if (!list.length) {
      grid.innerHTML = `<div class="empty-state"><p style="margin:0;">該当する怪異用語が見つかりませんでした。</p></div>`;
      return;
    }

    grid.innerHTML = list
      .map(
        (item) => `
        <article class="glossary-card">
          <div class="glossary-term-row">
            <h3 class="glossary-term">${escapeHtml(item.term)}</h3>
            <span class="glossary-type">${escapeHtml(item.type)}</span>
          </div>
          <p class="glossary-reading">${escapeHtml(item.reading)}</p>
          <p class="glossary-desc">${escapeHtml(item.desc)}</p>
        </article>`
      )
      .join("");
  }

  /* ---------- Kaidan Certification Quiz ---------- */
  function getQuizRank(score, total) {
    const ratio = score / total;
    if (ratio >= 0.9) return { rank: "百物語の宗匠", comment: "古今の怪談・民俗知識を極めた見事な識見です。江戸の怪談会でも一座を率いる腕前です。" };
    if (ratio >= 0.7) return { rank: "熟達の怪談語り部", comment: "古典怪談から現代都市伝説まで幅広く精通しています。夜の語りの座にふさわしい教養です。" };
    if (ratio >= 0.4) return { rank: "夜話の蒐集家", comment: "主要な怪談の系譜をしっかり押さえています。アーカイブの各話解説を読むとさらに深まります。" };
    return { rank: "見習い聞き手", comment: "怪談の世界はこれからが本番です。ぜひアーカイブの厳選24話と歴史年表を覗いてみてください。" };
  }

  function renderQuiz() {
    const shell = document.getElementById("quiz-shell");
    if (!shell || !QUIZ.length) return;

    if (state.quizFinished) {
      const { rank, comment } = getQuizRank(state.quizScore, QUIZ.length);
      shell.innerHTML = `
        <div class="quiz-result">
          <p style="margin:0 0 10px;color:var(--ink-muted);font-size:0.84rem;letter-spacing:0.12em;">怪談検定 認定結果</p>
          <div class="quiz-rank-seal">${escapeHtml(rank)}</div>
          <p class="quiz-score-big">${state.quizScore} / ${QUIZ.length} 問正解</p>
          <p style="margin:0 auto 22px;max-width:46ch;color:var(--ink-secondary);font-size:0.92rem;">${escapeHtml(comment)}</p>
          <button type="button" class="btn btn-primary" id="quiz-retry-btn">もう一度挑戦する</button>
        </div>`;
      const retry = document.getElementById("quiz-retry-btn");
      if (retry) {
        retry.addEventListener("click", () => {
          state.quizIndex = 0;
          state.quizScore = 0;
          state.quizAnswered = false;
          state.quizFinished = false;
          renderQuiz();
        });
      }
      return;
    }

    const current = QUIZ[state.quizIndex];
    const progressPct = Math.round(((state.quizIndex + (state.quizAnswered ? 1 : 0)) / QUIZ.length) * 100);
    const labels = ["一", "二", "三", "四"];

    shell.innerHTML = `
      <div class="quiz-meta">
        <span>第 ${state.quizIndex + 1} 問 / 全 ${QUIZ.length} 問</span>
        <span id="quiz-score-live">現在の正解数：${state.quizScore} 問</span>
      </div>
      <div class="quiz-progress-track" aria-hidden="true">
        <div class="quiz-progress-fill" style="width:${progressPct}%"></div>
      </div>
      <h3 class="quiz-question">${escapeHtml(current.q)}</h3>
      <div class="quiz-options" id="quiz-options">
        ${current.options
          .map(
            (opt, i) => `
          <button type="button" class="quiz-opt" data-opt-idx="${i}">
            <span class="quiz-opt-idx">${labels[i]}</span>
            <span>${escapeHtml(opt)}</span>
          </button>`
          )
          .join("")}
      </div>
      <div id="quiz-feedback-slot"></div>
    `;

    shell.querySelectorAll(".quiz-opt").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (state.quizAnswered) return;
        state.quizAnswered = true;
        const chosen = Number(btn.getAttribute("data-opt-idx"));
        const isCorrect = chosen === current.answer;
        if (isCorrect) state.quizScore += 1;

        const liveScore = document.getElementById("quiz-score-live");
        if (liveScore) liveScore.textContent = `現在の正解数：${state.quizScore} 問`;

        shell.querySelectorAll(".quiz-opt").forEach((b) => {
          b.disabled = true;
          const idx = Number(b.getAttribute("data-opt-idx"));
          if (idx === current.answer) b.classList.add("is-correct");
          else if (idx === chosen && !isCorrect) b.classList.add("is-wrong");
        });

        const fill = shell.querySelector(".quiz-progress-fill");
        if (fill) fill.style.width = `${Math.round(((state.quizIndex + 1) / QUIZ.length) * 100)}%`;

        const slot = document.getElementById("quiz-feedback-slot");
        if (slot) {
          const isLast = state.quizIndex === QUIZ.length - 1;
          slot.innerHTML = `
            <div class="quiz-feedback">
              <strong>${isCorrect ? "正解 — お見事です" : `不正解 — 正解は「${escapeHtml(current.options[current.answer])}」`}</strong>
              <span>${escapeHtml(current.explanation)}</span>
            </div>
            <button type="button" class="btn btn-primary" id="quiz-next-btn">
              ${isLast ? "認定結果を見る" : "次の問題へ →"}
            </button>`;
          const nextBtn = document.getElementById("quiz-next-btn");
          if (nextBtn) {
            nextBtn.addEventListener("click", () => {
              if (isLast) {
                state.quizFinished = true;
              } else {
                state.quizIndex += 1;
                state.quizAnswered = false;
              }
              renderQuiz();
            });
          }
        }
      });
    });
  }

  /* ---------- Search & Filter Event Wiring ---------- */
  function initControls() {
    const searchInput = document.getElementById("story-search");
    const clearBtn = document.getElementById("search-clear-btn");
    const scareSelect = document.getElementById("scare-filter");
    const sortSelect = document.getElementById("sort-select");
    const bmToggle = document.getElementById("toggle-bookmarks-btn");
    const unreadToggle = document.getElementById("toggle-unread-btn");
    const randomBtns = document.querySelectorAll("[data-random-story]");
    const glossarySearch = document.getElementById("glossary-search");

    if (searchInput) {
      searchInput.addEventListener("input", () => {
        state.query = searchInput.value;
        if (clearBtn) clearBtn.hidden = !state.query;
        renderStories();
      });
    }

    if (clearBtn && searchInput) {
      clearBtn.addEventListener("click", () => {
        searchInput.value = "";
        state.query = "";
        clearBtn.hidden = true;
        renderStories();
        searchInput.focus();
      });
    }

    if (scareSelect) {
      scareSelect.addEventListener("change", () => {
        state.minScare = Number(scareSelect.value) || 0;
        renderStories();
      });
    }

    if (sortSelect) {
      sortSelect.addEventListener("change", () => {
        state.sortBy = sortSelect.value || "default";
        renderStories();
      });
    }

    if (bmToggle) {
      bmToggle.addEventListener("click", () => {
        state.onlyBookmarks = !state.onlyBookmarks;
        bmToggle.setAttribute("aria-pressed", String(state.onlyBookmarks));
        renderStories();
      });
    }

    if (unreadToggle) {
      unreadToggle.addEventListener("click", () => {
        state.onlyUnread = !state.onlyUnread;
        unreadToggle.setAttribute("aria-pressed", String(state.onlyUnread));
        renderStories();
      });
    }

    randomBtns.forEach((btn) => {
      btn.addEventListener("click", () => {
        const unread = STORIES.filter((s) => !state.readIds.has(s.id));
        const pool = unread.length ? unread : STORIES;
        const picked = pool[Math.floor(Math.random() * pool.length)];
        if (picked) openStory(picked.id);
      });
    });

    if (glossarySearch) {
      glossarySearch.addEventListener("input", () => {
        state.glossaryQuery = glossarySearch.value;
        renderGlossary();
      });
    }
  }

  /* ---------- Deep Link Check ---------- */
  function checkInitialHash() {
    const h = window.location.hash || "";
    if (h.startsWith("#story=")) {
      const id = decodeURIComponent(h.slice(7));
      if (STORIES.some((s) => s.id === id)) {
        openStory(id);
      }
    }
  }

  /* ---------- Boot ---------- */
  function boot() {
    initTheme();
    updateProgress();
    renderCategoryTabs();
    renderStories();
    initControls();
    initReaderControls();
    initRitual();
    renderTimeline();
    renderGlossary();
    renderQuiz();
    checkInitialHash();

    if (window.KaidanCounter && typeof window.KaidanCounter.init === "function") {
      window.KaidanCounter.init();
    }
    if (window.KaidanAds && typeof window.KaidanAds.init === "function") {
      window.KaidanAds.init();
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
