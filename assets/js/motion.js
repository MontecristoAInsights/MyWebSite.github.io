// EVOS · movimiento determinista por tiempo (derivado de audio.currentTime)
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

    for (const el of layers) {
      let opacity = 1;
      let ty = 0;
      const inn = el.getAttribute('data-in');
      const out = el.getAttribute('data-out');
      if (inn) {
        const n = parseInt(inn, 10);
        const start = layerStart(n);
        const end = Math.min(start + 0.9, beatEnd(n) || start + 0.9);
        const p = reduced ? (time >= beatStart(n) ? 1 : 0) : easeOutCubic((time - start) / Math.max(0.05, end - start));
        opacity *= p;
        ty = (1 - p) * 10;
      }
      if (out) {
        const start = beatStart(parseInt(out, 10));
        const q = reduced ? (time >= start ? 1 : 0) : clamp01((time - start) / 0.5);
        opacity *= 1 - q;
      }
      el.style.opacity = opacity.toFixed(3);
      el.style.transform = ty !== 0 ? `translateY(${ty.toFixed(2)}px)` : '';
    }

    for (const { el, len } of lineInfo) {
      const n = parseInt(el.getAttribute('data-line'), 10);
      const start = beatStart(n);
      const end = Math.min(start + 1.3, beatEnd(n) || start + 1.3);
      const p = reduced ? (time >= start ? 1 : 0) : clamp01((time - start) / Math.max(0.05, end - start));
      el.style.strokeDashoffset = `${(len * (1 - p)).toFixed(2)}`;
      el.style.opacity = '1';
    }
  }

  return { update };
}
