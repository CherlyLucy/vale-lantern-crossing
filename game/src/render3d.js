// A tiny software 3D renderer on Canvas2D: flat-shaded polygons, painter's
// sort, distance fog. No library, no GPU — the whole vale is a few thousand
// triangles a frame, which Canvas2D eats happily and which keeps every
// screenshot identical on every machine.

// ---- colour helpers -------------------------------------------------------
export function hexRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
export const rgbCss = ([r, g, b], a = 1) =>
  a >= 1 ? `rgb(${r | 0},${g | 0},${b | 0})` : `rgba(${r | 0},${g | 0},${b | 0},${a})`;
export function mix(c1, c2, t) {
  return [c1[0] + (c2[0] - c1[0]) * t, c1[1] + (c2[1] - c1[1]) * t, c1[2] + (c2[2] - c1[2]) * t];
}
export const shade = (c, f) => [c[0] * f, c[1] * f, c[2] * f];

// ---- camera ---------------------------------------------------------------
/**
 * Camera at (x, y, z) looking along `yaw` (radians, 0 = south/+Z, matching
 * heading) and tilted down by `pitch`. project() returns [sx, sy, depth] in
 * a 1280x800 logical frame, or null behind the near plane.
 */
export function makeCamera(x, y, z, yaw, pitch, w, h, fov) {
  const sy = Math.sin(yaw), cy = Math.cos(yaw);
  const sp = Math.sin(pitch), cp = Math.cos(pitch);
  const right = [-cy, 0, sy]; // facing south (+Z), screen-right is west
  const fwd = [sy * cp, -sp, cy * cp];
  const up = [sy * sp, cp, cy * sp];
  const cx = w / 2, cyy = h / 2;
  return {
    x, y, z, yaw, pitch,
    project(px, py, pz) {
      const dx = px - x, dy = py - y, dz = pz - z;
      const depth = dx * fwd[0] + dy * fwd[1] + dz * fwd[2];
      if (depth < 2) return null;
      const rx = dx * right[0] + dz * right[2];
      const uy = dx * up[0] + dy * up[1] + dz * up[2];
      return [cx + (fov * rx) / depth, cyy - (fov * uy) / depth, depth];
    },
    /** Depth only, for culling before building polygons. */
    depthOf(px, py, pz) {
      return (px - x) * fwd[0] + (py - y) * fwd[1] + (pz - z) * fwd[2];
    },
  };
}

// ---- polygon soup ---------------------------------------------------------
/** Collects world-space polygons, then paints them far-to-near with fog. */
export class PolySoup {
  constructor() { this.polys = []; }
  add(pts, color, alpha = 1) {
    if (pts.length >= 3) this.polys.push({ pts, color, alpha });
  }
  get size() { return this.polys.length; }

  paint(ctx, cam, fogColor, fogNear, fogFar, ambient = 1) {
    const drawn = [];
    for (const p of this.polys) {
      let depth = 0;
      const screen = [];
      let ok = true;
      for (const [x, y, z] of p.pts) {
        const s = cam.project(x, y, z);
        if (!s) { ok = false; break; }
        screen.push(s); depth += s[2];
      }
      if (!ok) continue;
      depth /= p.pts.length;
      if (depth > fogFar * 1.25) continue;
      // Cheap off-screen rejection.
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const [sx, sy] of screen) {
        if (sx < minX) minX = sx; if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy; if (sy > maxY) maxY = sy;
      }
      if (maxX < -60 || minX > ctx.canvas.width + 60 || maxY < -60 || minY > ctx.canvas.height + 60) continue;
      drawn.push({ screen, depth, color: p.color, alpha: p.alpha });
    }
    drawn.sort((a, b) => b.depth - a.depth);
    for (const d of drawn) {
      const fogT = Math.min(1, Math.max(0, (d.depth - fogNear) / (fogFar - fogNear)));
      const col = shade(mix(d.color, fogColor, fogT * 0.82), ambient);
      ctx.fillStyle = rgbCss(col, d.alpha);
      ctx.beginPath();
      ctx.moveTo(d.screen[0][0], d.screen[0][1]);
      for (let i = 1; i < d.screen.length; i++) ctx.lineTo(d.screen[i][0], d.screen[i][1]);
      ctx.closePath();
      ctx.fill();
    }
    return drawn.length;
  }
}

// ---- shape builders (all append to a PolySoup) -----------------------------
const rotY = (x, z, a) => [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];

/** Axis-aligned-ish box, rotatable around Y. Faces shaded by compass side. */
export function addBox(soup, cx, cy, cz, w, h, d, color, rot = 0, topColor = null) {
  const hw = w / 2, hd = d / 2;
  const corners = [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]
    .map(([x, z]) => { const [rx, rz] = rotY(x, z, rot); return [cx + rx, cz + rz]; });
  const faceShade = [0.72, 0.95, 0.82, 0.6];
  for (let i = 0; i < 4; i++) {
    const [ax, az] = corners[i], [bx, bz] = corners[(i + 1) % 4];
    soup.add([[ax, cy, az], [bx, cy, bz], [bx, cy + h, bz], [ax, cy + h, az]],
      shade(color, faceShade[i]));
  }
  soup.add(corners.map(([x, z]) => [x, cy + h, z]), topColor ?? shade(color, 1.12));
}

/** Cone (trees, roofs, spires, mountains). */
export function addCone(soup, cx, cy, cz, radius, height, color, segments = 7, rot = 0) {
  for (let i = 0; i < segments; i++) {
    const a1 = rot + (i / segments) * Math.PI * 2;
    const a2 = rot + ((i + 1) / segments) * Math.PI * 2;
    const light = 0.68 + 0.42 * Math.max(0, Math.cos(a1 + 0.9));
    soup.add([
      [cx + Math.cos(a1) * radius, cy, cz + Math.sin(a1) * radius],
      [cx + Math.cos(a2) * radius, cy, cz + Math.sin(a2) * radius],
      [cx, cy + height, cz],
    ], shade(color, light));
  }
}

/** Cylinder with optional per-band colours (the lighthouse stripes). */
export function addCylinder(soup, cx, cy, cz, rBottom, rTop, height, color, segments = 9, bands = null) {
  const bandCount = bands ? bands.length : 1;
  for (let b = 0; b < bandCount; b++) {
    const y0 = cy + (height * b) / bandCount, y1 = cy + (height * (b + 1)) / bandCount;
    const r0 = rBottom + (rTop - rBottom) * (b / bandCount);
    const r1 = rBottom + (rTop - rBottom) * ((b + 1) / bandCount);
    const col = bands ? bands[b] : color;
    for (let i = 0; i < segments; i++) {
      const a1 = (i / segments) * Math.PI * 2, a2 = ((i + 1) / segments) * Math.PI * 2;
      const light = 0.66 + 0.44 * Math.max(0, Math.cos(a1 + 0.9));
      soup.add([
        [cx + Math.cos(a1) * r0, y0, cz + Math.sin(a1) * r0],
        [cx + Math.cos(a2) * r0, y0, cz + Math.sin(a2) * r0],
        [cx + Math.cos(a2) * r1, y1, cz + Math.sin(a2) * r1],
        [cx + Math.cos(a1) * r1, y1, cz + Math.sin(a1) * r1],
      ], shade(col, light));
    }
  }
}

/** Squashed octahedron: heads, boulders, crystal shards, lantern globes. */
export function addBlob(soup, cx, cy, cz, rx, ry, rz, color, rot = 0) {
  const ring = [];
  for (let i = 0; i < 6; i++) {
    const a = rot + (i / 6) * Math.PI * 2;
    ring.push([cx + Math.cos(a) * rx, cy, cz + Math.sin(a) * rz]);
  }
  for (let i = 0; i < 6; i++) {
    const a = ring[i], b = ring[(i + 1) % 6];
    const light = 0.7 + 0.4 * Math.max(0, Math.cos(rot + (i / 6) * Math.PI * 2 + 0.9));
    soup.add([a, b, [cx, cy + ry, cz]], shade(color, light));
    soup.add([b, a, [cx, cy - ry, cz]], shade(color, light * 0.72));
  }
}

/** Flat quad strip along a polyline at terrain height (the Lantern Road). */
export function addRibbon(soup, points, width, color, heightFn, lift = 0.55) {
  for (let i = 0; i < points.length - 1; i++) {
    const [ax, az] = points[i], [bx, bz] = points[i + 1];
    const dx = bx - ax, dz = bz - az;
    const len = Math.hypot(dx, dz) || 1;
    const nx = (-dz / len) * width / 2, nz = (dx / len) * width / 2;
    const seg = Math.max(1, Math.round(len / 55));
    for (let s = 0; s < seg; s++) {
      const t0 = s / seg, t1 = (s + 1) / seg;
      const x0 = ax + dx * t0, z0 = az + dz * t0, x1 = ax + dx * t1, z1 = az + dz * t1;
      const y = (x, z) => Math.max(heightFn(x, z), 1.9) + lift;
      soup.add([
        [x0 - nx, y(x0 - nx, z0 - nz), z0 - nz], [x0 + nx, y(x0 + nx, z0 + nz), z0 + nz],
        [x1 + nx, y(x1 + nx, z1 + nz), z1 + nz], [x1 - nx, y(x1 - nx, z1 - nz), z1 - nz],
      ], shade(color, s % 2 ? 0.97 : 1.03));
    }
  }
}
