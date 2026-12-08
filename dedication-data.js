const LIMITS = { name: 60, title: 120, artist: 120, note: 5000 };
const ID_PATTERN = /^[a-f0-9]{32}$/;

function cleanName(value) {
  return value.normalize("NFC").trim().replace(/\s+/gu, " ");
}

function nameKey(value) {
  return cleanName(value).toLowerCase();
}

function spotifyTrackId(value) {
  if (typeof value !== "string") return null;
  let url;
  try {
    url = new URL(value.trim());
  } catch {
    return null;
  }
  if (url.origin !== "https://open.spotify.com" || url.username || url.password) return null;
  return url.pathname.match(/^\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?track\/([a-zA-Z0-9]{22})\/?$/i)?.[1] ?? null;
}

function spotifyUrl(trackId) {
  return `https://open.spotify.com/track/${trackId}`;
}

function validateDedication(input) {
  const fields = {};
  for (const [key, limit] of Object.entries(LIMITS)) {
    const value = input?.[key];
    const cleaned = typeof value === "string" ? value.trim() : "";
    fields[key] = key === "name" ? cleanName(cleaned) : cleaned;
    if (!fields[key] || fields[key].length > limit) {
      const label = { name: "a recipient name", title: "a song title", artist: "an artist", note: "a note" }[key];
      return { error: `Enter ${label} with up to ${limit} characters.` };
    }
  }
  const trackId = spotifyTrackId(input.spotify);
  if (!trackId) return { error: "Paste a full Spotify song link from open.spotify.com." };
  return { value: { ...fields, trackId } };
}

if (typeof module !== "undefined" && module.exports) {
  module.exports = { ID_PATTERN, LIMITS, nameKey, validateDedication };
}
