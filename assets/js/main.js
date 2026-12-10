/* ============================================================
   MA-WEB V3 · main.js
   Mejora progresiva: sin JS el contenido completo permanece.
   ============================================================ */
(function () {
  'use strict';

  var reducido = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- 1. Menú móvil ---------- */
  var toggle = document.getElementById('navToggle');
  var nav = document.getElementById('nav');
  if (toggle && nav) {
    toggle.addEventListener('click', function () {
      var abierto = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!abierto));
      nav.classList.toggle('is-open', !abierto);
    });
    nav.addEventListener('click', function (e) {
      if (e.target.closest('a')) {
        toggle.setAttribute('aria-expanded', 'false');
        nav.classList.remove('is-open');
      }
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && nav.classList.contains('is-open')) {
        toggle.setAttribute('aria-expanded', 'false');
        nav.classList.remove('is-open');
        toggle.focus();
      }
    });
  }

  /* ---------- 2. Espiral EVOS (Arquímedes, nodos equiespaciados) ---------- */
  var trazo = document.getElementById('espiralTrazo');
  var nodos = document.getElementById('espiralNodos');
  if (trazo && nodos) {
    var cx = 280, cy = 280, vueltas = 2.35, rMin = 34, rMax = 246, muestras = 900;
    var pts = [], i, t, ang, r, x, y;
    for (i = 0; i <= muestras; i++) {
      t = i / muestras;
      ang = t * vueltas * 2 * Math.PI - Math.PI / 2;
      r = rMin + (rMax - rMin) * t;
      x = cx + r * Math.cos(ang);
      y = cy + r * Math.sin(ang);
      pts.push([x, y]);
    }
    var d = 'M' + pts.map(function (p) { return p[0].toFixed(2) + ' ' + p[1].toFixed(2); }).join(' L');
    trazo.setAttribute('d', d);
    var largo = trazo.getTotalLength();
    trazo.style.setProperty('--espiral-largo', largo);

    /* 6 nodos equiespaciados por longitud de arco */
    for (var n = 0; n < 6; n++) {
      var p = trazo.getPointAtLength(largo * (0.1 + 0.16 * n));
      var c = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      c.setAttribute('cx', p.x.toFixed(2));
      c.setAttribute('cy', p.y.toFixed(2));
      c.setAttribute('r', '7');
      c.setAttribute('data-fase', String(n + 1));
      c.style.transitionDelay = (0.9 + 0.18 * n) + 's';
      nodos.appendChild(c);
    }

    /* sincronía nodo ↔ fase */
    var fases = document.querySelectorAll('.fase');
    function marcar(nFase, activo) {
      fases.forEach(function (f) {
        if (f.getAttribute('data-fase') === String(nFase)) f.classList.toggle('is-activa', activo);
      });
      nodos.querySelectorAll('circle').forEach(function (c) {
        if (c.getAttribute('data-fase') === String(nFase)) c.setAttribute('r', activo ? '11' : '7');
      });
    }
    fases.forEach(function (f) {
      var nFase = f.getAttribute('data-fase');
      f.addEventListener('mouseenter', function () { marcar(nFase, true); });
      f.addEventListener('mouseleave', function () { marcar(nFase, false); });
      f.addEventListener('focusin', function () { marcar(nFase, true); });
      f.addEventListener('focusout', function () { marcar(nFase, false); });
    });
    nodos.querySelectorAll('circle').forEach(function (c) {
      var nFase = c.getAttribute('data-fase');
      c.addEventListener('mouseenter', function () { marcar(nFase, true); });
      c.addEventListener('mouseleave', function () { marcar(nFase, false); });
    });
  }

  /* ---------- 3. Revelados por intersección ---------- */
  if ('IntersectionObserver' in window && !reducido) {
    var objetivos = document.querySelectorAll(
      '.titulo-seccion, .lead, .inventario, .nota-editorial, .cita, .entrada, ' +
      '.entrada-baja, .metodo__texto, .fases, .pilares, .capacidad, .ficha, .pasos-tec, .alcance-tec, ' +
      '.antecedentes, .cierre-cita, .nota-honesta, .faq, .cierre'
    );
    var obs = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('is-visible');
          obs.unobserve(e.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    objetivos.forEach(function (el) {
      el.classList.add('revelar');
      obs.observe(el);
    });

    /* red de seguridad: lo que ya está en pantalla se revela sin esperar al observador.
       Evita texto invisible si el navegador difiere las notificaciones (pestaña en segundo
       plano, captura automatizada, IO limitado) o si el observador no llega a disparar. */
    function revelarEnPantalla() {
      var vh = window.innerHeight || 800;
      objetivos.forEach(function (el) {
        if (el.classList.contains('is-visible')) return;
        var r = el.getBoundingClientRect();
        if (r.top < vh * 0.92 && r.bottom > 0) el.classList.add('is-visible');
      });
    }
    if (document.readyState === 'complete') revelarEnPantalla();
    else window.addEventListener('load', revelarEnPantalla);
    requestAnimationFrame(revelarEnPantalla);
    setTimeout(revelarEnPantalla, 700);

    var espiral = document.getElementById('espiral');
    if (espiral) {
      var obsEsp = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          if (e.isIntersecting) {
            e.target.classList.add('is-visible');
            obsEsp.unobserve(e.target);
          }
        });
      }, { threshold: 0.25 });
      obsEsp.observe(espiral);
    }
  } else {
    var esp = document.getElementById('espiral');
    if (esp) esp.classList.add('is-visible');
  }

  /* ---------- 5. Filtro del catálogo por circunstancia ---------- */
  var filtro = document.getElementById('filtro');
  if (filtro) {
    var chips = filtro.querySelectorAll('.chip');
    var areas = document.querySelectorAll('.universo .area');
    var conteo = document.getElementById('filtroConteo');
    chips.forEach(function (chip) {
      chip.addEventListener('click', function () {
        var val = chip.getAttribute('data-circ');
        chips.forEach(function (c) {
          var on = c === chip;
          c.classList.toggle('is-activa', on);
          c.setAttribute('aria-pressed', String(on));
        });
        var visibles = 0;
        areas.forEach(function (a) {
          var ok = val === 'todas' || (a.getAttribute('data-circ') || '').indexOf(val) !== -1;
          a.hidden = !ok;
          if (ok) visibles += 1;
        });
        if (conteo) conteo.textContent = visibles + (visibles === 1 ? ' área' : ' áreas');
      });
    });
  }

  /* ---------- 4. Índice flotante y navegación activa ---------- */
  var secciones = document.querySelectorAll('main section[data-indice]');
  var idxNum = document.getElementById('indiceNum');
  var idxNombre = document.getElementById('indiceNombre');
  var enlaces = document.querySelectorAll('.nav__lista a');
  if (secciones.length && 'IntersectionObserver' in window) {
    var actual = '';
    var obsSec = new IntersectionObserver(function (entradas) {
      entradas.forEach(function (e) {
        if (e.isIntersecting && e.target.id !== actual) {
          actual = e.target.id;
          if (idxNum) idxNum.textContent = e.target.getAttribute('data-indice');
          if (idxNombre) idxNombre.textContent = e.target.getAttribute('data-nombre');
          enlaces.forEach(function (a) {
            var destino = a.getAttribute('href').slice(1);
            if (destino === actual) a.setAttribute('aria-current', 'true');
            else a.removeAttribute('aria-current');
          });
        }
      });
    }, { rootMargin: '-40% 0px -50% 0px' });
    secciones.forEach(function (s) { obsSec.observe(s); });
  }
})();
