/* Montecristo AInsights · Portada del ecosistema — JS mínimo, sin dependencias */
(() => {
  'use strict';
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const header = document.querySelector('.site-header');

  // Sombra de la cabecera al despegarse del tope
  if (header) {
    const onScroll = () => header.classList.toggle('is-scrolled', window.scrollY > 6);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
  }

  // Aparición de bloques al entrar en pantalla (sólo si hay movimiento permitido)
  const items = Array.from(document.querySelectorAll('[data-reveal]'));
  if (items.length && !reduce && 'IntersectionObserver' in window) {
    // retardo escalonado dentro de listas
    document.querySelectorAll('.products, .method-grid').forEach((group) => {
      Array.from(group.querySelectorAll('[data-reveal]')).forEach((el, i) => {
        el.style.setProperty('--d', String(Math.min(i, 5)));
      });
    });
    items.forEach((el) => el.classList.add('reveal'));
    const io = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -7% 0px', threshold: 0.06 });
    items.forEach((el) => io.observe(el));
    // red de seguridad: lo que ya esté dentro de la ventana se muestra aunque el observer no dispare
    window.setTimeout(() => {
      items.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.top < window.innerHeight) el.classList.add('in');
      });
    }, 250);
  }

  // Sección activa en la navegación
  const links = Array.from(document.querySelectorAll('.header-nav a[href^="#"]'));
  const secs = links.map((a) => document.querySelector(a.getAttribute('href'))).filter(Boolean);
  if (links.length && secs.length && 'IntersectionObserver' in window) {
    const setCurrent = (id) => {
      links.forEach((a) => {
        if (a.getAttribute('href') === '#' + id) a.setAttribute('aria-current', 'true');
        else a.removeAttribute('aria-current');
      });
    };
    const nav = new IntersectionObserver((entries) => {
      entries.forEach((entry) => { if (entry.isIntersecting) setCurrent(entry.target.id); });
    }, { rootMargin: '-45% 0px -50% 0px' });
    secs.forEach((s) => nav.observe(s));
  }
})();
