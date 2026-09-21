export class HeightField {
  readonly cols: number;
  readonly rows: number;
  height: Float32Array;
  vel: Float32Array;
  private tmp: Float32Array;

  constructor(cols = 96, rows = 64) {
    this.cols = cols;
    this.rows = rows;
    const n = cols * rows;
    this.height = new Float32Array(n);
    this.vel = new Float32Array(n);
    this.tmp = new Float32Array(n);
  }

  index(x: number, y: number) {
    const cx = Math.min(this.cols - 1, Math.max(0, x));
    const cy = Math.min(this.rows - 1, Math.max(0, y));
    return cy * this.cols + cx;
  }

  sample(u: number, v: number) {
    const x = u * (this.cols - 1);
    const y = v * (this.rows - 1);
    const x0 = Math.floor(x);
    const y0 = Math.floor(y);
    const tx = x - x0;
    const ty = y - y0;
    const h00 = this.height[this.index(x0, y0)];
    const h10 = this.height[this.index(x0 + 1, y0)];
    const h01 = this.height[this.index(x0, y0 + 1)];
    const h11 = this.height[this.index(x0 + 1, y0 + 1)];
    return h00 * (1 - tx) * (1 - ty) + h10 * tx * (1 - ty) + h01 * (1 - tx) * ty + h11 * tx * ty;
  }

  splash(u: number, v: number, strength: number, radius = 7) {
    const cx = u * (this.cols - 1);
    const cy = v * (this.rows - 1);
    const r2 = radius * radius;
    for (let y = Math.floor(cy - radius); y <= Math.ceil(cy + radius); y++) {
      if (y < 0 || y >= this.rows) continue;
      for (let x = Math.floor(cx - radius); x <= Math.ceil(cx + radius); x++) {
        if (x < 0 || x >= this.cols) continue;
        const d2 = (x - cx) * (x - cx) + (y - cy) * (y - cy);
        if (d2 > r2) continue;
        const fall = Math.exp(-d2 / (r2 * 0.28));
        const i = y * this.cols + x;
        this.vel[i] += strength * fall;
        this.height[i] += strength * 0.06 * fall;
      }
    }
  }

  slosh(dx: number, dz: number) {
    for (let y = 0; y < this.rows; y++) {
      const vz = y / (this.rows - 1) - 0.5;
      for (let x = 0; x < this.cols; x++) {
        const vx = x / (this.cols - 1) - 0.5;
        this.vel[y * this.cols + x] += dx * vx * 1.8 + dz * vz * 1.2;
      }
    }
  }

  step(dt: number) {
    const { cols, rows, height: h, vel: v, tmp } = this;
    const k = 42;
    const restore = 6.5;
    const damp = 1.35;
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const l = h[y * cols + Math.max(0, x - 1)];
        const r = h[y * cols + Math.min(cols - 1, x + 1)];
        const d = h[Math.max(0, y - 1) * cols + x];
        const u = h[Math.min(rows - 1, y + 1) * cols + x];
        const lap = l + r + d + u - 4 * h[i];
        v[i] += (lap * k - h[i] * restore) * dt;
        v[i] -= v[i] * damp * dt;
        v[i] = Math.max(-1.2, Math.min(1.2, v[i]));
      }
    }
    for (let i = 0; i < h.length; i++) {
      h[i] += v[i] * dt;
      h[i] = Math.max(-0.22, Math.min(0.28, h[i]));
    }
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        const i = y * cols + x;
        const l = h[y * cols + Math.max(0, x - 1)];
        const r = h[y * cols + Math.min(cols - 1, x + 1)];
        const d = h[Math.max(0, y - 1) * cols + x];
        const u = h[Math.min(rows - 1, y + 1) * cols + x];
        tmp[i] = h[i] * 0.6 + (l + r + d + u) * 0.1;
      }
    }
    h.set(tmp);
  }
}
