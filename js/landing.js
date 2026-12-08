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
      // пометки карандашом на странице: обводка подписи, стрелка к фото, штрихи на полях
      var ring = [], a0 = -2.7;
      for (var i = 0; i <= 18; i++) { var t = a0 + (Math.PI * 2 + .5) * i / 18; ring.push([w * (.42 + Math.cos(t) * .35 * (1 + i / 200)), h * (.47 + Math.sin(t) * .06)]); }
      var arr = [[w * .86, h * .18], [w * .9, h * .32], [w * .84, h * .45], [w * .76, h * .53]];
      var ex = w * .76, ey = h * .53, dx = ex - w * .84, dy = ey - h * .45, dl = Math.hypot(dx, dy), L = Math.min(w, h) * .05;
      dx /= dl; dy /= dl;
      function wing(sg) { var c = Math.cos(sg * 2.6), sn = Math.sin(sg * 2.6); return [ex + (dx * c - dy * sn) * L, ey + (dx * sn + dy * c) * L]; }
      var head = [wing(1), [ex, ey], wing(-1)];
      var bars = [];
      for (var j = 0; j < 3; j++) bars.push([smooth([[w * (.14 + j * .035), h * .17], [w * (.145 + j * .035), h * .25]], R, 1), 1.7]);
      return [[smooth(ring, R, 1.2), 1.5], [smooth(arr, R, 1.5), 1.5], [poly(head), 1.5]].concat(bars);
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
    sks.forEach(function (s) { if (s.closest('.sheet--last')) s.classList.add('is-drawn'); else io.observe(s); });
  } else {
    sks.forEach(function (s) { s.classList.add('is-drawn'); });
  }


  // --- оторванная бумага: неровные края, у разорванных сторон виден белый слой
  function edge(x0, y0, x1, y1, ripped, R, nx, ny) {
    var len = Math.hypot(x1 - x0, y1 - y0), pts = [], fib = [];
    var step = ripped ? 5 + R() * 5 : 26 + R() * 30, n = Math.max(2, Math.round(len / step));
    var amp = ripped ? 2.6 : .7, drift = 0;
    for (var i = 0; i < n; i++) {
      var t = i / n;
      drift += (R() - .5) * (ripped ? 2.2 : .5); drift = Math.max(-amp * 2, Math.min(amp * 2, drift));
      var off = ripped ? drift + (R() - .5) * amp + (R() < .07 ? -(3 + R() * 4) : 0) : (R() - .5) * amp;
      var x = x0 + (x1 - x0) * t, y = y0 + (y1 - y0) * t;
      // inward = отрицательный сдвиг по нормали, режем чуть внутрь бумаги
      pts.push([x + nx * (off - amp * 2), y + ny * (off - amp * 2)]);
      fib.push([x + nx * (off - amp * 2 + (ripped ? 1.8 + R() * 1.6 : 0)), y + ny * (off - amp * 2 + (ripped ? 1.8 + R() * 1.6 : 0))]);
    }
    return [pts, fib];
  }
  function tear(el) {
    var inn = el.querySelector(':scope > .tp__in'); if (!inn) return;
    var w = inn.offsetWidth, h = inn.offsetHeight; if (!w || !h) return;
    var R = rng(+el.dataset.tseed || 3);
    var rip = [R() < .5, R() < .7, R() < .5, R() < .7]; // верх, право, низ, лево
    if (!rip[0] && !rip[1] && !rip[2] && !rip[3]) rip[1] = true;
    var e = [
      edge(0, 0, w, 0, rip[0], R, 0, -1),
      edge(w, 0, w, h, rip[1], R, 1, 0),
      edge(w, h, 0, h, rip[2], R, 0, 1),
      edge(0, h, 0, 0, rip[3], R, -1, 0)
    ];
    function poly2(k) {
      var all = []; e.forEach(function (q) { all = all.concat(q[k]); });
      return 'polygon(' + all.map(function (p) { return p[0].toFixed(1) + 'px ' + p[1].toFixed(1) + 'px'; }).join(',') + ')';
    }
    el.style.setProperty('--cut', poly2(0));
    el.style.setProperty('--fiber', poly2(1));
  }
  var tps = [].slice.call(document.querySelectorAll('.tp'));
  function tearAll() { tps.forEach(tear); }
  tearAll();
  window.addEventListener('load', tearAll);
  var trt; window.addEventListener('resize', function () { clearTimeout(trt); trt = setTimeout(tearAll, 150); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(tearAll);

  // --- цветные мелки: случайные каракули вокруг текста, как на листе для набросков
  var INKS = [
    ['#2F5BD3', 9], ['#E0352B', 7], ['#F09A9F', 7], ['#F2CC2E', 7], ['#1E9A4C', 6],
    ['#1B1B1B', 6], ['#27B0A0', 4], ['#F07A2B', 4], ['#4A3FA8', 3]
  ];
  var KINDS = [['bars', 22], ['star', 10], ['loop', 14], ['arc', 14], ['hatch', 12], ['squiggle', 8], ['dashes', 8], ['scrib', 4]];
  var BIGS = [['arc', 5], ['hatch', 3], ['loop', 2], ['rays', 1]];
  function pick(list, R) {
    var sum = 0, i; for (i = 0; i < list.length; i++) sum += list[i][1];
    var x = R() * sum; for (i = 0; i < list.length; i++) { x -= list[i][1]; if (x <= 0) return list[i][0]; }
    return list[0][0];
  }
  function poly(pts) { return 'M' + pts.map(function (p) { return p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join('L'); }
  function rot(pts, a) { var c = Math.cos(a), s = Math.sin(a); return pts.map(function (p) { return [p[0] * c - p[1] * s, p[0] * s + p[1] * c]; }); }

  // каждая форма рисуется вокруг точки 0,0 в квадрате размера s
  var MARKS = {
    hatch: function (s, R) { // закрашенное мелком пятно: штрихи туда-обратно, два слоя
      var a = s / 2, b = a * (.3 + R() * .45), sp = Math.max(2.4, s / 26), base = R() * Math.PI, out = [];
      for (var pass = 0; pass < 2; pass++) {
        var pts = [], up = true;
        for (var x = -a; x <= a; x += sp * (.7 + R() * .6)) {
          var ym = b * Math.sqrt(Math.max(0, 1 - (x / a) * (x / a)));
          pts.push([x + (R() - .5) * sp * 1.4, (up ? -ym : ym) * (.8 + R() * .3)]); up = !up;
        }
        out.push([poly(rot(pts, base + pass * (.35 + R() * .4))), Math.min(9, 2 + s / 24) * (pass ? .8 : 1), true]);
      }
      return out;
    },
    scrib: function (s, R) { // плотный каракулевый клубок
      var pts = [], t = 0, a = s / 2, b = a * (.45 + R() * .4), cx = 0, cy = 0;
      for (var i = 0; i < 70; i++) {
        t += .7 + R() * .6; cx += (R() - .5) * a * .12; cy += (R() - .5) * b * .12;
        cx = Math.max(-a * .5, Math.min(a * .5, cx)); cy = Math.max(-b * .5, Math.min(b * .5, cy));
        var rr = .35 + R() * .5; pts.push([cx + Math.cos(t) * a * rr, cy + Math.sin(t) * b * rr]);
      }
      return [[smooth(rot(pts, R() * Math.PI), R, 1), 1.4 + R() * 1.2]];
    },
    arc: function (s, R) { // длинная плавная дуга
      var pts = [], bend = (R() - .5) * s * .9;
      for (var i = 0; i <= 8; i++) { var t = i / 8; pts.push([-s * .75 + s * 1.5 * t, Math.sin(t * Math.PI) * bend + (R() - .5) * 3]); }
      return [[smooth(rot(pts, (R() - .5) * 1.6), R, 1), 2.2 + R() * 2.5, true]];
    },
    loop: function (s, R) { // незамкнутый овал
      var a = s / 2, b = a * (.35 + R() * .6), a0 = R() * 6, pts = [];
      for (var i = 0; i <= 20; i++) { var t = a0 + (Math.PI * 2 + .45) * i / 20, k = 1 + (R() - .5) * .08; pts.push([Math.cos(t) * a * k, Math.sin(t) * b * k]); }
      return [[smooth(rot(pts, R() * Math.PI), R, 1), 1.3 + R() * 1.4]];
    },
    tangle: function (s, R) { // клубок
      var pts = [], t = 0, r = s / 2;
      for (var i = 0; i < 34; i++) { t += .5 + R() * .9; var rr = r * (.35 + R() * .65); pts.push([Math.cos(t) * rr, Math.sin(t) * rr * .8]); }
      return [[smooth(pts, R, 1), 1.1 + R() * .9]];
    },
    squiggle: function (s, R) { // волна
      var pts = [], n = 10, amp = s * (.05 + R() * .1), f = 1 + R() * 2;
      for (var i = 0; i <= n; i++) pts.push([-s / 2 + s * i / n, Math.sin(i / n * Math.PI * f * 2) * amp]);
      return [[smooth(rot(pts, (R() - .5) * 1.4), R, 1), 1.4 + R() * 1.8]];
    },
    dashes: function (s, R) { // несколько коротких параллельных штрихов
      var out = [], n = 3 + Math.floor(R() * 5), a = (R() - .5) * 1.2, len = s * .35;
      for (var i = 0; i < n; i++) {
        var x = -s / 2 + s * i / n, y = (R() - .5) * s * .15;
        out.push([poly(rot([[x, y - len / 2], [x + len * .25, y + len / 2]], a)), 1.4 + R() * 1.6]);
      }
      return out;
    },
    zig: function (s, R) { // зубчики
      var pts = [], n = 5 + Math.floor(R() * 5), h = s * .18;
      for (var i = 0; i <= n; i++) pts.push([-s / 2 + s * i / n, (i % 2 ? -h : h) + (R() - .5) * h * .4]);
      return [[poly(rot(pts, (R() - .5) * .8)), 1.2 + R() * 1]];
    },
    xx: function (s, R) { // крестики
      var out = [], n = 1 + Math.floor(R() * 3), c = s * .16;
      for (var i = 0; i < n; i++) {
        var x = (i - (n - 1) / 2) * c * 2.6, y = (R() - .5) * c;
        out.push([poly([[x - c, y - c], [x + c, y + c]]), 1.5]); out.push([poly([[x + c, y - c], [x - c, y + c]]), 1.5]);
      }
      return out;
    },
    rays: function (s, R) { // лучи веером
      var out = [], n = 6 + Math.floor(R() * 5), base = R() * Math.PI * 2, spread = 1.4 + R() * .8;
      for (var i = 0; i < n; i++) {
        var t = base + spread * (i / (n - 1) - .5), r0 = s * .12, r1 = s * (.4 + R() * .12);
        var p0 = [Math.cos(t) * r0, Math.sin(t) * r0], p1 = [Math.cos(t) * r1, Math.sin(t) * r1];
        out.push([smooth([p0, [(p0[0] + p1[0]) / 2 + (R() - .5) * 4, (p0[1] + p1[1]) / 2 + (R() - .5) * 4], p1], R, 1), Math.min(4.5, 1.8 + s / 60), true]);
      }
      return out;
    },
    bars: function (s, R) { // пометки на полях: ||| мелком
      var out = [], n = 2 + Math.floor(R() * 3), h = s * .45, gap = Math.max(4, s * .12);
      for (var i = 0; i < n; i++) { var x = (i - (n - 1) / 2) * gap; out.push([poly([[x + (R() - .5) * 2, -h / 2], [x + (R() - .5) * 3, h / 2]]), 2.4 + R() * 1.6, true]); }
      return out;
    },
    star: function (s, R) { // звёздочка
      var out = [], n = 3 + Math.floor(R() * 2), r = s * .32, a0 = R() * 3;
      for (var i = 0; i < n; i++) { var t = a0 + Math.PI * i / n; out.push([poly([[-Math.cos(t) * r, -Math.sin(t) * r], [Math.cos(t) * r * (.9 + R() * .2), Math.sin(t) * r]]), 1.3]); }
      return out;
    },
    grid: function (s, R) { // маленькая сетка
      var out = [], n = 3 + Math.floor(R() * 3), c = s * .35, a = (R() - .5) * .8, i;
      for (i = 0; i <= n; i++) {
        var k = -c + 2 * c * i / n;
        out.push([poly(rot([[k, -c], [k + (R() - .5) * 2, c]], a)), 1.1]);
        out.push([poly(rot([[-c, k], [c, k + (R() - .5) * 2]], a)), 1.1]);
      }
      return out;
    }
  };

  var KEEP = 'h1, h2, p, blockquote, .btn, .counter, .receipt-wrap, .note, .pic, .cell__n, .story__k, .big__k, .big__t, .mbtn, .tag';
  function scatter(host) {
    var old = host.querySelector(':scope > svg.scatter'); if (old) host.removeChild(old);
    var box = host.getBoundingClientRect(), W = box.width, H = box.height;
    if (!W || !H) return;
    var R = rng(+host.dataset.seed || 7), small = W < 700;
    var n = Math.round((+host.dataset.n || 12) * (small ? .55 : 1)), big = +host.dataset.big || 0;
    var keeps = [].slice.call(host.querySelectorAll(KEEP)).filter(function (e) { return !e.closest('.scatter'); }).map(function (e) {
      var r = e.getBoundingClientRect(); return { l: r.left - box.left - 10, t: r.top - box.top - 10, r: r.right - box.left + 10, b: r.bottom - box.top + 10 };
    });
    var no = (host.dataset.no || '').split(' ');
    var kinds = KINDS.filter(function (k) { return no.indexOf(k[0]) < 0; });
    var placed = [];
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'scatter'); svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('viewBox', '0 0 ' + W.toFixed(0) + ' ' + H.toFixed(0));
    var k = 0;
    for (var i = 0; i < n; i++) {
      var size = i < big ? (small ? 100 : 170) + R() * (small ? 60 : 120) : (R() < .2 ? 50 + R() * 60 : 16 + R() * 34);
      var kind = i < big ? pick(BIGS, R) : pick(kinds, R);
      var ok = false, x, y, tries = 0;
      while (!ok && tries++ < 40) {
        if (placed.length && R() < .2) {
          var q = placed[Math.floor(R() * placed.length)], qs = (q.r - q.l) / 2 + size;
          x = (q.l + q.r) / 2 + (R() - .5) * qs * 2; y = (q.t + q.b) / 2 + (R() - .5) * qs * 2;
          x = Math.max(size / 2, Math.min(W - size / 2, x)); y = Math.max(size / 2, Math.min(H - size / 2, y));
        } else { x = size / 2 + R() * Math.max(1, W - size); y = size / 2 + R() * Math.max(1, H - size); }
        var me = { l: x - size / 2, t: y - size / 2, r: x + size / 2, b: y + size / 2 };
        ok = keeps.every(function (q) { return me.r < q.l || me.l > q.r || me.b < q.t || me.t > q.b; }) &&
             placed.every(function (q) { var o = Math.min(me.r, q.r) - Math.max(me.l, q.l), v = Math.min(me.b, q.b) - Math.max(me.t, q.t); return o <= 0 || v <= 0 || o * v < .35 * Math.min((me.r - me.l) * (me.b - me.t), (q.r - q.l) * (q.b - q.t)); });
        if (ok) placed.push(me);
      }
      if (!ok) continue;
      var col = pick(INKS, R), g = document.createElementNS(NS, 'g'), wax = false;
      g.setAttribute('transform', 'translate(' + x.toFixed(1) + ' ' + y.toFixed(1) + ')');
      MARKS[kind](size, R).forEach(function (m) {
        var p = document.createElementNS(NS, 'path');
        p.setAttribute('d', m[0]); p.setAttribute('pathLength', '1');
        p.style.stroke = col; p.style.strokeWidth = m[1];
        if (m[2]) wax = true;
        p.style.transitionDelay = (k * .05).toFixed(2) + 's';
        g.appendChild(p);
      });
      g.setAttribute('class', wax ? 'wax' : 'pen');
      svg.appendChild(g); k++;
    }
    host.insertBefore(svg, host.firstChild);
    if (host.classList.contains('scat-on')) svg.classList.add('is-drawn');
  }
  var scats = [].slice.call(document.querySelectorAll('.scat'));
  function scatterAll() { scats.forEach(scatter); }
  // ждём шрифты и картинки, чтобы знать, где текст
  (document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(function () { setTimeout(scatterAll, 50); });
  window.addEventListener('load', scatterAll);
  var srt; window.addEventListener('resize', function () { clearTimeout(srt); srt = setTimeout(scatterAll, 250); });
  if ('IntersectionObserver' in window) {
    var sio = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('scat-on');
          var sv = e.target.querySelector(':scope > svg.scatter'); if (sv) sv.classList.add('is-drawn');
          sio.unobserve(e.target);
        }
      });
    }, { threshold: .15 });
    scats.forEach(function (s) { sio.observe(s); });
  } else scats.forEach(function (s) { s.classList.add('scat-on'); });

  // --- счётчик в чеке
  var PRICE = 100, n = 1, MAX = 30;
  if (document.getElementById('cnt')) (function () {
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
  })();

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
  var bar = document.querySelector('.story__bar i');
  var notes = [].slice.call(document.querySelectorAll('.note'));
    var links = [].slice.call(document.querySelectorAll('.bar__nav a'));
  var secs = links.map(function (a) { return document.querySelector(a.getAttribute('href')); });
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  function ease(t) { return 1 - Math.pow(1 - t, 3); }
  var sps = notes.map(function (nt) { return +getComputedStyle(nt).getPropertyValue('--sp') || 0; });
  var lastP = -1;
  function frame() {
    // сначала только читаем размеры, потом только пишем стили: без лишних пересчётов раскладки
    var vh = window.innerHeight, wide = window.innerWidth > 1000;
    var sr = story ? story.getBoundingClientRect() : null;
    var nb = (!reduce && wide && notes.length) ? notes[0].parentNode.getBoundingClientRect() : null;
    var tops = secs.map(function (s) { return s ? s.getBoundingClientRect().top : 1e9; });

    if (sr && sr.top < vh && sr.bottom > 0) {
      var p = Math.max(0, Math.min(1, -sr.top / (sr.height - vh)));
      if (Math.abs(p - lastP) > .0005) {
        lastP = p;
        var n = sheets.length;
        sheets.forEach(function (sh, i) {
          var t = Math.max(0, Math.min(1, p * (n + .4) - i));
          if (reduce) t = p > i / n ? 1 : 0;
          sh.style.transform = 'translate(calc(-50% + var(--x)), calc(-50% + var(--y) + ' + ((1 - ease(t)) * 110).toFixed(2) + 'vh)) rotate(var(--r))';
        });
        bar.style.transform = 'scaleX(' + p.toFixed(3) + ')';
      }
    }
    if (nb && nb.top < vh && nb.bottom > 0) {
      var mid = nb.top + nb.height / 2 - vh / 2;
      notes.forEach(function (nt, i) { nt.style.transform = 'translateY(' + (-mid * sps[i]).toFixed(1) + 'px) rotate(var(--r))'; });
    }
    var cur = -1;
    tops.forEach(function (t, i) { if (t < vh * .4) cur = i; });
    links.forEach(function (a, i) { a.classList.toggle('is-here', i === cur); });
  }
  var ticking = false;
  function onScroll() { if (!ticking) { ticking = true; requestAnimationFrame(function () { ticking = false; frame(); }); } }
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  frame();
})();
