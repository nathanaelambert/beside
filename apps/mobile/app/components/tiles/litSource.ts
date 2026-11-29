// The one shader that turns the world's buffers into the final picture.
//
// Inputs, all drawn in world art pixels:
//   albedo   the tiles and characters, in painter's order
//   normals  the same sprites from the normal maps (view space: x right, y up, z toward you)
//   heights  R = height inside the sprite (0…64 px), G = the sprite's base height + 64
//            (0…255 px), B = 1 - glow (the lantern and the "+" shine on their own)
//   shadows  R = shadow from the sun, G = shadow from lamps, B = contact shadow under things
//   field    drawn on the ground plane, smooth between cell centres: R = land, G = nearness to
//            land (1 on land, 0 far out)
//   shelter  same layout: R, G, B = how sheltered from travelling wave 0, 1, 2
//
// Lighting runs in "real" units: x across the screen, y toward you along the ground (screen y
// doubled, since the ground is seen at 30 degrees), z up.
//
// The water is a surface at SEA_LEVEL, raised and tilted by the swell (sine trains on the grid,
// see island/sea.ts) and by travelling waves (straight crests that roll in, steepen near land
// and crash on the cliffs that face them). Any pixel below that surface is under water: the
// island's deep layer and boat hulls show through it, and the waterline climbs the cliffs. All
// of it is shaded in the tile pack's own blues, quantised with ordered dithering so it stays
// pixel art.

import { CHOP, MAX_WAVES, SEA_LEVEL, SWELL } from "../island/sea"

export const MAX_LIGHTS = 16

const f = (n: number) => (Number.isInteger(n) ? `${n}.0` : `${n}`)

/** The swell as SkSL, from the same numbers the boats ride on. */
const swellTerms = SWELL.map(
  (t) =>
    `train(g, float2(${f(t.dir[0])}, ${f(t.dir[1])}), ${f(t.length)}, ${f(t.speed)}, ${f(t.amp)} * m, ${f(t.phase)})`,
).join("\n       + ")

const source = `
uniform shader albedo;
uniform shader normals;
uniform shader heights;
uniform shader shadows;
uniform shader field;
uniform shader shelter;

uniform float time;
uniform float deep;
uniform float3 ambient;
uniform float3 sunDir;
uniform float3 sunColor;
uniform float lightCount;
uniform float4 lightPos[${MAX_LIGHTS}];
uniform float4 lightCol[${MAX_LIGHTS}];
uniform float4 waveA[${MAX_WAVES}];
uniform float4 waveB[${MAX_WAVES}];
uniform float4 waveC[${MAX_WAVES}];
uniform float3 gradeLow;          // colour grade: into the darkest tones...
uniform float3 gradeHigh;         // ...and into the brightest
uniform float4 glintFrom;         // where the water's sparkle comes from, and how tight it is
uniform float3 glintColor;
uniform float shadowDepth;        // how much of the sun a shadow takes away
uniform float3 waterTint;         // the sky the water mirrors

const float K = 1.155;            // screen px of height -> real px
const float3 VIEW = float3(0.0, 0.866, 0.5);
const float SEA = ${f(SEA_LEVEL)};
const float TAU = 6.2831853;

// --- Pixel-art helpers ------------------------------------------------------------------------

// The pack's blues, darkest to lightest, then foam white (the Apollo palette).
half3 blue(float i) {
  if (i < 0.5) return half3(0.090, 0.125, 0.220);
  if (i < 1.5) return half3(0.145, 0.227, 0.369);
  if (i < 2.5) return half3(0.235, 0.369, 0.545);
  if (i < 3.5) return half3(0.310, 0.561, 0.729);
  if (i < 4.5) return half3(0.451, 0.745, 0.827);
  if (i < 5.5) return half3(0.643, 0.867, 0.859);
  return half3(0.922, 0.929, 0.914);
}

// 4 x 4 ordered dither threshold in 0…1.
float bayer(float2 p) {
  float x = mod(floor(p.x), 4.0);
  float y = mod(floor(p.y), 4.0);
  float x0 = mod(x, 2.0);
  float y0 = mod(y, 2.0);
  float x1 = floor(x * 0.5);
  float y1 = floor(y * 0.5);
  float lo = abs(x0 - y0) * 2.0 + y0;
  float hi = abs(x1 - y1) * 2.0 + y1;
  return (4.0 * lo + hi + 0.5) / 16.0;
}

float hash(float2 p) {
  float3 q = fract(float3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}

float vnoise(float2 p) {
  float2 i = floor(p);
  float2 t = fract(p);
  t = t * t * (3.0 - 2.0 * t);
  float a = hash(i);
  float b = hash(i + float2(1.0, 0.0));
  float c = hash(i + float2(0.0, 1.0));
  float d = hash(i + float2(1.0, 1.0));
  return mix(mix(a, b, t.x), mix(c, d, t.x), t.y);
}

// --- Grid and maps ----------------------------------------------------------------------------

// Ground-plane screen px <-> grid cells.
float2 toGrid(float2 s) { return float2(s.x / 16.0 + s.y / 8.0, s.y / 8.0 - s.x / 16.0) * 0.5; }
float2 toScreen(float2 g) { return float2((g.x - g.y) * 16.0, (g.x + g.y) * 8.0); }

// (land, nearness) at a grid point.
float2 landAt(float2 g) {
  half4 v = field.eval(toScreen(g));
  return float2(v.r, v.g);
}

// 1 within a few cells of a coastline: the only places crashes throw spray.
float coastAt(float2 g) { return float(field.eval(toScreen(g)).b); }

float shelterFor(half3 s, int i) {
  if (i == 0) return float(s.r);
  if (i == 1) return float(s.g);
  return float(s.b);
}

// --- The water surface ------------------------------------------------------------------------

// One sine train: (height, slope along u, slope along v) in px and px per cell.
float3 train(float2 g, float2 dir, float len, float speed, float amp, float phase) {
  float k = TAU / len;
  float th = dot(g, dir) * k - speed * time + phase;
  return float3(amp * sin(th), amp * k * cos(th) * dir);
}

float3 swell(float2 g) {
  float m = 1.0 + 0.8 * deep;
  float3 h = ${swellTerms};
  float2 d1 = float2(${f(CHOP.a.dir[0])}, ${f(CHOP.a.dir[1])});
  float2 d2 = float2(${f(CHOP.b.dir[0])}, ${f(CHOP.b.dir[1])});
  float k1 = TAU / ${f(CHOP.a.length)};
  float k2 = TAU / ${f(CHOP.b.length)};
  float t1 = dot(g, d1) * k1 - ${f(CHOP.a.speed)} * time;
  float t2 = dot(g, d2) * k2 - ${f(CHOP.b.speed)} * time;
  float a = ${f(CHOP.amp)} * m;
  h.x += a * sin(t1) * sin(t2);
  h.yz += a * (k1 * cos(t1) * sin(t2) * d1 + k2 * sin(t1) * cos(t2) * d2);
  return h;
}

// When wave i's crest passes ground point g (it travels along dir at speed, its crest at
// s0 + speed * (t - t0)).
float arrival(float4 A, float4 B, float2 g) {
  return A.w + (dot(g, A.xy) - A.z) / B.x;
}

// Did wave i's crest meet wave j's on its way to g? Two crests that meet absorb each other in
// foam, so i never gets past that point. Crests are straight lines at constant speeds, so the
// meeting can be found exactly: going back along i's path from g, the gap between their arrival
// times closes at a steady rate. Returns when they met, or -1.
float metOnTheWay(float4 Ai, float4 Bi, float4 Aj, float4 Bj, float4 Cj, int j, float2 g,
                  float ti, float tj) {
  if (Bj.z < 0.5 || tj >= ti) return -1.0;           // i gets to g first: nothing in its way
  float closing = 1.0 / Bi.x - dot(Ai.xy, Aj.xy) / Bj.x;
  if (closing <= 0.0) return -1.0;                   // j runs ahead of i: they never meet
  float back = (ti - tj) / closing;                  // cells back along i's path
  float tm = ti - back / Bi.x;
  if (tm < max(Ai.w, Aj.w)) return -1.0;             // before one of them existed
  // Only where j's segment actually was.
  float2 m = g - Ai.xy * back;
  if (abs(dot(m, float2(-Aj.y, Aj.x)) - Cj.x) > Cj.y) return -1.0;
  // Not if land had already taken j there.
  half3 there = shelter.eval(toScreen(m)).rgb;
  if (shelterFor(there, j) > 0.5) return -1.0;
  return tm;
}

// Travelling waves at a ground point, added to the surface h. Reports how much crest is there
// (for the light band and whitecaps), how much dip runs ahead of it, and how much foam crashes
// (on land, or where two waves met) have left.
float3 travel(float2 g, float near, half3 lee, float3 h, out float crest, out float trough,
              out float foam, out float3 rolling) {
  crest = 0.0;
  trough = 0.0;
  foam = 0.0;
  rolling = float3(0.0);
  float t0 = waveB[0].z > 0.5 ? arrival(waveA[0], waveB[0], g) : 0.0;
  float t1 = waveB[1].z > 0.5 ? arrival(waveA[1], waveB[1], g) : 0.0;
  float t2 = waveB[2].z > 0.5 ? arrival(waveA[2], waveB[2], g) : 0.0;
  for (int i = 0; i < ${MAX_WAVES}; i++) {
    float4 A = waveA[i];
    float4 B = waveB[i];
    float4 C = waveC[i];
    if (B.z < 0.5) continue;
    float2 d = A.xy;
    // Across the wave: inside its segment, thinning out over the last cell or so at each end.
    float lateral = dot(g, float2(-d.y, d.x)) - C.x;
    float edge = C.y - abs(lateral);
    if (edge < -0.6) continue;
    float ends = smoothstep(-0.6, 1.4, edge);
    float age = time - A.w;
    float ti = i == 0 ? t0 : (i == 1 ? t1 : t2);
    float ph = (ti - time) * B.x;                // cells still to go before the crest is here
    if (ph > 2.0 || ph < -10.0) continue;
    float open = 1.0 - shelterFor(lee, i);
    if (open < 0.02) continue;
    // Met another wave on the way here? Then it's foam, not a wave, from there on.
    bool gone = false;
    for (int j = 0; j < ${MAX_WAVES}; j++) {
      if (j == i || gone) continue;
      float tj = j == 0 ? t0 : (j == 1 ? t1 : t2);
      if (metOnTheWay(A, B, waveA[j], waveB[j], waveC[j], j, g, ti, tj) >= 0.0) gone = true;
      // Where the two meet, foam bursts and spreads either way.
      float2 dj = waveA[j].xy;
      bool inJ = abs(dot(g, float2(-dj.y, dj.x)) - waveC[j].x) < waveC[j].y + 0.3;
      if (j > i && waveB[j].z > 0.5 && inJ) {
        float closing = 1.0 / B.x - dot(d, waveA[j].xy) / waveB[j].x;
        float meet = 0.5 * (ti + tj);
        float tau = time - meet;
        if (closing > 0.0 && tau > -0.15 && tau < 3.0 && meet > max(A.w, waveA[j].w)
            && shelterFor(lee, j) < 0.5) {
          float apart = abs(ti - tj) / closing;  // cells from where they met
          float reach = min(0.25 + 0.45 * tau, 1.2);
          float burst = smoothstep(-0.15, 0.1, tau) * (1.0 - smoothstep(0.4, 3.0, tau));
          float size = smoothstep(0.0, 6.0, min(age, time - waveA[j].w));
          foam = max(foam, burst * size * open * ends * (1.0 - smoothstep(reach * 0.4, reach, apart)));
        }
      }
    }
    if (gone) continue;
    // How big the wave is here: it grows as it rolls in, stands up over the shallows near land,
    // and thins out toward its ends and wherever land took part of it.
    float big = smoothstep(0.0, 6.0, age) * open * ends * (1.0 + 0.7 * smoothstep(0.84, 0.95, near));
    float amp = B.y * big;
    // A steep front, a long back, and a shallow dip just ahead of it.
    float front = exp(-ph * ph / 0.07);
    float back = exp(-ph * ph / 0.9);
    float q = ph - 0.55;
    float dip = exp(-q * q / 0.12);
    float prof = ph > 0.0 ? front : back;
    float dprof = (ph > 0.0 ? -2.0 * ph / 0.07 * front : -2.0 * ph / 0.9 * back)
                + 0.25 * 2.0 * q / 0.12 * dip;
    rolling += float3(amp * (prof - 0.25 * dip), amp * dprof * d);
    // Drawn in screen pixels: a light line on the crest, a paler band behind it on big waves
    // and a darker line ahead. Every band thins with the wave, so a wave tapers away at its
    // ends and where it was cut, instead of stopping on a hard edge.
    float px = ph * length(float2((d.x - d.y) * 16.0, (d.x + d.y) * 8.0));
    float core = 0.4 + 1.6 * big;
    float paler = core + 2.0 * max(big - 0.6, 0.0);
    float dark = 0.3 + 1.5 * max(big - 0.2, 0.0);
    if (big > 0.1) {
      if (px <= 0.5 && px > 0.5 - core) {
        // Big crests break into whitecaps, in runs along their length.
        float run = vnoise(float2(lateral * 1.6, age * 0.7));
        crest = max(crest, run < smoothstep(0.95, 1.55, big) ? 3.0 : 2.0);
      } else if (px <= 0.5 && px > 0.5 - paler) {
        crest = max(crest, 1.0);
      } else if (px > 0.5 && px < 0.5 + dark) {
        trough = 1.0;
      }
    }
    // The crash: once the crest reaches land just ahead of it, foam bursts at the cliff and
    // spreads back out over the water. At the end of a wall it spills a little past the corner,
    // over the part of the wave that rolls on, thinning as it goes.
    float tau = -ph / B.x;
    if (tau > -0.15 && tau < 3.0 && near > 0.84) {
      float2 sd = float2(-d.y, d.x);
      float2 hit = g + d * 0.9;
      float ahead = landAt(hit).x;
      ahead = max(ahead, 0.8 * max(landAt(hit + sd * 0.7).x, landAt(hit - sd * 0.7).x));
      ahead = max(ahead, 0.5 * max(landAt(hit + sd * 1.4).x, landAt(hit - sd * 1.4).x));
      float burst = smoothstep(-0.15, 0.1, tau) * (1.0 - smoothstep(0.5, 3.0, tau));
      float wall = (1.0 - near) * 16.0 - 0.5;
      float reach = min(0.45 + 0.7 * tau, 1.7);
      float spread = 1.0 - smoothstep(reach * 0.45, reach, wall);
      foam = max(foam, burst * ahead * spread * open * ends * smoothstep(1.0, 3.0, B.y));
    }
  }
  return h + rolling;
}

// Everything about the water at one ground point; "rolling" is the travelling waves' share.
float3 surface(float2 g, out float near, out float crest, out float trough, out float foam,
               out float3 rolling) {
  near = landAt(g).y;
  half3 lee = shelter.eval(toScreen(g)).rgb;
  return travel(g, near, lee, swell(g), crest, trough, foam, rolling);
}

// Spray thrown up where a crest is crashing right now, seen at this pixel. The spray is a thin
// sheet standing in the water just off a cliff that faces the wave. Look for it straight below
// the pixel, from the water up, keeping only what's in front of whatever the pixel shows (at
// height z): spray thrown up behind a cliff stays behind it, and only shows where it rises
// above the island. Returns (amount, height of the spray found).
float2 spray(float2 p, float z) {
  if (waveB[0].z + waveB[1].z + waveB[2].z < 0.5) return float2(0.0);
  if (coastAt(toGrid(float2(p.x, p.y + SEA + 14.0))) < 0.5) return float2(0.0);
  for (int k = 0; k < 15; k++) {
    float up = 0.5 + 2.0 * float(k);
    float zz = SEA + up;
    if (zz < z + 0.5) continue;                    // behind what's drawn here
    float2 g = toGrid(float2(p.x, p.y + zz));
    float land = landAt(g).x;
    if (land < 0.12 || land >= 0.5) continue;      // just off a cliff, on the water side
    for (int i = 0; i < ${MAX_WAVES}; i++) {
      float4 A = waveA[i];
      float4 B = waveB[i];
      if (B.z < 0.5) continue;
      float2 d = A.xy;
      float along = dot(g, float2(-d.y, d.x));
      if (abs(along - waveC[i].x) > waveC[i].y) continue;
      float tau = -(dot(g, d) - (A.z + B.x * (time - A.w))) / B.x;
      if (tau < 0.0 || tau > 1.9) continue;
      // How squarely the cliff here faces the wave: lower toward the end of a wall, so the
      // spray tapers off around a corner instead of stopping on a straight line.
      float facing = smoothstep(0.3, 0.85, landAt(g + d * 0.7).x)
                   * (1.0 - smoothstep(0.25, 0.6, landAt(g - d * 0.6).x));
      if (facing <= 0.0) continue;
      // Taller for bigger waves, ragged along the wall, shooting up then falling back.
      float rag = 0.65 + 0.7 * vnoise(float2(along * 2.5, time * 2.0));
      rag *= smoothstep(-0.6, 1.4, waveC[i].y - abs(along - waveC[i].x));
      float tall = (5.0 + 3.5 * B.y) * smoothstep(0.0, 6.0, time - A.w) * rag * facing;
      float top = tall * (tau < 0.3 ? tau / 0.3 : max(0.0, 1.0 - (tau - 0.3) / 1.6));
      if (up < top) return float2(1.0 - 0.6 * up / max(top, 0.01), zz);
    }
  }
  return float2(0.0);
}

// --- Light ------------------------------------------------------------------------------------

// Diffuse light (shine = 0) or the glints off wet surfaces (shine = 1).
float3 light(float3 n, float3 P, half4 sh, float shine) {
  float3 sum = shine > 0.0 ? float3(0.0) : ambient * (1.0 - 0.55 * sh.b);
  if (shine > 0.0) {
    float3 h = normalize(sunDir + VIEW);
    sum += sunColor * pow(max(dot(n, h), 0.0), 220.0) * (1.0 - sh.r);
  } else {
    // Wrapped: faces turned a little away from the sun still get some of it.
    sum += sunColor * clamp((dot(n, sunDir) + 0.45) / 1.45, 0.0, 1.0) * (1.0 - shadowDepth * sh.r);
  }
  for (int i = 0; i < ${MAX_LIGHTS}; i++) {
    if (float(i) >= lightCount) break;
    float4 lp = lightPos[i];
    float3 L = float3(lp.x, 2.0 * lp.y, lp.z * K) - P;
    float d = length(L);
    float reach = lp.w;
    if (d >= reach) continue;
    float att = 1.0 - d / reach;
    att *= att;
    float3 l = L / max(d, 0.001);
    float3 c = lightCol[i].rgb * att * (1.0 - 0.85 * sh.g);
    if (shine > 0.0) {
      float3 h = normalize(l + VIEW);
      sum += c * pow(max(dot(n, h), 0.0), 60.0) * 2.0;
    } else {
      sum += c * clamp((dot(n, l) + 0.35) / 1.35, 0.0, 1.0);
    }
  }
  return sum;
}

// Light in eighths of brightness, so lamplight on the water falls in flat steps like
// everything else. Only the brightness is stepped: stepping each channel apart would tint
// whites pink or lavender.
float3 stepped(float3 l) {
  float b = dot(l, float3(0.299, 0.587, 0.114));
  return l * (floor(b * 8.0 + 0.5) / 8.0) / max(b, 0.001);
}

float lum(float3 c) { return dot(c, float3(0.299, 0.587, 0.114)); }

// The water's colour at a ground point g seen at pixel p: flat tones and short strokes, like
// pixel-art water, never dithered.
half3 water(float2 p, float2 g, float3 h, float near, float crest, float trough, float foam,
            float3 rolling, half4 sh) {
  // Steeper than life, so the swell reads at this size. Rolling waves show as lines (below),
  // not as broad shading, so the tone only follows the swell; glints follow everything.
  float3 n = normalize(float3(-3.0 * K * (h.y - h.z) / 32.0, -3.0 * K * (h.y + h.z) / 32.0, 1.0));
  float3 sw = h - rolling;
  float3 ns = normalize(float3(-3.0 * K * (sw.y - sw.z) / 32.0, -3.0 * K * (sw.y + sw.z) / 32.0, 1.0));
  float2 q = float2(p.x, p.y + SEA + h.x);        // this water's spot on the ground plane
  float m = 1.0 + 0.8 * deep;
  // Open water, a ragged band of lighter shallows around the land, darker in the deep sea.
  float rag = vnoise(q * 0.3);
  float shallow = step(0.5, smoothstep(0.85, 0.94, near) + 0.4 * (rag - 0.5));
  float idx = 2.0 + shallow - step(0.5, deep);
  // Strokes: crests and sunny facets a shade lighter, troughs a shade darker, drawn out
  // sideways by a stretched noise so they read as little horizontal dashes.
  float streak = vnoise(float2(q.x / 8.0 + time * 0.35, q.y / 2.2 - time * 0.2));
  float s = 0.25 * sw.x / (2.4 * m) + 1.0 * (dot(ns, sunDir) - sunDir.z) + (streak - 0.5);
  if (s > 0.33) idx += 1.0;
  else if (s < -0.42) idx -= 1.0;
  // A rolling wave: a light line along its crest, a paler band behind it, a darker line ahead.
  if (crest > 1.5) idx = max(idx, 3.0 + shallow) + 1.0;
  else if (crest > 0.5) idx = min(idx + 1.0, 4.0 + shallow);
  else if (trough > 0.5) idx = max(idx - 1.0, 1.0);
  if (float(sh.r) > 0.5) idx -= 1.0;
  half3 c = blue(clamp(idx, 0.0, 5.0));

  if (crest > 2.5) c = blue(6.0);                  // whitecap
  // Foam a crash (or two waves meeting) leaves behind: two tones, with holes, so it reads as
  // froth that breaks up as it thins, thick in places and thin in others.
  float2 fq = float2(g.x - g.y, g.x + g.y) + float2(time * 0.12, -time * 0.08);
  float froth = foam * (0.5 + 0.45 * vnoise(fq * 0.9 + 3.1));
  if (froth > 0.03) {
    float v = 0.6 * vnoise(fq * 2.6) + 0.4 * vnoise(fq * 7.0 + 7.3);
    if (v < froth - 0.14) c = blue(6.0);
    else if (v < froth + 0.02) c = blue(5.0);
  }

  float3 P = float3(p.x, 2.0 * q.y, (SEA + h.x) * K);
  // Diffuse light follows the swell only: a rolling wave shows as its bands of colour, never as
  // a smooth ramp of shading down its face. The water also mirrors the sky's colour.
  half3 lit = half3(float3(c) * waterTint * stepped(light(ns, P, sh, 0.0)));
  // Sunlight sparkling off the water: the surface's normals, jittered pixel by pixel by a
  // drifting noise, mirror the sun to the eye here and there. Twinkles on its own, gathers on
  // the faces of rolling crests, and fades with the daylight.
  float2 jq = floor(q);
  float jx = vnoise(jq * float2(0.41, 0.67) + float2(time * 1.9, -time * 1.3)) - 0.5;
  float jy = vnoise(jq * float2(0.59, 0.31) + float2(-time * 1.2, time * 2.1) + 9.1) - 0.5;
  float3 nj = normalize(n + float3(jx, jy, 0.0) * 0.55);
  float sparkle = pow(max(dot(reflect(-VIEW, nj), glintFrom.xyz), 0.0), glintFrom.w);
  sparkle *= lum(sunColor) * 1.6 * (1.0 - float(sh.r));
  // Lamps glint too, at night.
  float lamp = lum(light(n, P, sh, 1.0));
  if (foam < 0.1) {
    if (sparkle > 0.45) lit = half3(glintColor) * half(0.85 + 0.15 * min(sparkle, 1.0));
    else if (lamp > 0.45) lit = half3(blue(6.0)) * half(0.85 + 0.15 * min(lamp, 1.0));
    else if (max(sparkle, lamp) > 0.25) lit = max(lit, half3(mix(float3(blue(5.0)), glintColor, 0.5)) * half(0.9));
  }
  return lit;
}

// The colour grade, over everything: one tint into the dark tones, another into the bright.
half3 grade(half3 c) {
  float l = lum(float3(c));
  return half3(float3(c) * mix(gradeLow, gradeHigh, smoothstep(0.06, 0.7, l)));
}

// The water at a pixel, as if nothing stood in front of it. Computed the same way everywhere,
// so the water never changes across the edge of a sprite standing in it. Reports the height of
// the surface there.
half3 waterAt(float2 p, half4 sh, out float level) {
  // Find where the surface is under this pixel (one refinement is plenty).
  float2 g = toGrid(float2(p.x, p.y + SEA));
  float z = SEA + swell(g).x;
  g = toGrid(float2(p.x, p.y + z));
  float near = 0.0;
  float crest = 0.0;
  float trough = 0.0;
  float foam = 0.0;
  float3 rolling = float3(0.0);
  float3 h = surface(g, near, crest, trough, foam, rolling);
  level = SEA + h.x;
  return water(p, g, h, near, crest, trough, foam, rolling, sh);
}

// Spray in front of whatever a pixel shows at height z, painted over its colour.
half3 withSpray(half3 c, float2 p, float z, half4 sh) {
  float2 s = spray(p, z);
  if (s.x > 0.0 && vnoise(float2(p.x * 0.45, (p.y + time * 26.0) * 0.4)) < s.x * 0.85) {
    float3 P = float3(p.x, 2.0 * (p.y + s.y), s.y * K);
    return half3(float3(blue(6.0)) * stepped(light(float3(0.0, 0.0, 1.0), P, sh, 0.0)));
  }
  return c;
}

half4 main(float2 xy) {
  float2 p = floor(xy) + 0.5;
  half4 a = albedo.eval(p);
  half4 sh = shadows.eval(p);
  float level = SEA;

  if (a.a > 0.02) {
    half4 nn = normals.eval(p);
    half4 hh = heights.eval(p);
    float3 nv = nn.a > 0.0 ? normalize(float3(nn.rgb / nn.a) * 2.0 - 1.0) : float3(0.0, 0.0, 1.0);
    float z = hh.a > 0.0 ? (hh.r / hh.a) * 64.0 + (hh.g / hh.a) * 255.0 - 64.0 : 0.0;
    float glow = hh.a > 0.0 ? 1.0 - hh.b / hh.a : 0.0;
    float3 n = float3(nv.x, dot(nv.yz, float2(-0.5, 0.866)), dot(nv.yz, float2(0.866, 0.5)));
    float3 P = float3(p.x, 2.0 * (p.y + z), z * K);
    float3 base = float3(a.rgb) / float(a.a);       // the buffers hold premultiplied colour
    float3 raw = base * light(n, P, sh, 0.0);
    // Soften anything pushed past white by a nearby lamp.
    half3 lit = half3(raw / (1.0 + 0.6 * max(raw - 0.75, float3(0.0))));
    lit = mix(lit, half3(base * 1.1), half(glow));
    if (glow > 0.5) return half4(lit, 1.0);

    // Near the water: the waterline, wet stone, and what's below the surface.
    if (z < 7.0) {
      // The water against this spot decides whether it's under the surface (and where the
      // waterline is). Big crests climb the cliffs, but never wash over the top.
      float2 g = toGrid(float2(p.x, p.y + z));
      float near = 0.0;
      float crest = 0.0;
      float trough = 0.0;
      float foam = 0.0;
      float3 rolling = float3(0.0);
      float3 h = surface(g, near, crest, trough, foam, rolling);
      float against = min(SEA + h.x, 6.0);
      float above = z - against;
      if (above < 0.0) {
        // Under water: the same water as anywhere else at this pixel, with the stone showing
        // through only where it's just below the surface.
        half3 w = waterAt(p, sh, level);
        half3 seen = lit * half3(0.55, 0.75, 0.82);
        lit = above > -2.5 ? mix(seen, w, 0.4) : (above > -5.0 ? mix(seen, w, 0.7) : w);
      } else if (above < 1.0) {
        // The waterline: a broken line of foam.
        float gap = vnoise(float2((g.x - g.y) * 4.0, time * 1.5));
        if (gap > 0.35 || foam > 0.3)
          lit = half3(float3(blue(5.0)) * stepped(light(float3(0.0, 0.0, 1.0), P, sh, 0.0)));
      } else if (above < 3.5) {
        lit *= 0.78;    // wet stone
      }
    }
    if (z < 30.0) lit = withSpray(lit, p, z, sh);
    if (a.a > 0.98) return half4(grade(lit), 1.0);
    // A see-through sprite (the lighthouse while you're behind it): the water shows under it.
    half3 behind = waterAt(p, sh, level);
    return half4(grade(mix(behind, lit, half(a.a))), 1.0);
  }

  half3 w = waterAt(p, sh, level);
  return half4(grade(withSpray(w, p, level, sh)), 1.0);
}
`

export const litSource = source
