// AURA · motor de la experiencia: estado, audio único, navegación, lectura y
// transcripciones. Reloj maestro: HTMLAudioElement.currentTime (sin cronómetros
// paralelos). Sin dependencias externas. Sin telemetría.

import { SCENES, beatIndexAt } from './scenes.js';
import { createSvgMotion } from './motion.js';

const root = document.documentElement;
const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => Array.from(el.querySelectorAll(sel));

const track = $('#track');
const sceneEls = $$('.scene');
const railItems = $$('.rail-item');
const railList = $('#rail-list');
const railBars = railItems.map((b) => b.querySelector('.rail-progress i'));
const prevBtn = $('#prev-btn');
const nextBtn = $('#next-btn');
const sceneCount = $('#scene-count');
const playBtn = $('#play-btn');
const playLabel = $('#play-label');
const iconPlay = $('.icon-play', playBtn);
const iconPause = $('.icon-pause', playBtn);
const nowKicker = $('#now-kicker');
const nowTitle = $('#now-title');
const seek = $('#seek');
const tCur = $('#t-cur');
const tDur = $('#t-dur');
const autoContinue = $('#auto-continue');
const transcriptBtn = $('#transcript-btn');
const dock = $('#dock');
const dialog = $('#transcript-dialog');
const tdBody = $('#td-body');
const tdTitle = $('#td-title');
const tdKicker = $('#td-kicker');
const tdClose = $('#td-close');
const srStatus = $('#sr-status');
const motionToggles = $$('[data-motion-toggle]');
const beatIndexEls = $$('[data-beat-index]');
const beatCaptionEls = $$('[data-beat-caption]');
const stageShell = $('#stage-shell');
const experience = $('#experiencia-aura');
const article = $('#conocer-aura');
const moreLink = $('#saber-mas');
const mediaReduced = window.matchMedia('(prefers-reduced-motion: reduce)');

// Alto real de la cabecera para la experiencia tipo aplicación en móvil (v9)
const headerEl = $('.site-header');
const syncHdrH = () => root.style.setProperty('--hdr-h', ((headerEl && headerEl.offsetHeight) || 56) + 'px');
syncHdrH();
window.addEventListener('resize', syncHdrH);
window.addEventListener('orientationchange', syncHdrH);

// Gestos: deslizar horizontalmente sobre la escena para cambiar de escena
const swipeArea = $('.track-viewport');
if (swipeArea) {
  let sx = 0, sy = 0;
  swipeArea.addEventListener('touchstart', (e) => {
    const t = e.changedTouches && e.changedTouches[0];
    if (t) { sx = t.clientX; sy = t.clientY; }
  }, { passive: true });
  swipeArea.addEventListener('touchend', (e) => {
    const t = e.changedTouches && e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - sx, dy = t.clientY - sy;
    if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      const target = dx < 0 ? nextBtn : prevBtn;
      if (target) target.click();
    }
  }, { passive: true });
}

const pad2 = (n) => String(n).padStart(2, '0');
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const fmt = (sec) => {
  if (!Number.isFinite(sec) || sec < 0) return '0:00';
  const s = Math.floor(sec + 0.0001);
  return `${Math.floor(s / 60)}:${pad2(s % 60)}`;
};

const state = {
  index: 0,
  playing: false,
  continuous: false,
  userReduced: mediaReduced.matches,
  reading: false,
  scrubbing: false,
  lastBeat: -1,
  booted: false,
};

// Reproductor único (un solo HTMLAudioElement para las ocho pistas)
const audio = new Audio();
audio.preload = 'metadata';
const canMp4 = audio.canPlayType('audio/mp4') !== '' || audio.canPlayType('audio/mp4; codecs="mp4a.40.2"') !== '';
const prefetchCache = new Map();

const motions = sceneEls.map((el, i) =>
  Array.from(el.querySelectorAll('.scene-svg')).map((svg) =>
    createSvgMotion(svg, SCENES[i].beats, SCENES[i].audio.duration)
  )
);

const srcFor = (scene) => (canMp4 ? scene.audio.m4a : scene.audio.ogg);
const effectiveReduced = () => mediaReduced.matches || state.userReduced;

let rafId = 0;
let announceTimer = 0;

function announce(msg) {
  if (!srStatus) return;
  clearTimeout(announceTimer);
  srStatus.textContent = '';
  announceTimer = setTimeout(() => { srStatus.textContent = msg; }, 40);
}

function setPlayUI(playing, extraLabel) {
  state.playing = playing;
  iconPlay.hidden = playing;
  iconPause.hidden = !playing;
  playLabel.textContent = extraLabel || (playing ? 'Pausar' : 'Reproducir');
  playBtn.setAttribute('aria-label', playing ? 'Pausar el audio de la escena' : 'Reproducir el audio de la escena');
  dock.classList.toggle('is-playing', playing);
}

function updateSeekFill(ratio) {
  const pct = clamp(ratio, 0, 1) * 100;
  seek.style.setProperty('--fill', `${pct.toFixed(2)}%`);
}

function frame(t) {
  const i = state.index;
  const sc = SCENES[i];
  const time = Number.isFinite(t) ? t : 0;
  const bi = beatIndexAt(sc, time);

  if (bi !== state.lastBeat) {
    state.lastBeat = bi;
    const idxEl = beatIndexEls[i];
    const capEl = beatCaptionEls[i];
    if (idxEl) idxEl.textContent = `${pad2(bi + 1)} / ${pad2(sc.beats.length)}`;
    if (capEl) capEl.textContent = sc.beats[bi].caption;
  }

  tCur.textContent = fmt(time);
  const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : sc.audio.duration;
  if (!state.scrubbing) {
    seek.value = String(Math.min(time, dur || time));
  }
  const ratio = dur ? time / dur : 0;
  updateSeekFill(ratio);
  seek.setAttribute('aria-valuetext', `${fmt(time)} de ${fmt(dur)}`);
  if (railBars[i]) railBars[i].style.transform = `scaleX(${clamp(ratio, 0, 1).toFixed(3)})`;

  for (const mo of motions[i]) mo.update(time, { reduced: effectiveReduced() });
}

function startLoop() {
  cancelAnimationFrame(rafId);
  const tick = () => {
    if (!state.playing) return;
    frame(audio.currentTime);
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);
}
function stopLoop() { cancelAnimationFrame(rafId); }

function showAudioMessage(msg) {
  const capEl = beatCaptionEls[state.index];
  if (capEl) capEl.textContent = msg;
  announce(msg);
}

async function play() {
  if (!audio.src) return;
  const sc = SCENES[state.index];
  const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : sc.audio.duration;
  try {
    if (audio.ended || (audio.currentTime >= dur - 0.08 && dur > 0)) {
      audio.currentTime = 0;
    }
    await audio.play();
  } catch (err) {
    setPlayUI(false);
    showAudioMessage('No se pudo iniciar el audio. Pulsa «Reproducir» otra vez o revisa el volumen del sistema.');
  }
}

function pause() {
  if (!audio.paused) audio.pause();
}

function setContinuous(on, { silent = false } = {}) {
  state.continuous = !!on;
  autoContinue.checked = !!on;
  if (!silent) {
    announce(on
      ? 'Continuación automática activada. Al terminar cada audio se avanzará a la escena siguiente.'
      : 'Continuación automática desactivada.');
  }
}

// Sonido sutil de cambio de diapositiva
const slideSfx = new Audio('audio/ui/slide.mp3?v=2');
slideSfx.preload = 'auto';
slideSfx.volume = 0.42;
function playSlideSound() {
  try {
    slideSfx.currentTime = 0;
    const p = slideSfx.play();
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch { /* sin sonido: no interrumpir */ }
}

// Mantener visible en el riel horizontal la escena activa (móvil)
function syncRailToActive(idx) {
  if (!railList || railList.scrollWidth <= railList.clientWidth + 2) return;
  const btn = railItems[idx];
  if (!btn) return;
  const lr = railList.getBoundingClientRect();
  const br = btn.getBoundingClientRect();
  const delta = (br.left + br.width / 2) - (lr.left + lr.width / 2);
  const max = railList.scrollWidth - railList.clientWidth;
  const left = Math.max(0, Math.min(railList.scrollLeft + delta, max));
  try { railList.scrollTo({ left, behavior: 'smooth' }); } catch { railList.scrollLeft = left; }
}

function setScene(i, opts = {}) {
  const { autoplay = false, userInitiated = false, initial = false, silent = false } = opts;
  const target = clamp(i, 0, SCENES.length - 1);
  const changed = target !== state.index || initial;

  if (changed && userInitiated && state.continuous) {
    setContinuous(false, { silent: true });
    announce('Navegación manual: continuación automática desactivada.');
  }
  if (changed && !userInitiated && !initial) {
    // avance automático o programático: no altera el modo continuo
  }

  state.index = target;
  state.lastBeat = -1;
  const sc = SCENES[target];
  if (changed && !initial) playSlideSound();

  track.style.transform = `translateX(${-100 * target}%)`;

  sceneEls.forEach((el, j) => {
    const active = j === target;
    if (active) {
      el.removeAttribute('inert');
      el.removeAttribute('aria-hidden');
    } else {
      el.setAttribute('inert', '');
      el.setAttribute('aria-hidden', 'true');
    }
  });

  railItems.forEach((btn, j) => {
    if (j === target) btn.setAttribute('aria-current', 'step');
    else btn.removeAttribute('aria-current');
    if (railBars[j]) railBars[j].style.transform = 'scaleX(0)';
  });
  syncRailToActive(target);

  prevBtn.disabled = target === 0;
  nextBtn.disabled = target === SCENES.length - 1;
  nowKicker.textContent = `Escena ${target + 1} de 8`;
  nowTitle.textContent = sc.nav;
  sceneCount.textContent = `Escena ${target + 1} de 8`;

  audio.pause();
  setPlayUI(false);
  audio.src = srcFor(sc);
  audio.load();
  seek.value = '0';
  seek.max = String(sc.audio.duration);
  tCur.textContent = '0:00';
  tDur.textContent = fmt(sc.audio.duration);
  updateSeekFill(0);
  delete dock.dataset.buffering;

  frame(0);

  if (!silent) announce(`Escena ${target + 1} de 8: ${sc.nav}`);
  if (autoplay) {
    play().then(() => {
      if (audio.paused && state.continuous) {
        setContinuous(false, { silent: true });
        showAudioMessage('El navegador pidió un clic para continuar. Pulsa «Reproducir».');
      }
    });
  }
}

const prefetched = new Set();
function schedulePrefetch(i) {
  // Sólo se adelanta la pista siguiente cuando el visitante ya decidió escuchar.
  if (i >= SCENES.length - 1) return;
  const url = srcFor(SCENES[i + 1]);
  if (prefetched.has(url)) return;
  prefetched.add(url);
  window.setTimeout(() => {
    if (prefetchCache.size > 2) prefetchCache.clear();
    try {
      const a = new Audio();
      a.preload = 'auto';
      a.src = url;
      prefetchCache.set(url, a);
    } catch { /* prefetch opcional */ }
  }, 900);
}

function handleEnded() {
  const sc = SCENES[state.index];
  frame(sc.audio.duration);
  if (state.continuous && !state.reading && state.index < SCENES.length - 1) {
    const next = state.index + 1;
    setScene(next, { autoplay: true, silent: false });
  } else if (state.index === SCENES.length - 1) {
    if (state.continuous) setContinuous(false, { silent: true });
    announce('Fin del recorrido AURA. Puedes leer «Saber más sobre AURA» o repetir cualquier escena.');
    const capEl = beatCaptionEls[state.index];
    if (capEl) capEl.textContent = 'Fin del recorrido. Puedes volver a cualquier escena o leer «Saber más sobre AURA».';
  }
}

// ---------- Eventos del audio ----------
audio.addEventListener('loadedmetadata', () => {
  if (Number.isFinite(audio.duration) && audio.duration > 0) {
    seek.max = String(audio.duration);
    tDur.textContent = fmt(audio.duration);
  }
  frame(audio.currentTime || 0);
});
audio.addEventListener('play', () => {
  setPlayUI(true);
  startLoop();
});
audio.addEventListener('pause', () => {
  setPlayUI(false);
  stopLoop();
  frame(audio.currentTime || 0);
});
audio.addEventListener('timeupdate', () => {
  if (!state.playing) frame(audio.currentTime || 0);
});
audio.addEventListener('ended', handleEnded);
audio.addEventListener('waiting', () => { dock.dataset.buffering = 'true'; });
audio.addEventListener('playing', () => { delete dock.dataset.buffering; schedulePrefetch(state.index); });
audio.addEventListener('canplay', () => { delete dock.dataset.buffering; });
audio.addEventListener('error', () => {
  if (!audio.src) return;
  setPlayUI(false);
  stopLoop();
  showAudioMessage('No se pudo cargar el audio de esta escena. Puedes leer la transcripción o pasar a la siguiente escena.');
});

// ---------- Controles ----------
playBtn.addEventListener('click', () => {
  if (state.playing) pause();
  else play();
});

prevBtn.addEventListener('click', () => setScene(state.index - 1, { userInitiated: true }));
nextBtn.addEventListener('click', () => setScene(state.index + 1, { userInitiated: true }));

railItems.forEach((btn) => {
  btn.addEventListener('click', () => {
    const target = parseInt(btn.getAttribute('data-goto'), 10);
    if (target === state.index) {
      // repetir la escena activa desde el inicio, sin cambiar de escena
      if (state.playing) {
        audio.currentTime = 0; frame(0);
      } else {
        setScene(target, { userInitiated: true, silent: true });
      }
      return;
    }
    setScene(target, { userInitiated: true });
  });
});

seek.addEventListener('input', () => {
  state.scrubbing = true;
  const val = parseFloat(seek.value);
  if (Number.isFinite(val)) {
    if (audio.readyState >= 1) {
      try { audio.currentTime = val; } catch { /* noop */ }
    }
    frame(val);
  }
});
seek.addEventListener('change', () => {
  state.scrubbing = false;
  frame(audio.currentTime || parseFloat(seek.value) || 0);
  announce(`Posición: ${fmt(audio.currentTime || 0)}`);
});

autoContinue.addEventListener('change', () => {
  if (autoContinue.checked) {
    setContinuous(true);
    if (!state.playing) play();
  } else {
    setContinuous(false);
  }
});

motionToggles.forEach((btn) => {
  btn.addEventListener('click', () => {
    state.userReduced = !state.userReduced;
    motionToggles.forEach((b) => b.setAttribute('aria-pressed', String(state.userReduced)));
    root.dataset.reducedMotion = state.userReduced ? 'true' : 'false';
    frame(audio.currentTime || 0);
    announce(state.userReduced ? 'Vista estática activada: el escenario muestra etapas sin animación.' : 'Animación sincronizada activada.');
  });
});

mediaReduced.addEventListener('change', (e) => {
  state.userReduced = e.matches;
  motionToggles.forEach((b) => b.setAttribute('aria-pressed', String(e.matches)));
  root.dataset.reducedMotion = e.matches ? 'true' : 'false';
  frame(audio.currentTime || 0);
});

// ---------- Teclado dentro de la experiencia ----------
function focusWithinExperience(target) {
  if (target && target.closest && target.closest('.experience')) return true;
  const active = document.activeElement;
  if (active && active !== document.body) return false;
  const r = experience.getBoundingClientRect();
  return r.top < window.innerHeight * 0.6 && r.bottom > 120;
}

document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)) return;
  if (dialog && dialog.open) return;
  if (!focusWithinExperience(t)) return;
  if (e.key === 'ArrowRight') {
    if (state.index < SCENES.length - 1) { e.preventDefault(); setScene(state.index + 1, { userInitiated: true }); }
  } else if (e.key === 'ArrowLeft') {
    if (state.index > 0) { e.preventDefault(); setScene(state.index - 1, { userInitiated: true }); }
  } else if (e.key === 'Home') {
    e.preventDefault(); setScene(0, { userInitiated: true });
  } else if (e.key === 'End') {
    e.preventDefault(); setScene(SCENES.length - 1, { userInitiated: true });
  }
});

// ---------- Gesto horizontal (opcional; no intercepta scroll vertical) ----------
let swipe = null;
stageShell.addEventListener('pointerdown', (e) => {
  if (e.pointerType === 'mouse') return;
  swipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
});
stageShell.addEventListener('pointerup', (e) => {
  if (!swipe || swipe.id !== e.pointerId) return;
  const dx = e.clientX - swipe.x;
  const dy = e.clientY - swipe.y;
  swipe = null;
  if (Math.abs(dx) > 56 && Math.abs(dx) > Math.abs(dy) * 1.5) {
    if (dx < 0 && state.index < SCENES.length - 1) setScene(state.index + 1, { userInitiated: true });
    else if (dx > 0 && state.index > 0) setScene(state.index - 1, { userInitiated: true });
  }
});
stageShell.addEventListener('pointercancel', () => { swipe = null; });

// ---------- Detalles de propuestas ----------
const propDetails = $$('.dock details.prop');
propDetails.forEach((d) => {
  d.addEventListener('toggle', () => {
    if (d.open) propDetails.forEach((o) => { if (o !== d) o.open = false; });
  });
});
document.addEventListener('click', (e) => {
  if (!(e.target instanceof Element) || !e.target.closest('details.prop')) {
    propDetails.forEach((o) => { o.open = false; });
  }
});

// ---------- Transcripción (diálogo) ----------
function openTranscript() {
  const i = state.index;
  const sc = SCENES[i];
  const src = document.getElementById(`transcripcion-${i}`);
  tdKicker.textContent = `Escena ${i + 1} de 8 · ${sc.nav}`;
  tdTitle.textContent = sc.title;
  tdBody.innerHTML = src ? src.querySelector('.tr-body').innerHTML : '';
  if (typeof dialog.showModal === 'function') dialog.showModal();
  else dialog.setAttribute('open', '');
}
transcriptBtn.addEventListener('click', openTranscript);
tdClose.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', (e) => { if (e.target === dialog) dialog.close(); });
dialog.addEventListener('close', () => transcriptBtn.focus({ preventScroll: true }));

// ---------- Lectura «Saber más» ----------
function enterReading({ fromLink = false } = {}) {
  state.reading = true;
  const wasActive = state.playing || state.continuous;
  if (state.playing) audio.pause();
  if (state.continuous) setContinuous(false, { silent: true });
  if (wasActive || fromLink) announce('Audio pausado; ahora lees la información completa de AURA.');
}

$$('a[href="#conocer-aura"]').forEach((a) => {
  a.addEventListener('click', () => {
    enterReading({ fromLink: true });
    window.setTimeout(() => { try { article.focus({ preventScroll: true }); } catch { /* noop */ } }, 450);
  });
});

if ('IntersectionObserver' in window) {
  const io = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (en.target !== article) continue;
      if (en.isIntersecting && en.intersectionRatio >= 0.16) {
        if (!state.reading) enterReading();
      } else if (!en.isIntersecting && state.reading) {
        state.reading = false;
      }
    }
  }, { threshold: [0, 0.16, 0.35] });
  io.observe(article);
}

// ---------- Pestaña oculta: pausa sin perder estado ----------
let hiddenWasPlaying = false;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    hiddenWasPlaying = state.playing;
    if (state.playing) audio.pause();
  } else if (hiddenWasPlaying) {
    hiddenWasPlaying = false;
    if (!state.reading) play();
  }
});

// ---------- Arranque ----------
function boot() {
  if (state.booted) return;
  state.booted = true;
  motionToggles.forEach((b) => b.setAttribute('aria-pressed', String(state.userReduced)));
  if (state.userReduced) root.dataset.reducedMotion = 'true';
  root.classList.add('aura-ready');
  setScene(0, { initial: true, silent: true });
  announce('Experiencia AURA lista. Escena 1 de 8: Introducción. Pulsa Reproducir para escuchar el audio.');
}
boot();

// Exponer estado mínimo para pruebas (solo lectura; sin datos sensibles)
window.__AURA__ = {
  get state() { return { ...state }; },
  get scenes() { return SCENES.map((s) => ({ id: s.id, nav: s.nav, duration: s.audio.duration, beats: s.beats.length })); },
  audio,
};

// Aviso universal de «hay más a la derecha»: degradado + botón con chevrón en el borde donde se corta el contenido
function initScrollHints() {
  const groups = [
    ['.rail-list', 'Ver más escenas a la derecha'],
    ['.dock-toggles', 'Ver más controles a la derecha'],
    ['.aruta', 'Ver más elementos a la derecha'],
  ];
  groups.forEach(([sel, label]) => {
    $$(sel).forEach((el) => {
      if (el.dataset.hs) return;
      const wrap = document.createElement('div');
      wrap.className = 'hs';
      el.parentNode.insertBefore(wrap, el);
      wrap.appendChild(el);
      const fade = document.createElement('span');
      fade.className = 'hs-fade';
      fade.setAttribute('aria-hidden', 'true');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'hs-btn';
      btn.setAttribute('aria-label', label);
      btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7"/></svg>';
      wrap.appendChild(fade);
      wrap.appendChild(btn);
      el.dataset.hs = '1';
      const update = () => {
        const max = el.scrollWidth - el.clientWidth;
        const on = max > 2;
        wrap.classList.toggle('is-on', on);
        wrap.classList.toggle('at-end', on && el.scrollLeft >= max - 2);
      };
      el.addEventListener('scroll', update, { passive: true });
      window.addEventListener('resize', update);
      btn.addEventListener('click', () => el.scrollBy({ left: Math.max(120, Math.round(el.clientWidth * 0.7)), behavior: 'smooth' }));
      if (window.ResizeObserver) {
        try { new ResizeObserver(update).observe(el); } catch { /* noop */ }
      }
      update();
      setTimeout(update, 500);
      setTimeout(update, 1500);
    });
  });
}
initScrollHints();

// Transición suave (móvil) del tope de la página hacia la zona de diapositivas:
// sustituye el «snap» brusco por un deslizamiento lento que deja leer el slogan.
function initGentleApproach() {
  const exp = $('#experiencia-aura');
  if (!exp) return;
  const isPhone = () => window.matchMedia('(max-width: 640px)').matches;
  let timer = 0, raf = 0, animating = false, lastY = window.scrollY, goingDown = false;
  const ease = (x) => (x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2);
  const animateTo = (target, dur) => {
    animating = true;
    const from = window.scrollY, t0 = performance.now();
    const step = (now) => {
      const p = Math.min(1, (now - t0) / dur);
      window.scrollTo({ top: from + (target - from) * ease(p), behavior: 'instant' });
      if (p < 1) raf = requestAnimationFrame(step);
      else animating = false;
    };
    raf = requestAnimationFrame(step);
  };
  window.addEventListener('touchstart', () => {
    if (animating) { cancelAnimationFrame(raf); animating = false; }
    clearTimeout(timer);
  }, { passive: true });
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (animating) { lastY = y; return; }
    if (y !== lastY) { goingDown = y > lastY; lastY = y; }
    if (!isPhone()) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!isPhone()) return;
      const hdrH = (headerEl && headerEl.offsetHeight) || 56;
      const target = Math.round(exp.getBoundingClientRect().top + window.scrollY - hdrH);
      const vh = window.innerHeight;
      const rest = target - y;
      // Zona del tope: si el lector se queda leyendo el slogan, no se le jala
      const topZone = Math.min(target * 0.45, 120);
      if (y <= topZone || Math.abs(rest) <= 3) return;
      // Mientras el área de demostración esté visible o prioritaria (mitad de pantalla):
      // se ancla suavemente; para salir hay que insistir con un gesto mayor
      if (rest > 0 && rest <= vh * 0.5) {
        animateTo(target, Math.max(900, Math.min(1500, rest * 2.0)));
      } else if (rest < 0 && -rest <= vh * 0.55) {
        animateTo(target, Math.max(650, Math.min(1300, -rest * 1.8)));
      }
    }, 140);
  }, { passive: true });
}
initGentleApproach();