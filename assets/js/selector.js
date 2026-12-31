// PORTADA v2 · selector escénico: máquina de estados de selección + reproductor único + riel
import { createRenderer } from './motion.js';

const SCENES = window.__PORTADA_SCENES__ || {};
const root = document.querySelector('[data-selector]');
if (root) init();

function init() {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const slides = [...root.querySelectorAll('[role="tabpanel"]')];
  const rail = root.querySelector('.rail');
  const statusEl = root.querySelector('.rail-status');
  const reduceMQ = window.matchMedia('(prefers-reduced-motion: reduce)');
  const narrowMQ = window.matchMedia('(max-width: 860px)');
  // En móvil, al pulsar PLAY la vista se ajusta sola: encuadra desde el logotipo del producto hasta el
  // final de la gráfica dinámica (v5). Si en una pantalla muy baja no cabe todo, prioriza la gráfica completa.
  function fitStage() {
    if (!narrowMQ.matches || reduceMQ.matches) return;
    const slide = slideOf(sel);
    const head = document.querySelector('.site-header');
    const hh = head ? head.getBoundingClientRect().height : 0;
    const mark = slide ? slide.querySelector('.hero-mark') : null;
    const scene = slide ? slide.querySelector('.slide-scene') : null;
    const vh = window.innerHeight;
    const pad = 8;
    let y = null;
    if (mark) {
      y = mark.getBoundingClientRect().top + window.scrollY - hh - 6;
      if (scene) {
        const sr = scene.getBoundingClientRect();
        if (sr.height > 0) {
          const bottomY = sr.bottom + window.scrollY - vh + pad;
          if (y < bottomY) y = bottomY;
        }
      }
    } else {
      const sec = document.querySelector('.selector2');
      if (!sec) return;
      y = sec.getBoundingClientRect().top + window.scrollY - hh;
    }
    const maxY = Math.max(0, document.documentElement.scrollHeight - vh);
    y = Math.max(0, Math.min(maxY, y));
    try { window.scrollTo({ top: y, behavior: 'smooth' }); } catch { window.scrollTo(0, y); }
  }

  // un renderer por escena (escritorio y móvil comparten línea de tiempo; sólo uno está visible)
  const renderers = new Map();
  slides.forEach((slide) => {
    const id = slide.dataset.id;
    const baseCfg = SCENES[id] || { layers: [] };
    const svgs = [...slide.querySelectorAll('svg.scene-svg')];
    renderers.set(id, {
      cfg: baseCfg,
      svgs: svgs.map((svg) => {
        const isMob = svg.classList.contains('scene-svg--mob');
        const tweens = isMob ? (baseCfg.tweens_mob || baseCfg.tweens) : (baseCfg.tweens_desk || baseCfg.tweens);
        const morphs = isMob ? (baseCfg.morphs_mob || baseCfg.morphs) : (baseCfg.morphs_desk || baseCfg.morphs);
        return createRenderer(svg, { ...baseCfg, tweens, morphs });
      }),
    });
  });

  // reproductor único para toda la portada
  const audio = new Audio();
  audio.preload = 'none';
  let sel = tabs.find((t) => t.getAttribute('aria-selected') === 'true')?.dataset.id || tabs[0].dataset.id;
  let status = 'idle'; // idle | loading | playing | paused | ended | error
  let token = 0;
  let raf = 0;
  let usingFallback = false;
  const MIME = audio.canPlayType('audio/mp4; codecs="mp4a.40.2"') ? 'm4a' : 'mp3';
  const meta = (id) => SCENES[id] || {};

  function slideOf(id) { return slides.find((s) => s.dataset.id === id); }
  function tabOf(id) { return tabs.find((t) => t.dataset.id === id); }
  function renderer(id) { return renderers.get(id); }
  function currentT() {
    if (status === 'ended') return meta(sel).dur || 0;
    return Number.isFinite(audio.currentTime) ? audio.currentTime : 0;
  }

  function paint(id, t) { const r = renderer(id); if (r) r.svgs.forEach((x) => x.apply(t)); }

  function paintIdle(id) {
    // estado en reposo: la respuesta gráfica parte de cero (sin capas visibles)
    paint(id, 0);
  }
  function paintFinal(id) { paint(id, (meta(id).dur || 0) + 0.1); }

  function setSlideState(id, st) {
    const slide = slideOf(id);
    if (slide) slide.dataset.play = st;
    const btn = slide?.querySelector('[data-play]');
    if (btn) {
      btn.setAttribute('aria-pressed', st === 'playing' ? 'true' : 'false');
      btn.dataset.state = st;
      const lbl = { idle: 'Escuchar respuesta', loading: 'Cargando…', playing: 'Pausar', paused: 'Continuar', ended: 'Repetir', error: 'Reintentar' };
      btn.setAttribute('aria-label', `${lbl[st] || 'Escuchar'} · ${meta(id).name || id}`);
      const txt = slide.querySelector('.play-text');
      if (txt) txt.textContent = lbl[st] || 'Escuchar respuesta';
      const live = slide.querySelector('.play-msg');
      if (live) {
        live.textContent = st === 'error' ? 'No se pudo cargar el audio. Pulsa para reintentar.' : '';
      }
    }
  }
  function setProgress(id, p) {
    const slide = slideOf(id);
    if (slide) slide.style.setProperty('--p', Math.max(0, Math.min(1, p)).toFixed(4));
  }

  function stopRaf() { if (raf) { cancelAnimationFrame(raf); raf = 0; } }
  function tick() {
    if (status !== 'playing') return;
    const t = audio.currentTime;
    if (!reduceMQ.matches) paint(sel, t);
    const dur = meta(sel).dur || audio.duration || 1;
    setProgress(sel, t / dur);
    raf = requestAnimationFrame(tick);
  }

  function announce(text) { if (statusEl) statusEl.textContent = text; }

  function centerRail(id, smooth = true) {
    if (!rail) return;
    const tab = tabOf(id);
    if (!tab) return;
    const left = tab.offsetLeft - (rail.clientWidth - tab.offsetWidth) / 2;
    if (typeof rail.scrollTo === 'function') rail.scrollTo({ left, behavior: smooth && !reduceMQ.matches ? 'smooth' : 'auto' });
  }

  function renderSelection(smooth = true) {
    tabs.forEach((t) => {
      const on = t.dataset.id === sel;
      t.setAttribute('aria-selected', on ? 'true' : 'false');
      t.tabIndex = on ? 0 : -1;
      t.classList.toggle('is-active', on);
    });
    slides.forEach((s) => {
      const on = s.dataset.id === sel;
      s.hidden = !on;
      s.classList.toggle('is-active', on);
    });
    root.dataset.sel = sel;
    root.querySelectorAll('.rail-name').forEach((n) => {
      const on = n.dataset.pick === sel;
      n.classList.toggle('is-active', on);
      n.setAttribute('aria-pressed', on ? 'true' : 'false');
    });
    const idx = tabs.findIndex((t) => t.dataset.id === sel);
    announce(`${meta(sel).name || sel}. Producto ${idx + 1} de ${tabs.length}.`);
    centerRail(sel, smooth);
  }

  function hardStop() {
    token += 1; // invalida cualquier play() pendiente
    stopRaf();
    if (!audio.paused) audio.pause();
    status = 'idle';
  }

  function select(id, { focusTab = false, user = false } = {}) {
    if (!tabOf(id)) return;
    const changed = id !== sel;
    if (changed) {
      hardStop();
      try { audio.removeAttribute('src'); } catch { /* noop */ }
      sel = id;
      renderSelection(true);
      const slide = slideOf(id);
      if (slide) { setSlideState(id, 'idle'); setProgress(id, 0); }
      paintIdle(id);
      if (reduceMQ.matches) paintFinal(id);
      if (focusTab) tabOf(id)?.focus();
      if (user) announce(`${meta(sel).name}. ${meta(sel).q_plain || ''}`);
    } else if (focusTab) tabOf(id)?.focus();
  }

  function chooseFormat(id) {
    const m = meta(id);
    const ext = usingFallback ? 'mp3' : MIME;
    return (m.audio && m.audio[ext]) || (m.audio && m.audio.m4a) || '';
  }

  async function play() {
    const my = ++token;
    const slide = slideOf(sel);
    if (!slide) return;
    if (status === 'ended') { audio.currentTime = 0; paint(sel, 0); setProgress(sel, 0); }
    if (!audio.src || audio.dataset.id !== sel) {
      audio.src = chooseFormat(sel);
      audio.dataset.id = sel;
      audio.load();
    }
    status = 'loading';
    setSlideState(sel, 'loading');
    try {
      await audio.play();
      if (my !== token) return; // cambió la selección mientras cargaba
      status = 'playing';
      setSlideState(sel, 'playing');
      fitStage();
      if (reduceMQ.matches) paintFinal(sel);
      stopRaf(); raf = requestAnimationFrame(tick);
    } catch (err) {
      if (my !== token) return;
      if (err && err.name === 'AbortError') return; // interrumpido por pausa/cambio
      status = 'error';
      setSlideState(sel, 'error');
      paint(sel, currentT());
    }
  }

  function pause() {
    if (status !== 'playing' && status !== 'loading') return;
    token += 1;
    audio.pause();
    stopRaf();
    status = 'paused';
    setSlideState(sel, 'paused');
    const t = audio.currentTime;
    paint(sel, t);
    setProgress(sel, t / (meta(sel).dur || 1));
  }

  function toggle() {
    if (status === 'playing' || status === 'loading') pause();
    else play();
  }

  // eventos del medio: la fuente de verdad es audio.currentTime
  audio.addEventListener('ended', () => {
    if (audio.dataset.id !== sel) return;
    stopRaf();
    status = 'ended';
    setSlideState(sel, 'ended');
    setProgress(sel, 1);
    paintFinal(sel);
  });
  audio.addEventListener('error', () => {
    if (!audio.src) return;
    if (!usingFallback && audio.dataset.id === sel) {
      usingFallback = true;
      audio.src = chooseFormat(sel);
      audio.load();
      const my = token;
      audio.play().then(() => { if (my === token) { status = 'playing'; setSlideState(sel, 'playing'); stopRaf(); raf = requestAnimationFrame(tick); } }).catch(() => { status = 'error'; setSlideState(sel, 'error'); });
      return;
    }
    if (audio.dataset.id === sel) { status = 'error'; setSlideState(sel, 'error'); stopRaf(); }
  });
  audio.addEventListener('waiting', () => { /* buffering: el rAF lee currentTime, que se detiene con el audio */ });
  audio.addEventListener('stalled', () => {});
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && status === 'playing') pause();
  });

  // interacción
  tabs.forEach((tab, i) => {
    tab.addEventListener('click', () => select(tab.dataset.id, { user: true }));
    tab.addEventListener('keydown', (e) => {
      let to = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') to = (i + 1) % tabs.length;
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') to = (i - 1 + tabs.length) % tabs.length;
      else if (e.key === 'Home') to = 0;
      else if (e.key === 'End') to = tabs.length - 1;
      if (to != null) { e.preventDefault(); select(tabs[to].dataset.id, { focusTab: true, user: true }); }
    });
  });
  root.querySelectorAll('[data-pick]').forEach((b) => {
    b.addEventListener('click', () => select(b.dataset.pick, { user: true }));
  });
  root.querySelectorAll('[data-dir]').forEach((b) => {
    b.addEventListener('click', () => {
      const i = tabs.findIndex((t) => t.dataset.id === sel);
      const to = (i + Number(b.dataset.dir) + tabs.length) % tabs.length;
      select(tabs[to].dataset.id, { user: true });
    });
  });
  slides.forEach((slide) => {
    slide.querySelector('[data-play]')?.addEventListener('click', toggle);
  });

  // gesto horizontal en el riel (no bloquea el scroll vertical)
  let gx = 0, gy = 0, tracking = false;
  if (rail) {
    rail.addEventListener('pointerdown', (e) => { tracking = true; gx = e.clientX; gy = e.clientY; });
    rail.addEventListener('pointerup', (e) => {
      if (!tracking) return; tracking = false;
      const dx = e.clientX - gx, dy = e.clientY - gy;
      if (Math.abs(dx) > 46 && Math.abs(dx) > Math.abs(dy) * 1.4) {
        const i = tabs.findIndex((t) => t.dataset.id === sel);
        const to = (i + (dx < 0 ? 1 : -1) + tabs.length) % tabs.length;
        select(tabs[to].dataset.id, { user: true });
      }
    });
    rail.addEventListener('pointercancel', () => { tracking = false; });
  }

  reduceMQ.addEventListener?.('change', () => {
    const cur = status;
    if (reduceMQ.matches) { if (cur === 'playing') paintFinal(sel); else paintIdle(sel); if (cur === 'ended') paintFinal(sel); }
    else paint(sel, currentT());
  });

  // gancho de prueba (sólo lectura/control; no afecta la UI)
  window.__PORTADA__ = {
    get sel() { return sel; }, get status() { return status; }, get audio() { return audio; },
    get formats() { return MIME; },
    select: (id) => select(id, { user: true }), toggle, pause,
    seek(t) { try { audio.currentTime = t; } catch { /* audio aún sin cargar */ } paint(sel, t); setProgress(sel, t / (meta(sel).dur || 1)); },
    paintAt(t) { paint(sel, t); },
    poster() { paintIdle(sel); },
  };

  // estado inicial
  renderSelection(false);
  slides.forEach((s) => { if (s.dataset.id !== sel) { s.hidden = true; } });
  paintIdle(sel);
  if (reduceMQ.matches) paintFinal(sel);
  root.dataset.ready = 'true';
}
