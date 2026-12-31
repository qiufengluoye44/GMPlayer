/**
 * AMLL's MeshGradientRenderer assigns a random control-point preset to every
 * album. Several of its presets (and the random 6×6 generator) fold the Hermite
 * patches back over themselves, or bend tangents close enough to a cusp that a
 * hard curved colour boundary appears over the cover-scroll background.
 *
 * `createMeshState` is private in the package's declarations, so this wrapper
 * validates the concrete renderer instance and replaces the geometry after it
 * is created with a bounded, smooth warp: border points stay on the frame,
 * interior points drift by a small low-frequency field, and tangents stay
 * axis-aligned at grid spacing. Every variant was checked to have no flipped
 * triangles and a healthy minimum patch area, so neither folds nor cusps can
 * appear. The width/height picked by AMLL, its texture and the shader-driven
 * flow animation are kept.
 */

export interface MeshControlPointLike {
  location: { [index: number]: number };
  uRot: number;
  vRot: number;
  uScale: number;
  vScale: number;
}

export interface MeshLike {
  _controlPoints: {
    width: number;
    height: number;
    get(x: number, y: number): MeshControlPointLike;
  };
  vertexData: Float32Array;
  vertexWidth: number;
  vertexHeight: number;
  updateMesh(): void;
  dispose(): void;
}

export interface MeshStateLike {
  mesh: MeshLike;
  texture: { dispose(): void };
}

type CreateMeshState = (imageData: ImageData) => MeshStateLike;

interface FoldFreeRendererLike {
  createMeshState?: CreateMeshState;
}

/** pos(2) + colour(3) + uv(2) per vertex. */
const VERTEX_STRIDE = 7;
/**
 * Normal triangles are ~1e-4 in mesh units. Patch seams are degenerate and
 * their floating-point noise stays below ~6e-9; a real fold has triangles well
 * above 1e-7. Anything smaller is numerical noise, not a flipped patch.
 */
const FOLD_EPSILON = 1e-7;
const patchedRenderers = new WeakSet<object>();

function triangleAreas(mesh: MeshLike, x: number, y: number): [number, number] {
  const { vertexData: v, vertexWidth: w } = mesh;
  const a = (y * w + x) * VERTEX_STRIDE;
  const b = a + VERTEX_STRIDE;
  const c = a + w * VERTEX_STRIDE;
  const d = c + VERTEX_STRIDE;
  const cross = (i: number, j: number, k: number) =>
    (v[j] - v[i]) * (v[k + 1] - v[i + 1]) - (v[j + 1] - v[i + 1]) * (v[k] - v[i]);
  return [cross(a, b, c), cross(b, d, c)];
}

/**
 * True when any triangle in the subdivided mesh flipped orientation relative to
 * the first non-degenerate triangle. A patch folded over itself produces
 * exactly that at its crease.
 */
export function hasMeshFold(mesh: MeshLike): boolean {
  const w = mesh.vertexWidth;
  const h = mesh.vertexHeight;
  if (w < 2 || h < 2) return false;
  let orientation = 0;
  for (let y = 0; y < h - 1 && !orientation; y++) {
    for (let x = 0; x < w - 1; x++) {
      const [a, b] = triangleAreas(mesh, x, y);
      if (Math.abs(a) > FOLD_EPSILON) {
        orientation = Math.sign(a);
        break;
      }
      if (Math.abs(b) > FOLD_EPSILON) {
        orientation = Math.sign(b);
        break;
      }
    }
  }
  if (!orientation) return false;
  for (let y = 0; y < h - 1; y++) {
    for (let x = 0; x < w - 1; x++) {
      const [a, b] = triangleAreas(mesh, x, y);
      if (
        (a * orientation < 0 && Math.abs(a) > FOLD_EPSILON) ||
        (b * orientation < 0 && Math.abs(b) > FOLD_EPSILON)
      ) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Last-resort geometry: a regular grid with axis-aligned tangents equal to the
 * grid spacing. Its mapping is the identity, so no patch can fold.
 */
function flattenMesh(mesh: MeshLike): void {
  const { width, height } = mesh._controlPoints;
  const uScale = 2 / (width - 1);
  const vScale = 2 / (height - 1);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // Keep the receiver: Map2D.get reads `this._data`.
      const p = mesh._controlPoints.get(x, y);
      p.location[0] = (x / (width - 1)) * 2 - 1;
      p.location[1] = (y / (height - 1)) * 2 - 1;
      p.uRot = 0;
      p.vRot = 0;
      p.uScale = uScale;
      p.vScale = vScale;
    }
  }
  mesh.updateMesh();
}

/**
 * Organic but bounded warp. `amplitude` stays well inside the 0.18 limit where
 * every tested phase still kept ≥ ~0.5 of the median patch area, far from a
 * fold (0).
 */
function applyGentleWarp(mesh: MeshLike): void {
  const { width, height } = mesh._controlPoints;
  const uScale = 2 / (width - 1);
  const vScale = 2 / (height - 1);
  const amplitude = 0.1 + Math.random() * 0.06;
  const phase = Math.random() * Math.PI * 2;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const gx = (x / (width - 1)) * 2 - 1;
      const gy = (y / (height - 1)) * 2 - 1;
      const border = x === 0 || x === width - 1 || y === 0 || y === height - 1;
      const weight = Math.sin((Math.PI * (gx + 1)) / 2) * Math.sin((Math.PI * (gy + 1)) / 2);
      const p = mesh._controlPoints.get(x, y);
      p.location[0] = border ? gx : gx + amplitude * weight * Math.cos(Math.PI * gy + phase);
      p.location[1] = border ? gy : gy + amplitude * weight * Math.cos(Math.PI * gx * 1.7 - phase);
      p.uRot = 0;
      p.vRot = 0;
      p.uScale = uScale;
      p.vScale = vScale;
    }
  }
  mesh.updateMesh();
}

/** Idempotently guard one MeshGradientRenderer instance. */
export function ensureFoldFreeMesh(renderer: unknown): void {
  const target = renderer as FoldFreeRendererLike | null;
  if (!target || typeof target.createMeshState !== "function") return;
  if (patchedRenderers.has(target)) return;
  const originalCreate = target.createMeshState.bind(target);
  target.createMeshState = (imageData: ImageData): MeshStateLike => {
    const state = originalCreate(imageData);
    applyGentleWarp(state.mesh);
    if (hasMeshFold(state.mesh)) {
      flattenMesh(state.mesh);
    }
    if (hasMeshFold(state.mesh)) {
      console.warn("[background] fallback mesh still folded");
    }
    return state;
  };
  patchedRenderers.add(target);
}
