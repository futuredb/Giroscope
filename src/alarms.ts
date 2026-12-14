import * as THREE from "three";

const device = document.getElementById("device") as HTMLElement;
const portrait = document.getElementById("portrait") as HTMLElement;
const canvas = document.getElementById("gl") as HTMLCanvasElement;
const mast = document.getElementById("mast") as HTMLElement;
const hint = document.getElementById("hint") as HTMLElement;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: true,
});
renderer.setClearColor(0xffffff, 0);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
camera.position.z = 6.2;

const group = new THREE.Group();
scene.add(group);

let targetX = 0;
let targetY = 0;
let x = 0;
let y = 0;
let motionEnabled = false;
let hintHidden = false;
let lastT = performance.now();

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

function damp(current: number, target: number, lambda: number, dt: number) {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function hideHint() {
  if (hintHidden) return;
  hintHidden = true;
  hint.classList.add("hide");
}

async function enableMotion() {
  try {
    const DOE = DeviceOrientationEvent as unknown as {
      requestPermission?: () => Promise<string>;
    };
    if (typeof DOE.requestPermission === "function") {
      const res = await DOE.requestPermission();
      if (res !== "granted") return;
    }
    motionEnabled = true;
    hideHint();
  } catch {
    motionEnabled = false;
  }
}

window.addEventListener("deviceorientation", (e) => {
  if (e.gamma == null || e.beta == null) return;
  motionEnabled = true;
  targetX = clamp(e.gamma / 36, -1, 1);
  targetY = clamp((e.beta - 55) / 48, -1, 1);
  hideHint();
});

device.addEventListener("pointermove", (e) => {
  if (motionEnabled && e.pointerType === "touch") return;
  const rect = device.getBoundingClientRect();
  targetX = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
  targetY = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
});

device.addEventListener("pointerdown", () => {
  void enableMotion();
  hideHint();
});

function resize() {
  const { width, height } = portrait.getBoundingClientRect();
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  renderer.setPixelRatio(dpr);
  renderer.setSize(width, height, false);
  camera.aspect = width / Math.max(1, height);
  camera.updateProjectionMatrix();
}

resize();
window.addEventListener("resize", resize);

const LAYERS = ["full", "staff", "cape", "hat", "pipe"] as const;
type LayerName = (typeof LAYERS)[number];

const LAYER_PARALLAX: Record<LayerName, { x: number; y: number; z: number }> = {
  full: { x: 0.04, y: 0.02, z: 0 },
  staff: { x: 0.09, y: 0.03, z: 0.04 },
  cape: { x: 0.07, y: 0.025, z: 0.02 },
  hat: { x: 0.065, y: 0.035, z: 0.08 },
  pipe: { x: 0.08, y: 0.025, z: 0.1 },
};

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function overlayLayer(
  r: number,
  g: number,
  b: number,
  lx: number,
  ly: number,
): LayerName | null {
  if (r > 240 && g > 240 && b > 240) return null;
  const red = r > 145 && r > g + 28 && r > b + 28;
  const gold = r > 175 && g > 125 && b < 95 && r > g;
  const brown =
    r > 88 && g > 42 && b < 95 && r > b + 18 && g < r * 0.88 && !red;
  const lining = r < 90 && g > 35 && g < 130 && b > 28 && b < 110 && r < g;
  const lum = (r + g + b) / 3;

  if (red || (lum < 70 && ly < 0.42 && lx > 0.22 && lx < 0.78)) {
    return ly < 0.46 ? "hat" : "cape";
  }
  if (gold || lining) return "cape";
  if (brown) {
    if (lx < 0.37) return "staff";
    if (ly > 0.32 && ly < 0.64 && lx > 0.42) return "pipe";
    return lx < 0.44 ? "staff" : "pipe";
  }
  return null;
}

function splitLayers(img: HTMLImageElement) {
  const w = img.width;
  const h = img.height;
  const src = document.createElement("canvas");
  src.width = w;
  src.height = h;
  const sctx = src.getContext("2d")!;
  sctx.drawImage(img, 0, 0);
  const { data } = sctx.getImageData(0, 0, w, h);
  const frameW = w / 3;

  const out = Object.fromEntries(
    LAYERS.map((name) => {
      const c = document.createElement("canvas");
      c.width = w;
      c.height = h;
      const ctx = c.getContext("2d")!;
      const image = ctx.createImageData(w, h);
      return [name, { canvas: c, ctx, image }];
    }),
  ) as Record<
    LayerName,
    { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; image: ImageData }
  >;

  for (let i = 0; i < data.length; i += 4) {
    const p = i / 4;
    const px = p % w;
    const py = Math.floor(p / w);
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (r > 240 && g > 240 && b > 240) continue;

    const dFull = out.full.image.data;
    dFull[i] = r;
    dFull[i + 1] = g;
    dFull[i + 2] = b;
    dFull[i + 3] = 255;

    const frame = Math.min(2, Math.floor(px / frameW));
    const lx = (px - frame * frameW) / frameW;
    const ly = py / h;
    const overlay = overlayLayer(r, g, b, lx, ly);
    if (!overlay) continue;
    const d = out[overlay].image.data;
    d[i] = r;
    d[i + 1] = g;
    d[i + 2] = b;
    d[i + 3] = 255;
  }

  for (const name of LAYERS) {
    out[name].ctx.putImageData(out[name].image, 0, 0);
  }
  return out;
}

function centerTexture(source: HTMLCanvasElement) {
  const map = new THREE.CanvasTexture(source);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.ClampToEdgeWrapping;
  map.wrapT = THREE.ClampToEdgeWrapping;
  map.repeat.set(1 / 3, 1);
  map.offset.set(1 / 3, 0);
  map.anisotropy = renderer.capabilities.getMaxAnisotropy();
  map.needsUpdate = true;
  return map;
}

const image = await loadImage("/frog.jpg");
const split = splitLayers(image);

const frameW = image.width / 3;
const frameH = image.height;
const height = 4.85;
const width = height * (frameW / frameH);
const geometry = new THREE.PlaneGeometry(width, height);
const layerMeshes = {} as Record<LayerName, THREE.Mesh>;

LAYERS.forEach((name, order) => {
  const mat = new THREE.MeshBasicMaterial({
    map: centerTexture(split[name].canvas),
    transparent: true,
    depthWrite: false,
    toneMapped: false,
  });
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.renderOrder = order;
  mesh.position.z = LAYER_PARALLAX[name].z;
  group.add(mesh);
  layerMeshes[name] = mesh;
});

function tick(now: number) {
  const dt = Math.min(0.05, (now - lastT) / 1000);
  lastT = now;

  x = damp(x, targetX, 3.2, dt);
  y = damp(y, targetY, 3.2, dt);

  for (const name of LAYERS) {
    const mesh = layerMeshes[name];
    const p = LAYER_PARALLAX[name];
    mesh.position.x = x * p.x;
    mesh.position.y = -y * p.y;
  }

  group.rotation.y = x * 0.055;
  group.rotation.x = -y * 0.025;
  mast.style.transform = `translate3d(${(x * 3).toFixed(2)}px, ${(y * 2).toFixed(2)}px, 0)`;

  renderer.render(scene, camera);
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
