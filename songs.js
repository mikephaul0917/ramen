"use strict";

const get = (id) => document.getElementById(id);
const pageUrl = new URL("index.html", location.href);
const params = new URLSearchParams(location.search);
const endpoint = new URL("api/dedications", pageUrl);
const storageKey = "ramen-song-notes-v2";
// Clear the previous archive when this browser first loads the updated app.
try {
  localStorage.removeItem("ramen-song-notes");
} catch {
  // Shared notes still work when browser storage is unavailable.
}

function urlFor(query = {}) {
  const url = new URL(pageUrl);
  url.search = new URLSearchParams(query);
  return url;
}

async function api(query = {}, options = {}) {
  if (location.protocol === "file:") return null;
  const url = new URL(endpoint);
  url.search = new URLSearchParams(query);
  const response = await fetch(url, { signal: AbortSignal.timeout(8000), ...options });
  const isJson = response.headers.get("content-type")?.includes("application/json");
  if (!isJson && (response.ok || response.status === 404)) return null;
  const data = isJson ? await response.json() : null;
  if (!response.ok) throw new Error(data?.error ?? "The song note service is unavailable.");
  return data;
}

function browseMode() {
  return api().then((data) => data === null ? "local" : "shared");
}

function localNotes() {
  const data = JSON.parse(localStorage.getItem(storageKey) ?? "[]");
  return Array.isArray(data) ? data : [];
}

function newId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

function portableUrl(letter) {
  const { name, title, artist, note, trackId, sentAt } = letter;
  const bytes = new TextEncoder().encode(JSON.stringify({ name, title, artist, note, trackId, sentAt }));
  const url = urlFor();
  url.hash = `letter=${btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "")}`;
  return url;
}

function decodeLetter(encoded) {
  if (!/^[a-zA-Z0-9_-]{1,65536}$/.test(encoded)) return null;
  try {
    const bytes = Uint8Array.from(atob(encoded.replaceAll("-", "+").replaceAll("_", "/")), (char) => char.charCodeAt(0));
    const input = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
    if (!/^[a-zA-Z0-9]{22}$/.test(input?.trackId) || typeof input.sentAt !== "string") return null;
    const date = new Date(input.sentAt);
    if (!Number.isFinite(date.getTime())) return null;
    const { value } = validateDedication({ ...input, spotify: spotifyUrl(input.trackId) });
    return value && { ...value, sentAt: date.toISOString() };
  } catch {
    return null;
  }
}

function createTrackPlayer(letter) {
  const iframe = document.createElement("iframe");
  iframe.title = `Spotify player for ${letter.title}`;
  iframe.allow = "autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture";
  iframe.src = `https://open.spotify.com/embed/track/${letter.trackId}`;
  return iframe;
}

function appendResult(letter, searchName) {
  const item = get("result-template").content.cloneNode(true);
  const find = (selector) => item.querySelector(selector);
  find(".note-link").href = urlFor({ note: letter.id, name: searchName });
  find(".card-recipient").textContent = `To ${letter.name}`;
  const preview = Array.from(letter.note);
  find(".note-preview").textContent = preview.length > 180 ? `${preview.slice(0, 180).join("").trimEnd()}…` : letter.note;
  const player = createTrackPlayer(letter);
  player.loading = "lazy";
  find(".card-song").prepend(player);
  const link = find(".card-song a");
  link.href = spotifyUrl(letter.trackId);
  link.textContent = `Open ${letter.title} by ${letter.artist} on Spotify ?`;
  get("results").append(item);
}

function startBrowse() {
  const form = get("search");
  const input = get("name-search");
  const clear = get("clear-search");
  const status = get("search-status");
  let timer;
  let searchVersion = 0;
  let mode;

  function storageMode() {
    mode ??= browseMode().catch((error) => {
      mode = undefined;
      throw error;
    });
    return mode;
  }

  async function search(version) {
    const name = cleanName(input.value);
    const query = name ? { name } : {};
    if (location.protocol !== "file:") history.replaceState(null, "", urlFor(query));
    if (!name) {
      status.textContent = "";
      try {
        const example = await api({ example: "first" });
        const firstName = example === null ? localNotes().at(-1)?.name : example.name;
        if (version === searchVersion && firstName) {
          const link = get("example-name");
          link.href = urlFor({ name: firstName });
          link.textContent = firstName;
          get("example-guide").hidden = false;
        }
      } catch {
        // The guide is optional; visitors can still enter a name.
      }
      return;
    }
    status.textContent = "Looking for song notes…";
    try {
      const storage = await storageMode();
      const notes = storage === "local"
        ? localNotes().filter((letter) => nameKey(letter.name) === nameKey(name))
        : (await api(query)).notes;
      if (version !== searchVersion) return;
      get("browse-mode").hidden = storage !== "local";
      status.textContent = notes.length
        ? `${notes.length} ${notes.length === 1 ? "note" : "notes"} for ${name}`
        : `No song notes found for ${name}.`;
      notes.forEach((letter) => appendResult(letter, name));
    } catch {
      if (version === searchVersion) status.textContent = "Couldn’t load song notes. Try searching again.";
    }
  }

  function queueSearch(delay) {
    clearTimeout(timer);
    const version = ++searchVersion;
    const hasName = Boolean(cleanName(input.value));
    get("example-guide").hidden = true;
    clear.hidden = !input.value;
    get("results").replaceChildren();
    status.textContent = "";
    if (delay && hasName) timer = setTimeout(() => search(version), delay);
    else search(version);
  }

  input.value = (params.get("name") ?? "").slice(0, LIMITS.name);
  input.addEventListener("input", () => queueSearch(260));
  form.addEventListener("submit", (event) => {
    event.preventDefault();
    queueSearch(0);
  });
  clear.addEventListener("click", () => {
    input.value = "";
    queueSearch(0);
    input.focus();
  });
  queueSearch(0);
}

async function startCompose() {
  get("browse").hidden = true;
  get("compose").hidden = false;
  get("browse-nav").removeAttribute("aria-current");
  get("write-nav").setAttribute("aria-current", "page");
  document.title = "Write a song note · ramen";
  const form = get("write");
  const submit = get("save-note");
  const status = get("form-status");
  const visibility = get("visibility");
  const note = get("note");
  const updateCount = () => { get("note-count").textContent = `${note.value.length} / ${LIMITS.note}`; };
  note.addEventListener("input", updateCount);
  updateCount();

  let mode;
  function updateVisibility(storage) {
    if (location.protocol === "file:") {
      visibility.textContent = "Notes are saved in this browser on this computer.";
      return;
    }
    visibility.textContent = storage === "shared"
      ? "Anyone who searches this exact name or has the link can read your note."
      : "Name search works in this browser. Anyone with the share link can read the note.";
  }
  try {
    mode = await browseMode();
    updateVisibility(mode);
  } catch {
    visibility.textContent = "Couldn’t check where notes are saved. Try saving to reconnect.";
  } finally {
    submit.disabled = false;
  }

  let previousFields;
  let id;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const fields = Object.fromEntries(new FormData(form));
    const { value, error } = validateDedication(fields);
    status.textContent = error ?? "";
    if (error) return;
    submit.disabled = true;
    try {
      if (!mode) {
        mode = await browseMode();
        updateVisibility(mode);
        status.textContent = "Connection restored. Review who can read your note, then save it.";
        return;
      }
      const fieldKey = JSON.stringify(value);
      if (fieldKey !== previousFields) {
        id = newId();
        previousFields = fieldKey;
      }
      if (mode === "shared") {
        const result = await api({}, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ...fields, id }),
        });
        if (!result?.id) throw new Error("Couldn’t save to the shared archive. Try again.");
        location.assign(urlFor({ note: result.id }));
      } else {
        const letter = { ...value, id, sentAt: new Date().toISOString() };
        localStorage.setItem(storageKey, JSON.stringify([letter, ...localNotes().filter((item) => item.id !== id)]));
        location.assign(urlFor({ note: id }));
      }
    } catch (error) {
      status.textContent = error.name === "QuotaExceededError" || error.name === "SecurityError"
        ? "Couldn’t save in this browser. Check that site storage is available."
        : error.message || "Couldn’t save your note. Try again.";
    } finally {
      submit.disabled = false;
    }
  });
}

function renderLetter(letter, shareUrl) {
  document.title = `A song for ${letter.name} · ramen`;
  get("letter-name").textContent = letter.name;
  get("letter-title").textContent = letter.title;
  get("letter-artist").textContent = letter.artist;
  get("letter-text").textContent = letter.note;
  get("open-spotify").href = spotifyUrl(letter.trackId);
  const date = get("sent-date");
  date.dateTime = letter.sentAt;
  date.textContent = new Intl.DateTimeFormat(undefined, { dateStyle: "long" }).format(new Date(letter.sentAt));

  function mountPlayer() {
    const iframe = createTrackPlayer(letter);
    get("player-frame").replaceChildren(iframe);
  }
  get("reset-player").addEventListener("click", mountPlayer);
  mountPlayer();

  const link = get("share-link");
  if (shareUrl && location.protocol !== "file:") {
    link.value = shareUrl.href;
    get("share").hidden = false;
    get("copy-link").addEventListener("click", async () => {
      const status = get("copy-status");
      try {
        await navigator.clipboard.writeText(link.value);
        status.textContent = "Link copied.";
      } catch {
        link.focus();
        link.select();
        status.textContent = "Copy the selected link to share this note.";
      }
    });
  }
  get("letter").hidden = false;
}

async function startRead(id, encoded) {
  get("browse").hidden = true;
  get("read").hidden = false;
  const name = params.get("name");
  if (name) get("back-link").href = urlFor({ name });
  const status = get("read-status");
  status.textContent = "Opening your song note…";
  try {
    let letter;
    let shareUrl;
    if (encoded !== null) {
      letter = decodeLetter(encoded);
      if (letter) shareUrl = portableUrl(letter);
    } else if (ID_PATTERN.test(id ?? "")) {
      letter = await api({ id });
      if (letter) {
        shareUrl = urlFor({ note: id });
      } else {
        letter = localNotes().find((item) => item.id === id);
        if (letter) shareUrl = portableUrl(letter);
      }
    }
    if (!letter) {
      status.textContent = "This song note could not be found.";
      return;
    }
    renderLetter(letter, shareUrl);
    status.textContent = "";
  } catch (error) {
    status.textContent = error.message || "Couldn’t open this song note. Try again.";
  }
}

const doodleField = document.querySelector(".doodle-field");
const bowlLogo = document.querySelector(".brand-bowl");
const rollDoodle = get("california-roll").content.firstElementChild;
for (let row = 0; row < 6; row++) {
  for (const edge of [0, 1]) {
    const isRoll = (row + edge) % 3 === 1;
    const doodle = (isRoll ? rollDoodle : bowlLogo).cloneNode(true);
    doodle.removeAttribute("class");
    if (isRoll) doodle.classList.add("roll-tray");
    const inset = 2 + Math.random() * 15;
    doodle.style.setProperty("--x", `${edge ? 100 - inset : inset}%`);
    doodle.style.setProperty("--y", `${(row + .25 + Math.random() * .5) * 100 / 6}%`);
    doodle.style.setProperty("--size", `${(isRoll ? 4 : 5) + Math.random() * 4}vw`);
    doodle.style.setProperty("--tilt", `${Math.random() * 32 - 16}deg`);
    doodle.style.setProperty("--phase", `${-Math.random() * 3}s`);
    doodleField.append(doodle);
  }
}

const encoded = new URLSearchParams(location.hash.slice(1)).get("letter");
if (params.has("note") || encoded !== null) startRead(params.get("note"), encoded);
else if (params.has("write")) startCompose();
else startBrowse();
