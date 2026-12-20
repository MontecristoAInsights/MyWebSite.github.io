// AURA · movimiento determinista por tiempo (derivado de audio.currentTime)
// Cada capa del SVG declara data-in="n" / data-out="n" / data-line="n" (n = 1..6)
// y se calcula su estado a partir del tiempo t, sin cronómetros libres.

const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);

export function createSvgMotion(svg, beats, duration) {
  if (!svg) return { update() {} };
  const layers = [...svg.querySelectorAll('[data-in], [data-out]')];
  const lines = [...svg.querySelectorAll('[data-line]')];
  const lineInfo = lines.map((el) => {
    let len = 0;
    try { len = el.getTotalLength ? el.getTotalLength() : 0; } catch { len = 0; }
    if (!len) {
      const b = el.getBBox ? el.getBBox() : { width: 100, height: 100 };
      len = Math.hypot(b.width, b.height) || 100;
    }
    el.style.strokeDasharray = `${len} ${len}`;
    el.style.strokeDashoffset = `${len}`;
    return { el, len };
  });

  const beatStart = (n) => {
    const b = beats[n - 1];
    return b ? b.start : 0;
  };
  // La primera capa ya está presente al abrir (no debe aparecer vacía en t=0)
  const layerStart = (n) => (n === 1 ? -0.9 : beatStart(n));
  const beatEnd = (n) => {
    const b = beats[n - 1];
    if (!b) return duration;
    const next = beats[n];
    return next ? next.start : duration;
  };

  function update(t, opts = {}) {
    const reduced = !!opts.reduced;
    const time = Math.max(0, Math.min(Number.isFinite(t) ? t : 0, duration || 0));

    const liveN = beats.reduce((acc, b, idx) => (time >= b.start - 0.05 ? idx + 1 : acc), 0);

    for (const el of layers) {
      let opacity = 1;
      let ty = 0;
      let tx = 0;
      let sc = 1;
      const inn = el.getAttribute('data-in');
      const out = el.getAttribute('data-out');
      const ghost = el.hasAttribute('data-ghost');
      if (inn) {
        const n = parseInt(inn, 10);
        const start = layerStart(n);
        const end = Math.min(start + 0.9, beatEnd(n) || start + 0.9);
        const p = reduced ? (time >= beatStart(n) ? 1 : 0) : easeOutCubic((time - start) / Math.max(0.05, end - start));
        // Entrada con «pop» suave (data-pop="0.96": escala desde 0.96 hasta 1)
        const pop = parseFloat(el.getAttribute('data-pop') || '0');
        if (pop > 0 && pop < 1) sc = 1 - (1 - pop) * (1 - p);
        // Deslizamiento lateral opcional (data-slide="-18")
        const slideX = parseFloat(el.getAttribute('data-slide') || '0');
        if (slideX) tx = slideX * (1 - p);
        if (el.hasAttribute('data-stagger')) {
          // Cascada interna: los hijos entran escalonados (0.06 s entre cada uno)
          const kids = el.children;
          for (let k = 0; k < kids.length; k++) {
            const kid = kids[k];
            if (reduced) {
              if (kid.style.opacity) kid.style.opacity = '';
              if (kid.style.transform) kid.style.transform = '';
            } else {
              const kp = easeOutCubic((time - (start + k * 0.06)) / 0.5);
              // Las filas fantasma (móvil) crecen desde 0.16 hasta 1 sin desaparecer
              const kOp = ghost ? (0.16 + 0.84 * kp) : kp;
              kid.style.opacity = kOp >= 0.999 ? '' : kOp.toFixed(3);
              kid.style.transform = kp >= 0.999 ? '' : `translateY(${((1 - kp) * 6).toFixed(2)}px)`;
            }
          }
          // El grupo sólo controla su nivel de presencia (fantasma / oculto / visible)
          opacity = ghost ? 1 : (reduced ? (time >= beatStart(n) ? 1 : 0) : (time >= start ? 1 : 0));
        } else {
          opacity *= p;
          ty = (1 - p) * 10;
          if (ghost) opacity = Math.max(opacity, 0.16);
        }
        const live = n === liveN;
        if (live !== el.classList.contains('is-live')) el.classList.toggle('is-live', live);
      }
      if (out) {
        const start = beatStart(parseInt(out, 10));
        const q = reduced ? (time >= start ? 1 : 0) : clamp01((time - start) / 0.5);
        opacity *= 1 - q;
      }
      el.style.opacity = opacity.toFixed(3);
      let tf = '';
      if (ty !== 0) tf += `translateY(${ty.toFixed(2)}px) `;
      if (tx !== 0) tf += `translateX(${tx.toFixed(2)}px) `;
      if (sc !== 1) tf += `scale(${sc.toFixed(3)})`;
      el.style.transform = tf.trim();
    }

    for (const { el, len } of lineInfo) {
      const n = parseInt(el.getAttribute('data-line'), 10);
      const start = beatStart(n);
      const end = Math.min(start + 1.3, beatEnd(n) || start + 1.3);
      const p = reduced ? (time >= start ? 1 : 0) : easeOutCubic(clamp01((time - start) / Math.max(0.05, end - start)));
      el.style.strokeDashoffset = `${(len * (1 - p)).toFixed(2)}`;
      el.style.opacity = '1';
    }
  }

  return { update };
}
