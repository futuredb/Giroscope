export const waterVertex = /* glsl */ `
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const waterFragment = /* glsl */ `
varying vec2 vUv;

uniform vec3 uCamPos;
uniform vec3 uCamForward;
uniform vec3 uCamRight;
uniform vec3 uCamUp;
uniform float uTanHalfFov;
uniform float uAspect;
uniform vec3 uBoxMin;
uniform vec3 uBoxMax;
uniform float uFill;
uniform vec2 uTilt;
uniform float uTime;
uniform vec3 uLight;
uniform vec4 uRipple0;
uniform vec4 uRipple1;
uniform vec4 uRipple2;
uniform vec4 uRipple3;
uniform sampler2D uPctMap;

const vec3 AIR_TOP = vec3(0.02, 0.18, 0.22);
const vec3 AIR_BOT = vec3(0.05, 0.32, 0.38);
const vec3 WATER_SHALLOW = vec3(0.18, 0.55, 0.62);
const vec3 WATER_DEEP = vec3(0.03, 0.26, 0.33);
const vec3 FOAM = vec3(0.94, 0.98, 1.0);

float rippleOne(vec2 xz, vec4 r) {
  float age = uTime - r.z;
  if (r.w < 0.001 || age < 0.0 || age > 2.2) return 0.0;
  float d = length(xz - r.xy);
  float wave = sin(d * 46.0 - age * 13.0);
  float env = exp(-age * 1.65) * exp(-d * 3.2);
  return wave * env * r.w * 0.055;
}

float ripples(vec2 xz) {
  return rippleOne(xz, uRipple0) + rippleOne(xz, uRipple1) +
         rippleOne(xz, uRipple2) + rippleOne(xz, uRipple3);
}

float waterY(vec2 xz) {
  float gerst =
    0.038 * sin(xz.x * 6.1 + uTime * 1.15) +
    0.018 * sin(xz.x * 10.8 - uTime * 1.55) +
    0.010 * sin(xz.x * 17.4 + uTime * 2.0) +
    0.004 * sin(xz.x * 34.0 + xz.y * 6.0 + uTime * 2.6);
  return uFill + xz.x * uTilt.x + gerst + ripples(xz);
}

vec3 waterNormal(vec2 xz) {
  float e = 0.01;
  float h = waterY(xz);
  return normalize(vec3(h - waterY(xz + vec2(e, 0.0)), e, h - waterY(xz + vec2(0.0, e))));
}

vec2 boxHit(vec3 ro, vec3 rd, vec3 bmin, vec3 bmax) {
  vec3 inv = 1.0 / rd;
  vec3 t0 = (bmin - ro) * inv;
  vec3 t1 = (bmax - ro) * inv;
  vec3 tsm = min(t0, t1);
  vec3 tbg = max(t0, t1);
  float tmin = max(max(tsm.x, tsm.y), tsm.z);
  float tmax = min(min(tbg.x, tbg.y), tbg.z);
  return vec2(tmin, tmax);
}

float caustics(vec3 p) {
  float c = 0.5 + 0.5 * sin(p.x * 3.6 + p.y * 2.1 + uTime * 0.45);
  c += 0.5 + 0.5 * sin(p.x * 5.8 - p.y * 1.4 + p.z * 2.2 - uTime * 0.32);
  c += 0.5 + 0.5 * sin((p.x + p.y) * 2.4 + uTime * 0.22);
  c /= 3.0;
  return smoothstep(0.28, 0.82, c);
}

vec3 shadeCrest(vec3 p, vec3 rd, float distToSurf) {
  vec3 n = waterNormal(p.xz);
  vec3 v = normalize(-rd);
  vec3 l = normalize(uLight);
  float ndv = clamp(dot(n, v), 0.0, 1.0);
  float fres = pow(1.0 - ndv, 3.6);
  float slope = 1.0 - clamp(n.y, 0.0, 1.0);
  vec3 h = normalize(l + v);
  float spec = pow(clamp(dot(n, h), 0.0, 1.0), 220.0);
  vec3 col = mix(WATER_SHALLOW, FOAM, clamp(slope * 1.2 + fres * 0.35, 0.0, 0.55));
  col += vec3(0.85, 0.95, 1.0) * spec * 0.9;
  float rim = exp(-distToSurf * 28.0);
  col = mix(WATER_SHALLOW, col, clamp(rim, 0.0, 1.0));
  return col;
}

vec3 shadeVolume(vec3 p, float thickness) {
  float depth = smoothstep(0.05, 1.65, thickness);
  vec3 col = mix(WATER_SHALLOW, WATER_DEEP, pow(depth, 0.72));
  col = mix(AIR_BOT * 1.15, col, 0.62);
  float glow = caustics(p) * 0.08 * (1.0 - depth * 0.5);
  col += WATER_SHALLOW * glow;
  col += vec3(0.35, 0.7, 0.78) * caustics(p * 0.55 + 1.4) * 0.04;

  for (int i = 0; i < 10; i++) {
    float fi = float(i);
    vec2 rnd = vec2(sin(fi * 91.7), cos(fi * 13.3));
    vec3 c = vec3(
      rnd.x * 0.42,
      -fract(uTime * (0.07 + fi * 0.011) + fi * 0.17) * 1.7,
      rnd.y * 0.18
    );
    float rad = 0.01 + fract(fi * 0.37) * 0.018;
    float d = length((p - c) * vec3(1.0, 0.7, 1.6));
    float b = smoothstep(rad, rad * 0.25, d);
    col += vec3(0.55, 0.82, 0.88) * b * 0.22;
  }
  return col;
}

vec3 percentTint(vec3 col, vec3 p, vec3 n, float dist) {
  float surfUv = (uFill - uBoxMin.y) / max(uBoxMax.y - uBoxMin.y, 0.001);
  vec2 textSize = vec2(0.58, 0.145);
  vec2 origin = vec2(0.055, surfUv - textSize.y - 0.018);
  origin.y = clamp(origin.y, 0.02, 1.0 - textSize.y - 0.01);

  vec2 luv = (vUv - origin) / textSize;
  luv += n.xz * 0.008;
  luv.x += 0.004 * sin(uTime * 0.28 + p.x * 0.6);
  luv.y += 0.003 * sin(uTime * 0.22);

  if (luv.x < -0.15 || luv.x > 1.15 || luv.y < -0.2 || luv.y > 1.2) {
    return col;
  }

  float near = 1.0 - smoothstep(0.02, 0.22, dist);
  float blur = mix(0.004, 0.055, near * near);
  vec2 px = vec2(blur, blur * 1.35);

  vec4 digit = texture2D(uPctMap, luv) * 0.16;
  digit += texture2D(uPctMap, luv + vec2(px.x, 0.0)) * 0.1;
  digit += texture2D(uPctMap, luv - vec2(px.x, 0.0)) * 0.1;
  digit += texture2D(uPctMap, luv + vec2(0.0, px.y)) * 0.1;
  digit += texture2D(uPctMap, luv - vec2(0.0, px.y)) * 0.1;
  digit += texture2D(uPctMap, luv + px * 0.72) * 0.08;
  digit += texture2D(uPctMap, luv - px * 0.72) * 0.08;
  digit += texture2D(uPctMap, luv + vec2(px.x, -px.y) * 0.72) * 0.08;
  digit += texture2D(uPctMap, luv + vec2(-px.x, px.y) * 0.72) * 0.08;
  digit += texture2D(uPctMap, luv + vec2(px.x * 1.7, 0.0)) * 0.06;
  digit += texture2D(uPctMap, luv - vec2(px.x * 1.7, 0.0)) * 0.06;

  float fade = 1.0 - near * 0.5;
  return mix(col, vec3(1.0), digit.a * 0.92 * fade);
}

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 rd = normalize(
    uCamForward +
    uCamRight * ndc.x * uTanHalfFov * uAspect +
    uCamUp * ndc.y * uTanHalfFov
  );
  vec3 ro = uCamPos;
  vec2 tbox = boxHit(ro, rd, uBoxMin, uBoxMax);
  vec3 air = mix(AIR_BOT, AIR_TOP, clamp(vUv.y, 0.0, 1.0));

  if (tbox.x > tbox.y || tbox.y < 0.0) {
    gl_FragColor = vec4(air, 1.0);
    return;
  }

  float tEnter = max(tbox.x, 0.0);
  float tExit = tbox.y;
  vec3 pEnter = ro + rd * tEnter;
  float ySurf = waterY(pEnter.xz);
  float dist = ySurf - pEnter.y;
  vec3 n = waterNormal(pEnter.xz);

  if (dist <= 0.0) {
    gl_FragColor = vec4(air, 1.0);
    return;
  }

  vec3 col = shadeVolume(pEnter, tExit - tEnter);
  float spec = pow(clamp(dot(normalize(uLight - rd), vec3(0.0, 0.0, 1.0)), 0.0, 1.0), 10.0);
  col += spec * 0.03;

  float edgeX = min(vUv.x, 1.0 - vUv.x);
  float edgeY = min(vUv.y, 1.0 - vUv.y);
  float rimX = 1.0 - smoothstep(0.0, 0.26, edgeX);
  float rimY = 1.0 - smoothstep(0.0, 0.22, edgeY);
  float rim = pow(max(rimX, rimY), 1.35);
  col = mix(col, WATER_SHALLOW, rim * 0.16);

  float crest = exp(-dist * 48.0) * smoothstep(0.0, 0.01, dist);
  col = mix(col, shadeCrest(pEnter, rd, dist), crest);

  col = percentTint(col, pEnter, n, dist);

  gl_FragColor = vec4(col, 1.0);
}
`;
