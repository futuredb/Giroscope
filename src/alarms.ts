const device = document.getElementById("device") as HTMLElement;
const scene = document.getElementById("scene") as HTMLElement;
const mast = document.getElementById("mast") as HTMLElement;
const hint = document.getElementById("hint") as HTMLElement;
const shirt = document.getElementById("shirt") as SVGGElement;
const person = document.getElementById("person") as SVGGElement;
const face = document.getElementById("face") as SVGGElement;
const cap = document.getElementById("cap") as SVGGElement;
const mark = document.getElementById("cap-mark") as SVGRectElement;
const earL = document.getElementById("ear-left") as SVGGElement;
const earR = document.getElementById("ear-right") as SVGGElement;
const visorFront = document.getElementById("visor-front") as SVGGElement;
const visorLeft = document.getElementById("visor-left") as SVGGElement;
const visorRight = document.getElementById("visor-right") as SVGGElement;

let targetX = 0;
let targetY = 0;
let x = 0;
let y = 0;
let motionEnabled = false;
let hintHidden = false;
let lastT = performance.now();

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

function clamp(n: number, a: number, b: number) {
  return Math.max(a, Math.min(b, n));
}

window.addEventListener("deviceorientation", (e) => {
  if (e.gamma == null || e.beta == null) return;
  motionEnabled = true;
  targetX = clamp(e.gamma / 28, -1, 1);
  targetY = clamp((e.beta - 55) / 38, -1, 1);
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

function xf(
  node: Element,
  ox: number,
  oy: number,
  rot = 0,
  sx = 1,
  sy = 1,
  cx = 0,
  cy = 0,
) {
  node.setAttribute(
    "transform",
    `translate(${ox.toFixed(2)} ${oy.toFixed(2)}) translate(${cx} ${cy}) rotate(${rot.toFixed(2)}) scale(${sx.toFixed(3)} ${sy.toFixed(3)}) translate(${-cx} ${-cy})`,
  );
}

function tick(now: number) {
  const dt = Math.min(0.033, (now - lastT) / 1000);
  lastT = now;
  const k = Math.min(1, dt * 9);
  x += (targetX - x) * k;
  y += (targetY - y) * k;

  scene.style.transform = `rotateY(${x * 14}deg) rotateX(${-y * 7}deg) translate3d(${x * 6}px, ${y * 5}px, 0)`;
  mast.style.transform = `translate3d(${x * 5}px, ${y * 3}px, 0)`;

  xf(shirt, x * -6, y * 9);
  xf(person, x * 4, y * 4);
  xf(face, x * 16, y * 5);
  xf(cap, x * 2, y * 1);

  const t = clamp((Math.abs(x) - 0.08) / 0.42, 0, 1);
  visorFront.style.opacity = String(1 - t);
  visorLeft.style.opacity = String(x < 0 ? t : 0);
  visorRight.style.opacity = String(x > 0 ? t : 0);
  mark.style.opacity = String(clamp(1 - Math.abs(x) * 0.85, 0.2, 1));

  xf(earL, 0, 0, x * 40, clamp(1 - x * 0.62, 0.28, 1.18), 1, 100, 218);
  xf(earR, 0, 0, x * 40, clamp(1 + x * 0.62, 0.28, 1.18), 1, 290, 218);

  requestAnimationFrame(tick);
}

requestAnimationFrame(tick);
