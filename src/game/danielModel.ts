import * as THREE from 'three';
import type { CharacterRig } from './models';
import {
  createContactShadowTexture,
  createEyeIrisTexture,
  createFabricTextureSet,
  createFaceTextureSet,
  createHairTextureSet,
  createSkinTextureSet,
  PbrTextureSet,
} from './textures';

interface DanielMaterialCache {
  shadowTex: THREE.CanvasTexture;
  faceTex: PbrTextureSet;
  skinTex: PbrTextureSet;
  hairTex: PbrTextureSet;
  eyeTex: THREE.CanvasTexture;
  jacketTex: PbrTextureSet;
  shirtTex: PbrTextureSet;
  pantsTex: PbrTextureSet;
  leatherTex: PbrTextureSet;
  sneakerTex: PbrTextureSet;
}

let _cache: DanielMaterialCache | null = null;

function getDanielTextures(): DanielMaterialCache {
  if (_cache) return _cache;
  _cache = {
    shadowTex: createContactShadowTexture(),
    faceTex: createFaceTextureSet('#623c29', 512, 4),
    skinTex: createSkinTextureSet('#623c29', 512, 4),
    hairTex: createHairTextureSet(512, 4),
    eyeTex: createEyeIrisTexture(256),
    jacketTex: createFabricTextureSet('#232a34', 'jacket', 512, 4),
    shirtTex: createFabricTextureSet('#4c5460', 'shirt', 256, 4),
    pantsTex: createFabricTextureSet('#252b34', 'pants', 512, 4),
    leatherTex: createFabricTextureSet('#1b1614', 'leather', 256, 4),
    sneakerTex: createFabricTextureSet('#d6d1c7', 'sneaker', 256, 4),
  };
  return _cache;
}

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function gaussian(x: number, center: number, width: number): number {
  const d = (x - center) / width;
  return Math.exp(-d * d);
}

function gaussian2(
  x: number,
  y: number,
  cx: number,
  cy: number,
  wx: number,
  wy: number,
): number {
  const dx = (x - cx) / wx;
  const dy = (y - cy) / wy;
  return Math.exp(-(dx * dx + dy * dy));
}

/**
 * Generates an organic lofted closed tube from strictly ascending rings (y bottom -> y top)
 * with outward normals guaranteed.
 */
interface LoftRing {
  y: number;
  rx: number;
  rz: number;
  zOffset?: number;
  xOffset?: number;
  frontFlat?: number;
  backFlat?: number;
  foldAmp?: number;
  foldFreq?: number;
  foldPhase?: number;
}

function createLoftedLimbGeometry(
  rings: LoftRing[],
  segs = 20,
  capBottom = true,
  capTop = true,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const ringCount = rings.length;
  const stride = segs + 1;

  for (let r = 0; r < ringCount; r++) {
    const cfg = rings[r];
    const v = r / (ringCount - 1);
    const zOff = cfg.zOffset ?? 0;
    const xOff = cfg.xOffset ?? 0;
    const foldAmp = cfg.foldAmp ?? 0;
    const foldFreq = cfg.foldFreq ?? 5;
    const foldPhase = cfg.foldPhase ?? 0;

    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const theta = (u - 0.5) * Math.PI * 2; // 0 = +Z front
      const st = Math.sin(theta);
      const ct = Math.cos(theta);

      let rx = cfg.rx;
      let rz = cfg.rz;
      if (ct > 0 && cfg.frontFlat) {
        rz *= 1 - cfg.frontFlat * ct;
      }
      if (ct < 0 && cfg.backFlat) {
        rz *= 1 - cfg.backFlat * (-ct);
      }

      const fold = foldAmp * Math.sin(theta * foldFreq + foldPhase + v * 4.5);
      const px = xOff + st * (rx + fold);
      const pz = zOff + ct * (rz + fold);

      positions.push(px, cfg.y, pz);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < ringCount - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s + 1;
      const d = (r + 1) * stride + s;
      indices.push(a, b, c, a, c, d);
    }
  }

  if (capBottom) {
    const bot = rings[0];
    const centerIdx = positions.length / 3;
    positions.push(bot.xOffset ?? 0, bot.y, bot.zOffset ?? 0);
    uvs.push(0.5, 0);
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, s + 1, s);
    }
  }
  if (capTop) {
    const top = rings[ringCount - 1];
    const topStart = (ringCount - 1) * stride;
    const centerIdx = positions.length / 3;
    positions.push(top.xOffset ?? 0, top.y, top.zOffset ?? 0);
    uvs.push(0.5, 1);
    for (let s = 0; s < segs; s++) {
      indices.push(centerIdx, topStart + s, topStart + s + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates an open-front thick U-shaped tailored jacket shell wrapping smoothly around
 * Daniel's torso with shoulder slope, waist taper, lapel edge & natural back folds.
 */
function createOpenJacketGeometry(
  rings: {
    y: number;
    rx: number;
    rz: number;
    zOffset?: number;
    gapHalfAngle: number; // radians left open at +Z front
    foldAmp?: number;
  }[],
  segs = 32,
  thickness = 0.015,
): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = segs + 1;
  const rCount = rings.length;
  const vertPerShell = rCount * stride;

  const sampleShellPoint = (
    rIdx: number,
    sIdx: number,
    isInner: boolean,
  ): [number, number, number, number, number] => {
    const cfg = rings[rIdx];
    const v = rIdx / (rCount - 1);
    const t = sIdx / segs; // 0 -> 1 wrapping from right front edge around back to left front edge
    const startA = cfg.gapHalfAngle;
    const endA = Math.PI * 2 - cfg.gapHalfAngle;
    const theta = startA + t * (endA - startA);
    const st = Math.sin(theta);
    const ct = Math.cos(theta);

    // Organic cloth drape folds (subtle vertical ripples on back & sides)
    const backWeight = smoothstep(0.2, -0.8, ct);
    const foldWave =
      (cfg.foldAmp ?? 0.0045) *
      (Math.sin(theta * 6.0 + v * 3.8) * 0.65 + Math.cos(theta * 11.0 - v * 2.5) * 0.35) *
      (0.35 + backWeight * 0.85);

    const off = isInner ? -thickness : 0;
    const rx = cfg.rx + off + foldWave;
    const rz = cfg.rz + off + foldWave;

    // Gentle shoulder curve & chest projection
    const x = st * rx;
    const z = (cfg.zOffset ?? 0) + ct * rz;
    return [x, cfg.y, z, t, v];
  };

  // Outer shell (0 .. vertPerShell - 1)
  for (let r = 0; r < rCount; r++) {
    for (let s = 0; s <= segs; s++) {
      const [x, y, z, u, v] = sampleShellPoint(r, s, false);
      positions.push(x, y, z);
      uvs.push(u * 2, v);
    }
  }
  // Inner shell (vertPerShell .. 2 * vertPerShell - 1)
  for (let r = 0; r < rCount; r++) {
    for (let s = 0; s <= segs; s++) {
      const [x, y, z, u, v] = sampleShellPoint(r, s, true);
      positions.push(x, y, z);
      uvs.push(u * 2, v);
    }
  }

  for (let r = 0; r < rCount - 1; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s + 1;
      const d = (r + 1) * stride + s;
      // Outer surface (facing outward)
      indices.push(a, b, c, a, c, d);
      // Inner surface (facing inward)
      const ia = vertPerShell + a;
      const ib = vertPerShell + b;
      const ic = vertPerShell + c;
      const id = vertPerShell + d;
      indices.push(ia, ic, ib, ia, id, ic);
    }
  }

  // Front opening edge strips (closing left & right jacket thickness cleanly)
  for (let r = 0; r < rCount - 1; r++) {
    // Right edge (s = 0)
    const o0 = r * stride;
    const o1 = (r + 1) * stride;
    const i0 = vertPerShell + o0;
    const i1 = vertPerShell + o1;
    indices.push(o0, o1, i1, o0, i1, i0);

    // Left edge (s = segs)
    const lo0 = r * stride + segs;
    const lo1 = (r + 1) * stride + segs;
    const li0 = vertPerShell + lo0;
    const li1 = vertPerShell + lo1;
    indices.push(lo0, li1, lo1, lo0, li0, li1);
  }

  // Top & bottom hem rims
  for (let s = 0; s < segs; s++) {
    // Bottom rim (r = 0)
    const ob0 = s;
    const ob1 = s + 1;
    const ib0 = vertPerShell + s;
    const ib1 = vertPerShell + s + 1;
    indices.push(ob0, ib1, ob1, ob0, ib0, ib1);

    // Top rim (r = rCount - 1)
    const tBase = (rCount - 1) * stride;
    const ot0 = tBase + s;
    const ot1 = tBase + s + 1;
    const it0 = vertPerShell + ot0;
    const it1 = vertPerShell + ot1;
    indices.push(ot0, ot1, it1, ot0, it1, it0);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Evaluates a point on Daniel's anatomically sculpted cranium/face/jaw surface.
 * theta = 0 faces +Z front; phi = 0 is bottom pole (-Y), phi = PI is top crown (+Y).
 */
function evalDanielHeadPoint(theta: number, phi: number): THREE.Vector3 {
  const sinP = Math.sin(phi);
  const cosP = Math.cos(phi);
  const ny = -cosP; // -1 bottom -> +1 top
  const nx = sinP * Math.sin(theta);
  const nz = sinP * Math.cos(theta);

  // Base adult male head dimensions (~17.6cm wide, 23.4cm tall, 20.8cm deep)
  let x = nx * 0.088;
  let y = ny * 0.118;
  let z = nz * 0.105;

  // Cranium fullness in upper back (occipital balance)
  const backUpper = smoothstep(0.0, 0.7, ny) * smoothstep(0.15, -0.75, nz);
  z -= backUpper * 0.011;
  y += backUpper * 0.005;

  // Slight flat temporal planes above ears for realistic skull width
  const templeFlat = smoothstep(0.65, 0.96, Math.abs(nx)) * gaussian(ny, 0.12, 0.36);
  x *= 1 - templeFlat * 0.065;

  // Natural jawline & tapered lower face (young athletic African man)
  const jawZone = smoothstep(0.08, -0.78, ny);
  const frontMask = smoothstep(-0.35, 0.5, nz);
  // Keep side jaw corners (mandibular angles) subtly defined instead of egg-tapered
  const mandibleCorner =
    gaussian(ny, -0.44, 0.22) * gaussian(Math.abs(nx), 0.68, 0.26) * smoothstep(-0.2, 0.45, nz);
  x *= 1 - jawZone * (0.21 + 0.08 * frontMask);
  x += Math.sign(nx) * mandibleCorner * 0.0085;

  // Defined natural chin projecting forward subtly
  const chinBump = gaussian2(nx, ny, 0, -0.84, 0.34, 0.22) * smoothstep(0.1, 0.8, nz);
  z += chinBump * 0.013;
  y -= chinBump * 0.004;

  // Flatter, cleaner forehead slope
  const forehead = smoothstep(0.28, 0.82, ny) * smoothstep(0.25, 0.95, nz);
  z -= forehead * 0.006;

  // Subtle supraorbital brow ridge framing the eyes
  const browRidge = gaussian2(Math.abs(nx), ny, 0.24, 0.24, 0.28, 0.11) * smoothstep(0.35, 0.95, nz);
  z += browRidge * 0.008;

  // High sculpted cheekbones (zygomatic arches)
  const cheek =
    gaussian2(Math.abs(nx), ny, 0.56, -0.06, 0.28, 0.19) * smoothstep(0.05, 0.78, nz);
  z += cheek * 0.009;
  x += Math.sign(nx) * cheek * 0.0055;

  // Slightly fuller cheeks below cheekbones tapering smoothly toward jaw
  const midCheek =
    gaussian2(Math.abs(nx), ny, 0.42, -0.32, 0.25, 0.2) * smoothstep(0.2, 0.85, nz);
  z += midCheek * 0.0045;

  // Recessed orbital eye sockets (so eyeballs rest naturally inside head)
  const socketL = gaussian2(nx, ny, -0.33, 0.11, 0.21, 0.14);
  const socketR = gaussian2(nx, ny, 0.33, 0.11, 0.21, 0.14);
  const socket = Math.max(socketL, socketR) * smoothstep(0.45, 0.92, nz);
  z -= socket * 0.02;

  // Slight nasal bridge rise blending seamlessly into the separate sculpted nose
  const bridgeBase = gaussian2(nx, ny, 0, 0.05, 0.11, 0.14) * smoothstep(0.6, 0.96, nz);
  z += bridgeBase * 0.006;

  // Subtle philtrum groove & upper mouth mound (muzzle structure)
  const mouthMound = gaussian2(nx, ny, 0, -0.44, 0.32, 0.18) * smoothstep(0.4, 0.92, nz);
  z += mouthMound * 0.0075;
  const philtrum = gaussian2(nx, ny, 0, -0.33, 0.055, 0.075) * smoothstep(0.6, 0.96, nz);
  z -= philtrum * 0.0025;

  // Slight hollow between lower lip and chin
  const mentolabial = gaussian2(nx, ny, 0, -0.63, 0.24, 0.08) * smoothstep(0.45, 0.95, nz);
  z -= mentolabial * 0.0055;

  // Underside of chin slightly flattened into neck transition
  if (ny < -0.78 && nz < 0.2) {
    y = Math.max(y, -0.098);
  }

  return new THREE.Vector3(x, y, z);
}

function createSculptedHeadGeometry(segs = 48, rings = 40): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = segs + 1;

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    const phi = v * Math.PI;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const theta = (u - 0.5) * Math.PI * 2;
      const p = evalDanielHeadPoint(theta, phi);
      positions.push(p.x, p.y, p.z);
      uvs.push(u, v);
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s + 1;
      const d = (r + 1) * stride + s;
      indices.push(a, b, c, a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates Daniel's neat close-cropped black African haircut hugging the exact sculpted skull
 * with crisp hairline contour and subtle micro-coil organic silhouette noise.
 */
function createDanielHairGeometry(segs = 44, rings = 22): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const stride = segs + 1;

  const hairlinePhiAt = (theta: number): number => {
    const dist = Math.abs(theta) / Math.PI; // 0 front, 1 back
    // Crisp high hairline at forehead, dipping gracefully past temples toward nape
    if (dist < 0.28) {
      // Straight neat lined-up front edge with soft corner turn
      return Math.PI * (0.645 - (dist / 0.28) * 0.02);
    }
    if (dist < 0.56) {
      const t = (dist - 0.28) / 0.28;
      return Math.PI * (0.625 - t * 0.095);
    }
    const t = (dist - 0.56) / 0.44;
    return Math.PI * (0.53 - t * 0.145);
  };

  for (let r = 0; r <= rings; r++) {
    const v = r / rings;
    for (let s = 0; s <= segs; s++) {
      const u = s / segs;
      const theta = (u - 0.5) * Math.PI * 2;
      const minPhi = hairlinePhiAt(theta);
      const phi = minPhi + v * (Math.PI * 0.992 - minPhi);
      const base = evalDanielHeadPoint(theta, phi);

      // Slight volume build from tapered edge (0.002m) to full neat short coils on top (0.014m)
      const distBack = Math.abs(theta) / Math.PI;
      const topMask = smoothstep(0.0, 0.45, v);
      const sideTaper = 1 - smoothstep(0.28, 0.85, distBack) * (1 - topMask) * 0.65;
      const microNoise =
        (Math.sin(theta * 27 + phi * 31) * 0.5 + Math.cos(theta * 43 - phi * 23) * 0.5) *
        0.0014 *
        topMask;

      const thickness = (0.0018 + 0.0125 * Math.pow(v, 0.52) * sideTaper) + microNoise;
      const dir = base.clone().normalize();
      base.addScaledVector(dir, thickness);

      // Gently square the upper front hairline crown silhouette for a neat barbershop fade
      if (v > 0.15 && distBack < 0.35) {
        base.y += 0.003 * Math.sin(v * Math.PI) * (1 - distBack / 0.35);
      }

      positions.push(base.x, base.y, base.z);
      uvs.push(u * 2.5, v * 1.4);
    }
  }

  for (let r = 0; r < rings; r++) {
    for (let s = 0; s < segs; s++) {
      const a = r * stride + s;
      const b = a + 1;
      const c = (r + 1) * stride + s + 1;
      const d = (r + 1) * stride + s;
      indices.push(a, b, c, a, c, d);
    }
  }

  // Subtle tapered lower rim tucked into head so no gap is ever visible
  const botStart = 0;
  for (let s = 0; s <= segs; s++) {
    const u = s / segs;
    const theta = (u - 0.5) * Math.PI * 2;
    const base = evalDanielHeadPoint(theta, hairlinePhiAt(theta));
    base.multiplyScalar(0.988);
    positions.push(base.x, base.y, base.z);
    uvs.push(u * 2.5, 0);
  }
  const innerRowStart = (rings + 1) * stride;
  for (let s = 0; s < segs; s++) {
    const a = botStart + s;
    const b = a + 1;
    const c = innerRowStart + s + 1;
    const d = innerRowStart + s;
    indices.push(a, d, c, a, c, b);
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds an articulated, realistic human hand with palm, wrist blend, opposable thumb,
 * and 4 graduated slightly curled fingers.
 */
function createDetailedHand(
  side: -1 | 1,
  skinMat: THREE.MeshStandardMaterial,
  nailMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const hand = new THREE.Group();

  // Slightly flattened palm lofted from wrist down to knuckles
  const palmGeo = createLoftedLimbGeometry(
    [
      { y: -0.095, rx: 0.036, rz: 0.015, zOffset: 0.004 }, // knuckle line
      { y: -0.068, rx: 0.038, rz: 0.018, zOffset: 0.002 }, // palm center
      { y: -0.036, rx: 0.035, rz: 0.019 }, // heel of palm
      { y: -0.005, rx: 0.029, rz: 0.021 }, // wrist joint
      { y: 0.028, rx: 0.03, rz: 0.022 }, // wrist tucked into sleeve
    ],
    14,
  );
  // Rotate so palm faces inward toward body & thumb faces forward (+Z)
  const palmMesh = new THREE.Mesh(palmGeo, skinMat);
  palmMesh.rotation.y = side * (Math.PI * 0.5);
  palmMesh.castShadow = true;
  hand.add(palmMesh);

  // Subtle thumb pad muscle (thenar)
  const thenar = new THREE.Mesh(new THREE.SphereGeometry(0.016, 10, 8), skinMat);
  thenar.scale.set(0.85, 1.35, 1.05);
  thenar.position.set(side * -0.006, -0.056, 0.024);
  hand.add(thenar);

  // Four graduated fingers (index forward -> pinky back)
  const fingers = [
    { z: 0.025, len1: 0.038, len2: 0.032, r: 0.0076, curl: 0.16 }, // index
    { z: 0.008, len1: 0.043, len2: 0.035, r: 0.008, curl: 0.22 }, // middle
    { z: -0.009, len1: 0.039, len2: 0.032, r: 0.0074, curl: 0.27 }, // ring
    { z: -0.025, len1: 0.031, len2: 0.026, r: 0.0064, curl: 0.34 }, // pinky
  ];

  fingers.forEach((f) => {
    const base = new THREE.Group();
    base.position.set(side * -0.003, -0.092, f.z);
    base.rotation.z = side * -f.curl;
    hand.add(base);

    const ph1 = new THREE.Mesh(
      new THREE.CapsuleGeometry(f.r, Math.max(0.01, f.len1 - f.r * 2), 4, 8),
      skinMat,
    );
    ph1.position.y = -f.len1 * 0.5;
    base.add(ph1);

    const joint = new THREE.Group();
    joint.position.y = -f.len1;
    joint.rotation.z = side * -(f.curl + 0.2);
    base.add(joint);

    const ph2 = new THREE.Mesh(
      new THREE.CapsuleGeometry(f.r * 0.88, Math.max(0.008, f.len2 - f.r * 1.7), 4, 8),
      skinMat,
    );
    ph2.position.y = -f.len2 * 0.5;
    joint.add(ph2);

    // Subtle fingernail on outer side of fingertip
    const nail = new THREE.Mesh(new THREE.BoxGeometry(0.003, 0.01, f.r * 1.25), nailMat);
    nail.position.set(side * f.r * 0.72, -f.len2 + 0.008, 0);
    joint.add(nail);
  });

  // Opposable thumb on front edge
  const thumbBase = new THREE.Group();
  thumbBase.position.set(side * -0.007, -0.06, 0.034);
  thumbBase.rotation.x = 0.52;
  thumbBase.rotation.z = side * -0.35;
  hand.add(thumbBase);

  const th1 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0088, 0.018, 4, 8), skinMat);
  th1.position.y = -0.016;
  thumbBase.add(th1);

  const thumbTip = new THREE.Group();
  thumbTip.position.y = -0.032;
  thumbTip.rotation.x = -0.25;
  thumbTip.rotation.z = side * -0.24;
  thumbBase.add(thumbTip);

  const th2 = new THREE.Mesh(new THREE.CapsuleGeometry(0.0076, 0.016, 4, 8), skinMat);
  th2.position.y = -0.013;
  thumbTip.add(th2);

  return hand;
}

/**
 * Builds a contoured modern casual sneaker resting flush on y = -0.48 relative to knee pivot.
 */
function createDetailedSneaker(
  upperMat: THREE.MeshStandardMaterial,
  soleMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
  laceMat: THREE.MeshStandardMaterial,
): THREE.Group {
  const shoe = new THREE.Group();

  // Contoured curved sole footprint (ExtrudeGeometry)
  const soleShape = new THREE.Shape();
  soleShape.moveTo(-0.045, -0.072);
  soleShape.bezierCurveTo(-0.052, -0.02, -0.056, 0.07, -0.044, 0.145);
  soleShape.bezierCurveTo(-0.032, 0.178, 0.032, 0.178, 0.044, 0.145);
  soleShape.bezierCurveTo(0.056, 0.07, 0.052, -0.02, 0.045, -0.072);
  soleShape.bezierCurveTo(0.036, -0.095, -0.036, -0.095, -0.045, -0.072);

  const soleGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.024,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.004,
    bevelSegments: 2,
    curveSegments: 14,
  });
  // rotateX(+PI/2) maps shape +Y -> world +Z (toe forward) and depth -> -Y with valid outward normals
  soleGeo.rotateX(Math.PI / 2);
  soleGeo.computeVertexNormals();
  const sole = new THREE.Mesh(soleGeo, soleMat);
  sole.position.y = -0.452;
  sole.castShadow = true;
  sole.receiveShadow = true;
  shoe.add(sole);

  // Off-white midsole wrap
  const midGeo = new THREE.ExtrudeGeometry(soleShape, {
    depth: 0.016,
    bevelEnabled: true,
    bevelThickness: 0.003,
    bevelSize: 0.002,
    bevelSegments: 2,
    curveSegments: 14,
  });
  midGeo.rotateX(Math.PI / 2);
  midGeo.scale(0.985, 1, 0.985);
  midGeo.computeVertexNormals();
  const mid = new THREE.Mesh(midGeo, upperMat);
  mid.position.y = -0.436;
  shoe.add(mid);

  // Rounded leather upper lofted softly from midsole to ankle opening
  const upperGeo = createLoftedLimbGeometry(
    [
      { y: -0.436, rx: 0.047, rz: 0.122, zOffset: 0.042 },
      { y: -0.408, rx: 0.046, rz: 0.112, zOffset: 0.034 },
      { y: -0.376, rx: 0.043, rz: 0.068, zOffset: -0.004 },
      { y: -0.352, rx: 0.042, rz: 0.056, zOffset: -0.014 },
    ],
    18,
  );
  const upper = new THREE.Mesh(upperGeo, upperMat);
  upper.castShadow = true;
  shoe.add(upper);

  // Rounded contoured toe bumper cap
  const toe = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), upperMat);
  toe.scale.set(1.0, 0.56, 1.3);
  toe.position.set(0, -0.422, 0.122);
  shoe.add(toe);

  // Dark heel counter accent & subtle padded collar
  const heel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.044, 0.048, 0.055, 12, 1, false, Math.PI * 0.65, Math.PI * 0.7),
    trimMat,
  );
  heel.position.set(0, -0.398, -0.018);
  shoe.add(heel);

  const collarPad = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.01, 8, 16), trimMat);
  collarPad.rotation.x = Math.PI / 2;
  collarPad.scale.set(0.95, 1.18, 1);
  collarPad.position.set(0, -0.353, -0.012);
  shoe.add(collarPad);

  // Tongue + 4 crisp cross laces
  const tongue = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.05, 0.014), upperMat);
  tongue.position.set(0, -0.374, 0.044);
  tongue.rotation.x = -0.35;
  shoe.add(tongue);

  for (let i = 0; i < 4; i++) {
    const t = i / 3;
    const lace = new THREE.Mesh(new THREE.BoxGeometry(0.048 - t * 0.004, 0.006, 0.009), laceMat);
    lace.position.set(0, -0.38 - t * 0.025, 0.048 + t * 0.044);
    lace.rotation.x = 0.58;
    shoe.add(lace);
  }

  return shoe;
}

/**
 * Builds the upgraded, believable, realistic human 3D character model for Daniel:
 * - Natural African facial features, dark-brown textured skin with warm undertones & pores
 * - Sculpted cranium, jaw, chin, cheekbones, recessed sockets, nose, lips, ears & barber fade haircut
 * - Textured dark-brown irises, glossy corneas & curved blinking eyelids
 * - Proportioned athletic body, open dark casual jacket with cloth folds, zipper, collar & pockets
 * - Articulated hands with palms, thumbs & 4 graduated fingers; contoured casual sneakers
 * Preserves the exact CharacterRig interface and joint hierarchy for all animations and gameplay.
 */
export function createRealisticDaniel(): CharacterRig {
  const tex = getDanielTextures();

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // Contact shadow disc
  const shadowMat = new THREE.MeshBasicMaterial({
    map: tex.shadowTex,
    transparent: true,
    opacity: 0.54,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 0.92), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  root.add(shadow);

  // Physically believable PBR materials
  const faceMat = new THREE.MeshStandardMaterial({
    map: tex.faceTex.map,
    bumpMap: tex.faceTex.bumpMap,
    bumpScale: 0.003,
    roughnessMap: tex.faceTex.roughnessMap,
    roughness: 0.9,
    metalness: 0.02,
  });

  const skinMat = new THREE.MeshStandardMaterial({
    map: tex.skinTex.map,
    bumpMap: tex.skinTex.bumpMap,
    bumpScale: 0.0025,
    roughnessMap: tex.skinTex.roughnessMap,
    roughness: 0.92,
    metalness: 0.02,
  });

  const lipUpperMat = new THREE.MeshStandardMaterial({
    color: 0x45261e,
    roughness: 0.58,
    metalness: 0.02,
  });

  const lipLowerMat = new THREE.MeshStandardMaterial({
    color: 0x573125,
    roughness: 0.46,
    metalness: 0.03,
  });

  const mouthInnerMat = new THREE.MeshStandardMaterial({
    color: 0x1d0f0b,
    roughness: 0.9,
  });

  const nailMat = new THREE.MeshStandardMaterial({
    color: 0x7b5848,
    roughness: 0.36,
    metalness: 0.04,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    map: tex.hairTex.map,
    bumpMap: tex.hairTex.bumpMap,
    bumpScale: 0.0085,
    roughnessMap: tex.hairTex.roughnessMap,
    roughness: 0.96,
    metalness: 0.02,
  });

  const browMat = new THREE.MeshStandardMaterial({
    color: 0x131110,
    roughness: 0.88,
  });

  const jacketMat = new THREE.MeshStandardMaterial({
    map: tex.jacketTex.map,
    bumpMap: tex.jacketTex.bumpMap,
    bumpScale: 0.006,
    roughnessMap: tex.jacketTex.roughnessMap,
    roughness: 0.95,
    metalness: 0.04,
  });

  const jacketTrimMat = new THREE.MeshStandardMaterial({
    color: 0x181d25,
    bumpMap: tex.jacketTex.bumpMap,
    bumpScale: 0.004,
    roughness: 0.78,
    metalness: 0.08,
  });

  const shirtMat = new THREE.MeshStandardMaterial({
    map: tex.shirtTex.map,
    bumpMap: tex.shirtTex.bumpMap,
    bumpScale: 0.0035,
    roughnessMap: tex.shirtTex.roughnessMap,
    roughness: 0.96,
  });

  const pantsMat = new THREE.MeshStandardMaterial({
    map: tex.pantsTex.map,
    bumpMap: tex.pantsTex.bumpMap,
    bumpScale: 0.005,
    roughnessMap: tex.pantsTex.roughnessMap,
    roughness: 0.95,
    metalness: 0.02,
  });

  const leatherMat = new THREE.MeshStandardMaterial({
    map: tex.leatherTex.map,
    bumpMap: tex.leatherTex.bumpMap,
    bumpScale: 0.004,
    roughnessMap: tex.leatherTex.roughnessMap,
    roughness: 0.65,
    metalness: 0.08,
  });

  const shoeUpperMat = new THREE.MeshStandardMaterial({
    map: tex.sneakerTex.map,
    bumpMap: tex.sneakerTex.bumpMap,
    bumpScale: 0.003,
    roughnessMap: tex.sneakerTex.roughnessMap,
    roughness: 0.78,
    metalness: 0.04,
  });

  const soleMat = new THREE.MeshStandardMaterial({
    color: 0x1c1f24,
    roughness: 0.88,
  });

  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x9aa2ab,
    roughness: 0.28,
    metalness: 0.88,
  });

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc29e5a,
    roughness: 0.26,
    metalness: 0.86,
  });

  // === ARTICULATED LEGS (hip at y = 0.90, knee at y = 0.48, sole flush at y = 0.00) ===
  const makeLeg = (x: number): { hip: THREE.Group; calf: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.9, 0);

    // Sculpted thigh trouser leg with natural quad curve & subtle fabric folds
    const thighGeo = createLoftedLimbGeometry(
      [
        { y: -0.44, rx: 0.068, rz: 0.072, zOffset: 0.004, foldAmp: 0.0035, foldFreq: 5 },
        { y: -0.34, rx: 0.076, rz: 0.082, zOffset: 0.006, foldAmp: 0.003 },
        { y: -0.2, rx: 0.086, rz: 0.094, zOffset: 0.004, foldAmp: 0.0022 },
        { y: -0.07, rx: 0.092, rz: 0.099, zOffset: 0.0 },
        { y: 0.04, rx: 0.095, rz: 0.098, zOffset: -0.004 },
      ],
      18,
    );
    const thigh = new THREE.Mesh(thighGeo, pantsMat);
    thigh.castShadow = true;
    thigh.receiveShadow = true;
    hip.add(thigh);

    // Knee pivot
    const calf = new THREE.Group();
    calf.position.set(0, -0.42, 0);
    hip.add(calf);

    // Smooth knee bend cap with subtle crease ring
    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.069, 14, 12), pantsMat);
    kneeCap.scale.set(0.98, 1.05, 1.04);
    kneeCap.position.set(0, 0, 0.004);
    calf.add(kneeCap);

    // Tapered chino shin with natural calf contour & ankle hem folds
    const shinGeo = createLoftedLimbGeometry(
      [
        { y: -0.355, rx: 0.056, rz: 0.06, zOffset: -0.006, foldAmp: 0.004, foldFreq: 7 },
        { y: -0.305, rx: 0.059, rz: 0.063, zOffset: -0.005, foldAmp: 0.0038 },
        { y: -0.22, rx: 0.062, rz: 0.068, zOffset: -0.008 },
        { y: -0.12, rx: 0.071, rz: 0.078, zOffset: -0.01 }, // gastrocnemius calf curve
        { y: -0.03, rx: 0.07, rz: 0.074, zOffset: -0.002 },
        { y: 0.025, rx: 0.068, rz: 0.07, zOffset: 0.002 },
      ],
      18,
    );
    const shin = new THREE.Mesh(shinGeo, pantsMat);
    shin.castShadow = true;
    shin.receiveShadow = true;
    calf.add(shin);

    // Neatly cuffed trouser hem
    const hem = new THREE.Mesh(new THREE.TorusGeometry(0.059, 0.0085, 8, 18), pantsMat);
    hem.rotation.x = Math.PI / 2;
    hem.scale.set(0.98, 1.06, 1);
    hem.position.set(0, -0.348, -0.006);
    calf.add(hem);

    // Tiny glimpse of dark-brown ankle/sock above sneaker
    const ankle = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.04, 0.048, 12), soleMat);
    ankle.position.set(0, -0.365, -0.008);
    calf.add(ankle);

    // Detailed contoured sneaker resting flush at y = -0.48
    calf.add(createDetailedSneaker(shoeUpperMat, soleMat, jacketTrimMat, soleMat));

    return { hip, calf };
  };

  const leftLegPair = makeLeg(-0.095);
  const rightLegPair = makeLeg(0.095);
  bodyPivot.add(leftLegPair.hip, rightLegPair.hip);

  // === PELVIS, WAIST & BELT ===
  const pelvisGeo = createLoftedLimbGeometry(
    [
      { y: 0.855, rx: 0.168, rz: 0.106, zOffset: -0.006, backFlat: 0.04 },
      { y: 0.905, rx: 0.172, rz: 0.114, zOffset: -0.008 }, // subtle gluteal curve
      { y: 0.955, rx: 0.165, rz: 0.109, zOffset: -0.002 },
      { y: 0.992, rx: 0.158, rz: 0.104, zOffset: 0.0 },
    ],
    24,
  );
  const pelvis = new THREE.Mesh(pelvisGeo, pantsMat);
  pelvis.castShadow = true;
  pelvis.receiveShadow = true;
  bodyPivot.add(pelvis);

  // Curved leather belt hugging waist contour
  const beltGeo = createLoftedLimbGeometry(
    [
      { y: 0.958, rx: 0.168, rz: 0.112, zOffset: -0.001 },
      { y: 0.986, rx: 0.164, rz: 0.109, zOffset: 0.0 },
    ],
    26,
    false,
    false,
  );
  const belt = new THREE.Mesh(beltGeo, leatherMat);
  bodyPivot.add(belt);

  // Belt loops
  [-1.0, -0.4, 0.4, 1.0, Math.PI].forEach((ang) => {
    const loop = new THREE.Mesh(new THREE.BoxGeometry(0.011, 0.036, 0.009), pantsMat);
    loop.position.set(Math.sin(ang) * 0.168, 0.972, Math.cos(ang) * 0.112);
    loop.rotation.y = ang;
    bodyPivot.add(loop);
  });

  // Brushed metal buckle
  const buckleFrame = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.034, 0.012), metalMat);
  buckleFrame.position.set(0, 0.972, 0.113);
  const buckleInner = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.019, 0.015), leatherMat);
  buckleInner.position.set(0, 0.972, 0.114);
  bodyPivot.add(buckleFrame, buckleInner);

  // Subtle front trouser fly seam
  const flySeam = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.088, 0.008), jacketTrimMat);
  flySeam.position.set(0, 0.918, 0.109);
  bodyPivot.add(flySeam);

  // === SPINE, TORSO & LAYERED OPEN JACKET ===
  const spine = new THREE.Group();
  spine.position.y = 0.99;
  bodyPivot.add(spine);

  // Athletic inner grey-charcoal crew-neck shirt
  const shirtGeo = createLoftedLimbGeometry(
    [
      { y: -0.01, rx: 0.156, rz: 0.102, zOffset: 0.002 },
      { y: 0.11, rx: 0.164, rz: 0.108, zOffset: 0.004 },
      { y: 0.26, rx: 0.184, rz: 0.122, zOffset: 0.008 }, // chest contour
      { y: 0.37, rx: 0.194, rz: 0.118, zOffset: 0.004 }, // upper chest / lats
      { y: 0.445, rx: 0.155, rz: 0.095, zOffset: -0.004 }, // shoulder slope
      { y: 0.482, rx: 0.078, rz: 0.072, zOffset: -0.004 }, // neckline
    ],
    24,
  );
  const shirtMesh = new THREE.Mesh(shirtGeo, shirtMat);
  shirtMesh.castShadow = true;
  shirtMesh.receiveShadow = true;
  spine.add(shirtMesh);

  // Ribbed crew-neck ring around throat
  const crewNeck = new THREE.Mesh(new THREE.TorusGeometry(0.076, 0.011, 8, 22), shirtMat);
  crewNeck.rotation.x = Math.PI / 2 + 0.14;
  crewNeck.position.set(0, 0.478, 0.004);
  spine.add(crewNeck);

  // Sculpted open-front dark casual jacket with real wall thickness & back folds
  const jacketGeo = createOpenJacketGeometry(
    [
      { y: -0.015, rx: 0.176, rz: 0.12, zOffset: 0.0, gapHalfAngle: 0.34, foldAmp: 0.0055 },
      { y: 0.08, rx: 0.184, rz: 0.126, zOffset: 0.002, gapHalfAngle: 0.32, foldAmp: 0.006 },
      { y: 0.22, rx: 0.204, rz: 0.138, zOffset: 0.006, gapHalfAngle: 0.3, foldAmp: 0.0048 },
      { y: 0.345, rx: 0.214, rz: 0.138, zOffset: 0.002, gapHalfAngle: 0.31, foldAmp: 0.0038 },
      { y: 0.435, rx: 0.202, rz: 0.118, zOffset: -0.004, gapHalfAngle: 0.42, foldAmp: 0.0028 },
      { y: 0.478, rx: 0.108, rz: 0.088, zOffset: -0.006, gapHalfAngle: 0.62, foldAmp: 0.0012 },
    ],
    34,
    0.016,
  );
  const jacket = new THREE.Mesh(jacketGeo, jacketMat);
  jacket.castShadow = true;
  jacket.receiveShadow = true;
  spine.add(jacket);

  // Tailored ribbed bottom hem band wrapping around open jacket
  const jacketHemGeo = createOpenJacketGeometry(
    [
      { y: -0.032, rx: 0.171, rz: 0.116, zOffset: 0.0, gapHalfAngle: 0.34, foldAmp: 0.0015 },
      { y: -0.004, rx: 0.176, rz: 0.12, zOffset: 0.0, gapHalfAngle: 0.34, foldAmp: 0.0015 },
    ],
    28,
    0.014,
  );
  spine.add(new THREE.Mesh(jacketHemGeo, jacketTrimMat));

  // Stand-up / folded casual field-jacket collar hugging back & sides of neck
  const collarGeo = createOpenJacketGeometry(
    [
      { y: 0.468, rx: 0.098, rz: 0.088, zOffset: -0.004, gapHalfAngle: 0.68, foldAmp: 0.001 },
      { y: 0.515, rx: 0.106, rz: 0.096, zOffset: -0.006, gapHalfAngle: 0.72, foldAmp: 0.0012 },
      { y: 0.538, rx: 0.111, rz: 0.1, zOffset: -0.01, gapHalfAngle: 0.78, foldAmp: 0.001 },
    ],
    24,
    0.011,
  );
  const collar = new THREE.Mesh(collarGeo, jacketTrimMat);
  collar.castShadow = true;
  spine.add(collar);

  // Metallic zipper tracks running up both open jacket edges
  [-1, 1].forEach((side) => {
    const zipPts = [
      new THREE.Vector3(side * 0.06, -0.02, 0.118),
      new THREE.Vector3(side * 0.062, 0.14, 0.126),
      new THREE.Vector3(side * 0.064, 0.31, 0.132),
      new THREE.Vector3(side * 0.072, 0.435, 0.11),
      new THREE.Vector3(side * 0.068, 0.485, 0.074),
    ];
    const zipCurve = new THREE.CatmullRomCurve3(zipPts);
    const zipTrack = new THREE.Mesh(new THREE.TubeGeometry(zipCurve, 18, 0.0045, 6, false), metalMat);
    spine.add(zipTrack);
  });
  // Small brass zipper pull at lower right edge
  const zipPull = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.022, 0.007), brassMat);
  zipPull.position.set(0.06, 0.018, 0.124);
  spine.add(zipPull);

  // Back shoulder yoke seam (adds huge realism from third-person camera behind Daniel!)
  const yokeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.195, 0.365, -0.045),
    new THREE.Vector3(-0.11, 0.352, -0.128),
    new THREE.Vector3(0, 0.348, -0.138),
    new THREE.Vector3(0.11, 0.352, -0.128),
    new THREE.Vector3(0.195, 0.365, -0.045),
  ]);
  spine.add(new THREE.Mesh(new THREE.TubeGeometry(yokeCurve, 20, 0.0042, 6, false), jacketTrimMat));

  // Subtle horizontal cloth drape ridge across lower back
  const backCreaseCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.155, 0.115, -0.088),
    new THREE.Vector3(-0.04, 0.125, -0.125),
    new THREE.Vector3(0.06, 0.11, -0.123),
    new THREE.Vector3(0.155, 0.12, -0.086),
  ]);
  spine.add(new THREE.Mesh(new THREE.TubeGeometry(backCreaseCurve, 16, 0.004, 6, false), jacketTrimMat));

  // Left chest flap pocket with small dark button snap
  const chestPocket = new THREE.Mesh(new THREE.BoxGeometry(0.068, 0.018, 0.016), jacketTrimMat);
  chestPocket.position.set(0.118, 0.315, 0.116);
  chestPocket.rotation.y = 0.38;
  const snap = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.006, 8), brassMat);
  snap.rotation.x = Math.PI / 2;
  snap.position.set(0.122, 0.313, 0.126);
  spine.add(chestPocket, snap);

  // Angled lower side welt pockets
  [-1, 1].forEach((side) => {
    const welt = new THREE.Mesh(new THREE.BoxGeometry(0.066, 0.016, 0.014), jacketTrimMat);
    welt.position.set(side * 0.132, 0.125, 0.095);
    welt.rotation.y = side * 0.56;
    welt.rotation.z = side * -0.22;
    spine.add(welt);
  });

  // === ARTICULATED ARMS, SLEEVE FOLDS & DETAILED HANDS ===
  const makeArm = (side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.21, 0.41, -0.004);

    // Full deltoid shoulder cap blending cleanly into jacket torso
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.068, 16, 12), jacketMat);
    deltoid.scale.set(1.06, 1.05, 1.02);
    deltoid.position.set(side * -0.012, -0.015, 0);
    deltoid.castShadow = true;
    shoulder.add(deltoid);

    // Sculpted upper sleeve with bicep swell & diagonal fabric folds
    const upperGeo = createLoftedLimbGeometry(
      [
        { y: -0.275, rx: 0.052, rz: 0.054, foldAmp: 0.004, foldFreq: 6, foldPhase: side },
        { y: -0.21, rx: 0.058, rz: 0.062, zOffset: 0.003, foldAmp: 0.0035 },
        { y: -0.11, rx: 0.064, rz: 0.069, zOffset: 0.002, foldAmp: 0.0025 },
        { y: -0.01, rx: 0.066, rz: 0.068 },
      ],
      18,
    );
    const upper = new THREE.Mesh(upperGeo, jacketMat);
    upper.castShadow = true;
    shoulder.add(upper);

    // Elbow pivot
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.275, 0);
    shoulder.add(forearm);

    // Soft elbow joint sphere + gathered cloth creases around elbow
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), jacketMat);
    forearm.add(elbow);
    [-0.016, 0.008].forEach((fy) => {
      const crease = new THREE.Mesh(new THREE.TorusGeometry(0.049, 0.0055, 6, 14), jacketTrimMat);
      crease.rotation.x = Math.PI / 2 + 0.12;
      crease.position.y = fy;
      forearm.add(crease);
    });

    // Tapered forearm sleeve with gentle wrist gather
    const foreGeo = createLoftedLimbGeometry(
      [
        { y: -0.24, rx: 0.039, rz: 0.04, foldAmp: 0.0035, foldFreq: 7 },
        { y: -0.18, rx: 0.045, rz: 0.046, foldAmp: 0.003 },
        { y: -0.09, rx: 0.052, rz: 0.054, foldAmp: 0.0025 },
        { y: 0.0, rx: 0.052, rz: 0.053 },
      ],
      16,
    );
    const fore = new THREE.Mesh(foreGeo, jacketMat);
    fore.castShadow = true;
    forearm.add(fore);

    // Ribbed sleeve cuff
    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.037, 0.028, 14), jacketTrimMat);
    cuff.position.y = -0.242;
    forearm.add(cuff);

    // Articulated detailed human hand (dark-brown skin, palm, thumb & 4 fingers)
    const hand = createDetailedHand(side, skinMat, nailMat);
    hand.position.y = -0.258;
    forearm.add(hand);

    return { shoulder, forearm };
  };

  const leftArmPair = makeArm(-1);
  const rightArmPair = makeArm(1);
  spine.add(leftArmPair.shoulder, rightArmPair.shoulder);

  // Subtle wristwatch on Daniel's left wrist (grounds his everyday character identity)
  const watchBand = new THREE.Mesh(new THREE.TorusGeometry(0.033, 0.005, 6, 14), leatherMat);
  watchBand.rotation.x = Math.PI / 2;
  watchBand.position.y = -0.264;
  const watchFace = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.006, 12), metalMat);
  watchFace.rotation.z = Math.PI / 2;
  watchFace.position.set(-0.034, -0.264, 0);
  leftArmPair.forearm.add(watchBand, watchFace);

  // === HEAD, NECK, REALISTIC AFRICAN FACE, EYES & FADE HAIRCUT ===
  const head = new THREE.Group();
  head.position.y = 0.49;
  spine.add(head);

  // Sculpted muscular neck flaring smoothly into collar/trapezius
  const neckGeo = createLoftedLimbGeometry(
    [
      { y: -0.025, rx: 0.072, rz: 0.07, zOffset: -0.006 }, // tucked inside collar
      { y: 0.035, rx: 0.056, rz: 0.06, zOffset: -0.003 },
      { y: 0.088, rx: 0.054, rz: 0.058, zOffset: 0.002 },
      { y: 0.132, rx: 0.057, rz: 0.062, zOffset: 0.005 }, // blends cleanly under jaw
    ],
    20,
  );
  const neck = new THREE.Mesh(neckGeo, skinMat);
  neck.castShadow = true;
  head.add(neck);

  // Subtle Adam's apple contour
  const adamsApple = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), skinMat);
  adamsApple.scale.set(0.95, 1.15, 0.9);
  adamsApple.position.set(0, 0.052, 0.054);
  head.add(adamsApple);

  // Skull center sits at y = 0.175 inside head group
  const headCenterY = 0.175;
  const skull = new THREE.Mesh(createSculptedHeadGeometry(48, 40), faceMat);
  skull.position.y = headCenterY;
  skull.castShadow = true;
  skull.receiveShadow = true;
  head.add(skull);

  // Neat short coiled black African haircut with crisp hairline & fade volume
  const hair = new THREE.Mesh(createDanielHairGeometry(44, 22), hairMat);
  hair.position.y = headCenterY;
  hair.castShadow = true;
  head.add(hair);

  // === SCULPTED NOSE (natural bridge, rounded tip, proportioned alae & recessed nostrils) ===
  const noseGroup = new THREE.Group();
  noseGroup.position.set(0, headCenterY - 0.008, 0.102);
  head.add(noseGroup);

  const noseBridgeGeo = createLoftedLimbGeometry(
    [
      { y: -0.028, rx: 0.017, rz: 0.016, zOffset: 0.01 }, // base near tip
      { y: -0.008, rx: 0.0135, rz: 0.014, zOffset: 0.008 },
      { y: 0.014, rx: 0.0115, rz: 0.0115, zOffset: 0.003 },
      { y: 0.032, rx: 0.0135, rz: 0.01, zOffset: -0.004 }, // meets brow
    ],
    14,
  );
  const noseBridge = new THREE.Mesh(noseBridgeGeo, skinMat);
  noseBridge.castShadow = true;
  noseGroup.add(noseBridge);

  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 12, 10), skinMat);
  noseTip.scale.set(1.16, 0.85, 1.02);
  noseTip.position.set(0, -0.022, 0.016);
  noseGroup.add(noseTip);

  [-1, 1].forEach((side) => {
    const ala = new THREE.Mesh(new THREE.SphereGeometry(0.0124, 10, 8), skinMat);
    ala.scale.set(1.08, 0.82, 0.94);
    ala.position.set(side * 0.0145, -0.026, 0.008);
    noseGroup.add(ala);

    const nostril = new THREE.Mesh(new THREE.SphereGeometry(0.0056, 8, 6), mouthInnerMat);
    nostril.scale.set(1.1, 0.55, 0.9);
    nostril.position.set(side * 0.01, -0.0322, 0.01);
    noseGroup.add(nostril);
  });

  // === SCULPTED LIPS (distinct fuller natural lips with subtle Cupid's bow) ===
  const lipY = headCenterY - 0.056;
  const lipZ = 0.0975;

  const upperLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.028, lipY - 0.001, lipZ - 0.013),
    new THREE.Vector3(-0.012, lipY + 0.0068, lipZ + 0.005),
    new THREE.Vector3(0, lipY + 0.0044, lipZ + 0.0085), // soft Cupid's bow dip
    new THREE.Vector3(0.012, lipY + 0.0068, lipZ + 0.005),
    new THREE.Vector3(0.028, lipY - 0.001, lipZ - 0.013),
  ]);
  const upperLip = new THREE.Mesh(new THREE.TubeGeometry(upperLipCurve, 16, 0.007, 8, false), lipUpperMat);
  upperLip.scale.set(1, 0.92, 0.88);
  head.add(upperLip);

  const lowerLipCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.025, lipY - 0.005, lipZ - 0.012),
    new THREE.Vector3(-0.011, lipY - 0.011, lipZ + 0.006),
    new THREE.Vector3(0, lipY - 0.0122, lipZ + 0.009),
    new THREE.Vector3(0.011, lipY - 0.011, lipZ + 0.006),
    new THREE.Vector3(0.025, lipY - 0.005, lipZ - 0.012),
  ]);
  const lowerLip = new THREE.Mesh(new THREE.TubeGeometry(lowerLipCurve, 16, 0.0088, 8, false), lipLowerMat);
  lowerLip.scale.set(1, 0.94, 0.86);
  head.add(lowerLip);

  const mouthLineCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.029, lipY - 0.001, lipZ - 0.012),
    new THREE.Vector3(-0.01, lipY - 0.002, lipZ + 0.008),
    new THREE.Vector3(0.01, lipY - 0.002, lipZ + 0.008),
    new THREE.Vector3(0.029, lipY - 0.001, lipZ - 0.012),
  ]);
  head.add(new THREE.Mesh(new THREE.TubeGeometry(mouthLineCurve, 12, 0.0022, 6, false), mouthInnerMat));

  // === SCULPTED EARS (outer helix rim, recessed concha hollow, tragus & lobe) ===
  [-1, 1].forEach((side) => {
    const ear = new THREE.Group();
    ear.position.set(side * 0.085, headCenterY - 0.004, -0.008);
    ear.rotation.y = side * -0.26;
    ear.rotation.z = side * -0.1;
    head.add(ear);

    const earBack = new THREE.Mesh(new THREE.SphereGeometry(0.021, 12, 10), skinMat);
    earBack.scale.set(0.38, 1.24, 0.72);
    ear.add(earBack);

    const helix = new THREE.Mesh(new THREE.TorusGeometry(0.019, 0.0052, 7, 14, Math.PI * 1.45), skinMat);
    helix.rotation.y = Math.PI / 2;
    helix.rotation.z = side === 1 ? -0.45 : 0.45;
    helix.scale.set(0.75, 1.22, 1);
    helix.position.x = side * 0.003;
    ear.add(helix);

    const concha = new THREE.Mesh(new THREE.SphereGeometry(0.011, 8, 8), lipUpperMat);
    concha.scale.set(0.35, 0.9, 0.65);
    concha.position.set(side * 0.004, -0.002, 0.001);
    ear.add(concha);

    const lobe = new THREE.Mesh(new THREE.SphereGeometry(0.0095, 8, 8), skinMat);
    lobe.scale.set(0.55, 0.92, 0.85);
    lobe.position.set(side * 0.002, -0.024, 0.003);
    ear.add(lobe);
  });

  // === REALISTIC EYES, GLOSSY CORNEAS, BLINKING EYELIDS & CURVED BROWS ===
  const eyeMat = new THREE.MeshStandardMaterial({
    map: tex.eyeTex,
    roughness: 0.24,
    metalness: 0.02,
  });
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.14,
    roughness: 0.04,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.03,
    depthWrite: false,
  });

  // Front-facing spherical eyelid cap anchored at top edge so scale.y sweeps cleanly downward to blink
  const lidGeo = new THREE.SphereGeometry(0.0155, 14, 10, 0, Math.PI, 0, Math.PI * 0.56);
  lidGeo.translate(0, -0.015, 0);
  const lidPivotL = new THREE.Mesh(lidGeo, skinMat);
  const lidPivotR = new THREE.Mesh(lidGeo, skinMat);

  // Build eyeball geometry with planar front-projected UVs so iris/sclera maps cleanly on +Z
  const eyeRadius = 0.0142;
  const eyeballGeo = new THREE.SphereGeometry(eyeRadius, 18, 14);
  {
    const pos = eyeballGeo.attributes.position as THREE.BufferAttribute;
    const uv = eyeballGeo.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i);
      const z = pos.getZ(i);
      if (z >= 0) {
        uv.setXY(i, 0.5 + x / (eyeRadius * 2.0), 0.5 + y / (eyeRadius * 2.0));
      } else {
        uv.setXY(i, 0.04, 0.5);
      }
    }
    uv.needsUpdate = true;
  }

  [-1, 1].forEach((side, idx) => {
    const ex = side * 0.032;
    const ey = headCenterY + 0.012;
    const ez = 0.0855;

    const eyeball = new THREE.Mesh(eyeballGeo, eyeMat);
    eyeball.position.set(ex, ey, ez);
    head.add(eyeball);

    // Glossy wet cornea catchlight dome
    const cornea = new THREE.Mesh(new THREE.SphereGeometry(0.0148, 14, 10), corneaMat);
    cornea.position.set(ex, ey, ez);
    head.add(cornea);

    // Subtle upper & lower eyelid rims framing the eye socket naturally
    const upperRimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ex - 0.016, ey + 0.001, ez + 0.006),
      new THREE.Vector3(ex, ey + 0.0096, ez + 0.0138),
      new THREE.Vector3(ex + 0.016, ey + 0.001, ez + 0.006),
    ]);
    head.add(new THREE.Mesh(new THREE.TubeGeometry(upperRimCurve, 12, 0.0028, 6, false), mouthInnerMat));

    const lowerRimCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(ex - 0.015, ey - 0.001, ez + 0.005),
      new THREE.Vector3(ex, ey - 0.0072, ez + 0.0125),
      new THREE.Vector3(ex + 0.015, ey - 0.001, ez + 0.005),
    ]);
    head.add(new THREE.Mesh(new THREE.TubeGeometry(lowerRimCurve, 10, 0.002, 6, false), skinMat));

    // Curved blinking eyelid anchored above upper eye socket (preserves animateCharacter scale.y blink)
    const lid = idx === 0 ? lidPivotL : lidPivotR;
    lid.position.set(ex, ey + 0.015, ez + 0.0012);
    lid.scale.set(1.06, 0.05, 1.0);
    head.add(lid);

    // Natural arched eyebrow following brow ridge contour
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.012, ey + 0.025, ez + 0.016),
      new THREE.Vector3(side * 0.032, ey + 0.0295, ez + 0.014),
      new THREE.Vector3(side * 0.052, ey + 0.025, ez + 0.003),
    ]);
    const brow = new THREE.Mesh(new THREE.TubeGeometry(browCurve, 12, 0.0044, 6, false), browMat);
    brow.scale.set(1, 0.78, 0.8);
    head.add(brow);
  });

  return {
    root,
    bodyPivot,
    spine,
    head,
    eyelidL: lidPivotL,
    eyelidR: lidPivotR,
    leftArm: leftArmPair.shoulder,
    rightArm: rightArmPair.shoulder,
    leftForearm: leftArmPair.forearm,
    rightForearm: rightArmPair.forearm,
    leftLeg: leftLegPair.hip,
    rightLeg: rightLegPair.hip,
    leftCalf: leftLegPair.calf,
    rightCalf: rightLegPair.calf,
    blinkTimer: 1.5 + Math.random() * 3.5,
    interactTimer: 0,
  };
}
