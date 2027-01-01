import * as THREE from 'three';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { GraphicsQuality } from '../types/game';
import { createContactShadow } from './models';
import { validateGlbBuffer } from '../utils/customDanielStore';

export type CustomDanielStoryPose = 'talk' | 'think' | 'confident' | 'phone' | null;

type ClipKey = 'idle' | 'walk' | 'talk' | 'think' | 'confident' | 'phone';

export interface CustomDanielSummary {
  heightM: number;
  scaleApplied: number;
  boneCount: number;
  clipCount: number;
  matchedClips: ClipKey[];
  triangleCount: number;
}

export interface CustomDanielUpdateParams {
  speed: number;
  isCrouching: boolean;
  isSprinting: boolean;
  isGrounded: boolean;
  velY: number;
  landRecoveryTimer: number;
  turnLean: number;
  headLookYaw: number;
  storyPose: CustomDanielStoryPose;
  dt: number;
}

const CLIP_KEYWORDS: Record<ClipKey, string[]> = {
  idle: ['idle', 'stand', 'breathe'],
  walk: ['walk', 'stride', 'locomotion'],
  talk: ['talk', 'speak', 'convers'],
  think: ['think', 'ponder', 'consider'],
  confident: ['confident', 'confidence', 'proud', 'pose'],
  phone: ['phone', 'call', 'text'],
};

const _eulerOverlay = new THREE.Euler(0, 0, 0, 'YXZ');
const _quatOverlay = new THREE.Quaternion();

function matchClip(clips: THREE.AnimationClip[], key: ClipKey): THREE.AnimationClip | null {
  const exact = clips.find((c) => c.name.trim().toLowerCase() === key);
  if (exact) return exact;
  const kws = CLIP_KEYWORDS[key];
  return (
    clips.find((c) => kws.some((kw) => c.name.toLowerCase().includes(kw))) ?? null
  );
}

function findBone(root: THREE.Object3D, suffix: string): THREE.Bone | null {
  const target = suffix.toLowerCase();
  let match: THREE.Bone | null = null;
  root.traverse((obj) => {
    if (match || !(obj as THREE.Bone).isBone) return;
    const clean = obj.name.toLowerCase().replace(/[^a-z0-9]/g, '');
    if (clean === target || clean.endsWith(target)) {
      match = obj as THREE.Bone;
    }
  });
  return match;
}

function disposeSubtreeResources(root: THREE.Object3D): void {
  const geos = new Set<THREE.BufferGeometry>();
  const mats = new Set<THREE.Material>();
  const texs = new Set<THREE.Texture>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !geos.has(mesh.geometry)) {
      mesh.geometry.dispose();
      geos.add(mesh.geometry);
    }
    if (mesh.material) {
      const list = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      list.forEach((m) => {
        if (mats.has(m)) return;
        mats.add(m);
        const rec = m as unknown as Record<string, unknown>;
        Object.values(rec).forEach((val) => {
          if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
            const tex = val as THREE.Texture;
            if (!texs.has(tex)) {
              tex.dispose();
              texs.add(tex);
            }
          }
        });
        m.dispose();
      });
    }
  });
}

interface StoredMaterialTuning {
  mat: THREE.MeshStandardMaterial;
  envMapIntensity: number;
  clearcoat?: number;
  sheen?: number;
}

export class CustomDanielController {
  public readonly root: THREE.Group;
  private model: THREE.Object3D;
  private contactShadow: THREE.Mesh;
  private mixer: THREE.AnimationMixer;
  private actions: Partial<Record<ClipKey, THREE.AnimationAction>> = {};
  private activeKey: ClipKey | null = null;
  private meshes: THREE.Mesh[] = [];
  private textures: THREE.Texture[] = [];
  private matTuning: StoredMaterialTuning[] = [];
  private maxAnisotropy: number;
  private baseModelY: number;

  // Key bones for procedural overlays (crouch, jump/fall, head look, turn lean)
  private hipsBone: THREE.Bone | null;
  private spineBone: THREE.Bone | null;
  private headBone: THREE.Bone | null;
  private leftUpLeg: THREE.Bone | null;
  private rightUpLeg: THREE.Bone | null;
  private leftLeg: THREE.Bone | null;
  private rightLeg: THREE.Bone | null;
  private leftFoot: THREE.Bone | null;
  private rightFoot: THREE.Bone | null;
  private restHipsX = 0;
  private restHipsZ = 0;
  private thighLengthM = 0.45;

  // Smoothed procedural overlay state
  private crouchBlend = 0;
  private airBlend = 0;
  private landBlend = 0;
  private sprintBlend = 0;
  private smoothedHeadYaw = 0;
  private smoothedLean = 0;

  private summary: CustomDanielSummary;
  private disposed = false;

  constructor(
    gltf: GLTF,
    graphics: GraphicsQuality,
    maxAnisotropy: number,
  ) {
    this.maxAnisotropy = Math.max(1, maxAnisotropy);
    this.root = new THREE.Group();
    this.root.name = 'custom_daniel_root';

    const model = gltf.scene;
    this.model = model;
    this.root.add(model);
    model.updateMatrixWorld(true);

    // Measure raw bounds and normalize only if outside natural human height range
    const rawBox = new THREE.Box3().setFromObject(model);
    const rawSize = new THREE.Vector3();
    rawBox.getSize(rawSize);
    let scaleApplied = 1;
    if (rawSize.y > 0.01 && (rawSize.y < 1.55 || rawSize.y > 2.05)) {
      scaleApplied = 1.8 / rawSize.y;
      model.scale.setScalar(scaleApplied);
      model.updateMatrixWorld(true);
    }

    const finalBox = new THREE.Box3().setFromObject(model);
    const finalSize = new THREE.Vector3();
    finalBox.getSize(finalSize);
    // Align feet cleanly to y = 0 (fixes tiny offsets like minY = -0.003m)
    this.baseModelY = -finalBox.min.y;
    model.position.y = this.baseModelY;

    // Ground contact shadow matching procedural Daniel
    this.contactShadow = createContactShadow(0.46, 0.44);
    this.root.add(this.contactShadow);

    // Collect meshes, materials & textures for quality scaling and clean disposal
    const matSet = new Set<THREE.Material>();
    const texSet = new Set<THREE.Texture>();
    const boneSet = new Set<string>();
    let triangleCount = 0;

    model.traverse((obj) => {
      if ((obj as THREE.Bone).isBone) boneSet.add(obj.name);
      const mesh = obj as THREE.Mesh;
      if (!mesh.isMesh) return;
      this.meshes.push(mesh);

      if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
        const sm = obj as THREE.SkinnedMesh;
        sm.frustumCulled = false; // prevent popping during animation swings/close camera
        sm.skeleton?.bones?.forEach((b) => boneSet.add(b.name));
      }

      const geo = mesh.geometry;
      if (geo) {
        if (geo.index) triangleCount += geo.index.count / 3;
        else if (geo.attributes.position) triangleCount += geo.attributes.position.count / 3;
      }

      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!m || matSet.has(m)) return;
        matSet.add(m);
        if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
          const std = m as THREE.MeshStandardMaterial;
          const phys = m as THREE.MeshPhysicalMaterial;
          this.matTuning.push({
            mat: std,
            envMapIntensity: std.envMapIntensity ?? 1.0,
            clearcoat: 'clearcoat' in phys ? phys.clearcoat : undefined,
            sheen: 'sheen' in phys ? phys.sheen : undefined,
          });
        }
        const rec = m as unknown as Record<string, unknown>;
        Object.values(rec).forEach((val) => {
          if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
            texSet.add(val as THREE.Texture);
          }
        });
      });
    });
    this.textures = Array.from(texSet);

    // Discover key humanoid Mixamo bones for procedural overlays
    this.hipsBone = findBone(model, 'hips');
    this.spineBone = findBone(model, 'spine1') ?? findBone(model, 'spine');
    this.headBone = findBone(model, 'head');
    this.leftUpLeg = findBone(model, 'leftupleg');
    this.rightUpLeg = findBone(model, 'rightupleg');
    this.leftLeg = findBone(model, 'leftleg');
    this.rightLeg = findBone(model, 'rightleg');
    this.leftFoot = findBone(model, 'leftfoot');
    this.rightFoot = findBone(model, 'rightfoot');

    if (this.leftUpLeg && this.leftLeg) {
      const hipP = new THREE.Vector3();
      const kneeP = new THREE.Vector3();
      this.leftUpLeg.getWorldPosition(hipP);
      this.leftLeg.getWorldPosition(kneeP);
      const d = hipP.distanceTo(kneeP);
      if (d > 0.2 && d < 0.8) this.thighLengthM = d;
    }

    if (this.hipsBone) {
      this.restHipsX = this.hipsBone.position.x;
      this.restHipsZ = this.hipsBone.position.z;
    }

    // Bind AnimationMixer and map the 6 gameplay clips
    this.mixer = new THREE.AnimationMixer(model);
    const clips = gltf.animations || [];
    const matchedClips: ClipKey[] = [];
    (Object.keys(CLIP_KEYWORDS) as ClipKey[]).forEach((key) => {
      const clip = matchClip(clips, key);
      if (clip) {
        const action = this.mixer.clipAction(clip);
        action.setLoop(THREE.LoopRepeat, Infinity);
        action.clampWhenFinished = false;
        this.actions[key] = action;
        matchedClips.push(key);
      }
    });

    // Apply initial graphics preset and start Idle pose cleanly
    this.applyGraphicsQuality(graphics);
    if (this.actions.idle) {
      this.activeKey = 'idle';
      this.actions.idle.reset().play();
      this.mixer.update(0);
    }

    this.summary = {
      heightM: finalSize.y,
      scaleApplied,
      boneCount: boneSet.size,
      clipCount: clips.length,
      matchedClips,
      triangleCount: Math.round(triangleCount),
    };
  }

  public getSummary(): CustomDanielSummary {
    return this.summary;
  }

  public applyGraphicsQuality(graphics: GraphicsQuality): void {
    if (this.disposed) return;
    const castShadows = graphics !== 'low';
    const aniso =
      graphics === 'high'
        ? Math.min(8, this.maxAnisotropy)
        : graphics === 'medium'
          ? Math.min(4, this.maxAnisotropy)
          : 1;

    this.meshes.forEach((mesh) => {
      mesh.castShadow = castShadows;
      mesh.receiveShadow = castShadows;
    });

    this.textures.forEach((tex) => {
      if (tex.anisotropy !== aniso) {
        tex.anisotropy = aniso;
        tex.needsUpdate = true;
      }
    });

    this.matTuning.forEach((entry) => {
      const phys = entry.mat as THREE.MeshPhysicalMaterial;
      if (graphics === 'low') {
        entry.mat.envMapIntensity = Math.min(0.7, entry.envMapIntensity);
        if (entry.clearcoat !== undefined && 'clearcoat' in phys) phys.clearcoat = 0;
        if (entry.sheen !== undefined && 'sheen' in phys) phys.sheen = 0;
      } else if (graphics === 'medium') {
        entry.mat.envMapIntensity = Math.min(0.95, entry.envMapIntensity);
        if (entry.clearcoat !== undefined && 'clearcoat' in phys) {
          phys.clearcoat = entry.clearcoat * 0.5;
        }
        if (entry.sheen !== undefined && 'sheen' in phys) {
          phys.sheen = entry.sheen * 0.5;
        }
      } else {
        entry.mat.envMapIntensity = entry.envMapIntensity;
        if (entry.clearcoat !== undefined && 'clearcoat' in phys) phys.clearcoat = entry.clearcoat;
        if (entry.sheen !== undefined && 'sheen' in phys) phys.sheen = entry.sheen;
      }
    });
  }

  private transitionTo(key: ClipKey, fadeDuration = 0.22): void {
    const resolvedKey: ClipKey = this.actions[key]
      ? key
      : this.actions.idle
        ? 'idle'
        : (Object.keys(this.actions)[0] as ClipKey);
    if (!resolvedKey || resolvedKey === this.activeKey) return;

    const nextAction = this.actions[resolvedKey];
    if (!nextAction) return;
    const prevAction = this.activeKey ? this.actions[this.activeKey] : null;

    nextAction.enabled = true;
    nextAction.setEffectiveWeight(1);
    nextAction.reset();
    if (prevAction && prevAction !== nextAction) {
      nextAction.crossFadeFrom(prevAction, fadeDuration, false);
    } else {
      nextAction.fadeIn(fadeDuration);
    }
    nextAction.play();
    this.activeKey = resolvedKey;
  }

  public update(params: CustomDanielUpdateParams): void {
    if (this.disposed) return;
    const {
      speed,
      isCrouching,
      isSprinting,
      isGrounded,
      velY,
      landRecoveryTimer,
      turnLean,
      headLookYaw,
      storyPose,
      dt,
    } = params;

    const isMoving = speed > 0.22 && isGrounded;

    // Choose target Mixamo clip with smooth cross-fades
    let targetClip: ClipKey = 'idle';
    let fade = 0.22;
    let timeScale = 1.0;

    if (storyPose && this.actions[storyPose] && speed <= 0.35) {
      targetClip = storyPose;
      fade = 0.28;
    } else if (isMoving) {
      targetClip = 'walk';
      fade = 0.16;
      if (isCrouching) {
        timeScale = THREE.MathUtils.clamp(speed / 2.6, 0.58, 0.85);
      } else if (isSprinting) {
        timeScale = THREE.MathUtils.clamp(speed / 3.45, 1.25, 1.62);
      } else {
        timeScale = THREE.MathUtils.clamp(speed / 3.1, 0.65, 1.28);
      }
    } else if (!isGrounded) {
      targetClip = 'walk';
      timeScale = 0.22; // gentle suspended stride while airborne
      fade = 0.14;
    } else {
      targetClip = 'idle';
      fade = 0.22;
    }

    this.transitionTo(targetClip, fade);
    this.mixer.timeScale = timeScale;
    this.mixer.update(dt);

    // Pin horizontal Mixamo root-motion drift so physics capsule owns world position
    if (this.hipsBone) {
      if (targetClip === 'walk') {
        this.hipsBone.position.x = this.restHipsX;
        this.hipsBone.position.z = this.restHipsZ;
      } else {
        const dx = this.hipsBone.position.x - this.restHipsX;
        const dz = this.hipsBone.position.z - this.restHipsZ;
        if (Math.hypot(dx, dz) > 0.12) {
          this.hipsBone.position.x = this.restHipsX + dx * 0.15;
          this.hipsBone.position.z = this.restHipsZ + dz * 0.15;
        }
      }
    }

    // Smooth procedural overlays for crouch, sprint lean, jump/fall, land & head look
    this.crouchBlend = THREE.MathUtils.damp(this.crouchBlend, isCrouching ? 1 : 0, 10, dt);
    this.airBlend = THREE.MathUtils.damp(this.airBlend, isGrounded ? 0 : 1, 12, dt);
    this.landBlend = THREE.MathUtils.damp(this.landBlend, landRecoveryTimer > 0 ? 1 : 0, 16, dt);
    this.sprintBlend = THREE.MathUtils.damp(
      this.sprintBlend,
      isSprinting && isMoving ? 1 : 0,
      9,
      dt,
    );
    this.smoothedLean = THREE.MathUtils.damp(this.smoothedLean, turnLean, 9, dt);
    const clampedHeadYaw = THREE.MathUtils.clamp(headLookYaw, -0.45, 0.45);
    this.smoothedHeadYaw = THREE.MathUtils.damp(this.smoothedHeadYaw, clampedHeadYaw, 7, dt);

    // Apply crouch / airborne knee bend overlay before computing ground drop so feet never sink
    const thighBend = -(this.crouchBlend * 0.56 + this.landBlend * 0.24 + this.airBlend * (velY > 0 ? 0.34 : 0.22));
    const kneeBend = this.crouchBlend * 0.92 + this.landBlend * 0.42 + this.airBlend * 0.42;
    if (Math.abs(thighBend) > 0.004) {
      _eulerOverlay.set(thighBend, 0, 0);
      _quatOverlay.setFromEuler(_eulerOverlay);
      this.leftUpLeg?.quaternion.multiply(_quatOverlay);
      this.rightUpLeg?.quaternion.multiply(_quatOverlay);
    }
    if (Math.abs(kneeBend) > 0.004) {
      _eulerOverlay.set(kneeBend, 0, 0);
      _quatOverlay.setFromEuler(_eulerOverlay);
      this.leftLeg?.quaternion.multiply(_quatOverlay);
      this.rightLeg?.quaternion.multiply(_quatOverlay);
    }

    // Drop hips strictly by the cosine shortening of the bent legs (keeps sneakers planted on y = 0)
    const crouchAngle = Math.abs(this.crouchBlend * 0.56 + this.landBlend * 0.24);
    const legShortenDrop =
      this.leftFoot && this.rightFoot
        ? Math.min(0.28, this.thighLengthM * (1 - Math.cos(crouchAngle)) * 2.0)
        : Math.min(0.18, (this.crouchBlend * 0.14 + this.landBlend * 0.06));
    this.model.position.y = this.baseModelY - legShortenDrop;
    this.contactShadow.scale.setScalar(1 - this.airBlend * 0.22);

    // Subtle spine forward lean when crouching, sprinting, or turning
    if (this.spineBone) {
      const pitch =
        this.crouchBlend * 0.28 +
        this.sprintBlend * 0.14 +
        this.landBlend * 0.08 +
        (this.airBlend * (velY > 0 ? -0.06 : 0.1));
      const roll = -this.smoothedLean * 0.18;
      if (Math.abs(pitch) > 0.002 || Math.abs(roll) > 0.002) {
        _eulerOverlay.set(pitch, 0, roll);
        _quatOverlay.setFromEuler(_eulerOverlay);
        this.spineBone.quaternion.multiply(_quatOverlay);
      }
    }

    // Head look-at toward nearby interactable
    if (this.headBone && Math.abs(this.smoothedHeadYaw) > 0.005) {
      _eulerOverlay.set(0, this.smoothedHeadYaw * 0.65, 0);
      _quatOverlay.setFromEuler(_eulerOverlay);
      this.headBone.quaternion.multiply(_quatOverlay);
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.mixer.stopAllAction();
    this.mixer.uncacheRoot(this.model);
    if (this.root.parent) {
      this.root.parent.remove(this.root);
    }
    // Dispose contact shadow geometry/material without disposing shared NPC shadow texture
    if (this.contactShadow.parent) {
      this.contactShadow.parent.remove(this.contactShadow);
    }
    this.contactShadow.geometry.dispose();
    (this.contactShadow.material as THREE.Material).dispose();

    disposeSubtreeResources(this.model);
    this.meshes = [];
    this.textures = [];
    this.matTuning = [];
    this.actions = {};
  }
}

export async function loadCustomDanielModel(
  buffer: ArrayBuffer,
  graphics: GraphicsQuality,
  maxAnisotropy: number,
): Promise<CustomDanielController> {
  validateGlbBuffer(buffer);
  const parseBuffer = buffer.slice(0);

  const gltf = await new Promise<GLTF>((resolve, reject) => {
    const loader = new GLTFLoader();
    try {
      loader.setMeshoptDecoder(MeshoptDecoder);
    } catch {
      // Optional decoder
    }
    loader.parse(
      parseBuffer,
      '',
      (result) => resolve(result),
      (err) => reject(err instanceof Error ? err : new Error(String(err))),
    );
  });

  return new CustomDanielController(gltf, graphics, maxAnisotropy);
}
