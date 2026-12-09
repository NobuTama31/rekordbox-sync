"use strict";

// VJ feed: both decks' loaded tracks as plain, copyable text.
// The VJ needs the next track *before* it plays, so this page shows
// what is loaded on each deck (straight from the Rekordbox screen),
// not which deck is estimated to be on air.

const POLL_MS = 1000;
const DECK_IDS = ["1", "2"];

// Last title seen per deck and when it changed; the badge marks the
// most recently loaded deck, which is a fact about load order only.
const seen = { "1": { key: null, changedAt: 0 }, "2": { key: null, changedAt: 0 } };
const copyText = { "1": "", "2": "" };

const statusEl = document.getElementById("status");
const deckEls = {};
for (const id of DECK_IDS) {
  const root = document.getElementById(`deck-${id}`);
  deckEls[id] = {
    root,
    title: root.querySelector(".title"),
    artist: root.querySelector(".artist"),
    work: root.querySelector(".work"),
    badge: root.querySelector(".badge"),
    copy: root.querySelector(".copy"),
  };
  deckEls[id].copy.addEventListener("click", () => copyDeck(id));
}

async function fetchFeed() {
  // Prefer the enriched state (adds the catalog work line); when the
  // server runs without a catalog or metadata service it answers 503,
  // and the plain /state still carries the deck titles and artists.
  try {
    const response = await fetch("/state/enriched", { cache: "no-store" });
    if (!response.ok) throw new Error(`enriched: ${response.status}`);
    const data = await response.json();
    return { decks: data.state.decks || {}, songInfo: data.song_info || {} };
  } catch {
    const response = await fetch("/state", { cache: "no-store" });
    if (!response.ok) throw new Error(`state: ${response.status}`);
    const data = await response.json();
    return { decks: data.decks || {}, songInfo: {} };
  }
}

function render(feed) {
  for (const id of DECK_IDS) {
    const deck = feed.decks[id];
    const els = deckEls[id];
    if (!deck || !deck.loaded || !deck.title) {
      els.root.classList.add("unloaded");
      els.title.textContent = "（未ロード）";
      els.artist.textContent = "—";
      els.work.textContent = "";
      els.copy.disabled = true;
      copyText[id] = "";
      continue;
    }
    els.root.classList.remove("unloaded");
    els.title.textContent = deck.title;
    els.artist.textContent = deck.artist || "—";
    const fields = (feed.songInfo[id] && feed.songInfo[id].fields) || {};
    const work = fields["TVA"] || "";
    const year = fields["放送年"] || "";
    els.work.textContent = year && work ? `${work}（${year}）` : work;
    els.copy.disabled = false;
    copyText[id] = `${deck.title} / ${deck.artist || ""}`;
    const key = `${deck.title}\n${deck.artist || ""}`;
    if (seen[id].key !== key) {
      seen[id] = { key, changedAt: Date.now() };
    }
  }
  const latest = DECK_IDS.reduce((a, b) => (seen[b].changedAt > seen[a].changedAt ? b : a));
  for (const id of DECK_IDS) {
    deckEls[id].badge.hidden = !(seen[id].changedAt > 0 && id === latest && copyText[id] !== "");
  }
}

async function copyDeck(id) {
  const text = copyText[id];
  if (!text) return;
  // This page is usually served over plain HTTP on a LAN, which is
  // not a secure context, so navigator.clipboard may be missing;
  // fall back to the textarea + execCommand path there.
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.position = "fixed";
    area.style.opacity = "0";
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
  const button = deckEls[id].copy;
  const original = button.textContent;
  button.textContent = "コピーしました";
  setTimeout(() => {
    button.textContent = original;
  }, 1200);
}

let polling = false;
async function poll() {
  if (polling) return;
  polling = true;
  try {
    render(await fetchFeed());
    const now = new Date();
    statusEl.textContent = `更新 ${now.toLocaleTimeString("ja-JP")}`;
    statusEl.classList.remove("error");
  } catch {
    statusEl.textContent = "接続エラー（再試行中）";
    statusEl.classList.add("error");
  } finally {
    polling = false;
  }
}

poll();
setInterval(poll, POLL_MS);
