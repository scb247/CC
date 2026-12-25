/* Crop Circle holding page: a night field that flattens into a glowing formation. */
(function () {
  var root = document.querySelector('[data-holding-page]');
  if (!root) return;

  /* ---------- team login ---------- */
  var dialog = root.querySelector('dialog');
  if (dialog && dialog.showModal) {
    var open = root.querySelector('[data-open-login]');
    var close = dialog.querySelector('[data-close-login]');
    open.addEventListener('click', function () { dialog.showModal(); });
    close.addEventListener('click', function () { dialog.close(); });
    dialog.addEventListener('click', function (e) { if (e.target === dialog) dialog.close(); });
    if (dialog.hasAttribute('data-has-error')) dialog.showModal();
  }

  /* ---------- field ---------- */
  var canvas = root.querySelector('canvas');
  var stage = root.querySelector('.hp-stage');
  var ctx = canvas && canvas.getContext('2d');
  if (!ctx) return;

  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var TAU = Math.PI * 2;
  var DRAW_MS = 4200; /* the formation draws once, then holds still */
  var W, H, dpr, base, stalks, order, drawn, start, raf, played = false, hot = [];
  var ARMS = [];
  for (var a = 0; a < 6; a++) {
    var t = (a / 6) * TAU + 0.26;
    ARMS.push([t, 1.27, 0.15], [t + 0.17, 1.5, 0.085], [t + 0.3, 1.67, 0.055], [t + 0.4, 1.79, 0.035]);
  }

  /* repeatable jitter, so a resize gives the same field */
  function rand(seed) {
    return function () {
      seed = (seed + 0x6d2b79f5) | 0;
      var r = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      r = (r + Math.imul(r ^ (r >>> 7), 61 | r)) ^ r;
      return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* u,v in field units. Returns [reveal 0..1, stalk angle] or null when the crop is still standing. */
  function formation(u, v) {
    var r = Math.hypot(u, v);
    var th = Math.atan2(v, u);
    var sweep = ((th + TAU + 1.2) % TAU) / TAU;
    if (r > 0.93 && r < 1.055) return [sweep * 0.5, th + Math.PI / 2];
    if (r > 0.845 && r < 0.88) return [0.18 + (1 - sweep) * 0.4, th - Math.PI / 2];
    for (var i = 0; i < ARMS.length; i++) {
      var A = ARMS[i];
      var du = u - Math.cos(A[0]) * A[1], dv = v - Math.sin(A[0]) * A[1];
      var d = Math.hypot(du, dv);
      if (d < A[2] && !(i % 4 === 0 && d > A[2] * 0.5 && d < A[2] * 0.7)) {
        return [0.5 + (i % 4) * 0.11 + Math.floor(i / 4) * 0.022, Math.atan2(dv, du) + Math.PI / 2];
      }
    }
    return null;
  }

  function build() {
    var box = root.getBoundingClientRect();
    W = Math.round(box.width); H = Math.round(box.height);
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr; canvas.height = H * dpr;

    var logo = stage.firstElementChild.getBoundingClientRect();
    var cx = W / 2, cy = stage.offsetHeight / 2 + 4;
    var R = Math.max(logo.width * 0.74, Math.min(stage.offsetHeight * 0.66, W * 0.4));
    R = Math.min(R, W * 0.46);
    var tilt = 0.6;
    var rnd = rand(7), dx = 6.4, dy = 5;
    stalks = [];
    for (var y = -4; y < H + 8; y += dy) {
      for (var x = -4; x < W + 8; x += dx) {
        var px = x + (rnd() - 0.5) * dx * 1.2, py = y + (rnd() - 0.5) * dy * 1.2;
        var f = formation((px - cx) / R, (py - cy) / (R * tilt));
        var j = rnd();
        if (f) {
          var ang = f[1] + (j - 0.5) * 0.5, len = 6 + rnd() * 4;
          stalks.push({ x: px, y: py, dx: Math.cos(ang) * len, dy: Math.sin(ang) * len * tilt, t: f[0] + j * 0.05, k: j });
        } else {
          stalks.push({ x: px, y: py, dx: (rnd() - 0.5) * 2.4, dy: -(3 + rnd() * 3.5), t: -1, k: j });
        }
      }
    }
    order = stalks.filter(function (s) { return s.t >= 0; }).sort(function (p, q) { return p.t - q.t; });
    base = document.createElement('canvas');
    base.width = canvas.width; base.height = canvas.height;
    var b = base.getContext('2d');
    b.scale(dpr, dpr);
    var dim = ['#0d1d12', '#11281a', '#163421'];
    for (var c = 0; c < 3; c++) {
      strokes(b, stalks.filter(function (s) { return Math.floor(s.k * 3) === c; }), dim[c], 1, true);
    }
    drawn = 0;
  }

  function strokes(c, list, colour, width, standing) {
    if (!list.length) return;
    c.beginPath();
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (standing && s.t >= 0) { c.moveTo(s.x, s.y); c.lineTo(s.x + (s.k - 0.5) * 2, s.y - 4.5); }
      else { c.moveTo(s.x - s.dx / 2, s.y - s.dy / 2); c.lineTo(s.x + s.dx / 2, s.y + s.dy / 2); }
    }
    c.strokeStyle = colour; c.lineWidth = width; c.lineCap = 'round'; c.stroke();
  }

  /* settled stalks are baked into the base layer, so each frame only draws what changed */
  function settle(upto) {
    var from = drawn;
    while (drawn < order.length && order[drawn].t <= upto) drawn++;
    if (drawn === from) return;
    var b = base.getContext('2d'), list = order.slice(from, drawn);
    strokes(b, list.filter(function (s) { return s.k < 0.45; }), '#067a31', 1.2);
    strokes(b, list.filter(function (s) { return s.k >= 0.45; }), '#07b83e', 1.3);
  }

  function paint(front) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(base, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (front !== undefined) {
      var lead = [];
      for (var i = drawn - 1; i >= 0 && order[i].t > front - 0.045; i--) lead.push(order[i]);
      strokes(ctx, lead, 'rgba(120,255,160,.22)', 6);
      strokes(ctx, lead, '#d6ffe1', 1.6);
    }
    if (hot.length) {
      var lv = [[], [], [], []];
      hot.forEach(function (s) { lv[Math.min(3, Math.floor(s.h * 4))].push(s); });
      strokes(ctx, lv[0], 'rgba(7,209,69,.25)', 1.1);
      strokes(ctx, lv[1], 'rgba(7,209,69,.5)', 1.2);
      strokes(ctx, lv[2], 'rgba(7,209,69,.8)', 1.3);
      strokes(ctx, lv[3], '#6dffa0', 1.4);
    }
  }

  function frame(now) {
    raf = 0;
    if (!start) start = now;
    var p = Math.min(1, (now - start) / DRAW_MS), busy = false;
    if (!played) {
      var front = p * 1.15;
      settle(front);
      paint(front);
      if (p >= 1) { settle(9); played = true; paint(); } else busy = true;
    }
    if (hot.length) {
      hot = hot.filter(function (s) { s.h -= 0.014; return s.h > 0; });
      paint(played ? undefined : p * 1.15);
      busy = busy || hot.length > 0;
    }
    if (busy) wake();
  }
  function wake() { if (!raf) raf = requestAnimationFrame(frame); }

  /* moving a pointer over the field charges the crop, like light on glow thread */
  root.addEventListener('pointermove', function (e) {
    if (reduce.matches || !played) return;
    var box = root.getBoundingClientRect(), x = e.clientX - box.left, y = e.clientY - box.top;
    for (var i = 0; i < stalks.length; i++) {
      var s = stalks[i], ax = s.x - x, ay = (s.y - y) / 0.6;
      if (ax > 80 || ax < -80 || ay > 80 || ay < -80) continue;
      var h = 1 - Math.sqrt(ax * ax + ay * ay) / 80;
      if (h <= 0) continue;
      if (!(s.h > 0)) hot.push(s);
      s.h = Math.max(s.h > 0 ? s.h : 0, h);
    }
    wake();
  }, { passive: true });

  function still() { settle(9); played = true; hot = []; paint(); }

  build();
  if (reduce.matches || root.hasAttribute('data-still')) still(); else wake();

  var timer, lastW = W, lastH = H;
  new ResizeObserver(function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      var box = root.getBoundingClientRect();
      if (Math.round(box.width) === lastW && Math.abs(box.height - lastH) < 2) return;
      build(); lastW = W; lastH = H; still();
    }, 120);
  }).observe(root);
})();
