import type { FxAudioEngine, FxMusicStyle } from "./fxAudio";

export const DEFAULT_SOUNDCLOUD_TRACK_URL =
  "https://soundcloud.com/daniel-blackfire/dj-kau-goreskan-luka-hati";
export const SOUNDCLOUD_STORAGE_KEY = "fingr_handfx_sc_url";

const ALLOWED_SC_HOSTS = new Set([
  "soundcloud.com",
  "www.soundcloud.com",
  "m.soundcloud.com",
  "on.soundcloud.com",
  "api.soundcloud.com",
]);

export function normalizeSoundCloudTrackUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  let candidate = trimmed;
  if (candidate.includes("<iframe") || candidate.includes("w.soundcloud.com/player")) {
    const srcMatch = /src\s*=\s*["']([^"']+)["']/i.exec(candidate);
    const playerUrl = srcMatch?.[1] ?? candidate;
    try {
      const parsedPlayer = new URL(playerUrl);
      const inner = parsedPlayer.searchParams.get("url");
      if (inner) candidate = inner;
    } catch {
      return null;
    }
  }

  if (!/^https?:\/\//i.test(candidate) && /^(?:www\.|m\.|on\.)?soundcloud\.com\//i.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase();
    if (!ALLOWED_SC_HOSTS.has(host)) return null;
    if (parsed.pathname.length <= 1 || parsed.pathname === "/") return null;
    const cleanHost = host === "www.soundcloud.com" ? "soundcloud.com" : host;
    return `https://${cleanHost}${parsed.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

export function buildSoundCloudEmbedSrc(trackUrl: string, autoPlay = true): string {
  const params = new URLSearchParams({
    url: trackUrl,
    color: "#ff5a1f",
    inverse: "true",
    auto_play: autoPlay ? "true" : "false",
    hide_related: "true",
    show_comments: "false",
    show_user: "true",
    show_reposts: "false",
    show_teaser: "false",
    visual: "false",
  });
  return `https://w.soundcloud.com/player/?${params.toString()}`;
}

export function formatSoundCloudSlug(trackUrl: string): string {
  try {
    const parsed = new URL(trackUrl);
    const parts = parsed.pathname.split("/").filter(Boolean);
    const slug = parts[parts.length - 1] ?? "SoundCloud Track";
    return slug
      .split("-")
      .filter(Boolean)
      .map((word) =>
        word.toLowerCase() === "dj" ? "DJ" : word.charAt(0).toUpperCase() + word.slice(1).toLowerCase(),
      )
      .join(" ");
  } catch {
    return "SoundCloud Track";
  }
}

export interface SoundCloudDeckController {
  syncVisibility: (style: FxMusicStyle, soundEnabled: boolean) => void;
  onCameraStart: () => void;
  isSoundCloudActive: () => boolean;
  tryCaptureTabAudio: () => Promise<MediaStream | null>;
  dispose: () => void;
}

function readStoredTrackUrl(): string {
  try {
    const saved = window.localStorage.getItem(SOUNDCLOUD_STORAGE_KEY);
    return (saved && normalizeSoundCloudTrackUrl(saved)) || DEFAULT_SOUNDCLOUD_TRACK_URL;
  } catch {
    return DEFAULT_SOUNDCLOUD_TRACK_URL;
  }
}

function saveStoredTrackUrl(url: string): void {
  try {
    window.localStorage.setItem(SOUNDCLOUD_STORAGE_KEY, url);
  } catch {
    // Ignore storage quota / private mode restrictions
  }
}

export function bindSoundCloudDeck(opts: {
  audio: FxAudioEngine;
  bgmSelect: HTMLSelectElement | null;
  onStatus: (msg: string, isErr?: boolean) => void;
}): SoundCloudDeckController {
  const dock = document.getElementById("sc-dock") as HTMLElement | null;
  const urlInput = document.getElementById("sc-url-input") as HTMLInputElement | null;
  const loadBtn = document.getElementById("sc-load-btn") as HTMLButtonElement | null;
  const fileInput = document.getElementById("sc-file-input") as HTMLInputElement | null;
  const collapseBtn = document.getElementById("sc-collapse-btn") as HTMLButtonElement | null;
  const bodyEl = document.getElementById("sc-body") as HTMLDivElement | null;
  const playCta = document.getElementById("sc-play-cta") as HTMLButtonElement | null;
  const frameSlot = document.getElementById("sc-frame-slot") as HTMLDivElement | null;

  let currentUrl = readStoredTrackUrl();
  let iframeEl: HTMLIFrameElement | null = null;
  let collapsed = false;

  const refreshCtaText = () => {
    if (playCta) playCta.textContent = `Putar: ${formatSoundCloudSlug(currentUrl)} (SoundCloud)`;
  };

  if (urlInput) urlInput.value = currentUrl;
  refreshCtaText();

  const postCommand = (method: string, value?: unknown) => {
    if (!iframeEl?.contentWindow) return;
    const payload = value !== undefined ? { method, value } : { method };
    iframeEl.contentWindow.postMessage(JSON.stringify(payload), "https://w.soundcloud.com");
  };

  const onWindowMessage = (ev: MessageEvent) => {
    if (ev.origin !== "https://w.soundcloud.com" || typeof ev.data !== "string") return;
    try {
      const msg = JSON.parse(ev.data) as { event?: string };
      if (msg.event === "finish" && opts.audio.enabled && opts.audio.getMusicStyle() === "soundcloud") {
        postCommand("seekTo", 0);
        postCommand("play");
      } else if (msg.event === "ready") {
        postCommand("addEventListener", "finish");
        if (opts.audio.enabled && opts.audio.getMusicStyle() === "soundcloud") postCommand("play");
      }
    } catch {
      // Ignore unrelated messages
    }
  };

  const mountAndPlay = (rawUrl?: string) => {
    const chosen = normalizeSoundCloudTrackUrl(rawUrl ?? urlInput?.value ?? currentUrl);
    if (!chosen) {
      opts.onStatus("Link SoundCloud tidak valid. Tempel tautan https://soundcloud.com/...", true);
      return;
    }
    currentUrl = chosen;
    saveStoredTrackUrl(currentUrl);
    if (urlInput) urlInput.value = currentUrl;
    refreshCtaText();
    opts.audio.unlock();

    if (opts.bgmSelect && opts.bgmSelect.value !== "soundcloud") {
      opts.bgmSelect.value = "soundcloud";
      opts.audio.setMusicStyle("soundcloud");
    }

    if (frameSlot) {
      if (!iframeEl) {
        iframeEl = document.createElement("iframe");
        iframeEl.className = "sc-iframe";
        iframeEl.title = "Pemutar lagu SoundCloud";
        iframeEl.allow = "autoplay; encrypted-media";
        iframeEl.addEventListener("load", () => {
          postCommand("addEventListener", "finish");
        });
        frameSlot.replaceChildren(iframeEl);
      }
      iframeEl.src = buildSoundCloudEmbedSrc(currentUrl, true);
      frameSlot.hidden = false;
    }
    if (playCta) playCta.hidden = true;
    opts.onStatus(`Memutar ${formatSoundCloudSlug(currentUrl)} dari SoundCloud.`);
  };

  const onPlayClick = () => mountAndPlay(currentUrl);
  const onLoadClick = () => mountAndPlay(urlInput?.value);
  const onInputKey = (ev: KeyboardEvent) => {
    if (ev.key === "Enter") {
      ev.preventDefault();
      mountAndPlay(urlInput?.value);
    }
  };

  const onCollapseClick = () => {
    collapsed = !collapsed;
    if (bodyEl) bodyEl.hidden = collapsed;
    if (collapseBtn) {
      collapseBtn.textContent = collapsed ? "Buka" : "Lipat";
      collapseBtn.setAttribute("aria-expanded", String(!collapsed));
    }
  };

  const onFileChange = () => {
    const file = fileInput?.files?.[0];
    if (!file) return;
    void opts.audio
      .loadCustomAudioFile(file)
      .then(() => {
        if (opts.bgmSelect) opts.bgmSelect.value = "custom";
        postCommand("pause");
        if (dock) dock.hidden = true;
        opts.onStatus(`Memutar file audio: ${file.name}`);
      })
      .catch(() => {
        opts.onStatus("Format audio lokal gagal didekode di browser ini.", true);
      });
  };

  window.addEventListener("message", onWindowMessage);
  playCta?.addEventListener("click", onPlayClick);
  loadBtn?.addEventListener("click", onLoadClick);
  urlInput?.addEventListener("keydown", onInputKey);
  collapseBtn?.addEventListener("click", onCollapseClick);
  fileInput?.addEventListener("change", onFileChange);

  return {
    syncVisibility: (style, soundEnabled) => {
      if (dock) dock.hidden = style !== "soundcloud";
      if (style !== "soundcloud" || !soundEnabled) {
        postCommand("pause");
      } else if (iframeEl) {
        postCommand("play");
      }
    },
    onCameraStart: () => {
      if (opts.audio.getMusicStyle() === "soundcloud" && opts.audio.enabled && !iframeEl) {
        mountAndPlay(currentUrl);
      }
    },
    isSoundCloudActive: () => opts.audio.getMusicStyle() === "soundcloud" && Boolean(iframeEl),
    tryCaptureTabAudio: async () => {
      if (opts.audio.getMusicStyle() !== "soundcloud" || !opts.audio.enabled || !iframeEl) return null;
      const md = navigator.mediaDevices;
      if (!md || typeof md.getDisplayMedia !== "function") return null;
      try {
        const disp = await md.getDisplayMedia({
          video: true,
          audio: true,
          preferCurrentTab: true,
          systemAudio: "include",
        } as DisplayMediaStreamOptions);
        disp.getVideoTracks().forEach((t) => t.stop());
        const audioTracks = disp.getAudioTracks();
        if (audioTracks.length === 0) {
          disp.getTracks().forEach((t) => t.stop());
          return null;
        }
        return new MediaStream(audioTracks);
      } catch {
        return null;
      }
    },
    dispose: () => {
      window.removeEventListener("message", onWindowMessage);
      playCta?.removeEventListener("click", onPlayClick);
      loadBtn?.removeEventListener("click", onLoadClick);
      urlInput?.removeEventListener("keydown", onInputKey);
      collapseBtn?.removeEventListener("click", onCollapseClick);
      fileInput?.removeEventListener("change", onFileChange);
      frameSlot?.replaceChildren();
      iframeEl = null;
    },
  };
}
