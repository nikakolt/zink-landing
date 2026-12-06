// ZINK · лендинг: карандашные штрихи и счётчик в чеке
(function () {
  // --- случайные числа с зерном, чтобы штрих был одинаковым при каждой загрузке
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = a + 0x6D2B79F5 | 0;
      var t = Math.imul(a ^ a >>> 15, 1 | a);
      t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
      return ((t ^ t >>> 14) >>> 0) / 4294967296;
    };
  }

  // точки → плавная линия (Catmull-Rom), каждая точка чуть дрожит, как рука
  function smooth(pts, R, j) {
    var p = pts.map(function (q) { return [q[0] + (R() - .5) * j, q[1] + (R() - .5) * j]; });
    var d = 'M' + p[0][0].toFixed(1) + ' ' + p[0][1].toFixed(1);
    for (var i = 0; i < p.length - 1; i++) {
      var p0 = p[i - 1] || p[i], p1 = p[i], p2 = p[i + 1], p3 = p[i + 2] || p2;
      var c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      var c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += 'C' + c1[0].toFixed(1) + ' ' + c1[1].toFixed(1) + ' ' + c2[0].toFixed(1) + ' ' + c2[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d;
  }

  function line(a, b, n, sag) {
    var out = [];
    for (var i = 0; i <= n; i++) {
      var t = i / n;
      out.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + Math.sin(t * Math.PI) * (sag || 0)]);
    }
    return out;
  }

  // фигуры: возвращают список штрихов [d, толщина]
  var SHAPES = {
    underline: function (w, h, R) {
      var y = h * .5, out = [];
      for (var k = 0; k < 2; k++) {
        var pts = [];
        for (var i = 0; i <= 8; i++) pts.push([w * (i / 8) + (k ? w * .02 : 0), y + Math.sin(i * 1.3 + k) * h * .12 + (k ? h * .18 : 0)]);
        out.push([smooth(pts, R, 2), k ? 1.4 : 2]);
      }
      return out;
    },
    ellipse: function (w, h, R) {
      var cx = w / 2, cy = h / 2, rx = w / 2 * .97, ry = h / 2 * .93, a0 = -2.5 - R() * .4, pts = [];
      var n = 22, sweep = Math.PI * 2 + .55;
      for (var i = 0; i <= n; i++) {
        var a = a0 + sweep * i / n, k = 1 + (R() - .5) * .05 + i / n * .06;
        pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
      }
      return [[smooth(pts, R, 1.5), 1.8]];
    },
    doodle: function (w, h, R) {
      // сердечко, завиток и подпись-волна
      var hx = w * .72, hy = h * .2, s = Math.min(w, h) * .11;
      var heart = [[hx, hy + s * .9], [hx - s * 1.1, hy - s * .1], [hx - s * .8, hy - s * .9], [hx, hy - s * .4], [hx + s * .8, hy - s * .9], [hx + s * 1.1, hy - s * .1], [hx + s * .05, hy + s * .95]];
      var curl = [];
      for (var i = 0; i <= 26; i++) {
        var t = i / 26, a = t * Math.PI * 5;
        curl.push([w * (.12 + t * .7) + Math.cos(a) * w * .05, h * .86 + Math.sin(a) * h * .035]);
      }
      var star = [[w * .2, h * .12], [w * .26, h * .26], [w * .14, h * .17], [w * .27, h * .17], [w * .15, h * .26], [w * .21, h * .11]];
      return [[smooth(heart, R, 2), 1.8], [smooth(curl, R, 1.5), 1.5], [smooth(star, R, 1.5), 1.5]];
    },
    arrow: function (w, h, R) {
      var a = [w * .05, h * .92], b = [w * .92, h * .12];
      var body = [a, [w * .2, h * .55], [w * .5, h * .35], b];
      var head1 = [[b[0] - w * .26, b[1] - h * .02], b, [b[0] - w * .06, b[1] + h * .3]];
      return [[smooth(body, R, 2), 1.8], [smooth(head1, R, 1.5), 1.8]];
    },
    fold: function (w, h, R) {
      // дуга со стрелкой над листом: «сложи пополам»
      var arc = [], n = 14;
      for (var i = 0; i <= n; i++) { var t = i / n; arc.push([w * (.18 + t * .64), h * (.1 - Math.sin(t * Math.PI) * .1)]); }
      var e = arc[n];
      var head = [[e[0] - w * .05, e[1] - h * .05], e, [e[0] - w * .055, e[1] + h * .035]];
      return [[smooth(arc, R, 1.5), 1.8], [smooth(head, R, 1), 1.8]];
    },
    strike: function (w, h, R) {
      // зачёркивание: две неровные линии поперёк слова
      var a = [], b = [];
      for (var i = 0; i <= 6; i++) {
        a.push([w * i / 6, h * (.58 - i * .035) + (R() - .5) * h * .1]);
        b.push([w * (1 - i / 6) + w * .02, h * (.42 + i * .03) + (R() - .5) * h * .1]);
      }
      return [[smooth(a, R, 1.5), 2], [smooth(b, R, 1.5), 1.6]];
    },
    face: function (w, h, R) {
      // портрет в пару штрихов: голова, волосы, глаза, улыбка
      var cx = w / 2, cy = h * .54, rx = w * .3, ry = h * .34, head = [], a0 = -1.9;
      for (var i = 0; i <= 18; i++) { var a = a0 + (Math.PI * 2 + .35) * i / 18; head.push([cx + Math.cos(a) * rx * (1 + (R() - .5) * .06), cy + Math.sin(a) * ry * (1 + (R() - .5) * .06)]); }
      var hair = [], kind = Math.floor(R() * 3);
      if (kind === 0) { // чёлка
        for (i = 0; i <= 10; i++) hair.push([cx - rx * 1.05 + rx * 2.1 * i / 10, cy - ry * .55 - Math.sin(i / 10 * Math.PI) * ry * .55 + (i % 2 ? ry * .12 : 0)]);
      } else if (kind === 1) { // длинные
        hair = [[cx - rx * .9, cy + ry * 1.05], [cx - rx * 1.15, cy], [cx - rx * .9, cy - ry * .9], [cx, cy - ry * 1.15], [cx + rx * .9, cy - ry * .9], [cx + rx * 1.15, cy], [cx + rx * .95, cy + ry * 1.05]];
      } else { // пучок
        hair = [[cx - rx * .8, cy - ry * .6], [cx - rx * .2, cy - ry * 1.05], [cx - rx * .25, cy - ry * 1.45], [cx + rx * .25, cy - ry * 1.5], [cx + rx * .2, cy - ry * 1.05], [cx + rx * .8, cy - ry * .6]];
      }
      var e = rx * .32, ey = cy - ry * .05;
      var eye1 = [[cx - e - 2, ey], [cx - e + 2, ey + 1]], eye2 = [[cx + e - 2, ey + 1], [cx + e + 2, ey]];
      var smile = [[cx - rx * .35, cy + ry * .35], [cx, cy + ry * .5], [cx + rx * .35, cy + ry * .32]];
      return [[smooth(head, R, 1.5), 1.6], [smooth(hair, R, 2), 1.5], [smooth(eye1, R, .5), 2.6], [smooth(eye2, R, .5), 2.6], [smooth(smile, R, 1), 1.6]];
    },
    tick: function (w, h, R) {
      var p = [[w * .05, h * .55], [w * .3, h * .85], [w * .95, h * .1]];
      return [[smooth(line(p[0], p[1], 3).concat(line(p[1], p[2], 5).slice(1)), R, 2), 2.2]];
    }
  };

  var NS = 'http://www.w3.org/2000/svg';
  function draw(svg) {
    var r = svg.getBoundingClientRect(), w = r.width, h = r.height;
    if (!w || !h) return;
    var R = rng(+svg.dataset.seed || 1), make = SHAPES[svg.dataset.shape];
    if (!make) return;
    svg.setAttribute('viewBox', '0 0 ' + w.toFixed(1) + ' ' + h.toFixed(1));
    while (svg.firstChild) svg.removeChild(svg.firstChild);
    make(w, h, R).forEach(function (s, i) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', s[0]);
      p.setAttribute('pathLength', '1');
      p.style.strokeWidth = s[1];
      p.style.transitionDelay = (i * .45) + 's';
      svg.appendChild(p);
    });
  }

  var sks = [].slice.call(document.querySelectorAll('svg.sk'));
  function drawAll() { sks.forEach(draw); }
  drawAll();
  var rt;
  window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(drawAll, 150); });
  window.addEventListener('load', drawAll);

  // штрих дорисовывается, когда попадает на экран
  if ('IntersectionObserver' in window) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) { e.target.classList.add('is-drawn'); io.unobserve(e.target); }
      });
    }, { threshold: .4 });
    sks.forEach(function (s) { if (!s.closest('.sheet--last')) io.observe(s); });
  } else {
    sks.forEach(function (s) { s.classList.add('is-drawn'); });
  }

  // --- счётчик в чеке
  var PRICE = 100, n = 1, MAX = 30;
  var val = document.getElementById('cnt'), cntx = document.getElementById('cntx');
  var print = document.getElementById('print'), total = document.getElementById('total');
  var btns = document.querySelectorAll('.counter__btn');
  function fmt(x) { return x.toLocaleString('ru-RU') + ' ₽'; }
  function upd() {
    val.textContent = n;
    cntx.textContent = '× ' + n;
    print.textContent = '≈ ' + fmt(PRICE * n);
    total.textContent = '≈ ' + fmt(PRICE * n);
    btns[0].disabled = n <= 1; btns[1].disabled = n >= MAX;
  }
  [].forEach.call(btns, function (b) {
    b.addEventListener('click', function () { n = Math.max(1, Math.min(MAX, n + +b.dataset.d)); upd(); });
  });
  upd();

  // --- колонки «Что можно»: открывается одна
  var cols = [].slice.call(document.querySelectorAll('.col'));
  cols.forEach(function (c) {
    c.querySelector('.col__tab').addEventListener('click', function () {
      cols.forEach(function (o) {
        var on = o === c;
        o.classList.toggle('is-open', on);
        o.querySelector('.col__tab').setAttribute('aria-selected', on);
      });
      setTimeout(function () { c.querySelectorAll('svg.sk').forEach(function (s) { draw(s); s.classList.add('is-drawn'); }); }, 380);
    });
  });

  // --- листы стопкой, бегунок прогресса, записки с параллаксом, активный пункт меню
  var story = document.querySelector('.story');
  var sheets = [].slice.call(document.querySelectorAll('.sheet'));
  var bar = document.querySelector('.story__bar');
  var notes = [].slice.call(document.querySelectorAll('.note'));
  var lastSheet = document.querySelector('.sheet--last .sk');
  var links = [].slice.call(document.querySelectorAll('.bar__nav a'));
  var secs = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  function frame() {
    var vh = window.innerHeight;
    if (story) {
      var r = story.getBoundingClientRect();
      var total = r.height - vh, p = Math.max(0, Math.min(1, -r.top / total));
      var n = sheets.length;
      sheets.forEach(function (sh, i) {
        var t = Math.max(0, Math.min(1, p * (n + .4) - i));
        if (reduce) t = p > i / n ? 1 : 0;
        sh.style.setProperty('--off', ((1 - ease(t)) * 110).toFixed(2) + 'vh');
      });
      bar.style.setProperty('--p', p.toFixed(3));
      if (p > .9 && lastSheet && !lastSheet.classList.contains('is-drawn')) lastSheet.classList.add('is-drawn');
    }
    if (!reduce && window.innerWidth > 1000) {
      notes.forEach(function (nt) {
        var b = nt.parentNode.getBoundingClientRect();
        var mid = b.top + b.height / 2 - vh / 2;
        nt.style.setProperty('--py', (-mid * +getComputedStyle(nt).getPropertyValue('--sp')).toFixed(1) + 'px');
      });
    }
    var cur = -1;
    secs.forEach(function (s, i) { if (s && s.getBoundingClientRect().top < vh * .4) cur = i; });
    links.forEach(function (a, i) { a.classList.toggle('is-here', i === cur); });
  }
  var ticking = false;
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; frame(); }); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  frame();
})();
