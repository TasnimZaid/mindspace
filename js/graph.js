// Knowledge graph: a small force-directed layout drawn on canvas.
// Drag notes, drag the paper to pan, scroll to zoom, click a note to open it.

const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

export class Graph {
  constructor(canvas, { onOpen, onHover, tooltip }) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.onOpen = onOpen;
    this.onHover = onHover;
    this.tooltip = tooltip;
    this.nodes = [];
    this.edges = [];
    this.byId = new Map();
    this.scale = 1;
    this.tx = 0;
    this.ty = 0;
    this.alpha = 1;
    this.hover = null;
    this.focusSet = null;
    this.highlightGroup = null;
    this.raf = 0;
    this.dpr = Math.max(1, window.devicePixelRatio || 1);
    this.colors = {};
    this.readColors();
    this.bind();
    this.ro = new ResizeObserver(() => this.resize());
    this.ro.observe(canvas.parentElement);
  }

  readColors() {
    const cs = getComputedStyle(document.documentElement);
    const v = (n) => cs.getPropertyValue(n).trim();
    this.colors = {
      paper: v('--paper'), ink: v('--ink'), graphite: v('--graphite'), rule: v('--rule'),
      ballpoint: v('--ballpoint'), hl: v('--hl'), grid: v('--grid'),
    };
  }

  resize() {
    const r = this.canvas.parentElement.getBoundingClientRect();
    this.w = r.width;
    this.h = r.height;
    this.canvas.width = Math.round(r.width * this.dpr);
    this.canvas.height = Math.round(r.height * this.dpr);
    this.canvas.style.width = `${r.width}px`;
    this.canvas.style.height = `${r.height}px`;
    if (!this.fitted && this.nodes.length) this.fit();
    this.draw();
  }

  setData(nodes, edges) {
    const old = this.byId;
    this.nodes = nodes.map((n, i) => {
      const prev = old.get(n.id);
      const a = (i / Math.max(1, nodes.length)) * Math.PI * 2;
      const rad = 140 + (i % 5) * 30;
      return { ...n, x: prev?.x ?? Math.cos(a) * rad, y: prev?.y ?? Math.sin(a) * rad, vx: 0, vy: 0, fixed: false };
    });
    this.byId = new Map(this.nodes.map((n) => [n.id, n]));
    this.edges = edges.filter((e) => this.byId.has(e.s) && this.byId.has(e.t)).map((e) => ({ ...e, a: this.byId.get(e.s), b: this.byId.get(e.t) }));
    this.neighbors = new Map(this.nodes.map((n) => [n.id, new Set()]));
    for (const e of this.edges) {
      if (e.kind === 'suggest') continue;
      this.neighbors.get(e.s).add(e.t);
      this.neighbors.get(e.t).add(e.s);
    }
    this.alpha = 1;
    if (reduceMotion) {
      for (let i = 0; i < 320; i++) this.tick();
      this.alpha = 0;
      this.fit();
      this.draw();
    } else {
      this.settledFit = false;
      this.fit();
      this.loop();
    }
  }

  tick() {
    const N = this.nodes;
    const k = this.alpha;
    for (let i = 0; i < N.length; i++) {
      const a = N[i];
      for (let j = i + 1; j < N.length; j++) {
        const b = N[j];
        let dx = a.x - b.x;
        let dy = a.y - b.y;
        let d2 = dx * dx + dy * dy;
        if (d2 < 1) {
          dx = Math.random() - 0.5;
          dy = Math.random() - 0.5;
          d2 = 1;
        }
        if (d2 > 640000) continue;
        const f = (9000 * k) / d2;
        const d = Math.sqrt(d2);
        const minD = a.r + b.r + 34;
        if (d < minD) {
          // Collision: nudge overlapping nodes apart directly.
          const push = ((minD - d) / d) * 0.25;
          if (!a.fixed) { a.x += dx * push; a.y += dy * push; }
          if (!b.fixed) { b.x -= dx * push; b.y -= dy * push; }
        }
        const fx = (dx / d) * f;
        const fy = (dy / d) * f;
        a.vx += fx; a.vy += fy;
        b.vx -= fx; b.vy -= fy;
      }
    }
    for (const e of this.edges) {
      const rest = e.kind === 'tag' ? 90 : e.kind === 'suggest' ? 200 : 140;
      const strength = e.kind === 'suggest' ? 0.003 : e.kind === 'tag' ? 0.025 : 0.04;
      const dx = e.b.x - e.a.x;
      const dy = e.b.y - e.a.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const f = (d - rest) * strength * k;
      const fx = (dx / d) * f;
      const fy = (dy / d) * f;
      e.a.vx += fx; e.a.vy += fy;
      e.b.vx -= fx; e.b.vy -= fy;
    }
    for (const n of N) {
      n.vx -= n.x * 0.005 * k;
      n.vy -= n.y * 0.005 * k;
      if (n.fixed) {
        n.vx = 0;
        n.vy = 0;
        continue;
      }
      n.vx *= 0.82;
      n.vy *= 0.82;
      n.x += Math.max(-30, Math.min(30, n.vx));
      n.y += Math.max(-30, Math.min(30, n.vy));
    }
    this.alpha = Math.max(0, this.alpha * 0.985 - 0.0005);
  }

  loop() {
    cancelAnimationFrame(this.raf);
    const step = () => {
      this.tick();
      this.tick();
      this.draw();
      if (this.alpha > 0.01) this.raf = requestAnimationFrame(step);
      else if (!this.settledFit) {
        this.settledFit = true;
        if (!this.userMoved) this.fit(true);
      }
    };
    this.raf = requestAnimationFrame(step);
  }

  reheat(a = 0.3) {
    this.alpha = Math.max(this.alpha, a);
    if (!reduceMotion) this.loop();
  }

  fit(animate = false) {
    if (!this.nodes.length || !this.w) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const n of this.nodes) {
      minX = Math.min(minX, n.x); maxX = Math.max(maxX, n.x);
      minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y);
    }
    // Leave room on the right for labels.
    const padL = 40, padR = 150, padY = 60;
    const s = Math.min(1.8, Math.max(0.3, Math.min((this.w - padL - padR) / (maxX - minX || 1), (this.h - padY * 2) / (maxY - minY || 1))));
    const target = { scale: s, tx: padL + (this.w - padL - padR) / 2 - ((minX + maxX) / 2) * s, ty: this.h / 2 - ((minY + maxY) / 2) * s };
    this.fitted = true;
    if (!animate || reduceMotion) {
      Object.assign(this, target);
      this.draw();
      return;
    }
    const from = { scale: this.scale, tx: this.tx, ty: this.ty };
    const t0 = performance.now();
    const anim = (t) => {
      const p = Math.min(1, (t - t0) / 450);
      const e = 1 - (1 - p) ** 3;
      this.scale = from.scale + (target.scale - from.scale) * e;
      this.tx = from.tx + (target.tx - from.tx) * e;
      this.ty = from.ty + (target.ty - from.ty) * e;
      this.draw();
      if (p < 1) requestAnimationFrame(anim);
    };
    requestAnimationFrame(anim);
  }

  toWorld(px, py) {
    return { x: (px - this.tx) / this.scale, y: (py - this.ty) / this.scale };
  }

  nodeAt(px, py) {
    const { x, y } = this.toWorld(px, py);
    let best = null;
    let bestD = Infinity;
    for (const n of this.nodes) {
      const d = Math.hypot(n.x - x, n.y - y);
      const hit = n.r + 6 / this.scale; // hit target larger than the mark
      if (d < hit && d < bestD) {
        best = n;
        bestD = d;
      }
    }
    return best;
  }

  setHighlightGroup(group) {
    this.highlightGroup = group;
    this.draw();
  }

  bind() {
    const c = this.canvas;
    let drag = null;
    const pos = (e) => {
      const r = c.getBoundingClientRect();
      return { x: e.clientX - r.left, y: e.clientY - r.top };
    };
    c.addEventListener('pointerdown', (e) => {
      const p = pos(e);
      const n = this.nodeAt(p.x, p.y);
      c.setPointerCapture(e.pointerId);
      drag = { n, start: p, last: p, moved: false };
      if (n) {
        n.fixed = true;
        this.reheat(0.25);
      }
    });
    c.addEventListener('pointermove', (e) => {
      const p = pos(e);
      if (drag) {
        if (Math.hypot(p.x - drag.start.x, p.y - drag.start.y) > 4) drag.moved = true;
        if (drag.n) {
          const w = this.toWorld(p.x, p.y);
          drag.n.x = w.x;
          drag.n.y = w.y;
          this.reheat(0.2);
        } else {
          this.tx += p.x - drag.last.x;
          this.ty += p.y - drag.last.y;
          this.userMoved = true;
          this.draw();
        }
        drag.last = p;
        return;
      }
      const n = this.nodeAt(p.x, p.y);
      if (n !== this.hover) {
        this.hover = n;
        c.style.cursor = n ? 'pointer' : 'grab';
        this.draw();
        this.onHover?.(n);
      }
      if (this.tooltip) {
        if (n) {
          this.tooltip.hidden = false;
          this.tooltip.replaceChildren(...n.tip());
          const tw = this.tooltip.offsetWidth;
          const left = p.x + 16 + tw > this.w ? p.x - tw - 16 : p.x + 16;
          this.tooltip.style.transform = `translate(${left}px, ${p.y + 14}px)`;
        } else this.tooltip.hidden = true;
      }
    });
    const end = () => {
      if (drag?.n) {
        drag.n.fixed = false;
        if (!drag.moved) this.onOpen?.(drag.n);
      }
      drag = null;
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('pointerleave', () => {
      if (this.tooltip) this.tooltip.hidden = true;
      if (this.hover) {
        this.hover = null;
        this.draw();
      }
    });
    c.addEventListener('wheel', (e) => {
      e.preventDefault();
      const p = pos(e);
      const factor = Math.exp(-e.deltaY * 0.0015);
      const ns = Math.min(4, Math.max(0.2, this.scale * factor));
      this.tx = p.x - ((p.x - this.tx) * ns) / this.scale;
      this.ty = p.y - ((p.y - this.ty) * ns) / this.scale;
      this.scale = ns;
      this.userMoved = true;
      this.draw();
    }, { passive: false });
    c.addEventListener('dblclick', (e) => {
      const p = pos(e);
      if (!this.nodeAt(p.x, p.y)) this.fit(true);
    });
  }

  zoom(by) {
    const cx = this.w / 2;
    const cy = this.h / 2;
    const ns = Math.min(4, Math.max(0.2, this.scale * by));
    this.tx = cx - ((cx - this.tx) * ns) / this.scale;
    this.ty = cy - ((cy - this.ty) * ns) / this.scale;
    this.scale = ns;
    this.draw();
  }

  draw() {
    const { ctx, colors: C } = this;
    if (!this.w) return;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);

    // Graph-paper dot grid that moves with the view.
    const step = 28 * this.scale;
    if (step > 9) {
      ctx.fillStyle = C.grid;
      const ox = ((this.tx % step) + step) % step;
      const oy = ((this.ty % step) + step) % step;
      for (let x = ox; x < this.w; x += step) for (let y = oy; y < this.h; y += step) ctx.fillRect(x - 0.75, y - 0.75, 1.5, 1.5);
    }

    ctx.save();
    ctx.translate(this.tx, this.ty);
    ctx.scale(this.scale, this.scale);

    const focus = this.hover ? new Set([this.hover.id, ...this.neighbors.get(this.hover.id)]) : null;
    const inGroup = (n) => !this.highlightGroup || n.group === this.highlightGroup;
    const dim = (n) => (focus ? !focus.has(n.id) : !inGroup(n));

    // Edges
    for (const e of this.edges) {
      const active = focus ? focus.has(e.a.id) && focus.has(e.b.id) && (e.a === this.hover || e.b === this.hover) : inGroup(e.a) && inGroup(e.b);
      ctx.beginPath();
      ctx.moveTo(e.a.x, e.a.y);
      ctx.lineTo(e.b.x, e.b.y);
      if (e.kind === 'suggest') {
        ctx.setLineDash([4 / this.scale, 4 / this.scale]);
        ctx.strokeStyle = C.ballpoint;
        ctx.globalAlpha = active ? 0.7 : 0.25;
      } else {
        ctx.setLineDash([]);
        ctx.strokeStyle = active && focus ? C.ink : C.graphite;
        ctx.globalAlpha = active ? (focus ? 0.8 : e.kind === 'tag' ? 0.22 : 0.45) : 0.08;
      }
      ctx.lineWidth = (active && focus ? 1.6 : 1.1) / this.scale;
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;

    // Highlighter halo behind hovered node
    if (this.hover) {
      ctx.beginPath();
      ctx.arc(this.hover.x, this.hover.y, this.hover.r + 9, 0, Math.PI * 2);
      ctx.fillStyle = C.hl;
      ctx.fill();
    }

    // Nodes
    for (const n of this.nodes) {
      ctx.globalAlpha = dim(n) ? 0.18 : 1;
      if (n.kind === 'tag') {
        const s = n.r * 1.7;
        ctx.beginPath();
        ctx.roundRect(n.x - s / 2, n.y - s / 2, s, s, 2);
        ctx.fillStyle = C.paper;
        ctx.fill();
        ctx.lineWidth = 1.5 / this.scale;
        ctx.strokeStyle = C.graphite;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(n.x, n.y, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.color;
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = C.paper; // surface ring separates overlapping marks
        ctx.stroke();
        if (n.current) {
          ctx.beginPath();
          ctx.arc(n.x, n.y, n.r + 4, 0, Math.PI * 2);
          ctx.lineWidth = 1.5;
          ctx.strokeStyle = C.ink;
          ctx.stroke();
        }
      }
    }
    ctx.globalAlpha = 1;

    // Labels: hovered neighbourhood, well-connected notes, or everything when zoomed in.
    ctx.font = `500 ${12 / Math.max(0.75, this.scale)}px "Instrument Sans", "IBM Plex Sans Arabic", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    // Place labels by importance; flip to the left when the right is taken, skip when both are.
    const fs = 12 / Math.max(0.75, this.scale);
    const pad = 2 / this.scale;
    const few = this.nodes.length <= 40;
    const placed = [];
    const hits = (b) => placed.some((p) => b.x < p.x + p.w && b.x + b.w > p.x && b.y < p.y + p.h && b.y + b.h > p.y);
    const prio = (n) => (n === this.hover ? 1e6 : 0) + (n.current ? 1e5 : 0) + n.degree * 10 + (n.kind === 'tag' ? 0 : 1);
    const cands = this.nodes
      .filter((n) => {
        const show = focus ? focus.has(n.id) : few || this.scale > 1.25 || n.degree >= 3 || n.current || (this.highlightGroup && n.group === this.highlightGroup);
        return show && (focus || !dim(n));
      })
      .sort((a, b) => prio(b) - prio(a));
    for (const n of cands) {
      const label = n.label.length > 34 ? `${n.label.slice(0, 32)}…` : n.label;
      const w = ctx.measureText(label).width + pad * 2;
      const gap = n.r + 5 / this.scale;
      const right = { x: n.x + gap - pad, y: n.y - fs / 2 - pad, w, h: fs + pad * 2 };
      const left = { ...right, x: n.x - gap - w + pad };
      const must = n === this.hover || n.current;
      const box = !hits(right) ? right : !hits(left) ? left : must ? right : null;
      if (!box) continue;
      placed.push(box);
      const onLeft = box === left;
      ctx.textAlign = onLeft ? 'right' : 'left';
      const x = onLeft ? n.x - gap : n.x + gap;
      ctx.lineWidth = 4 / this.scale;
      ctx.strokeStyle = C.paper;
      ctx.strokeText(label, x, n.y);
      ctx.fillStyle = n.kind === 'tag' ? C.graphite : C.ink;
      ctx.fillText(label, x, n.y);
    }
    ctx.textAlign = 'left';
    ctx.restore();
  }

  destroy() {
    cancelAnimationFrame(this.raf);
    this.ro.disconnect();
  }
}
