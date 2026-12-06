import { createArcadeBgm } from "./arcadeBgm.js";
import { createAttractPlayer } from "./attract.js";

const GAMES = [
  {
    id: "fx",
    head: "HAND FX STUDIO.",
    desc: "Rasengan, Chidori, Kage Bunshin, Kamehameha, Portal, Love, hujan petir, laser disko, aura, dan konfeti.",
    cta: "Buka Hand FX",
    href: "./hand-fx/",
    hint: "Klik layar monitor untuk ledakan Love dan petir.",
  },
  {
    id: "drum",
    head: "FINGER DRUM PAD.",
    desc: "Pukul enam pad perkusi virtual di udara menggunakan kecepatan jari dan metronom BPM.",
    cta: "Buka Drum Pad",
    href: "./finger-drum-pad/",
    hint: "Arahkan kursor atau klik kotak pad untuk memukul drum.",
  },
  {
    id: "flappy",
    head: "BLINK FLAPPY.",
    desc: "Kendalikan penerbangan melewati pipa lewat kedipan mata, bukaan mulut, atau angkat alis.",
    cta: "Buka Flappy",
    href: "./blink-flappy/",
    hint: "Klik layar monitor untuk mengambil alih lompatan burung.",
  },
  {
    id: "canvas",
    head: "PINCH CANVAS.",
    desc: "Lukis garis neon, pelangi, dan bintang di udara lewat cubitan jari simetri mandala.",
    cta: "Buka Canvas",
    href: "./pinch-canvas/",
    hint: "Gerakkan kursor untuk melukis mandala, klik untuk ganti warna.",
  },
  {
    id: "ninja",
    head: "HAND BLADE.",
    desc: "Tebas target neon terbang memakai kecepatan jari telunjuk dan hindari ranjau merah.",
    cta: "Buka Hand Blade",
    href: "./hand-ninja/",
    hint: "Geser kursor cepat melintasi layar monitor untuk menebas target.",
  },
  {
    id: "sibi",
    head: "ISYARAT SIBI.",
    desc: "Belajar abjad bahasa isyarat SIBI, eja kata, dan kuis 60 detik langsung di kamera.",
    cta: "Buka Isyarat SIBI",
    href: "./sibi-alphabet/",
    hint: "Klik layar monitor untuk mengganti contoh huruf SIBI.",
  },
  {
    id: "synth",
    head: "AIR SYNTH.",
    desc: "Mainkan synthesizer musik neon dengan menggeser posisi dan tinggi bukaan tangan.",
    cta: "Buka Air Synth",
    href: "./air-theremin/",
    hint: "Geser kursor di monitor untuk mengubah nada dan gelombang suara.",
  },
  {
    id: "jutsu",
    head: "NARUTO JUTSU DOJO.",
    desc: "Lepaskan Rasengan, Chidori, Kage Bunshin, Bola Api Katon, Rasenshuriken, Tsukuyomi, Susanoo, dan Shinra Tensei.",
    cta: "Buka Jutsu Dojo",
    href: "./ninja-jutsu/",
    hint: "Klik atau geser kursor untuk memusatkan cakra Rasengan di monitor.",
  },
  {
    id: "face",
    head: "ANIME EYE & MASK.",
    desc: "Sharingan evolusi kedip, Gojo Six Eyes, Laser Mata, Napas Api, Topeng Kitsune, Scouter 9000+, dan Sage Naruto.",
    cta: "Buka Anime Face",
    href: "./anime-face/",
    hint: "Klik layar monitor untuk mengganti evolusi Tomoe, Mangekyo, dan Rinnegan.",
  },
];

let soundEnabled = false;
const bgm = createArcadeBgm();

function playTone(kind, freq) {
  bgm.playTone(kind, freq);
}

const stageTitle = document.getElementById("stage-title");
const heroStage = document.querySelector(".hero-stage");
const stageDesc = document.getElementById("stage-desc");
const stageCta = document.getElementById("stage-cta");
const screenHint = document.getElementById("screen-hint");
const slots = Array.from(document.querySelectorAll(".cart-slot"));
const soundBtn = document.getElementById("sound-toggle");
const navToggle = document.getElementById("nav-toggle");
const navMenu = document.getElementById("nav-menu");
const pauseBtn = document.getElementById("pause-preview");
const canvasEl = document.getElementById("studio-preview");
const coordsEl = document.getElementById("preview-coords");

const attract =
  canvasEl instanceof HTMLCanvasElement
    ? createAttractPlayer(canvasEl, coordsEl, playTone)
    : { setMode() {}, setPaused() {} };

let activeIndex = 0;
let previewPaused = false;

function selectSlot(index, updateHero = true) {
  const safeIdx = ((index % GAMES.length) + GAMES.length) % GAMES.length;
  const game = GAMES[safeIdx];
  if (!game) return;
  activeIndex = safeIdx;

  document.body.dataset.game = game.id;
  if (updateHero) {
    if (stageTitle) stageTitle.textContent = game.head;
    if (stageDesc) stageDesc.textContent = game.desc;
  }
  if (stageCta) {
    stageCta.textContent = game.cta;
    stageCta.setAttribute("href", game.href);
  }
  if (screenHint) screenHint.textContent = game.hint;

  for (let i = 0; i < slots.length; i += 1) {
    const isCurrent = i === safeIdx;
    slots[i].classList.toggle("active", isCurrent);
    if (isCurrent) slots[i].setAttribute("aria-current", "true");
    else slots[i].removeAttribute("aria-current");
  }

  attract.setMode(game.id);
  bgm.setTheme(game.id);
  playTone("chime", 520 + safeIdx * 90);
}

for (let i = 0; i < slots.length; i += 1) {
  slots[i].addEventListener("click", (ev) => {
    const target = ev.target;
    if (target instanceof HTMLElement && target.closest(".cart-go")) return;
    if (activeIndex === i) {
      const game = GAMES[i];
      if (game) window.location.href = game.href;
      return;
    }
    selectSlot(i, true);
    if (heroStage) {
      const rect = heroStage.getBoundingClientRect();
      if (rect.top < -80) {
        const instant = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        heroStage.scrollIntoView({ behavior: instant ? "auto" : "smooth", block: "start" });
      }
    }
  });

  slots[i].addEventListener("keydown", (ev) => {
    if (ev.key !== "Enter" && ev.key !== " ") return;
    const target = ev.target;
    if (target instanceof HTMLElement && target.closest(".cart-go")) return;
    ev.preventDefault();
    if (activeIndex === i) {
      const game = GAMES[i];
      if (game) window.location.href = game.href;
    } else {
      selectSlot(i, true);
    }
  });
}

if (soundBtn) {
  soundBtn.addEventListener("click", () => {
    soundEnabled = !soundEnabled;
    soundBtn.setAttribute("aria-pressed", String(soundEnabled));
    const label = soundBtn.querySelector("span");
    if (label) label.textContent = soundEnabled ? "Suara nyala" : "Suara mati";
    bgm.setEnabled(soundEnabled);
    if (soundEnabled) playTone("chime", 660);
  });
}

if (pauseBtn) {
  pauseBtn.addEventListener("click", () => {
    previewPaused = !previewPaused;
    pauseBtn.setAttribute("aria-pressed", String(previewPaused));
    pauseBtn.textContent = previewPaused ? "Lanjut layar" : "Jeda layar";
    attract.setPaused(previewPaused);
  });
}

function setNavOpen(open) {
  if (!navToggle || !navMenu) return;
  navToggle.setAttribute("aria-expanded", String(open));
  if (open) navMenu.setAttribute("data-open", "true");
  else navMenu.removeAttribute("data-open");
}

if (navToggle && navMenu) {
  navToggle.addEventListener("click", () => {
    const isOpen = navToggle.getAttribute("aria-expanded") === "true";
    setNavOpen(!isOpen);
  });

  navMenu.addEventListener("click", (ev) => {
    if (ev.target instanceof HTMLElement && ev.target.closest("a")) {
      setNavOpen(false);
    }
  });
}

window.addEventListener("keydown", (ev) => {
  if (ev.key === "Escape") {
    setNavOpen(false);
  } else if (ev.key === "ArrowRight") {
    ev.preventDefault();
    selectSlot(activeIndex + 1, true);
  } else if (ev.key === "ArrowLeft") {
    ev.preventDefault();
    selectSlot(activeIndex - 1, true);
  } else if (ev.key === "Enter" && document.activeElement === document.body) {
    const game = GAMES[activeIndex];
    if (game) window.location.href = game.href;
  }
});

// Staggered scroll reveal (IntersectionObserver, visible by default without .js)
const revealNodes = Array.from(document.querySelectorAll("[data-reveal]"));
if ("IntersectionObserver" in window && revealNodes.length > 0) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-in");
        revealObserver.unobserve(entry.target);
      }
    },
    { threshold: 0.12, rootMargin: "0px 0px -8% 0px" },
  );
  for (const node of revealNodes) revealObserver.observe(node);
} else {
  for (const node of revealNodes) node.classList.add("is-in");
}

// Active section radar in sticky nav + scroll progress fallback
const siteNav = document.querySelector(".site-nav");
const navLinks = Array.from(document.querySelectorAll(".nav-link[href^='#']"));
const sectionMap = new Map();
for (const link of navLinks) {
  const id = link.getAttribute("href")?.slice(1);
  const sec = id ? document.getElementById(id) : null;
  if (sec) sectionMap.set(sec, link);
}

if ("IntersectionObserver" in window && sectionMap.size > 0) {
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const activeLink = sectionMap.get(entry.target);
        for (const link of navLinks) {
          if (link === activeLink) link.setAttribute("data-active", "true");
          else link.removeAttribute("data-active");
        }
      }
    },
    { rootMargin: "-25% 0px -55% 0px" },
  );
  for (const sec of sectionMap.keys()) sectionObserver.observe(sec);
}

let scrollTicking = false;
function syncScrollChrome() {
  scrollTicking = false;
  const y = window.scrollY || 0;
  if (siteNav) siteNav.classList.toggle("is-scrolled", y > 16);
  const maxScroll = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
  const p = Math.min(1, Math.max(0, y / maxScroll));
  document.documentElement.style.setProperty("--scroll-p", p.toFixed(4));
}

window.addEventListener(
  "scroll",
  () => {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(syncScrollChrome);
  },
  { passive: true },
);
syncScrollChrome();
