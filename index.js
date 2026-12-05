// ---- Reminders ----
const reminders = [
  "You are not a burden. You never were.",
  "Your worth is not measured by how productive today was.",
  "Being gentle with yourself is not weakness.",
  "Some days, getting through is more than enough.",
  "You are allowed to be a work in progress and a masterpiece at once.",
  "Someone is glad you exist. Truly.",
  "Healing is not a straight line, and that's okay.",
  "You don't have to earn rest. You are allowed to have it.",
  "The way you feel right now is not the whole truth of who you are.",
  "You are worth the care you so easily give to others.",
];

const button = document.getElementById("remind-btn");
const output = document.getElementById("reminder");
let last = -1;

button.addEventListener("click", () => {
  let next;
  do { next = Math.floor(Math.random() * reminders.length); } while (next === last);
  last = next;

  output.classList.add("fade");
  setTimeout(() => {
    output.textContent = reminders[next];
    output.classList.remove("fade");
  }, 300);
});

// ---- Dedication ----
// Opens when the ramen bowl is clicked/tapped, or by typing "ramen" on a keyboard.
const dedication = document.getElementById("dedication");
const closeBtn = document.getElementById("close-dedication");
const bowl = document.getElementById("bowl");

function openDedication() {
  dedication.classList.add("show");
  dedication.setAttribute("aria-hidden", "false");
  closeBtn.focus();
}
function closeDedication() {
  dedication.classList.remove("show");
  dedication.setAttribute("aria-hidden", "true");
}

let typed = "";
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") return closeDedication();
  if (e.key.length !== 1) return;
  typed = (typed + e.key.toLowerCase()).slice(-5);
  if (typed === "ramen") openDedication();
});

bowl.addEventListener("click", openDedication);
bowl.addEventListener("keydown", (e) => {
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    openDedication();
  }
});
closeBtn.addEventListener("click", closeDedication);
dedication.addEventListener("click", (e) => {
  if (e.target === dedication) closeDedication();
});

// ---- Keep a reminder (saved in this browser) ----
const saveBtn = document.getElementById("save-btn");
const savedSection = document.getElementById("saved");
const savedList = document.getElementById("saved-list");

function loadSaved() {
  try { return JSON.parse(localStorage.getItem("ramen-saved")) || []; }
  catch { return []; }
}
function storeSaved(list) {
  try { localStorage.setItem("ramen-saved", JSON.stringify(list)); } catch {}
}
function renderSaved() {
  const list = loadSaved();
  savedSection.hidden = list.length === 0;
  savedList.innerHTML = "";
  list.forEach((text) => {
    const li = document.createElement("li");
    const span = document.createElement("span");
    span.textContent = text;
    const x = document.createElement("button");
    x.type = "button";
    x.textContent = "×";
    x.setAttribute("aria-label", "Remove");
    x.addEventListener("click", () => {
      storeSaved(loadSaved().filter((t) => t !== text));
      renderSaved();
      syncHeart();
    });
    li.append(span, x);
    savedList.appendChild(li);
  });
}
function syncHeart() {
  const text = reminders[last];
  const kept = loadSaved().includes(text);
  saveBtn.classList.toggle("kept", kept);
  saveBtn.textContent = kept ? "♥ Kept" : "♡ Keep this one";
}
button.addEventListener("click", () => {
  saveBtn.hidden = false;
  setTimeout(syncHeart, 320);
});
saveBtn.addEventListener("click", () => {
  const text = reminders[last];
  const list = loadSaved();
  storeSaved(list.includes(text) ? list.filter((t) => t !== text) : [...list, text]);
  renderSaved();
  syncHeart();
});
renderSaved();

// ---- Mood check-in ----
const moodReplies = {
  heavy: [
    "I'm sorry it's heavy today. You don't have to fix anything right now. Maybe message someone you trust, or just rest for a bit.",
    "Heavy days are real, and so are you. You've gotten through every one before this. Be gentle with yourself.",
  ],
  okay: [
    "Okay is allowed. Not every day has to be a big one.",
    "Steady counts. Thank you for showing up today.",
  ],
  good: [
    "I'm so glad. Soak it in, you deserve good days.",
    "Good days are yours too. Let yourself enjoy this one.",
  ],
};
const moodReply = document.getElementById("mood-reply");
const chips = document.querySelectorAll(".mood .chip");
chips.forEach((chip) => {
  chip.addEventListener("click", () => {
    chips.forEach((c) => c.setAttribute("aria-pressed", String(c === chip)));
    const options = moodReplies[chip.dataset.mood];
    moodReply.textContent = options[Math.floor(Math.random() * options.length)];
  });
});

// ---- Open when... envelopes ----
// The "you can't sleep" envelope (data-night) switches the whole site to night mode while it's open.
const themeMeta = document.querySelector('meta[name="theme-color"]');
let fadeTimer;
function setNight(on) {
  const root = document.documentElement;
  root.classList.add("theme-fade");
  clearTimeout(fadeTimer);
  fadeTimer = setTimeout(() => root.classList.remove("theme-fade"), 650);
  if (on) root.setAttribute("data-theme", "dark");
  else root.removeAttribute("data-theme");
  if (themeMeta) themeMeta.setAttribute("content", on ? "#1b2133" : "#ffffff");
}

document.querySelectorAll(".env").forEach((env) => {
  env.addEventListener("click", () => {
    const open = env.getAttribute("aria-expanded") === "true";
    env.setAttribute("aria-expanded", String(!open));
    if (env.hasAttribute("data-night")) setNight(!open);
  });
});

// ---- Build your bowl: each ingredient reveals one letter of RAMEN ----
const ingredients = [
  { top: "broth",     html: "<b>Remember</b> you are enough, exactly as you are.", say: "Warm broth first. Comfort comes before anything else." },
  { top: "noodles",   html: "<b>Always</b> worth it, even on the quiet days.", say: "Noodles: simple, steady, always there." },
  { top: "beef",      html: "<b>Mattering</b> is not something you have to earn.", say: "Tender beef, for strength when you need it." },
  { top: "egg",       html: "<b>Every</b> feeling is allowed to be here.", say: "A soft egg. You're allowed to be gentle." },
  { top: "scallions", html: "<b>Never</b> as alone as it feels.", say: "Scallions on top, a little growth." },
];
const bowlHint = document.getElementById("bowl-hint");
const letterItems = document.querySelectorAll("#letters li");
const finale = document.getElementById("finale");
const buildBowl = document.getElementById("build-bowl");
let added = 0;

document.querySelectorAll(".toppings .chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    const i = Number(chip.dataset.i);
    const item = ingredients[i];
    chip.disabled = true;
    buildBowl.querySelector(`[data-top="${item.top}"]`).classList.add("on");
    letterItems[i].classList.remove("locked");
    letterItems[i].querySelector(".word").innerHTML = item.html;
    bowlHint.textContent = item.say;
    added++;
    if (added === ingredients.length) {
      buildBowl.querySelector('[data-top="steam"]').classList.add("on");
      finale.hidden = false;
      document.getElementById("sides").hidden = false;
      bowlHint.textContent = "R A M E N. That's what's in your bowl.";
    }
  });
});

// ---- California rolls side ----
const rollMessages = [
  "California rolls, because you deserve treats for no reason.",
  "Small, soft things count as taking care of yourself.",
  "You don't need a special occasion to enjoy what you love.",
  "A full plate. You earned a good meal, and so much more.",
];
const rollBtn = document.getElementById("roll-btn");
const rollHint = document.getElementById("roll-hint");
const plate = document.getElementById("plate");
let rolls = 0;
rollBtn.addEventListener("click", () => {
  plate.querySelector(`[data-roll="${rolls}"]`).classList.add("on");
  rollHint.textContent = rollMessages[rolls];
  rolls++;
  if (rolls === rollMessages.length) {
    rollBtn.disabled = true;
    rollBtn.textContent = "enjoy!!!";
  }
});

// ---- Menu: highlight the section you're in ----
const navLinks = [...document.querySelectorAll(".nav nav a")];
const navTargets = ["#top", "#openwhen", "#acronym"].map((id) => document.querySelector(id));
const pageFooter = document.querySelector("footer");
let navLockUntil = 0; // after tapping a tab, wait for the scroll to settle before re-checking

function setActive(index) {
  navLinks.forEach((a, i) => {
    a.classList.toggle("active", i === index);
    if (i === index) a.setAttribute("aria-current", "page");
    else a.removeAttribute("aria-current");
  });
}

// Uses positions relative to the screen (not scrollY), so it works whichever element scrolls.
function updateNav() {
  if (performance.now() < navLockUntil) return;
  const line = window.innerHeight * 0.4;
  let current = 0;
  navTargets.forEach((el, i) => {
    if (i > 0 && el && el.getBoundingClientRect().top <= line) current = i;
  });
  if (pageFooter && pageFooter.getBoundingClientRect().bottom <= window.innerHeight + 4) {
    current = navTargets.length - 1;
  }
  setActive(current);
}

// Several triggers on purpose: some mobile browsers skip scroll events during momentum scrolling.
document.addEventListener("scroll", updateNav, { passive: true, capture: true });
window.addEventListener("resize", updateNav);
window.addEventListener("touchend", () => setTimeout(updateNav, 120), { passive: true });
setInterval(updateNav, 200);

// Tapping a tab highlights it straight away and holds it while the page scrolls there.
navLinks.forEach((a, i) => a.addEventListener("click", () => {
  setActive(i);
  navLockUntil = performance.now() + 900;
  setTimeout(updateNav, 950);
}));
updateNav();