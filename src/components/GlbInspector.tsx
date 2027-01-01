import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { GLTFLoader, GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import {
  ArrowLeft,
  Check,
  ClipboardCopy,
  FileUp,
  Grid3x3,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
  Square,
  AlertTriangle,
  X,
  Bone,
  Download,
  Layers,
  Zap,
} from 'lucide-react';
import { optimizeGlbTextures, OptimizeGlbResult } from '../game/glbOptimizer';

interface TextureAuditItem {
  name: string;
  width: number;
  height: number;
  estVramMb: number;
  oversized: boolean;
}

interface ClipAuditItem {
  index: number;
  name: string;
  duration: number;
  tracks: number;
}

interface TargetAnimMatch {
  label: string;
  clipIndex: number | null;
  clipName: string | null;
}

interface ModelInspectionReport {
  fileName: string;
  fileSizeMb: number;
  parseTimeMs: number;
  generator: string;
  gltfVersion: string;
  rawHeightM: number;
  rawWidthM: number;
  rawDepthM: number;
  minYM: number;
  scaleVerdict: string;
  meshCount: number;
  skinnedMeshCount: number;
  vertexCount: number;
  triangleCount: number;
  morphTargetMeshes: number;
  boneCount: number;
  rigNamingGuess: string;
  keyBonesFound: string[];
  materialCount: number;
  materialTypes: string[];
  textureCount: number;
  maxTextureSize: number;
  estTotalVramMb: number;
  textures: TextureAuditItem[];
  clips: ClipAuditItem[];
  targetAnims: TargetAnimMatch[];
  warnings: string[];
}

const TARGET_ANIMS: { label: string; keywords: string[] }[] = [
  { label: 'Idle', keywords: ['idle', 'stand', 'breathe'] },
  { label: 'Walk', keywords: ['walk', 'stride', 'locomotion'] },
  { label: 'Talk', keywords: ['talk', 'speak', 'convers'] },
  { label: 'Confident', keywords: ['confident', 'confidence', 'proud', 'pose'] },
  { label: 'Think', keywords: ['think', 'ponder', 'consider', 'hmm'] },
];

function matchTargetAnims(clips: ClipAuditItem[]): TargetAnimMatch[] {
  return TARGET_ANIMS.map(({ label, keywords }) => {
    // Prefer exact case-insensitive match first, then substring
    const exact = clips.find((c) => c.name.trim().toLowerCase() === label.toLowerCase());
    if (exact) {
      return { label, clipIndex: exact.index, clipName: exact.name };
    }
    const partial = clips.find((c) =>
      keywords.some((kw) => c.name.toLowerCase().includes(kw)),
    );
    return partial
      ? { label, clipIndex: partial.index, clipName: partial.name }
      : { label, clipIndex: null, clipName: null };
  });
}

function detectRigNaming(boneNames: string[]): string {
  const joined = boneNames.join(' ').toLowerCase();
  if (joined.includes('mixamorig')) return 'Mixamo';
  if (joined.includes('bip01') || joined.includes('bip001')) return '3ds Max Biped';
  if (joined.includes('def-spine') || joined.includes('def-pelvis')) return 'Blender Rigify';
  if (joined.includes('cc_base_')) return 'Character Creator (CC)';
  if (boneNames.includes('Hips') && boneNames.includes('LeftUpperArm')) return 'Humanoid / RPM-style';
  if (boneNames.length > 0) return 'Custom Humanoid Skeleton';
  return 'None (Static Mesh)';
}

function disposeObjectSubtree(root: THREE.Object3D): void {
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

function createHeightRuler(): THREE.Group {
  const g = new THREE.Group();
  const marks = [0, 0.5, 1.0, 1.5, 1.75, 2.0];
  const poleMat = new THREE.MeshBasicMaterial({ color: 0x3b4452 });
  const pole = new THREE.Mesh(new THREE.BoxGeometry(0.015, 2.0, 0.015), poleMat);
  pole.position.set(-1.1, 1.0, 0);
  g.add(pole);

  marks.forEach((h) => {
    const tick = new THREE.Mesh(
      new THREE.BoxGeometry(0.12, 0.012, 0.012),
      new THREE.MeshBasicMaterial({ color: h === 1.75 ? 0xc8a25a : 0x5c6675 }),
    );
    tick.position.set(-1.04, h, 0);
    g.add(tick);

    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 48;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.fillStyle = h === 1.75 ? '#c8a25a' : '#aeb5be';
      ctx.font = 'bold 26px monospace';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${h.toFixed(2)}m`, 120, 24);
    }
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }),
    );
    sprite.scale.set(0.36, 0.135, 1);
    sprite.position.set(-1.32, h, 0);
    g.add(sprite);
  });

  // Forward (+Z) floor indicator arrow
  const forwardArrow = new THREE.ArrowHelper(
    new THREE.Vector3(0, 0, 1),
    new THREE.Vector3(0, 0.015, 0.45),
    0.8,
    0xc8a25a,
    0.18,
    0.12,
  );
  g.add(forwardArrow);

  const zCanvas = document.createElement('canvas');
  zCanvas.width = 192;
  zCanvas.height = 48;
  const zCtx = zCanvas.getContext('2d');
  if (zCtx) {
    zCtx.fillStyle = '#c8a25a';
    zCtx.font = 'bold 22px monospace';
    zCtx.textAlign = 'center';
    zCtx.textBaseline = 'middle';
    zCtx.fillText('+Z FRONT', 96, 24);
  }
  const zTex = new THREE.CanvasTexture(zCanvas);
  zTex.colorSpace = THREE.SRGBColorSpace;
  const zSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: zTex, transparent: true }),
  );
  zSprite.scale.set(0.55, 0.14, 1);
  zSprite.position.set(0, 0.06, 1.48);
  g.add(zSprite);

  return g;
}

export const GlbInspector: React.FC<{ onExit: () => void }> = ({ onExit }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const sceneRef = useRef<THREE.Scene | null>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const gridRef = useRef<THREE.GridHelper | null>(null);
  const rulerRef = useRef<THREE.Group | null>(null);

  const loadedRootRef = useRef<THREE.Object3D | null>(null);
  const skeletonHelperRef = useRef<THREE.SkeletonHelper | null>(null);
  const mixerRef = useRef<THREE.AnimationMixer | null>(null);
  const clipsRef = useRef<THREE.AnimationClip[]>([]);
  const activeActionRef = useRef<THREE.AnimationAction | null>(null);
  const modelCenterRef = useRef<THREE.Vector3>(new THREE.Vector3(0, 0.9, 0));
  const modelHeightRef = useRef<number>(1.78);
  const playingRef = useRef<boolean>(true);
  const speedRef = useRef<number>(1);
  const loopRef = useRef<boolean>(true);
  const wireframeRef = useRef<boolean>(false);
  const sourceBufferRef = useRef<ArrayBuffer | null>(null);
  const sourceFileNameRef = useRef<string>('');
  const optimizedUrlRef = useRef<string | null>(null);

  const [status, setStatus] = useState<'idle' | 'reading' | 'parsing' | 'ready' | 'error'>('idle');
  const [statusMsg, setStatusMsg] = useState<string>('');
  const [readProgress, setReadProgress] = useState<number>(0);
  const [report, setReport] = useState<ModelInspectionReport | null>(null);
  const [activeClipIndex, setActiveClipIndex] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState<boolean>(true);
  const [animSpeed, setAnimSpeed] = useState<number>(1);
  const [isLooping, setIsLooping] = useState<boolean>(true);
  const [animProgress, setAnimProgress] = useState<number>(0);
  const [animTimeSec, setAnimTimeSec] = useState<number>(0);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showSkeleton, setShowSkeleton] = useState<boolean>(false);
  const [wireframe, setWireframe] = useState<boolean>(false);
  const [drawerOpen, setDrawerOpen] = useState<boolean>(true);
  const [drawerTab, setDrawerTab] = useState<'anims' | 'report' | 'optimize'>('anims');
  const [isDraggingOver, setIsDraggingOver] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [hasSourceBuffer, setHasSourceBuffer] = useState<boolean>(false);
  const [optMaxDim, setOptMaxDim] = useState<1024 | 512>(1024);
  const [optBusy, setOptBusy] = useState<boolean>(false);
  const [optProgress, setOptProgress] = useState<{
    current: number;
    total: number;
    detail: string;
  } | null>(null);
  const [optResult, setOptResult] = useState<OptimizeGlbResult | null>(null);
  const [optError, setOptError] = useState<string | null>(null);
  const [optTargetDimApplied, setOptTargetDimApplied] = useState<1024 | 512 | null>(null);

  // Sync refs for RAF loop
  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    speedRef.current = animSpeed;
    if (mixerRef.current) mixerRef.current.timeScale = animSpeed;
  }, [animSpeed]);
  useEffect(() => {
    loopRef.current = isLooping;
    if (activeActionRef.current) {
      activeActionRef.current.setLoop(
        isLooping ? THREE.LoopRepeat : THREE.LoopOnce,
        isLooping ? Infinity : 1,
      );
      activeActionRef.current.clampWhenFinished = !isLooping;
    }
  }, [isLooping]);

  useEffect(() => {
    if (gridRef.current) gridRef.current.visible = showGrid;
    if (rulerRef.current) rulerRef.current.visible = showGrid;
  }, [showGrid]);

  useEffect(() => {
    if (skeletonHelperRef.current) skeletonHelperRef.current.visible = showSkeleton;
  }, [showSkeleton]);

  useEffect(() => {
    wireframeRef.current = wireframe;
    if (!loadedRootRef.current) return;
    loadedRootRef.current.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (!mesh.material) return;
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if ('wireframe' in m) {
          (m as THREE.MeshStandardMaterial).wireframe = wireframe;
        }
      });
    });
  }, [wireframe]);

  // Mount isolated Three.js preview renderer once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    // Cap pixel ratio to 1.5 so 34 MB GLB stays safe in Android VRAM
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.touchAction = 'none';
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    const onContextLost = (e: Event) => {
      e.preventDefault();
      setStatus('error');
      setStatusMsg(
        'WebGL graphics memory was lost on this device. Try closing other tabs or optimizing the GLB textures below 1024px.',
      );
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x111419);
    scene.fog = new THREE.Fog(0x111419, 10, 26);

    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
    sceneRef.current = scene;

    // Ground plane + grid + height ruler & +Z arrow
    const floor = new THREE.Mesh(
      new THREE.CircleGeometry(10, 48),
      new THREE.MeshStandardMaterial({ color: 0x171b22, roughness: 0.92, metalness: 0.05 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(8, 16, 0x3b4452, 0x222832);
    grid.position.y = 0.002;
    scene.add(grid);
    gridRef.current = grid;

    const ruler = createHeightRuler();
    scene.add(ruler);
    rulerRef.current = ruler;

    // Neutral studio lighting to accurately inspect original PBR materials
    const hemi = new THREE.HemisphereLight(0xdce6f2, 0x2b2926, 0.95);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4e4, 2.2);
    key.position.set(2.8, 4.5, 3.6);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 0.5;
    key.shadow.camera.far = 14;
    key.shadow.camera.left = -2.2;
    key.shadow.camera.right = 2.2;
    key.shadow.camera.top = 2.8;
    key.shadow.camera.bottom = -0.5;
    key.shadow.bias = -0.0005;
    scene.add(key);

    const rim = new THREE.DirectionalLight(0x9abbe0, 1.05);
    rim.position.set(-2.5, 2.6, -3.2);
    scene.add(rim);

    const camera = new THREE.PerspectiveCamera(
      42,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.04,
      80,
    );
    camera.position.set(0, 1.25, 3.4);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.minDistance = 0.35;
    controls.maxDistance = 12;
    controls.maxPolarAngle = Math.PI * 0.495;
    controls.update();
    controlsRef.current = controls;

    let rafId = 0;
    let lastTime = performance.now();
    let uiTimer = 0;

    const tick = (now: number) => {
      rafId = requestAnimationFrame(tick);
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (mixerRef.current && playingRef.current) {
        mixerRef.current.update(dt);
      }

      uiTimer += dt;
      if (uiTimer > 0.08 && activeActionRef.current) {
        uiTimer = 0;
        const clip = activeActionRef.current.getClip();
        const dur = Math.max(0.001, clip.duration);
        const t = Math.min(dur, Math.max(0, activeActionRef.current.time));
        setAnimTimeSec(t);
        setAnimProgress(t / dur);
      }

      controls.update();
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(tick);

    const ro = new ResizeObserver(() => {
      const w = container.clientWidth || window.innerWidth;
      const h = Math.max(1, container.clientHeight || window.innerHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    ro.observe(container);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
      if (loadedRootRef.current) {
        disposeObjectSubtree(loadedRootRef.current);
        loadedRootRef.current = null;
      }
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      if (optimizedUrlRef.current) {
        URL.revokeObjectURL(optimizedUrlRef.current);
        optimizedUrlRef.current = null;
      }
      sourceBufferRef.current = null;
      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  const setCameraView = useCallback((view: 'front' | 'back' | 'side' | 'face' | 'reset') => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const c = modelCenterRef.current;
    const h = Math.max(0.4, modelHeightRef.current);
    const dist = Math.max(1.2, h * 1.9);

    if (view === 'front' || view === 'reset') {
      cam.position.set(c.x, c.y + h * 0.08, c.z + dist);
      ctrl.target.set(c.x, c.y, c.z);
    } else if (view === 'back') {
      cam.position.set(c.x, c.y + h * 0.08, c.z - dist);
      ctrl.target.set(c.x, c.y, c.z);
    } else if (view === 'side') {
      cam.position.set(c.x + dist, c.y + h * 0.05, c.z);
      ctrl.target.set(c.x, c.y, c.z);
    } else if (view === 'face') {
      cam.position.set(c.x, c.y + h * 0.36, c.z + Math.max(0.45, h * 0.38));
      ctrl.target.set(c.x, c.y + h * 0.36, c.z);
    }
    ctrl.update();
  }, []);

  const playClipByIndex = useCallback((idx: number | null) => {
    const mixer = mixerRef.current;
    if (!mixer) return;
    if (activeActionRef.current) {
      activeActionRef.current.fadeOut(0.18);
      activeActionRef.current = null;
    }
    if (idx === null || !clipsRef.current[idx]) {
      mixer.stopAllAction();
      setActiveClipIndex(null);
      setAnimProgress(0);
      setAnimTimeSec(0);
      return;
    }
    const clip = clipsRef.current[idx];
    const action = mixer.clipAction(clip);
    action.reset();
    action.setLoop(
      loopRef.current ? THREE.LoopRepeat : THREE.LoopOnce,
      loopRef.current ? Infinity : 1,
    );
    action.clampWhenFinished = !loopRef.current;
    action.fadeIn(0.18);
    action.play();
    activeActionRef.current = action;
    setActiveClipIndex(idx);
    setIsPlaying(true);
    playingRef.current = true;
    mixer.timeScale = speedRef.current;
  }, []);

  const handleScrub = (val: number) => {
    const action = activeActionRef.current;
    if (!action || !mixerRef.current) return;
    const clip = action.getClip();
    const targetTime = val * clip.duration;
    action.time = targetTime;
    mixerRef.current.update(0);
    setAnimTimeSec(targetTime);
    setAnimProgress(val);
  };

  const inspectGltf = useCallback(
    (gltf: GLTF, file: File, parseTimeMs: number) => {
      const scene = sceneRef.current;
      if (!scene) return;

      // Clear previous model & free VRAM
      if (loadedRootRef.current) {
        scene.remove(loadedRootRef.current);
        disposeObjectSubtree(loadedRootRef.current);
        loadedRootRef.current = null;
      }
      if (skeletonHelperRef.current) {
        scene.remove(skeletonHelperRef.current);
        skeletonHelperRef.current.dispose();
        skeletonHelperRef.current = null;
      }
      if (mixerRef.current) {
        mixerRef.current.stopAllAction();
        mixerRef.current = null;
      }
      activeActionRef.current = null;

      const model = gltf.scene;
      scene.add(model);
      loadedRootRef.current = model;
      model.updateMatrixWorld(true);

      // Compute raw bounds before any adjustments
      const rawBox = new THREE.Box3().setFromObject(model);
      const rawSize = new THREE.Vector3();
      const rawCenter = new THREE.Vector3();
      rawBox.getSize(rawSize);
      rawBox.getCenter(rawCenter);

      modelCenterRef.current.copy(rawCenter);
      modelHeightRef.current = Math.max(0.2, rawSize.y);

      // Traverse meshes, materials, textures & bones
      let meshCount = 0;
      let skinnedMeshCount = 0;
      let vertexCount = 0;
      let triangleCount = 0;
      let morphTargetMeshes = 0;
      const boneNamesSet = new Set<string>();
      const materialsSet = new Set<THREE.Material>();
      const matTypesSet = new Set<string>();
      const texturesMap = new Map<THREE.Texture, string>();

      model.traverse((obj) => {
        if ((obj as THREE.Bone).isBone) {
          boneNamesSet.add(obj.name);
        }
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        meshCount++;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        if ((obj as THREE.SkinnedMesh).isSkinnedMesh) {
          skinnedMeshCount++;
          const sm = obj as THREE.SkinnedMesh;
          sm.skeleton?.bones?.forEach((b) => boneNamesSet.add(b.name));
        }

        const geo = mesh.geometry;
        if (geo) {
          const pos = geo.attributes.position;
          if (pos) vertexCount += pos.count;
          if (geo.index) triangleCount += geo.index.count / 3;
          else if (pos) triangleCount += pos.count / 3;
          if (geo.morphAttributes && Object.keys(geo.morphAttributes).length > 0) {
            morphTargetMeshes++;
          }
        }

        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          if (!m) return;
          if ('wireframe' in m) {
            (m as THREE.MeshStandardMaterial).wireframe = wireframeRef.current;
          }
          if (!materialsSet.has(m)) {
            materialsSet.add(m);
            matTypesSet.add(m.type);
            const rec = m as unknown as Record<string, unknown>;
            const texKeys = [
              'map',
              'normalMap',
              'roughnessMap',
              'metalnessMap',
              'emissiveMap',
              'aoMap',
              'bumpMap',
            ];
            texKeys.forEach((key) => {
              const t = rec[key] as THREE.Texture | undefined;
              if (t && t.isTexture && !texturesMap.has(t)) {
                texturesMap.set(t, `${m.name || m.type} · ${key}`);
              }
            });
          }
        });
      });

      const textures: TextureAuditItem[] = [];
      let maxTextureSize = 0;
      let estTotalVramMb = 0;
      texturesMap.forEach((label, tex) => {
        const img = tex.image as { width?: number; height?: number } | undefined;
        const w = img?.width ?? 0;
        const h = img?.height ?? 0;
        // RGBA8 uncompressed GPU memory * ~1.33 for mipmaps
        const mb = w && h ? (w * h * 4 * 1.33) / (1024 * 1024) : 0;
        maxTextureSize = Math.max(maxTextureSize, w, h);
        estTotalVramMb += mb;
        textures.push({
          name: label,
          width: w,
          height: h,
          estVramMb: mb,
          oversized: w > 1024 || h > 1024,
        });
      });
      textures.sort((a, b) => b.estVramMb - a.estVramMb);

      const boneNames = Array.from(boneNamesSet);
      const rigNamingGuess = detectRigNaming(boneNames);
      const keyBoneCandidates = [
        'Hips',
        'Pelvis',
        'Spine',
        'Chest',
        'Neck',
        'Head',
        'LeftShoulder',
        'RightShoulder',
        'LeftArm',
        'RightArm',
        'LeftUpperArm',
        'RightUpperArm',
        'LeftForeArm',
        'RightForeArm',
        'LeftHand',
        'RightHand',
        'LeftUpLeg',
        'RightUpLeg',
        'LeftLeg',
        'RightLeg',
        'LeftFoot',
        'RightFoot',
      ];
      const keyBonesFound = keyBoneCandidates.filter((cand) =>
        boneNames.some((bn) => bn.toLowerCase().includes(cand.toLowerCase())),
      );

      // Add SkeletonHelper (hidden until toggled)
      if (boneNames.length > 0) {
        const skHelper = new THREE.SkeletonHelper(model);
        skHelper.visible = showSkeleton;
        scene.add(skHelper);
        skeletonHelperRef.current = skHelper;
      }

      // Animation clips & mixer
      const clips: ClipAuditItem[] = (gltf.animations || []).map((c, idx) => ({
        index: idx,
        name: c.name || `Animation_${idx}`,
        duration: c.duration,
        tracks: c.tracks.length,
      }));
      clipsRef.current = gltf.animations || [];
      const targetAnims = matchTargetAnims(clips);

      if (clips.length > 0) {
        const mixer = new THREE.AnimationMixer(model);
        mixerRef.current = mixer;
        // Auto-play Idle if present, else first clip
        const idleMatch = targetAnims.find((t) => t.label === 'Idle');
        const initialIdx = idleMatch?.clipIndex ?? 0;
        playClipByIndex(initialIdx);
      } else {
        setActiveClipIndex(null);
      }

      // Scale verdict & Android warnings
      let scaleVerdict = 'Sensible human height (1.55m–1.98m)';
      if (rawSize.y > 50) {
        scaleVerdict = `Likely exported in cm (${rawSize.y.toFixed(1)} units tall — needs 0.01× scale)`;
      } else if (rawSize.y > 2.2) {
        scaleVerdict = `Oversized (${rawSize.y.toFixed(2)}m tall — needs downscaling)`;
      } else if (rawSize.y < 1.3) {
        scaleVerdict = `Undersized (${rawSize.y.toFixed(2)}m tall — needs upscaling)`;
      }

      const fileSizeMb = file.size / (1024 * 1024);
      const warnings: string[] = [];
      if (fileSizeMb > 10) {
        warnings.push(
          `Large file size (${fileSizeMb.toFixed(1)} MB) — compress to ~2–6 MB before shipping for Android.`,
        );
      }
      if (triangleCount > 45000) {
        warnings.push(
          `High polygon count (${Math.round(triangleCount).toLocaleString()} tris) — aim for 15k–35k tris on mobile.`,
        );
      }
      if (maxTextureSize > 1024) {
        warnings.push(
          `Oversized textures (max ${maxTextureSize}px) — resize to 1024px or 512px WebP/KTX2 for Android VRAM.`,
        );
      }
      if (estTotalVramMb > 64) {
        warnings.push(
          `Estimated texture VRAM is ~${estTotalVramMb.toFixed(0)} MB — may cause slowdowns or crashes on budget phones.`,
        );
      }
      if (Math.abs(rawBox.min.y) > 0.04) {
        warnings.push(
          `Feet offset from ground (minY = ${rawBox.min.y.toFixed(3)}m) — vertical offset fix needed.`,
        );
      }
      const missingTargets = targetAnims.filter((t) => t.clipIndex === null).map((t) => t.label);
      if (missingTargets.length > 0) {
        warnings.push(`Could not auto-match clips: ${missingTargets.join(', ')}.`);
      }

      const assetMeta = (gltf.asset || {}) as { generator?: string; version?: string };

      setReport({
        fileName: file.name,
        fileSizeMb,
        parseTimeMs,
        generator: assetMeta.generator || 'Unknown',
        gltfVersion: assetMeta.version || '2.0',
        rawHeightM: rawSize.y,
        rawWidthM: rawSize.x,
        rawDepthM: rawSize.z,
        minYM: rawBox.min.y,
        scaleVerdict,
        meshCount,
        skinnedMeshCount,
        vertexCount,
        triangleCount: Math.round(triangleCount),
        morphTargetMeshes,
        boneCount: boneNames.length,
        rigNamingGuess,
        keyBonesFound,
        materialCount: materialsSet.size,
        materialTypes: Array.from(matTypesSet),
        textureCount: textures.length,
        maxTextureSize,
        estTotalVramMb,
        textures,
        clips,
        targetAnims,
        warnings,
      });

      setCameraView('front');
      setStatus('ready');
      setStatusMsg('');
      setDrawerOpen(true);
    },
    [playClipByIndex, setCameraView, showSkeleton],
  );

  const loadSelectedFile = useCallback(
    (file: File) => {
      const lower = file.name.toLowerCase();
      if (!lower.endsWith('.glb') && !lower.endsWith('.gltf')) {
        setStatus('error');
        setStatusMsg(
          `"${file.name}" does not look like a .glb or .gltf file. Please choose daniel-formal.glb.`,
        );
        return;
      }

      setStatus('reading');
      setReadProgress(0);
      setStatusMsg(`Reading ${file.name} (${(file.size / (1024 * 1024)).toFixed(1)} MB)...`);

      const reader = new FileReader();
      reader.onprogress = (ev) => {
        if (ev.lengthComputable) {
          setReadProgress(Math.round((ev.loaded / ev.total) * 100));
        }
      };
      reader.onerror = () => {
        setStatus('error');
        setStatusMsg('Could not read the selected file on this device. Try copying it to Downloads.');
      };
      reader.onload = () => {
        const buffer = reader.result as ArrayBuffer;
        if (!buffer || buffer.byteLength < 12) {
          setStatus('error');
          setStatusMsg('The selected file appears empty or corrupted.');
          return;
        }
        // Quick binary header check for .glb ("glTF" = 0x46546C67)
        if (lower.endsWith('.glb')) {
          const magic = new DataView(buffer).getUint32(0, true);
          if (magic !== 0x46546c67) {
            setStatus('error');
            setStatusMsg(
              'Invalid GLB header — the file may not have finished downloading or is compressed as a ZIP.',
            );
            return;
          }
        }

        if (optimizedUrlRef.current) {
          URL.revokeObjectURL(optimizedUrlRef.current);
          optimizedUrlRef.current = null;
        }
        if (lower.endsWith('.glb')) {
          sourceBufferRef.current = buffer;
          sourceFileNameRef.current = file.name;
          setHasSourceBuffer(true);
        } else {
          sourceBufferRef.current = null;
          sourceFileNameRef.current = '';
          setHasSourceBuffer(false);
        }
        setOptResult(null);
        setOptError(null);
        setOptProgress(null);
        setOptTargetDimApplied(null);

        setStatus('parsing');
        setStatusMsg(`Parsing ${(buffer.byteLength / (1024 * 1024)).toFixed(1)} MB GLB & building textures...`);

        // Yield one frame so Android paints the parsing banner cleanly
        window.setTimeout(() => {
          const start = performance.now();
          const loader = new GLTFLoader();
          try {
            loader.setMeshoptDecoder(MeshoptDecoder);
          } catch {
            // Optional decoder
          }
          loader.parse(
            buffer,
            '',
            (gltf) => {
              const elapsed = Math.round(performance.now() - start);
              inspectGltf(gltf, file, elapsed);
            },
            (err) => {
              console.error('GLB parse error:', err);
              const msg = err instanceof Error ? err.message : String(err);
              const dracoHint = /draco/i.test(msg)
                ? ' This GLB uses Draco mesh compression. Export an uncompressed or Meshopt GLB to inspect locally.'
                : '';
              setStatus('error');
              setStatusMsg(`Failed to parse GLB: ${msg}${dracoHint}`);
            },
          );
        }, 40);
      };
      reader.readAsArrayBuffer(file);
    },
    [inspectGltf],
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) loadSelectedFile(file);
    e.target.value = '';
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file) loadSelectedFile(file);
  };

  const handleRunOptimize = useCallback(async () => {
    const sourceBuffer = sourceBufferRef.current;
    if (!sourceBuffer) {
      setOptError('Only binary .glb files can be optimized. Please select daniel-formal.glb first.');
      return;
    }

    setOptBusy(true);
    setOptError(null);
    setOptProgress({ current: 0, total: 1, detail: 'Reading GLB structure...' });

    try {
      const targetDim = optMaxDim;
      const result = await optimizeGlbTextures(sourceBuffer, {
        maxDimension: targetDim,
        onProgress: (current, total, detail) => {
          setOptProgress({ current, total, detail });
        },
      });

      if (optimizedUrlRef.current) {
        URL.revokeObjectURL(optimizedUrlRef.current);
      }
      const blob = new Blob([result.buffer], { type: 'model/gltf-binary' });
      optimizedUrlRef.current = URL.createObjectURL(blob);

      setOptResult(result);
      setOptTargetDimApplied(targetDim);
      setOptProgress({ current: 1, total: 1, detail: 'Loading optimized preview...' });

      // Load optimized GLB into the live 3D view & refresh Inspection Report
      const parseStart = performance.now();
      const loader = new GLTFLoader();
      try {
        loader.setMeshoptDecoder(MeshoptDecoder);
      } catch {
        // Optional decoder
      }
      const optimizedFile = new File([blob], result.fileName, {
        type: 'model/gltf-binary',
      });
      await new Promise<void>((resolve, reject) => {
        loader.parse(
          result.buffer,
          '',
          (gltf) => {
            const elapsed = Math.round(performance.now() - parseStart);
            inspectGltf(gltf, optimizedFile, elapsed);
            resolve();
          },
          (err) => reject(err),
        );
      });
      setOptProgress(null);
    } catch (err) {
      console.error('GLB optimization error:', err);
      const msg = err instanceof Error ? err.message : String(err);
      setOptError(`Optimization failed: ${msg}`);
      setOptProgress(null);
    } finally {
      setOptBusy(false);
    }
  }, [inspectGltf, optMaxDim]);

  const handleDownloadOptimized = useCallback(() => {
    const url = optimizedUrlRef.current;
    if (!url || !optResult) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = optResult.fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  }, [optResult]);

  const handleCopyReport = async () => {
    if (!report) return;
    const text = [
      `=== THE UNKNOWN — GLB INSPECTION REPORT ===`,
      `File: ${report.fileName} (${report.fileSizeMb.toFixed(2)} MB)`,
      `Parse Time: ${report.parseTimeMs} ms | glTF v${report.gltfVersion} | Generator: ${report.generator}`,
      `Dimensions (raw): H=${report.rawHeightM.toFixed(3)}m, W=${report.rawWidthM.toFixed(3)}m, D=${report.rawDepthM.toFixed(3)}m, minY=${report.minYM.toFixed(3)}m`,
      `Scale Verdict: ${report.scaleVerdict}`,
      `Meshes: ${report.meshCount} (${report.skinnedMeshCount} skinned, ${report.morphTargetMeshes} morph)`,
      `Geometry: ${report.triangleCount.toLocaleString()} tris / ${report.vertexCount.toLocaleString()} verts`,
      `Skeleton: ${report.boneCount} bones (${report.rigNamingGuess})`,
      `Key Bones: ${report.keyBonesFound.join(', ') || 'None'}`,
      `Materials: ${report.materialCount} (${report.materialTypes.join(', ')})`,
      `Textures: ${report.textureCount} (max ${report.maxTextureSize}px, est VRAM ~${report.estTotalVramMb.toFixed(1)} MB)`,
      `Target Animations:`,
      ...report.targetAnims.map(
        (t) => `  - ${t.label}: ${t.clipName ? `FOUND ("${t.clipName}")` : 'MISSING'}`,
      ),
      `All Clips (${report.clips.length}):`,
      ...report.clips.map(
        (c) => `  [${c.index}] ${c.name} — ${c.duration.toFixed(2)}s (${c.tracks} tracks)`,
      ),
      `Warnings (${report.warnings.length}):`,
      ...(report.warnings.length ? report.warnings.map((w) => `  ! ${w}`) : ['  None']),
    ].join('\n');

    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2400);
    } catch {
      setStatusMsg('Copy blocked by browser — screenshot or read values in Report tab.');
    }
  };

  return (
    <div
      className="relative h-screen w-screen overflow-hidden bg-[#111419] text-[#edeae2]"
      onDragOver={(e) => {
        e.preventDefault();
        setIsDraggingOver(true);
      }}
      onDragLeave={() => setIsDraggingOver(false)}
      onDrop={handleDrop}
    >
      {/* Dedicated Three.js Preview Canvas */}
      <div ref={mountRef} className="fixed inset-0 h-full w-full" />

      {/* Android-compatible hidden file input — intentionally no restrictive accept filter so Downloads never greys out .glb */}
      <input
        ref={fileInputRef}
        type="file"
        onChange={handleFileChange}
        className="hidden"
        aria-label="Select GLB model file"
      />

      {/* Top Bar */}
      <header
        className="pointer-events-none fixed inset-x-0 top-0 z-20 flex items-center justify-between gap-2 px-3 py-3 sm:px-5"
        style={{ paddingTop: 'max(0.75rem, env(safe-area-inset-top))' }}
      >
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={onExit}
            className="flex items-center gap-1.5 border border-[#2f3742] bg-[#0d0f12]/90 px-3 py-2 text-xs text-[#edeae2] hover:border-[#c8a25a]/70 whitespace-nowrap"
          >
            <ArrowLeft className="h-3.5 w-3.5 text-[#c8a25a]" />
            <span>Back to Game</span>
          </button>
          <div className="hidden border border-[#2a313b] bg-[#0d0f12]/86 px-3 py-2 text-[11px] sm:block">
            <span className="text-[#c8a25a]">GLB INSPECTOR</span>
            <span className="mx-2 text-[#5c6470]">·</span>
            <span className="text-[#aeb5be]">Isolated Preview</span>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 border border-[#c8a25a]/80 bg-[#1a1813]/92 px-3.5 py-2 text-xs font-medium text-[#edeae2] hover:bg-[#27231b] whitespace-nowrap"
          >
            <FileUp className="h-3.5 w-3.5 text-[#c8a25a]" />
            <span>{report ? 'Change GLB' : 'Select GLB'}</span>
          </button>
          {report && (
            <button
              onClick={() => setDrawerOpen((v) => !v)}
              className="flex items-center gap-1.5 border border-[#2f3742] bg-[#0d0f12]/90 px-3 py-2 text-xs text-[#edeae2] hover:border-[#c8a25a]/70 whitespace-nowrap"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#c8a25a]" />
              <span>{drawerOpen ? 'Hide' : 'Controls'}</span>
            </button>
          )}
        </div>
      </header>

      {/* Camera View & Display Toggles (under top bar so it never collides with drawer on mobile) */}
      {report && (
        <div
          className="pointer-events-auto fixed left-3 right-3 z-20 flex flex-wrap gap-1.5 sm:left-5 sm:right-auto"
          style={{ top: 'calc(max(0.75rem, env(safe-area-inset-top)) + 2.9rem)' }}
        >
          {(['front', 'back', 'side', 'face', 'reset'] as const).map((v) => (
            <button
              key={v}
              onClick={() => setCameraView(v)}
              className="border border-[#2f3742] bg-[#0d0f12]/88 px-2.5 py-1.5 text-[11px] uppercase tracking-wider text-[#c7ccd2] hover:border-[#c8a25a]/70 hover:text-[#edeae2]"
            >
              {v}
            </button>
          ))}
          <button
            onClick={() => setShowGrid((g) => !g)}
            className={`border px-2.5 py-1.5 text-[11px] ${
              showGrid
                ? 'border-[#c8a25a]/70 bg-[#1e1b14]/90 text-[#edeae2]'
                : 'border-[#2f3742] bg-[#0d0f12]/88 text-[#9fa5ad]'
            }`}
            title="Toggle Grid & Ruler"
          >
            <Grid3x3 className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setShowSkeleton((s) => !s)}
            className={`border px-2.5 py-1.5 text-[11px] ${
              showSkeleton
                ? 'border-[#c8a25a]/70 bg-[#1e1b14]/90 text-[#edeae2]'
                : 'border-[#2f3742] bg-[#0d0f12]/88 text-[#9fa5ad]'
            }`}
            title="Toggle Skeleton Bones"
          >
            <Bone className="h-3.5 w-3.5" />
          </button>
          <button
            onClick={() => setWireframe((w) => !w)}
            className={`border px-2.5 py-1.5 text-[11px] ${
              wireframe
                ? 'border-[#c8a25a]/70 bg-[#1e1b14]/90 text-[#edeae2]'
                : 'border-[#2f3742] bg-[#0d0f12]/88 text-[#9fa5ad]'
            }`}
            title="Toggle Wireframe"
          >
            <Layers className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Initial Empty / Pick-File Overlay */}
      {status === 'idle' && !report && (
        <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center p-5">
          <div className="pointer-events-auto w-full max-w-md border border-[#2f3742] bg-[#0d0f12]/92 p-6 text-center">
            <p className="text-[11px] tracking-[0.26em] text-[#c8a25a]">
              ISOLATED 3D MODEL PREVIEW
            </p>
            <h1 className="mt-2 font-display text-3xl font-semibold text-[#edeae2]">
              GLB Character Inspector
            </h1>
            <p className="mt-3 text-xs leading-relaxed text-[#a8aeb6]">
              Open <span className="font-mono text-[#edeae2]">daniel-formal.glb</span> directly from
              your phone&apos;s Downloads folder or computer. Your current Daniel and main game are
              completely untouched.
            </p>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="mt-6 inline-flex w-full items-center justify-center gap-2 border border-[#c8a25a] bg-[#211d14] px-5 py-3 text-sm font-medium text-[#edeae2] hover:bg-[#2c261b]"
            >
              <FileUp className="h-4 w-4 text-[#c8a25a]" />
              <span>Choose GLB from Downloads / Files</span>
            </button>
            <p className="mt-3 text-[11px] text-[#7c848f]">
              Supports 34 MB+ files locally · 1-finger rotate · Pinch zoom · Drag &amp; drop on desktop
            </p>
          </div>
        </div>
      )}

      {/* Drag-over highlight */}
      {isDraggingOver && (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center border-2 border-dashed border-[#c8a25a] bg-[#0d0f12]/70">
          <p className="text-sm font-medium text-[#edeae2]">Drop daniel-formal.glb to inspect</p>
        </div>
      )}

      {/* Reading / Parsing Progress Overlay */}
      {(status === 'reading' || status === 'parsing') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-[#0d0f12]/80 p-6">
          <div className="w-full max-w-sm border border-[#c8a25a]/60 bg-[#12151a] p-5 text-center">
            <p className="text-xs tracking-[0.2em] text-[#c8a25a]">
              {status === 'reading' ? 'READING FILE' : 'PARSING GLB'}
            </p>
            <p className="mt-2 text-xs text-[#c7ccd2]">{statusMsg}</p>
            {status === 'reading' && (
              <div className="mt-4 h-1.5 w-full bg-[#222831]">
                <div
                  className="h-full bg-[#c8a25a] transition-all duration-100"
                  style={{ width: `${readProgress}%` }}
                />
              </div>
            )}
            <p className="mt-3 text-[11px] text-[#7c848f]">
              Large 34 MB files may take 3–10 seconds on mobile phones.
            </p>
          </div>
        </div>
      )}

      {/* Error Notice */}
      {status === 'error' && statusMsg && (
        <div className="fixed inset-x-4 top-20 z-30 mx-auto max-w-lg border border-[#d9483b]/70 bg-[#1b1111]/95 p-4 text-xs text-[#f0d8d5]">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-[#d9483b]" />
              <span>{statusMsg}</span>
            </div>
            <button
              onClick={() => setStatus(report ? 'ready' : 'idle')}
              className="text-[#c7ccd2] hover:text-white"
              aria-label="Dismiss error"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Bottom Docked Drawer: Animations & Inspection Report */}
      {report && drawerOpen && (
        <section
          className="fixed inset-x-0 bottom-0 z-20 flex max-h-[46vh] flex-col border-t border-[#2f3742] bg-[#0d0f12]/95 sm:max-h-[42vh]"
          style={{ paddingBottom: 'max(0.75rem, env(safe-area-inset-bottom))' }}
        >
          {/* Drawer Tabs */}
          <div className="flex items-center justify-between border-b border-[#222831] px-3 py-2 sm:px-5">
            <div className="flex items-center gap-2">
              <button
                onClick={() => setDrawerTab('anims')}
                className={`border px-3 py-1 text-xs font-medium ${
                  drawerTab === 'anims'
                    ? 'border-[#c8a25a] bg-[#211d14] text-[#edeae2]'
                    : 'border-transparent text-[#9fa5ad] hover:text-[#edeae2]'
                }`}
              >
                Animations ({report.clips.length})
              </button>
              <button
                onClick={() => setDrawerTab('report')}
                className={`border px-3 py-1 text-xs font-medium ${
                  drawerTab === 'report'
                    ? 'border-[#c8a25a] bg-[#211d14] text-[#edeae2]'
                    : 'border-transparent text-[#9fa5ad] hover:text-[#edeae2]'
                }`}
              >
                Inspection Report
                {report.warnings.length > 0 && (
                  <span className="ml-1.5 font-mono text-[10px] text-[#e3a041]">
                    ({report.warnings.length}!)
                  </span>
                )}
              </button>
              <button
                onClick={() => setDrawerTab('optimize')}
                className={`flex items-center gap-1 border px-3 py-1 text-xs font-medium ${
                  drawerTab === 'optimize'
                    ? 'border-[#c8a25a] bg-[#211d14] text-[#edeae2]'
                    : 'border-transparent text-[#c8a25a]/90 hover:text-[#edeae2]'
                }`}
              >
                <Zap className="h-3 w-3 text-[#c8a25a]" />
                <span>Optimize</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="hidden font-mono text-[11px] text-[#8d959f] md:inline">
                {report.rawHeightM.toFixed(2)}m · {report.triangleCount.toLocaleString()} tris ·{' '}
                {report.fileSizeMb.toFixed(1)} MB
              </span>
              <button
                onClick={handleCopyReport}
                className="flex items-center gap-1 border border-[#2f3742] px-2.5 py-1 text-[11px] text-[#c7ccd2] hover:border-[#c8a25a]/70"
              >
                {copied ? (
                  <>
                    <Check className="h-3 w-3 text-[#c8a25a]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <ClipboardCopy className="h-3 w-3 text-[#c8a25a]" />
                    <span>Copy Report</span>
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="overflow-y-auto px-3 py-3 sm:px-5">
            {drawerTab === 'anims' ? (
              <div className="space-y-3">
                {/* Target 5 Animations */}
                <div>
                  <p className="mb-1.5 text-[10px] uppercase tracking-widest text-[#8f969f]">
                    Required Story Animations
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {report.targetAnims.map((t) => {
                      const found = t.clipIndex !== null;
                      const active = found && activeClipIndex === t.clipIndex;
                      return (
                        <button
                          key={t.label}
                          disabled={!found}
                          onClick={() => found && playClipByIndex(t.clipIndex)}
                          className={`border px-3 py-1.5 text-xs ${
                            active
                              ? 'border-[#c8a25a] bg-[#2a2315] text-[#edeae2]'
                              : found
                                ? 'border-[#333c48] bg-[#161a21] text-[#d6dade] hover:border-[#c8a25a]/70'
                                : 'cursor-not-allowed border-[#242932] bg-[#12151a] text-[#666e79]'
                          }`}
                        >
                          <span>{t.label}</span>
                          {!found && <span className="ml-1 text-[10px]">(missing)</span>}
                        </button>
                      );
                    })}
                    <button
                      onClick={() => playClipByIndex(null)}
                      className="flex items-center gap-1 border border-[#2f3742] bg-[#12151a] px-2.5 py-1.5 text-xs text-[#aeb5be] hover:border-[#c8a25a]/60"
                    >
                      <Square className="h-3 w-3" />
                      <span>Rest Pose</span>
                    </button>
                  </div>
                </div>

                {/* Transport & Scrub Controls */}
                {activeClipIndex !== null && report.clips[activeClipIndex] && (
                  <div className="flex flex-wrap items-center gap-2 border border-[#242b35] bg-[#12161c] p-2.5">
                    <button
                      onClick={() => setIsPlaying((p) => !p)}
                      className="flex h-8 w-8 items-center justify-center border border-[#c8a25a]/70 bg-[#1e1b14] text-[#edeae2]"
                      aria-label={isPlaying ? 'Pause animation' : 'Play animation'}
                    >
                      {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.005}
                      value={animProgress}
                      onChange={(e) => handleScrub(parseFloat(e.target.value))}
                      className="min-w-[120px] flex-1 accent-[#c8a25a]"
                    />
                    <span className="font-mono text-[11px] text-[#aeb5be] tabular-nums">
                      {animTimeSec.toFixed(2)}s / {report.clips[activeClipIndex].duration.toFixed(2)}s
                    </span>
                    <button
                      onClick={() => setIsLooping((l) => !l)}
                      className={`border px-2 py-1 text-[10px] uppercase ${
                        isLooping
                          ? 'border-[#c8a25a]/70 text-[#c8a25a]'
                          : 'border-[#2f3742] text-[#8d959f]'
                      }`}
                    >
                      Loop
                    </button>
                    {[0.5, 1, 1.5].map((sp) => (
                      <button
                        key={sp}
                        onClick={() => setAnimSpeed(sp)}
                        className={`border px-2 py-1 font-mono text-[10px] ${
                          animSpeed === sp
                            ? 'border-[#c8a25a]/70 text-[#edeae2]'
                            : 'border-[#2f3742] text-[#8d959f]'
                        }`}
                      >
                        {sp}×
                      </button>
                    ))}
                  </div>
                )}

                {/* Complete Clip List */}
                {report.clips.length > 0 ? (
                  <div>
                    <p className="mb-1.5 text-[10px] uppercase tracking-widest text-[#8f969f]">
                      All Clips in File ({report.clips.length})
                    </p>
                    <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                      {report.clips.map((c) => (
                        <button
                          key={c.index}
                          onClick={() => playClipByIndex(c.index)}
                          className={`flex items-center justify-between border px-2.5 py-1.5 text-left text-[11px] ${
                            activeClipIndex === c.index
                              ? 'border-[#c8a25a] bg-[#241f15] text-[#edeae2]'
                              : 'border-[#262d37] bg-[#13171d] text-[#c7ccd2] hover:border-[#c8a25a]/50'
                          }`}
                        >
                          <span className="truncate pr-2">{c.name}</span>
                          <span className="shrink-0 font-mono text-[10px] text-[#8d959f]">
                            {c.duration.toFixed(1)}s
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#e3a041]">
                    No animation clips found inside this GLB file.
                  </p>
                )}
              </div>
            ) : drawerTab === 'report' ? (
              <div className="grid grid-cols-1 gap-3 text-xs md:grid-cols-2">
                <div className="space-y-2 border border-[#242b35] bg-[#12161c] p-3">
                  <p className="text-[10px] uppercase tracking-widest text-[#c8a25a]">
                    Model &amp; Scale
                  </p>
                  <p>
                    <span className="text-[#8d959f]">File:</span> {report.fileName} (
                    {report.fileSizeMb.toFixed(2)} MB)
                  </p>
                  <p>
                    <span className="text-[#8d959f]">Loaded in:</span> {report.parseTimeMs} ms ·
                    glTF {report.gltfVersion}
                  </p>
                  <p>
                    <span className="text-[#8d959f]">Dimensions:</span> H{' '}
                    <span className="font-mono">{report.rawHeightM.toFixed(3)}m</span> · W{' '}
                    <span className="font-mono">{report.rawWidthM.toFixed(3)}m</span> · D{' '}
                    <span className="font-mono">{report.rawDepthM.toFixed(3)}m</span>
                  </p>
                  <p>
                    <span className="text-[#8d959f]">Floor offset (minY):</span>{' '}
                    <span className="font-mono">{report.minYM.toFixed(3)}m</span>
                  </p>
                  <p className="text-[#edeae2]">{report.scaleVerdict}</p>
                </div>

                <div className="space-y-2 border border-[#242b35] bg-[#12161c] p-3">
                  <p className="text-[10px] uppercase tracking-widest text-[#c8a25a]">
                    Geometry, Skeleton &amp; Textures
                  </p>
                  <p>
                    <span className="text-[#8d959f]">Geometry:</span>{' '}
                    <span className="font-mono">
                      {report.triangleCount.toLocaleString()} tris
                    </span>{' '}
                    · {report.vertexCount.toLocaleString()} verts · {report.meshCount} meshes (
                    {report.skinnedMeshCount} skinned)
                  </p>
                  <p>
                    <span className="text-[#8d959f]">Skeleton:</span> {report.boneCount} bones (
                    {report.rigNamingGuess})
                  </p>
                  <p>
                    <span className="text-[#8d959f]">Materials:</span> {report.materialCount} (
                    {report.materialTypes.join(', ')})
                  </p>
                  <p>
                    <span className="text-[#8d959f]">Textures:</span> {report.textureCount} · Max{' '}
                    <span className="font-mono">{report.maxTextureSize}px</span> · Est. VRAM{' '}
                    <span className="font-mono">~{report.estTotalVramMb.toFixed(1)} MB</span>
                  </p>
                </div>

                {report.warnings.length > 0 && (
                  <div className="space-y-1.5 border border-[#c8a25a]/45 bg-[#1b1710] p-3 md:col-span-2">
                    <p className="flex items-center gap-1.5 text-[10px] uppercase tracking-widest text-[#e3a041]">
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>Android Optimization Notes</span>
                    </p>
                    <ul className="space-y-1 text-[11px] text-[#e6d7bd]">
                      {report.warnings.map((w, i) => (
                        <li key={i}>• {w}</li>
                      ))}
                    </ul>
                  </div>
                )}

                {report.textures.length > 0 && (
                  <div className="border border-[#242b35] bg-[#12161c] p-3 md:col-span-2">
                    <p className="mb-1.5 text-[10px] uppercase tracking-widest text-[#c8a25a]">
                      Top Textures by Memory
                    </p>
                    <div className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
                      {report.textures.slice(0, 9).map((t, i) => (
                        <div
                          key={i}
                          className={`flex items-center justify-between border px-2 py-1 text-[10px] ${
                            t.oversized
                              ? 'border-[#e3a041]/45 text-[#e6c992]'
                              : 'border-[#252c36] text-[#b6bcc4]'
                          }`}
                        >
                          <span className="truncate pr-2">{t.name}</span>
                          <span className="shrink-0 font-mono">
                            {t.width}×{t.height} (~{t.estVramMb.toFixed(1)}MB)
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="flex justify-end md:col-span-2">
                  <button
                    onClick={() => setCameraView('reset')}
                    className="flex items-center gap-1.5 border border-[#2f3742] px-3 py-1.5 text-xs text-[#c7ccd2] hover:border-[#c8a25a]/70"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Reset Camera</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                  <div className="space-y-2.5 border border-[#242b35] bg-[#12161c] p-3">
                    <p className="text-[10px] uppercase tracking-widest text-[#c8a25a]">
                      Texture-Only Mobile Optimizer
                    </p>
                    <p className="leading-relaxed text-[#b6bcc4]">
                      Resizes embedded textures only using core glTF 2.0 JPEG/PNG. Every mesh,
                      skeleton bone, facial morph target, material, and animation clip is copied
                      byte-for-byte intact.
                    </p>
                    <div>
                      <p className="mb-1.5 text-[10px] uppercase tracking-wider text-[#8f969f]">
                        Max Texture Resolution
                      </p>
                      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
                        <button
                          type="button"
                          disabled={optBusy}
                          onClick={() => setOptMaxDim(1024)}
                          className={`border px-2.5 py-2 text-left ${
                            optMaxDim === 1024
                              ? 'border-[#c8a25a] bg-[#241f15] text-[#edeae2]'
                              : 'border-[#2f3742] bg-[#0f1318] text-[#a8aeb6] hover:border-[#c8a25a]/50'
                          }`}
                        >
                          <div className="font-medium">1024 px · Balanced</div>
                          <div className="mt-0.5 text-[10px] text-[#8d959f]">
                            Recommended · Crisp face &amp; suit
                          </div>
                        </button>
                        <button
                          type="button"
                          disabled={optBusy}
                          onClick={() => setOptMaxDim(512)}
                          className={`border px-2.5 py-2 text-left ${
                            optMaxDim === 512
                              ? 'border-[#c8a25a] bg-[#241f15] text-[#edeae2]'
                              : 'border-[#2f3742] bg-[#0f1318] text-[#a8aeb6] hover:border-[#c8a25a]/50'
                          }`}
                        >
                          <div className="font-medium">512 px · Ultra-Light</div>
                          <div className="mt-0.5 text-[10px] text-[#8d959f]">
                            Lowest VRAM for budget phones
                          </div>
                        </button>
                      </div>
                    </div>

                    <button
                      type="button"
                      disabled={optBusy || !hasSourceBuffer}
                      onClick={handleRunOptimize}
                      className={`inline-flex w-full items-center justify-center gap-2 border px-4 py-2.5 text-xs font-medium ${
                        optBusy || !hasSourceBuffer
                          ? 'cursor-not-allowed border-[#2f3742] bg-[#161a20] text-[#7c848f]'
                          : 'border-[#c8a25a] bg-[#241f15] text-[#edeae2] hover:bg-[#302819]'
                      }`}
                    >
                      <Zap className="h-3.5 w-3.5 text-[#c8a25a]" />
                      <span>
                        {optBusy
                          ? 'Optimizing Textures...'
                          : optResult && optTargetDimApplied === optMaxDim
                            ? 'Re-run Optimize & Preview'
                            : 'Optimize & Preview Mobile GLB'}
                      </span>
                    </button>

                    {optProgress && (
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[#c7ccd2]">
                          <span>{optProgress.detail}</span>
                          <span className="font-mono">
                            {Math.round(
                              (optProgress.current / Math.max(1, optProgress.total)) * 100,
                            )}
                            %
                          </span>
                        </div>
                        <div className="h-1.5 w-full bg-[#222831]">
                          <div
                            className="h-full bg-[#c8a25a] transition-all duration-150"
                            style={{
                              width: `${Math.min(
                                100,
                                Math.round(
                                  (optProgress.current / Math.max(1, optProgress.total)) * 100,
                                ),
                              )}%`,
                            }}
                          />
                        </div>
                      </div>
                    )}

                    {optError && (
                      <div className="border border-[#d9483b]/70 bg-[#1b1111] p-2.5 text-[11px] text-[#f0d8d5]">
                        {optError}
                      </div>
                    )}

                    {!hasSourceBuffer && (
                      <p className="text-[10px] text-[#e3a041]">
                        Select a binary .glb file first to enable optimization.
                      </p>
                    )}
                    {hasSourceBuffer && (
                      <p className="text-[10px] text-[#7c848f]">
                        Source kept in memory ({sourceFileNameRef.current}) — switching between
                        1024 px and 512 px always starts from your original file.
                      </p>
                    )}
                  </div>

                  <div className="flex flex-col justify-between space-y-2.5 border border-[#242b35] bg-[#12161c] p-3">
                    {optResult ? (
                      <>
                        <div className="space-y-2">
                          <p className="text-[10px] uppercase tracking-widest text-[#c8a25a]">
                            Optimization Ready · Live Preview Updated
                          </p>
                          <div className="grid grid-cols-2 gap-2 border border-[#222831] bg-[#0e1217] p-2.5">
                            <div>
                              <p className="text-[10px] text-[#8d959f]">Original</p>
                              <p className="font-mono text-sm text-[#c7ccd2]">
                                {(optResult.originalBytes / (1024 * 1024)).toFixed(2)} MB
                              </p>
                            </div>
                            <div>
                              <p className="text-[10px] text-[#8d959f]">
                                Mobile ({optTargetDimApplied}px)
                              </p>
                              <p className="font-mono text-sm text-[#edeae2]">
                                {(optResult.optimizedBytes / (1024 * 1024)).toFixed(2)} MB
                                <span className="ml-1.5 text-[10px] text-[#c8a25a]">
                                  -
                                  {Math.max(
                                    0,
                                    Math.round(
                                      (1 -
                                        optResult.optimizedBytes /
                                          Math.max(1, optResult.originalBytes)) *
                                        100,
                                    ),
                                  )}
                                  %
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="space-y-1 text-[11px] text-[#c7ccd2]">
                            <p>
                              <span className="text-[#8d959f]">Textures:</span>{' '}
                              {optResult.texturesResized} resized / {optResult.texturesProcessed}{' '}
                              processed
                              {optResult.imagesWithAlphaPreserved > 0 &&
                                ` (${optResult.imagesWithAlphaPreserved} PNG alpha kept)`}
                            </p>
                            <p>
                              <span className="text-[#8d959f]">Preserved:</span>{' '}
                              <span className="font-mono text-[#edeae2]">
                                {optResult.preservedClipCount}
                              </span>{' '}
                              clips ·{' '}
                              <span className="font-mono text-[#edeae2]">
                                {optResult.preservedBoneHintCount}
                              </span>{' '}
                              skin joints ·{' '}
                              <span className="font-mono text-[#edeae2]">
                                {optResult.preservedMorphTargetCount}
                              </span>{' '}
                              morph meshes
                            </p>
                            <p className="text-[10px] text-[#9fa5ad]">
                              The 3D viewport above now shows{' '}
                              <span className="font-mono text-[#edeae2]">{optResult.fileName}</span>
                              . Open Animations to verify clips and Inspection Report to see the
                              lower VRAM before downloading.
                            </p>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={handleDownloadOptimized}
                          className="inline-flex w-full items-center justify-center gap-2 border border-[#c8a25a] bg-[#2c2516] px-4 py-2.5 text-xs font-medium text-[#edeae2] hover:bg-[#3a301d]"
                        >
                          <Download className="h-3.5 w-3.5 text-[#c8a25a]" />
                          <span>Download {optResult.fileName}</span>
                        </button>
                      </>
                    ) : (
                      <div className="space-y-2 text-[#9fa5ad]">
                        <p className="text-[10px] uppercase tracking-widest text-[#8f969f]">
                          What Stays Untouched
                        </p>
                        <ul className="space-y-1 text-[11px] leading-relaxed">
                          <li>• All {report.clips.length} animation clips &amp; tracks</li>
                          <li>
                            • All {report.boneCount} skeleton bones ({report.rigNamingGuess})
                          </li>
                          <li>
                            • All {report.morphTargetMeshes} facial morph target meshes
                          </li>
                          <li>• All {report.materialCount} material definitions &amp; UVs</li>
                          <li>• Exports directly as daniel-formal-mobile.glb</li>
                        </ul>
                        <p className="pt-1 text-[10px] text-[#7c848f]">
                          No data leaves your device — optimization runs locally in your browser.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>
      )}
    </div>
  );
};
