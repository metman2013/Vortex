// Animated full-screen sky that matches the current weather: gradient sky,
// sun and moon placed by real position and phase, stars, drifting clouds,
// rain, snow, lightning, fog and wind streaks. Optionally sits on top of a
// user-supplied photo for the condition.

const PAL = {
  dayClear: ['#0f3b78', '#2a6db5', '#6fb0e0'],
  dayOvercast: ['#2c3644', '#46525f', '#6b7683'],
  nightClear: ['#02040c', '#081430', '#13264a'],
  nightOvercast: ['#07090f', '#111722', '#1c2431'],
  twilight: ['#1a2450', '#5b4a7e', '#e0875a'],
  rain: ['#1b232e', '#2e3946', '#46515f'],
  storm: ['#0a0e16', '#171e2c', '#262e3e'],
  snow: ['#45526a', '#6b7a8e', '#98a5b6'],
  fog: ['#4b545e', '#67707a', '#868f98'],
};

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const mixPal = (a, b, t) => a.map((c, i) => mix(c, b[i], t));
const P = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, v.map(hex)]));
const rgb = (c, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));

function cloudSprite(color) {
  const c = document.createElement('canvas');
  c.width = 640; c.height = 280;
  const g = c.getContext('2d');
  const puffs = 14 + Math.floor(Math.random() * 8);
  for (let i = 0; i < puffs; i++) {
    const x = rand(110, 530), y = rand(110, 190) - Math.sin(((x - 110) / 420) * Math.PI) * 50;
    const r = rand(50, 105);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, rgb(color, 0.55)); grd.addColorStop(0.6, rgb(color, 0.3)); grd.addColorStop(1, rgb(color, 0));
    g.fillStyle = grd; g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  }
  return c;
}

export class Scene {
  constructor(canvas, skyEl) {
    this.canvas = canvas; this.sky = skyEl;
    this.ctx = canvas.getContext('2d');
    this.pal = P.nightClear.map((c) => [...c]);
    this.target = this.pal;
    this.cond = { scene: 'clear-night', cloud: 0, intensity: 0, wind: 0, day: false };
    this.astro = {};
    this.reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
    this.sprites = { white: [], grey: [], dark: [] };
    for (let i = 0; i < 4; i++) {
      this.sprites.white.push(cloudSprite([255, 255, 255]));
      this.sprites.grey.push(cloudSprite([176, 186, 200]));
      this.sprites.dark.push(cloudSprite([58, 66, 80]));
    }
    this.stars = Array.from({ length: 180 }, () => ({ x: Math.random(), y: Math.random() * 0.75, r: rand(0.4, 1.5), p: rand(0, 6.28), s: rand(0.5, 2) }));
    this.clouds = []; this.drops = []; this.flakes = []; this.streaks = []; this.fog = [];
    this.flash = 0; this.nextFlash = 3; this.bolt = null;
    this.last = 0; this.running = false;
    addEventListener('resize', () => this.resize());
    document.addEventListener('visibilitychange', () => (document.hidden ? this.stop() : this.start()));
    this.resize();
  }

  resize() {
    const dpr = Math.min(1.5, devicePixelRatio || 1);
    this.w = innerWidth; this.h = innerHeight;
    this.canvas.width = this.w * dpr; this.canvas.height = this.h * dpr;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.reduce) this.draw(0);
  }

  /** cond from classify(); astro: { sunElevation, sunAzimuth, moonPhase }; photo: url | null */
  set(cond, astro = {}, photo = null) {
    const changed = cond.scene !== this.cond.scene || Math.abs(cond.cloud - this.cond.cloud) > 0.1 || Math.abs(cond.intensity - this.cond.intensity) > 0.1;
    this.cond = cond; this.astro = astro;
    this.target = this.palette();
    if (photo !== this.photo) {
      this.photo = photo;
      this.sky.style.backgroundImage = photo ? `url("${photo}")` : '';
      this.sky.classList.toggle('photo', Boolean(photo));
    }
    if (changed || !this.clouds.length) this.populate();
    if (this.reduce) this.draw(0);
  }

  palette() {
    const { scene, cloud, day } = this.cond;
    const elev = this.astro.sunElevation;
    let pal = day ? mixPal(P.dayClear, P.dayOvercast, clamp(cloud)) : mixPal(P.nightClear, P.nightOvercast, clamp(cloud));
    const special = { rain: P.rain, storm: P.storm, snow: P.snow, fog: P.fog }[scene];
    if (special) pal = day ? special : mixPal(special, P.nightOvercast, 0.65);
    if (Number.isFinite(elev) && elev > -8 && elev < 8) {
      const t = (1 - Math.abs(elev) / 8) * (1 - clamp(cloud) * 0.75) * (special ? 0.3 : 1);
      pal = mixPal(pal, P.twilight, t * 0.85);
    }
    return pal;
  }

  populate() {
    const { scene, cloud, intensity, day } = this.cond;
    const dense = ['rain', 'storm', 'snow', 'fog'].includes(scene);
    const n = Math.round(clamp(cloud) * 14) + (dense ? 4 : 0);
    const kind = scene === 'storm' || (!day && dense) ? 'dark' : dense || cloud > 0.75 || !day ? 'grey' : 'white';
    this.clouds = Array.from({ length: n }, (_, i) => ({
      img: this.sprites[i % 3 === 0 && dense ? 'dark' : kind][i % 4],
      x: Math.random() * this.w * 1.4 - this.w * 0.2,
      y: rand(-0.08, dense ? 0.55 : 0.42) * this.h,
      s: rand(0.7, 1.7) * (this.w / 1400 + 0.4),
      a: (day ? rand(0.55, 0.95) : rand(0.35, 0.6)) * (dense ? 1 : 0.9),
      v: rand(0.7, 1.3),
    }));
    const drops = scene === 'rain' || scene === 'storm' ? Math.round(120 + intensity * 520) : 0;
    this.drops = Array.from({ length: drops }, () => ({ x: Math.random() * this.w, y: Math.random() * this.h, l: rand(10, 24), v: rand(850, 1300) }));
    const flakes = scene === 'snow' ? Math.round(80 + intensity * 320) : 0;
    this.flakes = Array.from({ length: flakes }, () => ({ x: Math.random() * this.w, y: Math.random() * this.h, r: rand(0.8, 3.2), v: rand(25, 75), p: rand(0, 6.28) }));
    this.streaks = Array.from({ length: scene === 'wind' || this.cond.wind >= 15 ? 26 : 0 }, () => ({ x: Math.random() * this.w, y: Math.random() * this.h, l: rand(80, 220), v: rand(500, 900) }));
    this.fog = Array.from({ length: scene === 'fog' ? 6 : 0 }, (_, i) => ({ x: Math.random() * this.w, y: this.h * (0.35 + i * 0.12), w: this.w * rand(0.8, 1.4), h: this.h * rand(0.12, 0.22), v: rand(6, 16) }));
  }

  // Wind blows *from* winddir; screen x component of where it's going.
  windX() {
    const dir = this.cond.winddir;
    if (!Number.isFinite(dir)) return 1;
    const x = -Math.sin(dir * Math.PI / 180);
    return Math.abs(x) < 0.2 ? (x < 0 ? -0.2 : 0.2) : x;
  }

  start() {
    if (this.running || this.reduce) return;
    this.running = true;
    const loop = (t) => {
      if (!this.running) return;
      const dt = Math.min(0.1, (t - (this.last || t)) / 1000);
      if (t - this.lastDraw > 30 || !this.lastDraw) { this.draw(dt + (this.carry || 0)); this.lastDraw = t; this.carry = 0; } else this.carry = (this.carry || 0) + dt;
      this.last = t;
      this.raf = requestAnimationFrame(loop);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); this.last = 0; }

  draw(dt) {
    const { ctx, w, h } = this;
    const { scene, cloud, day, wind } = this.cond;
    const k = this.reduce ? 1 : clamp(dt * 0.6);
    this.pal = this.pal.map((c, i) => mix(c, this.target[i], k));
    ctx.clearRect(0, 0, w, h);
    const time = performance.now() / 1000;

    if (!this.photo) {
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, rgb(this.pal[0])); g.addColorStop(0.55, rgb(this.pal[1])); g.addColorStop(1, rgb(this.pal[2]));
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);

      // Stars
      const elev = this.astro.sunElevation ?? (day ? 30 : -30);
      const starA = clamp((-elev - 4) / 8) * (1 - clamp(cloud * 1.3)) * (['rain', 'storm', 'snow', 'fog'].includes(scene) ? 0 : 1);
      if (starA > 0.02) {
        ctx.fillStyle = '#fff';
        for (const s of this.stars) {
          ctx.globalAlpha = starA * (0.45 + 0.55 * Math.sin(time * s.s + s.p) ** 2);
          ctx.beginPath(); ctx.arc(s.x * w, s.y * h, s.r, 0, 6.283); ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Sun: east on the left, west on the right; height from elevation.
      const az = this.astro.sunAzimuth ?? 180;
      if (elev > -4) {
        const sx = w * clamp(0.1 + ((az - 60) / 240) * 0.8, 0.05, 0.95);
        const sy = h * (0.78 - clamp(elev / 70) * 0.62);
        const a = (1 - clamp(cloud) * 0.85) * clamp((elev + 4) / 8);
        const warm = clamp(1 - elev / 15);
        const core = mix([255, 250, 225], [255, 190, 120], warm);
        const glow = ctx.createRadialGradient(sx, sy, 0, sx, sy, 260);
        glow.addColorStop(0, rgb(core, 0.55 * a)); glow.addColorStop(0.12, rgb(core, 0.35 * a)); glow.addColorStop(1, rgb(core, 0));
        ctx.fillStyle = glow; ctx.fillRect(sx - 260, sy - 260, 520, 520);
        ctx.fillStyle = rgb(core, 0.9 * a); ctx.beginPath(); ctx.arc(sx, sy, 22, 0, 6.283); ctx.fill();
      }

      // Moon with the right phase
      if (elev < 2 && Number.isFinite(this.astro.moonPhase)) {
        const a = (1 - clamp(cloud) * 0.8) * clamp((2 - elev) / 8);
        if (a > 0.03) this.moon(w * 0.82, h * 0.16, Math.min(30, w * 0.025 + 12), this.astro.moonPhase, a);
      }
    } else {
      // Darken photos so the cards stay readable.
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, 'rgba(4,8,20,.35)'); g.addColorStop(1, 'rgba(4,8,20,.6)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
    }

    // Clouds
    const wx = this.windX();
    const cloudSpeed = (6 + Math.min(wind, 40) * 2.2) * wx;
    if (!this.photo) {
      for (const c of this.clouds) {
        c.x += cloudSpeed * c.v * dt;
        const cw = c.img.width * c.s;
        if (c.x > w + 40) c.x = -cw; else if (c.x < -cw - 40) c.x = w;
        ctx.globalAlpha = c.a;
        ctx.drawImage(c.img, c.x, c.y, cw, c.img.height * c.s);
      }
      ctx.globalAlpha = 1;
    }

    // Fog banks
    for (const f of this.fog) {
      f.x += f.v * wx * dt;
      if (f.x > w + f.w / 2) f.x = -f.w / 2; else if (f.x < -f.w / 2) f.x = w + f.w / 2;
      const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.w / 2);
      g.addColorStop(0, 'rgba(215,220,226,.22)'); g.addColorStop(1, 'rgba(215,220,226,0)');
      ctx.save(); ctx.translate(f.x, f.y); ctx.scale(1, f.h / f.w); ctx.translate(-f.x, -f.y);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(f.x, f.y, f.w / 2, 0, 6.283); ctx.fill(); ctx.restore();
    }

    // Lightning
    if (scene === 'storm' && !this.reduce) {
      this.nextFlash -= dt;
      if (this.nextFlash <= 0) {
        this.flash = 1; this.nextFlash = rand(3, 11);
        this.bolt = Math.random() < 0.55 ? this.makeBolt() : null;
      }
      if (this.flash > 0) {
        const flick = this.flash > 0.7 ? 1 : this.flash > 0.55 ? 0.3 : this.flash;
        ctx.fillStyle = `rgba(210,220,255,${0.32 * flick})`; ctx.fillRect(0, 0, w, h);
        if (this.bolt) {
          ctx.strokeStyle = `rgba(240,245,255,${flick})`; ctx.lineWidth = 2.2; ctx.shadowColor = '#b9c8ff'; ctx.shadowBlur = 18;
          for (const seg of this.bolt) { ctx.beginPath(); seg.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.stroke(); }
          ctx.shadowBlur = 0;
        }
        this.flash -= dt * 2.2;
      }
    }

    // Rain
    if (this.drops.length) {
      const slant = clamp(wind / 30, 0, 0.6) * wx;
      ctx.strokeStyle = 'rgba(175,200,235,.38)'; ctx.lineWidth = 1.1; ctx.beginPath();
      for (const d of this.drops) {
        d.y += d.v * dt; d.x += d.v * slant * dt;
        if (d.y > h) { d.y = -d.l; d.x = Math.random() * (w + 200) - 100; }
        ctx.moveTo(d.x, d.y); ctx.lineTo(d.x - slant * d.l, d.y - d.l);
      }
      ctx.stroke();
    }

    // Snow
    if (this.flakes.length) {
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of this.flakes) {
        f.y += f.v * dt; f.p += dt; f.x += (Math.sin(f.p) * 14 + wind * wx * 1.5) * dt;
        if (f.y > h) { f.y = -4; f.x = Math.random() * w; }
        if (f.x > w) f.x = 0; else if (f.x < 0) f.x = w;
        ctx.globalAlpha = 0.5 + f.r / 6; ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, 6.283); ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    // Wind streaks
    if (this.streaks.length) {
      ctx.strokeStyle = 'rgba(220,235,255,.12)'; ctx.lineWidth = 1.2; ctx.beginPath();
      for (const s of this.streaks) {
        s.x += s.v * wx * dt;
        if (s.x > w + s.l) { s.x = -s.l; s.y = Math.random() * h; } else if (s.x < -s.l) { s.x = w + s.l; s.y = Math.random() * h; }
        ctx.moveTo(s.x, s.y); ctx.quadraticCurveTo(s.x - (s.l / 2) * wx, s.y - 6, s.x - s.l * wx, s.y);
      }
      ctx.stroke();
    }
  }

  moon(cx, cy, r, phase, a) {
    const { ctx } = this;
    const glow = ctx.createRadialGradient(cx, cy, r * 0.8, cx, cy, r * 4);
    glow.addColorStop(0, `rgba(210,220,255,${0.18 * a})`); glow.addColorStop(1, 'rgba(210,220,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(cx - r * 4, cy - r * 4, r * 8, r * 8);
    ctx.fillStyle = `rgba(190,200,220,${0.12 * a})`; ctx.beginPath(); ctx.arc(cx, cy, r, 0, 6.283); ctx.fill();
    const c = Math.cos(phase * 2 * Math.PI); // 1 new ... -1 full
    const waxing = phase < 0.5;
    ctx.fillStyle = `rgba(240,243,250,${0.95 * a})`;
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, Math.PI / 2, !waxing);
    ctx.ellipse(cx, cy, Math.abs(c) * r, r, 0, Math.PI / 2, -Math.PI / 2, waxing ? c > 0 : c < 0);
    ctx.fill();
  }

  makeBolt() {
    const { w, h } = this;
    let x = rand(w * 0.15, w * 0.85), y = 0;
    const main = [[x, y]];
    const segs = [main];
    while (y < h * rand(0.45, 0.7)) {
      x += rand(-28, 28); y += rand(14, 34); main.push([x, y]);
      if (Math.random() < 0.12) {
        const br = [[x, y]]; let bx = x, by = y;
        for (let i = 0; i < 5; i++) { bx += rand(-30, 30); by += rand(10, 26); br.push([bx, by]); }
        segs.push(br);
      }
    }
    return segs;
  }
}
