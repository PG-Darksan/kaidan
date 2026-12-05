/* ==========================================================================
   HisatorNotebook（hisator-notebook.com）広告管理 & 利用者 UID 広告非表示
   - 既定ではすべての広告枠を表示
   - pg-darksan.github.io 共通の UID 記録キー（trivia-lab.adfree-uid.v1）と互換
   ========================================================================== */

(function () {
  "use strict";

  const ADFREE_ENDPOINT = "https://api.hisator-notebook.com/adfree";
  const ADFREE_STORAGE_KEY = "trivia-lab.adfree-uid.v1";
  const OFFLINE_GRACE_MS = 14 * 24 * 60 * 60 * 1000;
  const UID_PATTERN = /^[A-Za-z0-9._-]{1,128}$/;
  const AD_FREE_PLANS = new Set(["free", "pro", "max"]);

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

  function safeRemove(key) {
    try {
      window.localStorage.removeItem(key);
    } catch (_) {}
  }

  function readStoredRecord() {
    const raw = safeGet(ADFREE_STORAGE_KEY);
    if (!raw) return null;
    try {
      const rec = JSON.parse(raw);
      if (!rec || typeof rec.uid !== "string" || !UID_PATTERN.test(rec.uid)) return null;
      return {
        uid: rec.uid,
        plan: AD_FREE_PLANS.has(rec.plan) ? rec.plan : null,
        verifiedAt: Number.isFinite(rec.verifiedAt) ? rec.verifiedAt : null,
        lapsed: rec.lapsed === true
      };
    } catch (_) {
      return null;
    }
  }

  function isRecordActive(rec) {
    if (!rec || rec.lapsed || !rec.plan || !rec.verifiedAt) return false;
    return Date.now() - rec.verifiedAt <= OFFLINE_GRACE_MS;
  }

  function applyAdVisibility(isAdFree) {
    const slots = document.querySelectorAll('[data-ad-slot="hisator"]');
    slots.forEach((slot) => {
      slot.hidden = Boolean(isAdFree);
    });
    const footerBtn = document.getElementById("footer-adfree-btn");
    if (footerBtn) {
      footerBtn.textContent = isAdFree
        ? "広告非表示（有効中）"
        : "広告非表示（HisatorNotebook UID）";
    }
  }

  async function verifyUid(uid) {
    const normalized = String(uid || "").replace(/\s+/g, "");
    if (!UID_PATTERN.test(normalized)) {
      return { ok: false, message: "利用者 ID（UID）の形式を確認してください。" };
    }

    const controller = typeof AbortController === "function" ? new AbortController() : null;
    const timer = controller ? window.setTimeout(() => controller.abort(), 12000) : null;
    try {
      const res = await fetch(`${ADFREE_ENDPOINT}?uid=${encodeURIComponent(normalized)}`, {
        method: "GET",
        headers: { Accept: "application/json" },
        cache: "no-store",
        signal: controller ? controller.signal : undefined
      });
      if (!res.ok) {
        return { ok: false, message: "認証サーバーに接続できませんでした。時間をおいて再度お試しください。" };
      }
      const data = await res.json().catch(() => null);
      if (!data || typeof data.adFree !== "boolean") {
        return { ok: false, message: "認証応答を解析できませんでした。" };
      }
      if (!data.adFree) {
        return {
          ok: false,
          message: "有効な HisatorNotebook ログインアカウントが見つかりませんでした。"
        };
      }
      const plan = AD_FREE_PLANS.has(data.plan) ? data.plan : "free";
      const now = Date.now();
      safeSet(
        ADFREE_STORAGE_KEY,
        JSON.stringify({
          uid: normalized,
          plan,
          verifiedAt: now,
          checkedAt: now,
          lapsed: false
        })
      );
      applyAdVisibility(true);
      return {
        ok: true,
        message: `認証完了（${plan.toUpperCase()} プラン）。HisatorNotebook 広告を非表示にしました。`
      };
    } catch (_) {
      return { ok: false, message: "通信エラーが発生しました。オフライン環境では認証できません。" };
    } finally {
      if (timer) window.clearTimeout(timer);
    }
  }

  function initAds() {
    const rec = readStoredRecord();
    applyAdVisibility(isRecordActive(rec));

    const modal = document.getElementById("adfree-modal");
    const openBtn = document.getElementById("footer-adfree-btn");
    const closeBtns = modal ? modal.querySelectorAll("[data-close-adfree]") : [];
    const form = document.getElementById("adfree-form");
    const input = document.getElementById("adfree-uid-input");
    const statusEl = document.getElementById("adfree-status");
    const clearBtn = document.getElementById("adfree-clear-btn");

    if (!modal || !openBtn) return;

    function openModal() {
      const current = readStoredRecord();
      if (input && current) input.value = current.uid;
      if (statusEl) {
        statusEl.textContent = isRecordActive(current)
          ? `現在 UID「${current.uid}」で広告非表示が有効です。`
          : "";
      }
      if (clearBtn) clearBtn.hidden = !current;
      modal.hidden = false;
      document.body.style.overflow = "hidden";
      if (input) input.focus();
    }

    function closeModal() {
      modal.hidden = true;
      document.body.style.overflow = "";
    }

    openBtn.addEventListener("click", openModal);
    closeBtns.forEach((btn) => btn.addEventListener("click", closeModal));
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !modal.hidden) closeModal();
    });

    if (form) {
      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        if (!input || !statusEl) return;
        statusEl.textContent = "確認中…";
        const result = await verifyUid(input.value);
        statusEl.textContent = result.message;
        if (result.ok && clearBtn) clearBtn.hidden = false;
      });
    }

    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        safeRemove(ADFREE_STORAGE_KEY);
        applyAdVisibility(false);
        if (input) input.value = "";
        if (statusEl) statusEl.textContent = "登録を解除し、広告表示を元に戻しました。";
        clearBtn.hidden = true;
      });
    }
  }

  window.KaidanAds = { init: initAds };
})();
