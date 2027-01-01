import * as THREE from 'three';
import { BoxCollider, ChapterSceneBundle, CoverZone, GuardPatrol, SecurityCameraUnit } from '../sceneTypes';
import {
  createConcreteTexture,
  createCorporateSignTexture,
  createMarbleTexture,
  createMonitorScreenTexture,
  createPlasterWallTexture,
  createSkyGradientTexture,
  createSurfaceBumpTexture,
} from '../textures';
import { createCharacter, createSecurityCameraModel, createServerRack, disposeObjectTree } from '../models';
import { InteractableMeta } from '../../types/game';

export function buildChapter3(
  scene: THREE.Scene,
  anisotropy: number,
  graphicsQuality: 'low' | 'medium' | 'high',
): ChapterSceneBundle {
  const mainGroup = new THREE.Group();
  const undergroundGroup = new THREE.Group();
  undergroundGroup.visible = false;

  const colliders: BoxCollider[] = [];
  const undergroundColliders: BoxCollider[] = [];
  const coverZones: CoverZone[] = [];
  const interactMarkers = new Map<string, THREE.Object3D>();
  const pickupMeshes = new Map<string, THREE.Object3D>();
  const guards: GuardPatrol[] = [];
  const securityCameras: SecurityCameraUnit[] = [];
  const alarmLights: THREE.PointLight[] = [];

  scene.background = createSkyGradientTexture('#10151c', '#18202b', '#222b35');
  scene.fog = new THREE.FogExp2('#141a22', 0.022);

  // Paired PBR textures
  const marbleTex = createMarbleTexture(anisotropy);
  const marbleBump = createSurfaceBumpTexture('marble', 4, 4);
  const wallTex = createPlasterWallTexture('#363e47', anisotropy);
  const wallBump = createSurfaceBumpTexture('plaster', 2, 1);
  const concreteDarkTex = createConcreteTexture(true, anisotropy);
  const concreteBump = createSurfaceBumpTexture('concrete', 4, 4);
  const signTex = createCorporateSignTexture('MERIDIAN PLAZA', 'RESEARCH & ARCHIVE DIVISION');
  const secMonitorTex = createMonitorScreenTexture('security');
  const medMonitorTex = createMonitorScreenTexture('medical');

  // === ZONE 1: MERIDIAN PLAZA HEADQUARTERS ===
  const hemiMain = new THREE.HemisphereLight(0x88a2bd, 0x22262b, 0.78);
  mainGroup.add(hemiMain);

  const keyMain = new THREE.DirectionalLight(0xd9e4f0, 1.38);
  keyMain.position.set(10, 14, 8);
  keyMain.castShadow = graphicsQuality !== 'low';
  keyMain.shadow.mapSize.set(1024, 1024);
  keyMain.shadow.camera.left = -16;
  keyMain.shadow.camera.right = 16;
  keyMain.shadow.camera.top = 16;
  keyMain.shadow.camera.bottom = -16;
  mainGroup.add(keyMain);

  const receptionLight = new THREE.PointLight(0xffe1ae, 7.6, 13, 1.5);
  receptionLight.position.set(0, 3.8, 3.5);
  const securityLight = new THREE.PointLight(0xa3c2de, 6.2, 11, 1.5);
  securityLight.position.set(-7.5, 3.4, -5.5);
  const elevLight = new THREE.PointLight(0xc8a25a, 5.8, 8, 1.6);
  elevLight.position.set(0, 3.2, -10.2);
  mainGroup.add(receptionLight, securityLight, elevLight);

  const marbleMat = new THREE.MeshStandardMaterial({
    map: marbleTex,
    bumpMap: marbleBump,
    bumpScale: 0.014,
    roughness: 0.22,
    metalness: 0.24,
  });
  const corpWallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    bumpMap: wallBump,
    bumpScale: 0.016,
    roughness: 0.76,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x6f879e,
    transparent: true,
    opacity: 0.24,
    roughness: 0.12,
    metalness: 0.5,
  });
  const trimGoldMat = new THREE.MeshStandardMaterial({
    color: 0xc8a25a,
    metalness: 0.82,
    roughness: 0.28,
  });

  // Main Atrium Floor
  const mFloor = new THREE.Mesh(new THREE.BoxGeometry(24, 0.3, 26), marbleMat);
  mFloor.position.set(0, -0.15, 0);
  mFloor.receiveShadow = true;
  mainGroup.add(mFloor);

  // Subtle floor brass guide strips leading toward the elevator
  [-1.35, 1.35].forEach((gx) => {
    const strip = new THREE.Mesh(
      new THREE.BoxGeometry(0.06, 0.015, 15.5),
      new THREE.MeshStandardMaterial({ color: 0xc8a25a, roughness: 0.3, metalness: 0.75, polygonOffset: true, polygonOffsetFactor: -1 }),
    );
    strip.position.set(gx, 0.01, -4.5);
    mainGroup.add(strip);
  });

  // Outer Walls + Illuminated Corporate Sign above Elevator Bank
  const mwWest = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.0, 26), corpWallMat);
  mwWest.position.set(-12, 2.5, 0);
  const mwEast = new THREE.Mesh(new THREE.BoxGeometry(0.4, 5.0, 26), corpWallMat);
  mwEast.position.set(12, 2.5, 0);
  const mwNorth = new THREE.Mesh(new THREE.BoxGeometry(24, 5.0, 0.4), corpWallMat);
  mwNorth.position.set(0, 2.5, -12.8);
  mainGroup.add(mwWest, mwEast, mwNorth);

  const corpSign = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 1.7),
    new THREE.MeshStandardMaterial({
      map: signTex,
      emissive: 0xc8a25a,
      emissiveMap: signTex,
      emissiveIntensity: 0.35,
      roughness: 0.32,
    }),
  );
  corpSign.position.set(0, 4.05, -12.56);
  mainGroup.add(corpSign);

  // Reception Desk (cover right near start!)
  const recDesk = new THREE.Mesh(
    new THREE.BoxGeometry(4.2, 1.05, 1.2),
    new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.35, metalness: 0.3 }),
  );
  recDesk.position.set(0, 0.525, 5.2);
  recDesk.castShadow = true;
  const recTop = new THREE.Mesh(new THREE.BoxGeometry(4.35, 0.08, 1.32), trimGoldMat);
  recTop.position.set(0, 1.08, 5.2);
  mainGroup.add(recDesk, recTop);
  colliders.push({ minX: -2.2, maxX: 2.2, minZ: 4.5, maxZ: 5.9, blocksCamera: false, blocksSight: true });
  coverZones.push({ minX: -2.4, maxX: 2.4, minZ: 5.9, maxZ: 7.4, zone: 'main' });

  // Cover Pillars along Atrium
  const pillarCoords: Array<[number, number]> = [
    [-4.8, 1.5],
    [4.8, 1.5],
    [-4.8, -4.5],
    [4.8, -4.5],
    [0, -1.6],
  ];
  pillarCoords.forEach(([px, pz]) => {
    const p = new THREE.Mesh(
      new THREE.BoxGeometry(1.35, 4.8, 1.35),
      new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.65 }),
    );
    p.position.set(px, 2.4, pz);
    p.castShadow = true;
    p.receiveShadow = true;
    mainGroup.add(p);
    colliders.push({
      minX: px - 0.78,
      maxX: px + 0.78,
      minZ: pz - 0.78,
      maxZ: pz + 0.78,
      blocksCamera: true,
      blocksSight: true,
    });
    coverZones.push({ minX: px - 1.5, maxX: px + 1.5, minZ: pz - 1.5, maxZ: pz + 1.5, zone: 'main' });
  });

  // Security Office (West side) — desk with Dual Monitors & Keycard pickup
  const secDesk = new THREE.Mesh(
    new THREE.BoxGeometry(2.6, 0.82, 1.15),
    new THREE.MeshStandardMaterial({ color: 0x222830, roughness: 0.5 }),
  );
  secDesk.position.set(-8.6, 0.41, -6.2);
  secDesk.castShadow = true;
  mainGroup.add(secDesk);
  colliders.push({ minX: -10.0, maxX: -7.2, minZ: -6.85, maxZ: -5.55, blocksCamera: false, blocksSight: true });

  [-9.1, -8.5].forEach((mx, i) => {
    const mon = new THREE.Mesh(
      new THREE.BoxGeometry(0.56, 0.34, 0.04),
      new THREE.MeshStandardMaterial({
        map: secMonitorTex,
        emissive: 0x5c8ab0,
        emissiveMap: secMonitorTex,
        emissiveIntensity: 0.85,
      }),
    );
    mon.position.set(mx, 1.05, -6.5);
    mon.rotation.y = i === 0 ? 0.14 : -0.14;
    mainGroup.add(mon);
  });

  const secGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.2, 5.2), glassMat);
  secGlass.position.set(-6.1, 1.6, -8.8);
  mainGroup.add(secGlass);
  colliders.push({ minX: -6.25, maxX: -5.95, minZ: -11.4, maxZ: -6.2, blocksCamera: true, blocksSight: false });

  // Keycard pickup mesh (hides cleanly when pocketed!)
  const keycardMesh = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.02, 0.16),
    new THREE.MeshStandardMaterial({
      color: 0xc8a25a,
      emissive: 0xc8a25a,
      emissiveIntensity: 0.95,
      metalness: 0.6,
      roughness: 0.25,
    }),
  );
  keycardMesh.position.set(-8.2, 0.85, -6.1);
  mainGroup.add(keycardMesh);
  pickupMeshes.set('ch3_keycard', keycardMesh);

  // Conference Room Table (East side)
  const confTable = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 0.78, 5.0),
    new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.45 }),
  );
  confTable.position.set(8.6, 0.39, -3.5);
  confTable.castShadow = true;
  mainGroup.add(confTable);
  colliders.push({ minX: 7.5, maxX: 9.7, minZ: -6.1, maxZ: -0.9, blocksCamera: false, blocksSight: true });

  // Elevator Bank with Animated Sliding Doors
  const elevFrame = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 3.3, 0.4),
    new THREE.MeshStandardMaterial({ color: 0x20262e, metalness: 0.75, roughness: 0.3 }),
  );
  elevFrame.position.set(0, 1.65, -12.4);
  const elevDoorL = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 2.75, 0.14),
    new THREE.MeshStandardMaterial({ color: 0x4b535e, metalness: 0.82, roughness: 0.25 }),
  );
  elevDoorL.position.set(-0.68, 1.375, -12.2);
  const elevDoorR = elevDoorL.clone();
  elevDoorR.position.x = 0.68;
  const elevBadge = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.32, 0.1),
    new THREE.MeshStandardMaterial({ color: 0x11151a, emissive: 0xc8a25a, emissiveIntensity: 0.8 }),
  );
  elevBadge.position.set(1.95, 1.35, -12.15);
  mainGroup.add(elevFrame, elevDoorL, elevDoorR, elevBadge);

  // Sweeping Security Camera — Atrium West Corridor
  const cam1 = createSecurityCameraModel(6.4);
  cam1.mount.position.set(-11.55, 3.2, -1.5);
  cam1.pivot.rotation.y = Math.PI * 0.42;
  mainGroup.add(cam1.mount);
  securityCameras.push({
    id: 'cam_atrium_1',
    pivot: cam1.pivot,
    visionCone: cam1.visionCone,
    baseYaw: Math.PI * 0.42,
    sweepAngle: 0.55,
    sweepSpeed: 0.65,
    range: 6.4,
    phase: 0,
    zone: 'main',
    suspicion: 0,
  });

  // Sarah near Atrium entrance
  const sarah = createCharacter('sarah');
  sarah.root.position.set(-3.2, 0, 8.8);
  sarah.root.rotation.y = Math.PI * 0.12;
  mainGroup.add(sarah.root);

  // Atrium Guards
  const g1 = createCharacter('guard', 0);
  g1.root.position.set(-2.5, 0, 2.5);
  mainGroup.add(g1.root);
  guards.push({
    id: 'guard_atrium_1',
    rig: g1,
    waypoints: [
      [-2.8, 2.8],
      [2.8, 2.8],
      [2.8, -7.2],
      [-2.8, -7.2],
    ],
    currentIndex: 1,
    waitTimer: 0,
    speed: 2.05,
    yaw: Math.PI / 2,
    suspicion: 0,
    alertState: 'patrol',
    zone: 'main',
  });

  const g2 = createCharacter('guard', 1);
  g2.root.position.set(6.2, 0, -8.8);
  mainGroup.add(g2.root);
  guards.push({
    id: 'guard_atrium_2',
    rig: g2,
    waypoints: [
      [6.4, -9.2],
      [6.4, 2.6],
      [-2.6, 2.6],
    ],
    currentIndex: 1,
    waitTimer: 0.5,
    speed: 1.9,
    yaw: 0,
    suspicion: 0,
    alertState: 'patrol',
    zone: 'main',
  });

  // === ZONE 2: UNDERGROUND ARCHIVE FACILITY (SUB-LEVEL B) ===
  const hemiSub = new THREE.HemisphereLight(0x4c6278, 0x161a1f, 0.55);
  undergroundGroup.add(hemiSub);

  const subLight1 = new THREE.PointLight(0x7ca1bf, 9.2, 16, 1.5);
  subLight1.position.set(-4.5, 3.8, 2.0);
  const subLight2 = new THREE.PointLight(0x7ca1bf, 9.2, 16, 1.5);
  subLight2.position.set(4.5, 3.8, -2.5);
  const vaultLight = new THREE.PointLight(0xd9a857, 10.5, 12, 1.4);
  vaultLight.position.set(0, 3.2, -9.5);
  undergroundGroup.add(subLight1, subLight2, vaultLight);
  alarmLights.push(subLight1, subLight2, vaultLight);

  const subFloorMat = new THREE.MeshStandardMaterial({
    map: concreteDarkTex,
    bumpMap: concreteBump,
    bumpScale: 0.025,
    roughness: 0.54,
    metalness: 0.18,
  });
  const subFloor = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 26), subFloorMat);
  subFloor.position.set(0, -0.15, 0);
  subFloor.receiveShadow = true;
  undergroundGroup.add(subFloor);

  // Underground walls
  const swW = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, 26), corpWallMat);
  swW.position.set(-11, 2.2, 0);
  const swE = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.4, 26), corpWallMat);
  swE.position.set(11, 2.2, 0);
  const swN = new THREE.Mesh(new THREE.BoxGeometry(22, 4.4, 0.4), corpWallMat);
  swN.position.set(0, 2.2, -12.6);
  const swS = new THREE.Mesh(new THREE.BoxGeometry(22, 4.4, 0.4), corpWallMat);
  swS.position.set(0, 2.2, 12.6);
  undergroundGroup.add(swW, swE, swN, swS);

  // Server Rack Aisles + Cover Zones
  const serverCoords: Array<[number, number]> = [
    [-6.2, 4.0],
    [-6.2, 2.2],
    [-6.2, 0.4],
    [-6.2, -1.4],
    [6.2, 4.0],
    [6.2, 2.2],
    [6.2, 0.4],
    [6.2, -1.4],
    [-2.8, 1.0],
    [2.8, 1.0],
  ];
  serverCoords.forEach(([sx, sz]) => {
    const rack = createServerRack();
    rack.position.set(sx, 0, sz);
    undergroundGroup.add(rack);
    undergroundColliders.push({
      minX: sx - 0.6,
      maxX: sx + 0.6,
      minZ: sz - 0.52,
      maxZ: sz + 0.52,
      blocksCamera: true,
      blocksSight: true,
    });
    coverZones.push({ minX: sx - 1.35, maxX: sx + 1.35, minZ: sz - 1.25, maxZ: sz + 1.25, zone: 'underground' });
  });

  // Overhead Server Cable Trays
  [-6.2, 6.2].forEach((tx) => {
    const tray = new THREE.Mesh(
      new THREE.BoxGeometry(0.6, 0.08, 7.6),
      new THREE.MeshStandardMaterial({ color: 0x1c2128, metalness: 0.7, roughness: 0.45 }),
    );
    tray.position.set(tx, 2.85, 1.2);
    undergroundGroup.add(tray);
  });

  // Medical Bay + Observation Monitor
  const medBed = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 0.72, 2.5),
    new THREE.MeshStandardMaterial({ color: 0xbec5cc, roughness: 0.45, metalness: 0.2 }),
  );
  medBed.position.set(8.2, 0.36, -6.4);
  const medScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.82, 0.52, 0.05),
    new THREE.MeshStandardMaterial({
      map: medMonitorTex,
      emissive: 0x5c96bd,
      emissiveMap: medMonitorTex,
      emissiveIntensity: 0.85,
    }),
  );
  medScreen.position.set(8.2, 1.55, -8.2);
  const obsGlass = new THREE.Mesh(new THREE.BoxGeometry(0.14, 3.0, 5.2), glassMat);
  obsGlass.position.set(5.4, 1.5, -6.4);
  undergroundGroup.add(medBed, medScreen, obsGlass);
  undergroundColliders.push({ minX: 7.4, maxX: 9.0, minZ: -7.7, maxZ: -5.1, blocksCamera: false, blocksSight: true });
  undergroundColliders.push({ minX: 5.25, maxX: 5.55, minZ: -9.0, maxZ: -3.8, blocksCamera: true, blocksSight: false });

  // Memory Project Server Terminal
  const termBase = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.96, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x1d232b, metalness: 0.6, roughness: 0.4 }),
  );
  termBase.position.set(-4.2, 0.48, -5.6);
  const termScreen = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.76, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0x1a2c3c,
      emissive: 0x5c96bd,
      emissiveIntensity: 0.92,
    }),
  );
  termScreen.position.set(-4.2, 1.38, -5.85);
  undergroundGroup.add(termBase, termScreen);
  undergroundColliders.push({ minX: -5.2, maxX: -3.2, minZ: -6.15, maxZ: -5.05, blocksCamera: false, blocksSight: true });

  // Vault Pedestal + Subject 017 Dossier
  const vaultPedestal = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.95, 1.3),
    new THREE.MeshStandardMaterial({ color: 0x1c2128, metalness: 0.75, roughness: 0.35 }),
  );
  vaultPedestal.position.set(0, 0.475, -9.8);
  const subjectFolder = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.055, 0.4),
    new THREE.MeshStandardMaterial({
      color: 0xd9cdb4,
      emissive: 0xc8a25a,
      emissiveIntensity: 0.7,
      roughness: 0.7,
    }),
  );
  subjectFolder.position.set(0, 0.98, -9.8);
  undergroundGroup.add(vaultPedestal, subjectFolder);
  undergroundColliders.push({ minX: -1.15, maxX: 1.15, minZ: -10.55, maxZ: -9.05, blocksCamera: false, blocksSight: true });

  // Sweeping Security Camera — Sub-Level B Corridor
  const cam2 = createSecurityCameraModel(6.0);
  cam2.mount.position.set(0, 3.2, -12.1);
  cam2.pivot.rotation.y = 0;
  undergroundGroup.add(cam2.mount);
  securityCameras.push({
    id: 'cam_sub_1',
    pivot: cam2.pivot,
    visionCone: cam2.visionCone,
    baseYaw: 0,
    sweepAngle: 0.62,
    sweepSpeed: 0.7,
    range: 6.0,
    phase: 1.2,
    zone: 'underground',
    suspicion: 0,
  });

  // Underground Guard
  const g3 = createCharacter('guard', 2);
  g3.root.position.set(0, 0, -3.5);
  undergroundGroup.add(g3.root);
  guards.push({
    id: 'guard_sub_1',
    rig: g3,
    waypoints: [
      [-4.2, -2.5],
      [4.2, -2.5],
      [4.2, 5.2],
      [-4.2, 5.2],
    ],
    currentIndex: 1,
    waitTimer: 0,
    speed: 2.1,
    yaw: Math.PI / 2,
    suspicion: 0,
    alertState: 'patrol',
    zone: 'underground',
  });

  const makeMarker = (
    parent: THREE.Group,
    id: string,
    x: number,
    y: number,
    z: number,
  ) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshStandardMaterial({
        color: 0xc8a25a,
        emissive: 0xc8a25a,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.8,
      }),
    );
    m.position.set(x, y, z);
    parent.add(m);
    interactMarkers.set(id, m);
  };

  makeMarker(mainGroup, 'ch3_sarah', -3.2, 2.05, 8.8);
  makeMarker(mainGroup, 'ch3_keycard', -8.2, 1.32, -6.1);
  makeMarker(mainGroup, 'ch3_elevator', 0, 1.85, -11.45);
  makeMarker(undergroundGroup, 'ch3_terminal', -4.2, 1.98, -5.6);
  makeMarker(undergroundGroup, 'ch3_subject_file', 0, 1.48, -9.8);

  const interactables: InteractableMeta[] = [
    { id: 'ch3_sarah', label: 'Sarah', verb: 'Talk', chapter: 3, position: [-3.2, 1.0, 8.8], radius: 2.3, locationLabel: 'Meridian Atrium' },
    { id: 'ch3_directory', label: 'Reception Directory', verb: 'Examine', chapter: 3, position: [0, 1.1, 6.2], radius: 2.0, locationLabel: 'Reception Desk' },
    { id: 'ch3_keycard', label: 'Level-B Security Keycard', verb: 'Pick up', chapter: 3, position: [-8.0, 1.0, -5.3], radius: 2.4, hiddenAfterFlag: 'has_keycard', locationLabel: 'Security Office' },
    { id: 'ch3_elevator', label: 'Sub-Level B Elevator', verb: 'Use', chapter: 3, position: [0, 1.2, -11.2], radius: 2.6, locationLabel: 'Elevator Bank' },
    { id: 'ch3_terminal', label: 'Memory Project Terminal', verb: 'Examine', chapter: 3, position: [-4.2, 1.1, -4.7], radius: 2.3, locationLabel: 'Server Floor' },
    { id: 'ch3_subject_file', label: 'Confidential File: Subject 017', verb: 'Read', chapter: 3, position: [0, 1.1, -8.7], radius: 2.4, locationLabel: 'Restricted Vault' },
  ];

  scene.add(mainGroup);
  scene.add(undergroundGroup);

  return {
    group: mainGroup,
    undergroundGroup,
    interactables,
    colliders,
    undergroundColliders,
    coverZones,
    interactMarkers,
    pickupMeshes,
    npcs: { sarah },
    npcRoutes: [],
    vehicles: [],
    pedestrians: [],
    guards,
    securityCameras,
    flickerLights: [],
    alarmLights,
    elevatorDoors: { left: elevDoorL, right: elevDoorR, isOpen: false },
    lockedDoors: {},
    surface: 'marble',
    defaultSpawn: [0, 0, 10.5],
    undergroundSpawn: [0, 0, 9.6],
    getGroundHeightAt: () => 0,
    introCameraStart: new THREE.Vector3(6.5, 3.8, 12.2),
    introCameraStartLook: new THREE.Vector3(0, 1.6, -4.0),
    introCameraEnd: new THREE.Vector3(0, 2.5, 13.6),
    introCameraEndLook: new THREE.Vector3(0, 1.4, 2.5),
    bounds: { minX: -11.1, maxX: 11.1, minZ: -11.8, maxZ: 11.8 },
    undergroundBounds: { minX: -10.2, maxX: 10.2, minZ: -11.6, maxZ: 11.4 },
    cleanup: () => {
      marbleTex.dispose();
      marbleBump.dispose();
      wallTex.dispose();
      wallBump.dispose();
      concreteDarkTex.dispose();
      concreteBump.dispose();
      signTex.dispose();
      secMonitorTex.dispose();
      medMonitorTex.dispose();
      disposeObjectTree(mainGroup);
      disposeObjectTree(undergroundGroup);
      scene.remove(mainGroup);
      scene.remove(undergroundGroup);
    },
  };
}
