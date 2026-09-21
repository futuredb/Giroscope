import * as THREE from "three";
import { waterFragment, waterVertex } from "./shaders";

const canvas = document.getElementById("water") as HTMLCanvasElement;
const pctEl = document.getElementById("pct")!;
const hintEl = document.getElementById("hint")!;
const deviceEl = document.getElementById("device")!;

const GOAL = 2000;
let intake = 300;
let fillTarget = intake / GOAL;
let fill = fillTarget;

const gravity = new THREE.Vector2(0, 1);
const pointerG = new THREE.Vector2(0, 1);
const smoothG = new THREE.Vector2(0, 1);

let usingDeviceMotion = false;
let hintHidden = false;
let lastT = performance.now();
let time = 0;
let rippleCount = 0;

const BOX_H = 2;
const BOX_D = 0.55;
let boxW = BOX_H * 0.46;

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  powerPreference: "high-performance",
});
renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
renderer.setClearColor(0x04323c, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(28, 0.46, 0.05, 20);
const dummyCam = camera;

const ripples = [
  new THREE.Vector4(0, 0, -99, 0),
  new THREE.Vector4(0, 0, -99, 0),
  new THREE.Vector4(0, 0, -99, 0),
  new THREE.Vector4(0, 0, -99, 0),
];

const waterMat = new THREE.ShaderMaterial({
  vertexShader: waterVertex,
  fragmentShader: waterFragment,
  uniforms: {
    uCamPos: { value: new THREE.Vector3() },
    uCamForward: { value: new THREE.Vector3() },
    uCamRight: { value: new THREE.Vector3() },
    uCamUp: { value: new THREE.Vector3() },
    uTanHalfFov: { value: 1 },
    uAspect: { value: 1 },
    uBoxMin: { value: new THREE.Vector3() },
    uBoxMax: { value: new THREE.Vector3() },
    uFill: { value: 0 },
    uTilt: { value: new THREE.Vector2() },
    uTime: { value: 0 },
    uLight: { value: new THREE.Vector3(0.42, 0.86, 0.48) },
    uRipple0: { value: ripples[0] },
    uRipple1: { value: ripples[1] },
    uRipple2: { value: ripples[2] },
    uRipple3: { value: ripples[3] },
    uPctMap: { value: new THREE.Texture() },
  },
  depthTest: false,
  depthWrite: false,
  toneMapped: false,
});

const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), waterMat);
quad.frustumCulled = false;
scene.add(quad);

const pctCanvas = document.createElement("canvas");
pctCanvas.width = 1024;
pctCanvas.height = 360;
const pctCtx = pctCanvas.getContext("2d")!;
const pctTexture = new THREE.CanvasTexture(pctCanvas);
pctTexture.wrapS = THREE.ClampToEdgeWrapping;
pctTexture.wrapT = THREE.ClampToEdgeWrapping;
pctTexture.colorSpace = THREE.SRGBColorSpace;
pctTexture.minFilter = THREE.LinearFilter;
pctTexture.magFilter = THREE.LinearFilter;
waterMat.uniforms.uPctMap.value = pctTexture;

function drawPercent(label: string) {
  const h = pctCanvas.height;
  pctCtx.clearRect(0, 0, pctCanvas.width, h);
  pctCtx.fillStyle = "#ffffff";
  pctCtx.font = "240px 'SB Sans Display'";
  pctCtx.textAlign = "left";
  pctCtx.textBaseline = "middle";
  pctCtx.fillText(label, 24, h * 0.52);
  pctTexture.needsUpdate = true;
}

function renderPercent() {
  const label = `${Math.round((intake / GOAL) * 100)}%`;
  pctEl.textContent = label;
  drawPercent(label);
}

const sbSans = new FontFace(
  "SB Sans Display",
  "url(/fonts/SBSansDisplay-Bold.otf)",
  { weight: "700", style: "normal" },
);
sbSans
  .load()
  .then((font) => {
    document.fonts.add(font);
    renderPercent();
  })
  .catch(() => {
    renderPercent();
  });

function resize() {
  const rect = deviceEl.getBoundingClientRect();
  const w = Math.max(1, rect.width);
  const h = Math.max(1, rect.height);
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  boxW = BOX_H * camera.aspect;
  const dist =
    BOX_H * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov) * 0.5);
  camera.position.set(0, 0.04, BOX_D * 0.5 + dist);
  camera.lookAt(0, -0.02, 0);
  camera.updateProjectionMatrix();
  waterMat.uniforms.uBoxMin.value.set(-boxW * 0.5, -BOX_H * 0.5, -BOX_D * 0.5);
  waterMat.uniforms.uBoxMax.value.set(boxW * 0.5, BOX_H * 0.5, BOX_D * 0.5);
  waterMat.uniforms.uAspect.value = camera.aspect;
  waterMat.uniforms.uTanHalfFov.value = Math.tan(
    THREE.MathUtils.degToRad(camera.fov) * 0.5,
  );
}

resize();
window.addEventListener("resize", resize);

function hideHint() {
  if (hintHidden) return;
  hintHidden = true;
  hintEl.classList.add("hide");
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
  } catch {
    /* desktop */
  }
}

function applyDeviceGravity(x: number, y: number) {
  const mag = Math.hypot(x, y);
  if (mag < 3.5) return;
  usingDeviceMotion = true;
  gravity.x = Math.max(-1.25, Math.min(1.25, x / mag));
  gravity.y = Math.max(0.22, Math.min(1.35, y / mag));
}

window.addEventListener("deviceorientation", (e) => {
  if (e.gamma == null || e.beta == null) return;
  const radG = (e.gamma * Math.PI) / 180;
  const radB = (e.beta * Math.PI) / 180;
  applyDeviceGravity(
    Math.sin(radG) * 9.8,
    Math.max(0.2, Math.cos(radG) * Math.cos(radB - Math.PI / 2)) * 9.8,
  );
});

window.addEventListener("devicemotion", (e) => {
  const a = e.accelerationIncludingGravity;
  if (!a || a.x == null || a.y == null) return;
  applyDeviceGravity(-a.x, -a.y);
});

deviceEl.addEventListener("pointermove", (e) => {
  if (usingDeviceMotion) return;
  if ((e.target as HTMLElement).closest(".ui button")) return;
  const rect = deviceEl.getBoundingClientRect();
  const x = (e.clientX - rect.left) / rect.width;
  const y = (e.clientY - rect.top) / rect.height;
  pointerG.set((x - 0.5) * 1.15, 0.75 + y * 0.35);
  gravity.copy(pointerG);
});

function splashAt(clientX: number, clientY: number, strength: number) {
  const rect = deviceEl.getBoundingClientRect();
  const nx = (clientX - rect.left) / rect.width;
  const ny = (clientY - rect.top) / rect.height;
  const worldX = THREE.MathUtils.lerp(-boxW * 0.5, boxW * 0.5, nx);
  const worldZ = THREE.MathUtils.lerp(BOX_D * 0.35, -BOX_D * 0.15, ny);
  const r = ripples[rippleCount % 4];
  r.set(worldX, worldZ, time, strength);
  rippleCount += 1;
  hideHint();
}

canvas.addEventListener("pointerdown", async (e) => {
  await enableMotion();
  splashAt(e.clientX, e.clientY, 1);
});

document.querySelectorAll<HTMLButtonElement>("[data-add]").forEach((btn) => {
  btn.addEventListener("click", async () => {
    await enableMotion();
    const amount = Number(btn.dataset.add);
    intake = Math.min(GOAL, intake + amount);
    fillTarget = intake / GOAL;
    renderPercent();
    const rect = deviceEl.getBoundingClientRect();
    splashAt(rect.left + rect.width * 0.5, rect.top + rect.height * 0.48, 1.25);
  });
});

const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _up = new THREE.Vector3();

function tick(now: number) {
  const dt = Math.min(0.033, (now - lastT) / 1000);
  lastT = now;
  time += dt;
  fill += (fillTarget - fill) * Math.min(1, dt * 3.1);

  if (!usingDeviceMotion) {
    gravity.x = pointerG.x + Math.sin(time * 0.5) * 0.05;
    gravity.y = pointerG.y;
  }
  smoothG.lerp(gravity, Math.min(1, dt * 6));

  dummyCam.updateMatrixWorld();
  dummyCam.getWorldDirection(_forward);
  _right.setFromMatrixColumn(dummyCam.matrixWorld, 0);
  _up.setFromMatrixColumn(dummyCam.matrixWorld, 1);

  waterMat.uniforms.uTime.value = time;
  waterMat.uniforms.uCamPos.value.copy(dummyCam.position);
  waterMat.uniforms.uCamForward.value.copy(_forward);
  waterMat.uniforms.uCamRight.value.copy(_right);
  waterMat.uniforms.uCamUp.value.copy(_up);
  waterMat.uniforms.uFill.value = THREE.MathUtils.lerp(
    -BOX_H * 0.5,
    BOX_H * 0.5,
    fill,
  );
  waterMat.uniforms.uTilt.value.set(smoothG.x * 0.42, 0.0);

  renderer.render(scene, dummyCam);
  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
