// PORTADA v2 · motor de microescenas: estado visual = función determinista de audio.currentTime
// (sin reloj propio: el único reloj es el audio; saltos, pausa y búsqueda recomponen desde t)
const EASE = {
  lin: (p) => p,
  out: (p) => 1 - Math.pow(1 - p, 3),
  inout: (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2),
};
const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, p) => a + (b - a) * p;

export function createRenderer(svg, cfg) {
  const layers = [...svg.querySelectorAll('[data-l]')];
  const layerCfg = new Map((cfg.layers || []).map((l) => [l.k, l]));
  // hijos animables por capa (revelación escalonada: cada trazo/voz entra un poco después del anterior)
  const layerKids = new Map();
  const kidBase = new Map();
  for (const g of layers) {
    const kids = [...g.children].filter((c) => !c.hasAttribute('data-k'));
    layerKids.set(g, kids);
    for (const c of kids) {
      const v = parseFloat(c.getAttribute('opacity'));
      kidBase.set(c, Number.isFinite(v) ? v : 1);
    }
  }
  const STG = 0.05;
  const els = new Map(); // k -> [elementos]
  svg.querySelectorAll('[data-k]').forEach((el) => {
    const k = el.getAttribute('data-k');
    if (!els.has(k)) els.set(k, []);
    els.get(k).push(el);
  });
  const baseOpacity = new Map();
  svg.querySelectorAll('[data-k]').forEach((el) => {
    const v = parseFloat(el.getAttribute('opacity'));
    baseOpacity.set(el, Number.isFinite(v) ? v : 1);
  });
  const opacityKs = new Set((cfg.tweens || []).filter((t) => t.p === 'opacity').map((t) => t.k));
  // preparar trazos (dash) y transformaciones
  const dashLen = new Map();
  for (const tw of (cfg.tweens || [])) {
    if (tw.p !== 'dash') continue;
    for (const el of els.get(tw.k) || []) {
      if (!dashLen.has(el)) {
        let len = 0;
        try { len = el.getTotalLength(); } catch { len = 0; }
        dashLen.set(el, len);
        el.style.strokeDasharray = `${len} ${len}`;
        el.style.strokeDashoffset = `${len}`;
      }
    }
  }
  const moverPaths = new Map();
  for (const mv of (cfg.movers || [])) {
    const pth = svg.querySelector(`[data-path="${mv.path}"]`) || (els.get(mv.path) || [])[0];
    if (pth) moverPaths.set(mv.k, { pth, len: pth.getTotalLength() });
  }
  const tweensByEl = new Map();
  for (const tw of (cfg.tweens || [])) {
    for (const el of els.get(tw.k) || []) {
      if (!tweensByEl.has(el)) tweensByEl.set(el, []);
      tweensByEl.get(el).push(tw);
    }
  }
  const movingEls = [...tweensByEl.keys()];
  // metamorfosis de formas (GSAP MorphSVG): una pieza se convierte en otra, con el audio como reloj
  const morphs = [];
  if (typeof window !== 'undefined' && window.gsap && window.MorphSVGPlugin) {
    for (const mo of (cfg.morphs || [])) {
      for (const el of (els.get(mo.k) || [])) {
        const tl = window.gsap.timeline({ paused: true });
        const dur = mo.dur || 0.85;
        tl.to(el, { duration: dur, ease: mo.ease || 'power3.inOut', morphSVG: { shape: mo.to, shapeIndex: 'auto' } }, 0);
        if (mo.stroke) tl.to(el, { duration: dur, ease: 'none', stroke: mo.stroke }, 0);
        morphs.push({ el, tl, at: mo.at || 0, dur, last: -1 });
      }
    }
  }

  function apply(t) {
    // capas
    for (const g of layers) {
      const c = layerCfg.get(g.getAttribute('data-l')) || { at: 0, dy: 0, fade: 0.55 };
      let p = clamp((t - (c.at || 0)) / (c.fade || 0.55));
      if (c.until != null) p *= 1 - clamp((t - c.until) / 0.45);
      g.style.opacity = p.toFixed(3);
      const dy = c.dy || 0;
      g.style.transform = dy ? `translateY(${((1 - p) * dy).toFixed(2)}px)` : '';
      g.style.visibility = p <= 0.001 ? 'hidden' : 'visible';
      const kids = layerKids.get(g);
      if (kids && kids.length > 1) {
        const fade = Math.max(0.18, (c.fade || 0.36) * 0.82);
        for (let i = 0; i < kids.length; i++) {
          const kp = clamp((t - (c.at || 0) - 0.04 - i * STG) / fade);
          const base = kidBase.get(kids[i]) ?? 1;
          kids[i].style.opacity = (kp === 1 && base === 1) ? '' : (kp * base).toFixed(3);
        }
      }
    }
    // elementos con tweens
    for (const el of movingEls) {
      const list = tweensByEl.get(el);
      let op = opacityKs.has(el.getAttribute('data-k')) ? 1 : baseOpacity.get(el);
      if (op == null) op = 1;
      let tx = 0, ty = 0, sc = 1, rot = 0;
      for (const tw of list) {
        const e = EASE[tw.ease || 'out'];
        if (tw.p === 'dash') {
          const len = dashLen.get(el) || 0;
          const p = clamp((t - tw.at) / (tw.dur || 0.6));
          if (len) el.style.strokeDashoffset = `${(len * (1 - e(p))).toFixed(2)}`;
          continue;
        }
        const p = clamp((t - tw.at) / (tw.dur || 0.5));
        const v = lerp(tw.from, tw.to, e(p));
        if (tw.p === 'opacity') op *= v;
        else if (tw.p === 'tx') tx += v;
        else if (tw.p === 'ty') ty += v;
        else if (tw.p === 'scale') sc *= v;
        else if (tw.p === 'rot') rot += v;
        else if (tw.p === 'sw') el.style.strokeWidth = v.toFixed(2);
      }
      el.style.opacity = op.toFixed(3);
      if (tx || ty || sc !== 1 || rot) {
        el.style.transform = `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) rotate(${rot.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
      }
    }
    // metamorfosis
    for (const mo of morphs) {
      const p = clamp((t - mo.at) / mo.dur);
      if (p !== mo.last) { mo.tl.progress(p); mo.last = p; }
    }
    // móviles sobre trazados
    for (const mv of (cfg.movers || [])) {
      const info = moverPaths.get(mv.k);
      const el = (els.get(mv.k) || [])[0];
      if (!info || !el) continue;
      const e = EASE[mv.ease || 'inout'];
      const p = e(clamp((t - mv.at) / (mv.dur || 1)));
      const pt = info.pth.getPointAtLength(info.len * p);
      el.setAttribute('cx', pt.x.toFixed(1));
      el.setAttribute('cy', pt.y.toFixed(1));
    }
  }
  return { apply, dur: cfg.dur || 0 };
}
