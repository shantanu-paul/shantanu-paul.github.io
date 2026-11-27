(function () {
  var root = document.documentElement;
  var themeToggle = document.getElementById("theme-toggle");
  var menuToggle = document.getElementById("menu-toggle");
  var navLinks = document.getElementById("nav-links");
  var printBtn = document.getElementById("print-cv");
  var yearEl = document.getElementById("year");

  if (yearEl) yearEl.textContent = String(new Date().getFullYear());

  // Theme: saved choice, else system preference
  var saved = null;
  try { saved = localStorage.getItem("theme"); } catch (e) {}
  var prefersDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  if (saved === "dark" || (!saved && prefersDark)) root.setAttribute("data-theme", "dark");

  if (themeToggle) {
    themeToggle.addEventListener("click", function () {
      var dark = root.getAttribute("data-theme") === "dark";
      if (dark) root.removeAttribute("data-theme");
      else root.setAttribute("data-theme", "dark");
      try { localStorage.setItem("theme", dark ? "light" : "dark"); } catch (e) {}
    });
  }

  // Mobile menu
  if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", function () {
      var open = menuToggle.getAttribute("aria-expanded") === "true";
      menuToggle.setAttribute("aria-expanded", String(!open));
      navLinks.classList.toggle("open", !open);
    });
    navLinks.querySelectorAll("a").forEach(function (a) {
      a.addEventListener("click", function () {
        menuToggle.setAttribute("aria-expanded", "false");
        navLinks.classList.remove("open");
      });
    });
  }

  if (printBtn) printBtn.addEventListener("click", function () { window.print(); });

  // Copy buttons with fallback for local file:// previews
  function copyText(text, onDone) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(onDone).catch(function () {
        fallbackCopy(text, onDone);
      });
    } else {
      fallbackCopy(text, onDone);
    }
  }

  function fallbackCopy(text, onDone) {
    var ta = document.createElement("textarea");
    ta.value = text;
    ta.setAttribute("readonly", "");
    ta.style.position = "fixed";
    ta.style.opacity = "0";
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand("copy"); onDone(); } catch (e) {}
    document.body.removeChild(ta);
  }

  document.querySelectorAll(".copy-btn").forEach(function (btn) {
    btn.addEventListener("click", function () {
      var text = btn.getAttribute("data-copy");
      if (!text) return;
      copyText(text, function () {
        var original = btn.textContent;
        btn.textContent = "Copied";
        setTimeout(function () { btn.textContent = original; }, 1600);
      });
    });
  });

  // Active nav link
  var sections = document.querySelectorAll("main section[id]");
  var items = document.querySelectorAll(".nav-links a");
  if ("IntersectionObserver" in window && sections.length) {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        var id = entry.target.id;
        items.forEach(function (a) {
          a.classList.toggle("active", a.getAttribute("href") === "#" + id);
        });
      });
    }, { rootMargin: "-30% 0px -60% 0px" });
    sections.forEach(function (s) { io.observe(s); });
  }

  // =========================================================
  // Interactive Multi-Design Hardware Waveform Viewer
  // =========================================================
  var wave = document.getElementById("wave");
  var readout = document.getElementById("wave-readout");
  var waveTitle = document.getElementById("wave-title");
  var waveCaption = document.getElementById("wave-caption");
  var sweepBtn = document.getElementById("wave-sweep");
  var modeBtns = document.querySelectorAll(".scope-btn[data-mode]");

  if (wave && readout) {
    var W = 960, X0 = 132, ROW = 46, TOP = 6, SPAN = W - X0, TOTAL_NS = 400;
    var H = TOP + ROW * 4;
    var WAVE_ORDER = ["apb-uart", "alu", "fsm", "cdc"];
    var reducedWaveMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var currentMode = "apb-uart";
    var currentRows = [];
    var sweepId = null;
    var autoSweepEnabled = !reducedWaveMotion;
    var sweepX = X0;

    function hi(r) { return TOP + r * ROW + 10; }
    function lo(r) { return TOP + r * ROW + ROW - 12; }
    function mid(r) { return (hi(r) + lo(r)) / 2; }

    function makeClockSegs(period) {
      var half = period / 2, x = X0, high = 0, segs = [];
      while (x < W) {
        var nx = Math.min(x + half, W);
        segs.push({ a: x, b: nx, v: high });
        high = high ? 0 : 1;
        x = nx;
      }
      return segs;
    }

    function buildDesign(mode) {
      if (mode === "apb-uart") {
        // APB write (0x55 = 01010101) followed by UART serial frame (LSB first: 0[start] 1 0 1 0 1 0 1 0 1[stop])
        var t0 = X0, t1 = X0 + 44, t2 = X0 + 88, t3 = X0 + 132;
        var bitW = 64;
        var bits = [0, 1, 0, 1, 0, 1, 0, 1, 0, 1];
        var uartSegs = [{ a: t0, b: t3, v: 1 }];
        var cur = t3;
        for (var i = 0; i < bits.length; i++) {
          var nb = Math.min(W, cur + bitW);
          if (cur < W) uartSegs.push({ a: cur, b: nb, v: bits[i] });
          cur = nb;
        }
        if (cur < W) uartSegs.push({ a: cur, b: W, v: 1 });

        return {
          title: "AMBA APB // UART TX WAVEFORM",
          caption: "APB write latching 0x55 ('U'), followed by UART serial frame transmission (Start, 8 data bits LSB-first, Stop).",
          rows: [
            { name: "pclk", type: "bit", segs: makeClockSegs(44) },
            { name: "psel", type: "bit", segs: [{ a: t0, b: t1, v: 0 }, { a: t1, b: t3, v: 1 }, { a: t3, b: W, v: 0 }] },
            {
              name: "apb_state", type: "bus", segs: [
                { a: t0, b: t1, label: "IDLE" },
                { a: t1, b: t2, label: "SETUP" },
                { a: t2, b: t3, label: "ACCESS (0x55)" },
                { a: t3, b: t3 + bitW, label: "START" },
                { a: t3 + bitW, b: Math.min(W, t3 + bitW * 9), label: "TX DATA [0x55]" },
                { a: Math.min(W, t3 + bitW * 9), b: W, label: "STOP / IDLE" }
              ]
            },
            { name: "uart_tx", type: "bit", segs: uartSegs }
          ]
        };
      }

      if (mode === "alu") {
        var step = 138;
        var b0 = X0, b1 = b0 + step, b2 = b1 + step, b3 = b2 + step, b4 = b3 + step, b5 = b4 + step;
        return {
          title: "RTL // 8-BIT ALU EXECUTION",
          caption: "Synchronous ALU cycling through arithmetic, logical, and shift operations with live operand and result decode.",
          rows: [
            { name: "clk", type: "bit", segs: makeClockSegs(69) },
            {
              name: "op[2:0]", type: "bus", segs: [
                { a: b0, b: b1, label: "ADD" },
                { a: b1, b: b2, label: "SUB" },
                { a: b2, b: b3, label: "AND" },
                { a: b3, b: b4, label: "XOR" },
                { a: b4, b: b5, label: "SHL" },
                { a: b5, b: W, label: "OR" }
              ]
            },
            {
              name: "a, b", type: "bus", segs: [
                { a: b0, b: b1, label: "12, 5" },
                { a: b1, b: b2, label: "18, 7" },
                { a: b2, b: b3, label: "0xF, 0xA" },
                { a: b3, b: b4, label: "0xC, 0x5" },
                { a: b4, b: b5, label: "0x03, 2" },
                { a: b5, b: W, label: "0x9, 0x4" }
              ]
            },
            {
              name: "result[7:0]", type: "bus", segs: [
                { a: b0, b: b1, label: "17 (0x11)" },
                { a: b1, b: b2, label: "11 (0x0B)" },
                { a: b2, b: b3, label: "0x0A" },
                { a: b3, b: b4, label: "0x09" },
                { a: b4, b: b5, label: "0x0C" },
                { a: b5, b: W, label: "0x0D" }
              ]
            }
          ]
        };
      }

      if (mode === "fsm") {
        var f0 = X0, f1 = X0 + 210, f2 = X0 + 350, f3 = X0 + 590, f4 = X0 + 730;
        return {
          title: "FSM // TRAFFIC LIGHT CONTROLLER",
          caption: "Finite-state machine responding to road sensor pulse and stepping cleanly through timed green/yellow states.",
          rows: [
            { name: "clk", type: "bit", segs: makeClockSegs(56) },
            { name: "ew_sensor", type: "bit", segs: [{ a: f0, b: X0 + 168, v: 0 }, { a: X0 + 168, b: X0 + 240, v: 1 }, { a: X0 + 240, b: W, v: 0 }] },
            {
              name: "state[1:0]", type: "bus", segs: [
                { a: f0, b: f1, label: "S_NS_GREEN" },
                { a: f1, b: f2, label: "S_NS_YELLOW" },
                { a: f2, b: f3, label: "S_EW_GREEN" },
                { a: f3, b: f4, label: "S_EW_YELLOW" },
                { a: f4, b: W, label: "S_NS_GREEN" }
              ]
            },
            { name: "ns_green", type: "bit", segs: [{ a: f0, b: f1, v: 1 }, { a: f1, b: f4, v: 0 }, { a: f4, b: W, v: 1 }] }
          ]
        };
      }

      // Default fallback: CDC FIFO
      var wPeriod = 48, rPeriod = 72;
      var graySeq = ["0000", "0001", "0011", "0010", "0110", "0111", "0101", "0100", "1100"];
      var bounds = [X0], pos = X0 + wPeriod * 0.5;
      while (pos < W - 36) { bounds.push(pos); pos += wPeriod * 2; }
      bounds.push(W);
      var graySegs = [];
      for (var g = 0; g < bounds.length - 1; g++) {
        graySegs.push({ a: bounds[g], b: bounds[g + 1], label: graySeq[g % graySeq.length] });
      }
      var firstWrite = bounds[1], rRise = X0 + rPeriod * 0.5, syncCnt = 0, dropX = W;
      while (rRise < W) {
        if (rRise > firstWrite + 6) {
          syncCnt++;
          if (syncCnt === 2) { dropX = rRise; break; }
        }
        rRise += rPeriod;
      }
      return {
        title: "CDC_FIFO // ASYNC POINTER CROSSING",
        caption: "Gray-coded write pointer crossing into an asynchronous read clock domain via a 2-FF synchronizer.",
        rows: [
          { name: "wclk", type: "bit", segs: makeClockSegs(wPeriod) },
          { name: "rclk", type: "bit", segs: makeClockSegs(rPeriod) },
          { name: "wptr_gray[3:0]", type: "bus", segs: graySegs },
          { name: "empty", type: "bit", segs: [{ a: X0, b: dropX, v: 1 }, { a: dropX, b: W, v: 0 }] }
        ]
      };
    }

    function renderWave(mode) {
      var design = buildDesign(mode);
      currentRows = design.rows;
      if (waveTitle) waveTitle.textContent = design.title;
      if (waveCaption) waveCaption.textContent = design.caption;

      var out = '<svg viewBox="0 0 ' + W + " " + H + '" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">';

      currentRows.forEach(function (row, r) {
        out += '<text class="w-label" x="0" y="' + (mid(r) + 4) + '">' + row.name + "</text>";
        out += '<line class="w-base" x1="' + X0 + '" x2="' + W + '" y1="' + (lo(r) + 6) + '" y2="' + (lo(r) + 6) + '"/>';

        if (row.type === "bit") {
          var d = "";
          row.segs.forEach(function (seg, idx) {
            var y = seg.v ? hi(r) : lo(r);
            d += (idx === 0 ? "M" + seg.a + "," + y : "V" + y) + "H" + seg.b;
          });
          out += '<path class="w-trace draw" pathLength="1" style="--d:' + (r * 0.14).toFixed(2) + 's" d="' + d + '"/>';
        } else {
          row.segs.forEach(function (seg, idx) {
            if (seg.b <= seg.a) return;
            var a = seg.a, b = seg.b, s = 5;
            var t = hi(r), m = mid(r), u = lo(r);
            var delay = (0.18 + ((a - X0) / SPAN) * 0.85).toFixed(2);
            var pts = idx === 0
              ? [a, t, b - s, t, b, m, b - s, u, a, u]
              : [a, m, a + s, t, b - s, t, b, m, b - s, u, a + s, u];
            if (idx === row.segs.length - 1) pts = [a, m, a + s, t, b, t, b, u, a + s, u];
            var p = "";
            for (var j = 0; j < pts.length; j += 2) p += pts[j] + "," + pts[j + 1] + " ";
            out += '<g class="fade" style="--d:' + delay + 's"><polygon class="w-bus" data-row="' + r + '" data-seg="' + idx + '" points="' + p + '"/>';
            if (b - a > 54) {
              out += '<text class="w-val" x="' + ((a + b) / 2) + '" y="' + (m + 4) + '">' + seg.label + "</text>";
            }
            out += "</g>";
          });
        }
      });

      out += '<line class="w-cursor" id="w-cursor" x1="' + X0 + '" x2="' + X0 + '" y1="0" y2="' + H + '" visibility="hidden"/>';
      currentRows.forEach(function (row, r) {
        if (row.type === "bit") {
          out += '<circle class="w-dot" id="w-dot-' + r + '" r="3" visibility="hidden"/>';
        }
      });

      wave.innerHTML = out + "</svg>";
    }

    function findSeg(segs, x) {
      for (var i = 0; i < segs.length; i++) {
        if (x >= segs[i].a && x <= segs[i].b) return { idx: i, seg: segs[i] };
      }
      return { idx: 0, seg: segs[0] };
    }

    function probeAt(svgX) {
      if (!currentRows.length) return;
      var x = Math.max(X0, Math.min(W, svgX));
      var tNs = Math.round(((x - X0) / SPAN) * TOTAL_NS);

      var cursor = document.getElementById("w-cursor");
      if (cursor) {
        cursor.setAttribute("x1", x);
        cursor.setAttribute("x2", x);
        cursor.setAttribute("visibility", "visible");
      }

      var hotMap = {};
      var readoutParts = ['<span>t = <strong>' + tNs + ' ns</strong></span>'];

      currentRows.forEach(function (row, r) {
        var found = findSeg(row.segs, x);
        if (row.type === "bit") {
          var val = found.seg ? found.seg.v : 0;
          var dot = document.getElementById("w-dot-" + r);
          if (dot) {
            dot.setAttribute("cx", x);
            dot.setAttribute("cy", val ? hi(r) : lo(r));
            dot.setAttribute("visibility", "visible");
          }
          readoutParts.push("<span>" + row.name + " = <strong>" + val + "</strong></span>");
        } else {
          hotMap[r] = found.idx;
          var lbl = found.seg ? found.seg.label : "";
          readoutParts.push("<span>" + row.name + ' = <span class="r-sig">' + lbl + "</span></span>");
        }
      });

      wave.querySelectorAll(".w-bus").forEach(function (el) {
        var rr = Number(el.getAttribute("data-row"));
        var ss = Number(el.getAttribute("data-seg"));
        el.classList.toggle("is-hot", hotMap[rr] === ss);
      });

      readout.innerHTML = readoutParts.join("");
    }

    function hideProbe() {
      var cursor = document.getElementById("w-cursor");
      if (cursor) cursor.setAttribute("visibility", "hidden");
      currentRows.forEach(function (row, r) {
        var dot = document.getElementById("w-dot-" + r);
        if (dot) dot.setAttribute("visibility", "hidden");
      });
      wave.querySelectorAll(".w-bus.is-hot").forEach(function (el) {
        el.classList.remove("is-hot");
      });
      readout.innerHTML = "<span>Move cursor across the waveform to probe signal values</span>";
    }

    function pointerToSvgX(clientX) {
      var svgEl = wave.querySelector("svg");
      var rect = (svgEl || wave).getBoundingClientRect();
      if (!rect.width) return X0;
      return ((clientX - rect.left) / rect.width) * W;
    }

    function pauseSweepLoop() {
      if (sweepId) {
        cancelAnimationFrame(sweepId);
        sweepId = null;
      }
    }

    function startSweepLoop() {
      if (sweepId || !autoSweepEnabled) return;
      sweepId = requestAnimationFrame(runSweep);
    }

    function setActiveModeBtn(mode) {
      modeBtns.forEach(function (b) {
        b.classList.toggle("active", b.getAttribute("data-mode") === mode);
      });
    }

    function runSweep() {
      sweepX += 2.2;
      if (sweepX > W) {
        sweepX = X0;
        var nextIdx = (WAVE_ORDER.indexOf(currentMode) + 1) % WAVE_ORDER.length;
        currentMode = WAVE_ORDER[nextIdx];
        setActiveModeBtn(currentMode);
        renderWave(currentMode);
      }
      probeAt(sweepX);
      sweepId = requestAnimationFrame(runSweep);
    }

    wave.addEventListener("pointermove", function (e) {
      pauseSweepLoop();
      probeAt(pointerToSvgX(e.clientX));
    });
    wave.addEventListener("pointerdown", function (e) {
      pauseSweepLoop();
      probeAt(pointerToSvgX(e.clientX));
    });
    wave.addEventListener("pointerleave", function () {
      if (autoSweepEnabled) startSweepLoop();
      else hideProbe();
    });

    modeBtns.forEach(function (btn) {
      btn.addEventListener("click", function () {
        pauseSweepLoop();
        currentMode = btn.getAttribute("data-mode");
        setActiveModeBtn(currentMode);
        renderWave(currentMode);
        sweepX = X0;
        if (autoSweepEnabled) startSweepLoop();
        else hideProbe();
      });
    });

    if (sweepBtn) {
      sweepBtn.setAttribute("aria-pressed", String(autoSweepEnabled));
      sweepBtn.addEventListener("click", function () {
        autoSweepEnabled = !autoSweepEnabled;
        sweepBtn.setAttribute("aria-pressed", String(autoSweepEnabled));
        if (autoSweepEnabled) {
          startSweepLoop();
        } else {
          pauseSweepLoop();
          hideProbe();
        }
      });
    }

    renderWave(currentMode);
    if (autoSweepEnabled) startSweepLoop();
  }

  // =========================================================
  // "Shantanu Paul" Particle Signature Effect
  // =========================================================
  var canvas = document.getElementById("particle-canvas");

  if (canvas && canvas.getContext) {
    var ctx = canvas.getContext("2d");
    var reducedMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    var particles = [];
    var pointer = { x: -9999, y: -9999, vx: 0, vy: 0, active: false };
    var sweepWave = { active: false, x: 0 };
    var cw = 0, ch = 0, dpr = 1;

    function initParticles() {
      var rect = canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      cw = Math.round(rect.width);
      ch = Math.round(rect.height);
      canvas.width = cw * dpr;
      canvas.height = ch * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      var off = document.createElement("canvas");
      off.width = cw;
      off.height = ch;
      var octx = off.getContext("2d");

      var fontSize = Math.max(36, Math.round(ch * 0.64));
      var fontSpec = function (sz) {
        return '800 ' + sz + 'px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif';
      };
      octx.font = fontSpec(fontSize);
      var maxTextW = cw * 0.9;
      var textW = octx.measureText("Shantanu Paul").width;
      if (textW > maxTextW && textW > 0) {
        fontSize = Math.max(28, Math.floor(fontSize * (maxTextW / textW)));
        octx.font = fontSpec(fontSize);
      }

      octx.fillStyle = "#ffffff";
      octx.textAlign = "center";
      octx.textBaseline = "middle";
      octx.fillText("Shantanu Paul", cw / 2, ch / 2);

      var data = octx.getImageData(0, 0, cw, ch).data;
      var step = cw < 460 ? 2 : 3;
      particles = [];

      var minX = cw, maxX = 0;
      for (var y = 0; y < ch; y += step) {
        for (var x = 0; x < cw; x += step) {
          if (data[(y * cw + x) * 4 + 3] > 105) {
            if (x < minX) minX = x;
            if (x > maxX) maxX = x;
            particles.push({
              hx: x,
              hy: y,
              x: x,
              y: y,
              vx: 0,
              vy: 0,
              size: (cw < 460 ? 1.15 : cw < 680 ? 1.45 : 1.75) + Math.random() * (cw < 460 ? 0.45 : 0.65),
              spring: 0.018 + Math.random() * 0.014,
              friction: 0.91 + Math.random() * 0.035,
              phase: Math.random() * Math.PI * 2,
              tRatio: 0
            });
          }
        }
      }

      var spanX = Math.max(1, maxX - minX);
      for (var i = 0; i < particles.length; i++) {
        particles[i].tRatio = (particles[i].hx - minX) / spanX;
      }
    }

    function triggerWave() {
      sweepWave.active = true;
      sweepWave.x = -40;
    }

    function tickParticles() {
      ctx.clearRect(0, 0, cw, ch);

      if (sweepWave.active) {
        sweepWave.x += Math.max(9, cw * 0.024);
        if (sweepWave.x > cw + 160) sweepWave.active = false;
      }

      var now = performance.now() * 0.0016;
      var radius = cw < 560 ? 88 : 128;
      var r2 = radius * radius;

      for (var i = 0; i < particles.length; i++) {
        var p = particles[i];

        if (!reducedMotion) {
          // Gentle organic drift so particles feel weightless rather than locked
          var sway = 0.65 + Math.max(0, p.tRatio - 0.65) * 4.5;
          var targetX = p.hx + Math.sin(now + p.phase) * sway;
          var targetY = p.hy + Math.cos(now * 0.85 + p.phase) * sway;

          // Fluid pointer repulsion + wake velocity + swirl
          if (pointer.active) {
            var dx = p.x - pointer.x;
            var dy = p.y - pointer.y;
            var dist2 = dx * dx + dy * dy;
            if (dist2 < r2 && dist2 > 0.01) {
              var dist = Math.sqrt(dist2);
              var falloff = 1 - dist / radius;
              var power = falloff * falloff * 11.5;
              var nx = dx / dist;
              var ny = dy / dist;
              p.vx += nx * power + (-ny) * power * 0.45 + pointer.vx * falloff * 0.42 + (Math.random() - 0.5) * falloff * 1.8;
              p.vy += ny * power + nx * power * 0.45 + pointer.vy * falloff * 0.42 + (Math.random() - 0.5) * falloff * 1.8;
            }
          }

          // Click disintegration wave
          if (sweepWave.active) {
            var wDist = Math.abs(p.hx - sweepWave.x);
            if (wDist < 72) {
              var wForce = (1 - wDist / 72) * 5.2;
              p.vx += wForce * (0.7 + Math.random() * 1.1);
              p.vy += (Math.random() - 0.5) * wForce * 2.8;
            }
          }

          // Soft per-particle spring return with fluid damping
          p.vx += (targetX - p.x) * p.spring;
          p.vy += (targetY - p.y) * p.spring;
          p.vx *= p.friction;
          p.vy *= p.friction;
          p.x += p.vx;
          p.y += p.vy;
        }

        var disp = Math.abs(p.x - p.hx) + Math.abs(p.y - p.hy);
        if (disp > 5) {
          var alpha = Math.max(0.28, 1 - disp / 210);
          ctx.fillStyle = "rgba(63, 212, 160, " + alpha.toFixed(2) + ")";
        } else {
          ctx.fillStyle = "rgba(248, 250, 252, 0.92)";
        }

        ctx.fillRect(p.x, p.y, p.size, p.size);
      }

      pointer.vx *= 0.8;
      pointer.vy *= 0.8;

      if (!reducedMotion) requestAnimationFrame(tickParticles);
    }

    canvas.addEventListener("pointermove", function (e) {
      var rect = canvas.getBoundingClientRect();
      var nx = e.clientX - rect.left;
      var ny = e.clientY - rect.top;
      if (pointer.active) {
        pointer.vx = Math.max(-24, Math.min(24, nx - pointer.x));
        pointer.vy = Math.max(-24, Math.min(24, ny - pointer.y));
      }
      pointer.x = nx;
      pointer.y = ny;
      pointer.active = true;
    });

    canvas.addEventListener("pointerleave", function () {
      pointer.active = false;
      pointer.vx = 0;
      pointer.vy = 0;
    });

    canvas.addEventListener("click", function () {
      if (!reducedMotion) triggerWave();
    });

    var resizeTimer = null;
    window.addEventListener("resize", function () {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(function () {
        initParticles();
        if (reducedMotion) tickParticles();
      }, 150);
    });

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(function () {
        initParticles();
        tickParticles();
      });
    } else {
      initParticles();
      tickParticles();
    }
  }
})();
