import * as THREE from 'three';
import { ChapterSceneBundle, BoxCollider } from '../sceneTypes';
import {
  createConcreteTexture,
  createDeparturesBoardTexture,
  createErasedPhotoTexture,
  createPlasterWallTexture,
  createSkyGradientTexture,
  createSurfaceBumpTexture,
  createVolumetricBeamTexture,
} from '../textures';
import { createCharacter, disposeObjectTree } from '../models';
import { InteractableMeta } from '../../types/game';

export function buildChapter2(
  scene: THREE.Scene,
  anisotropy: number,
  graphicsQuality: 'low' | 'medium' | 'high',
): ChapterSceneBundle {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const interactMarkers = new Map<string, THREE.Object3D>();
  const pickupMeshes = new Map<string, THREE.Object3D>();
  const flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }> = [];

  scene.background = createSkyGradientTexture('#161f29', '#2b3642', '#3a434b');
  scene.fog = new THREE.FogExp2('#232b34', 0.024);

  const hemi = new THREE.HemisphereLight(0x6d849e, 0x2a2520, 0.72);
  group.add(hemi);

  const moon = new THREE.DirectionalLight(0x9fb8d4, 1.12);
  moon.position.set(-14, 18, -16);
  moon.castShadow = graphicsQuality !== 'low';
  moon.shadow.mapSize.set(1024, 1024);
  moon.shadow.camera.left = -16;
  moon.shadow.camera.right = 16;
  moon.shadow.camera.top = 16;
  moon.shadow.camera.bottom = -16;
  group.add(moon);

  const lamp1 = new THREE.PointLight(0xdcc296, 8.2, 14, 1.6);
  lamp1.position.set(-4.5, 4.9, 2.5);
  group.add(lamp1);
  flickerLights.push({ light: lamp1, baseIntensity: 8.2, phase: 0.4 });

  const lamp2 = new THREE.PointLight(0xaec4d8, 6.8, 13, 1.6);
  lamp2.position.set(4.5, 4.9, 3.0);
  group.add(lamp2);
  flickerLights.push({ light: lamp2, baseIntensity: 6.8, phase: 2.3 });

  const recordsLamp = new THREE.PointLight(0xf0b86c, 9.2, 11, 1.5);
  recordsLamp.position.set(0, 3.2, -9.2);
  group.add(recordsLamp);

  // Paired PBR textures
  const concreteTex = createConcreteTexture(false, anisotropy);
  const concreteBump = createSurfaceBumpTexture('concrete', 4, 4);
  const darkConcreteTex = createConcreteTexture(true, anisotropy);
  const wallTex = createPlasterWallTexture('#5e6266', anisotropy);
  const wallBump = createSurfaceBumpTexture('plaster', 2, 1);
  const boardTex = createDeparturesBoardTexture(anisotropy);
  const negativeTex = createErasedPhotoTexture(true, anisotropy);
  const beamTex = createVolumetricBeamTexture();

  const floorMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    bumpMap: concreteBump,
    bumpScale: 0.032,
    roughness: 0.72,
    metalness: 0.08,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    bumpMap: wallBump,
    bumpScale: 0.025,
    roughness: 0.9,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0x2f363e,
    roughness: 0.48,
    metalness: 0.65,
  });
  const woodBenchMat = new THREE.MeshStandardMaterial({
    color: 0x4b3b2e,
    roughness: 0.88,
  });

  // Main Concourse Floor
  const mainFloor = new THREE.Mesh(new THREE.BoxGeometry(22, 0.3, 28), floorMat);
  mainFloor.position.set(0, -0.15, 0);
  mainFloor.receiveShadow = true;
  group.add(mainFloor);

  // Elevated Records Room Threshold Step (y = 0.16 inside Records Room with walkable ramp/steps!)
  const stepMesh = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.16, 0.95),
    new THREE.MeshStandardMaterial({ color: 0x464a4f, roughness: 0.82 }),
  );
  stepMesh.position.set(0, 0.08, -5.6);
  stepMesh.receiveShadow = true;
  group.add(stepMesh);

  // Tactile yellow/muted-gold platform edge strip along west walkway
  const tactile = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.02, 16),
    new THREE.MeshStandardMaterial({ color: 0x8f7744, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -1 }),
  );
  tactile.position.set(-9.1, 0.012, 3.0);
  group.add(tactile);

  // Raised concrete platform deck on West wall (walkable stepped elevation: y = 0.28)
  const sideDeck = new THREE.Mesh(
    new THREE.BoxGeometry(1.8, 0.28, 12),
    new THREE.MeshStandardMaterial({ map: darkConcreteTex, roughness: 0.84 }),
  );
  sideDeck.position.set(-10.1, 0.14, 3.0);
  sideDeck.receiveShadow = true;
  group.add(sideDeck);

  // Volumetric dusty light cones beneath overhead hanging lights
  const coneMat = new THREE.MeshBasicMaterial({
    map: beamTex,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  [
    [-4.5, 2.5],
    [4.5, 3.0],
    [0, -9.2],
  ].forEach(([bx, bz]) => {
    const beam = new THREE.Mesh(new THREE.ConeGeometry(2.4, 4.9, 14, 1, true), coneMat);
    beam.position.set(bx, 2.45, bz);
    group.add(beam);
  });

  // Reflective puddles
  const puddleMat = new THREE.MeshPhysicalMaterial({
    color: 0x232f3a,
    roughness: 0.08,
    metalness: 0.35,
    transparent: true,
    opacity: 0.62,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
  [
    [-2.8, 4.2, 2.6, 1.8],
    [3.4, 1.5, 2.2, 1.4],
    [-0.5, 7.2, 3.0, 1.6],
  ].forEach(([px, pz, pw, pd]) => {
    const puddle = new THREE.Mesh(new THREE.PlaneGeometry(pw, pd), puddleMat);
    puddle.rotation.x = -Math.PI / 2;
    puddle.position.set(px, 0.012, pz);
    group.add(puddle);
  });

  // Instanced scattered abandoned papers on floor (zero extra draw calls!)
  const paperGeo = new THREE.PlaneGeometry(0.28, 0.36);
  paperGeo.rotateX(-Math.PI / 2);
  const paperMat = new THREE.MeshStandardMaterial({ color: 0xbcb6a8, roughness: 0.96, side: THREE.DoubleSide });
  const paperCount = 22;
  const papers = new THREE.InstancedMesh(paperGeo, paperMat, paperCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < paperCount; i++) {
    dummy.position.set(
      (Math.sin(i * 4.3) * 0.5) * 14,
      0.018,
      (Math.cos(i * 2.9) * 0.5) * 14 + 2.5,
    );
    dummy.rotation.y = i * 1.1;
    dummy.scale.setScalar(0.85 + (i % 4) * 0.12);
    dummy.updateMatrix();
    papers.setMatrixAt(i, dummy.matrix);
  }
  papers.instanceMatrix.needsUpdate = true;
  papers.computeBoundingSphere();
  group.add(papers);

  // Outer perimeter walls
  const westWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 28), wallMat);
  westWall.position.set(-11, 3.1, 0);
  const eastWall = new THREE.Mesh(new THREE.BoxGeometry(0.4, 6.2, 28), wallMat);
  eastWall.position.set(11, 3.1, 0);
  const backWall = new THREE.Mesh(new THREE.BoxGeometry(22, 6.2, 0.4), wallMat);
  backWall.position.set(0, 3.1, -13.6);
  group.add(westWall, eastWall, backWall);

  // Vaulted Station Roof Ribs
  for (let rz = -10; rz <= 10; rz += 5) {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(22.2, 0.35, 0.45), steelMat);
    beam.position.set(0, 5.9, rz);
    group.add(beam);
    [-10.2, 10.2].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.55, 6.0, 0.55), steelMat);
      col.position.set(cx, 3.0, rz);
      col.castShadow = true;
      group.add(col);
    });
  }

  // Interior pillars
  [
    [-5.8, -1.0],
    [5.8, -1.0],
  ].forEach(([px, pz]) => {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.75, 5.9, 0.75), steelMat);
    pillar.position.set(px, 2.95, pz);
    pillar.castShadow = true;
    pillar.receiveShadow = true;
    group.add(pillar);
    colliders.push({
      minX: px - 0.5,
      maxX: px + 0.5,
      minZ: pz - 0.5,
      maxZ: pz + 0.5,
      blocksCamera: true,
      blocksSight: true,
    });
  });

  // Rusted Turnstiles near entrance concourse
  [-1.5, 0, 1.5].forEach((tx) => {
    const ts = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.96, 1.1), steelMat);
    ts.position.set(tx + 3.2, 0.48, 9.6);
    ts.castShadow = true;
    group.add(ts);
    colliders.push({ minX: tx + 2.98, maxX: tx + 3.42, minZ: 9.0, maxZ: 10.2, blocksCamera: false });
  });

  // Partition Wall separating Concourse from Locked Archive Records Room (z = -5.6)
  const partL = new THREE.Mesh(new THREE.BoxGeometry(9.6, 5.0, 0.38), wallMat);
  partL.position.set(-6.2, 2.5, -5.6);
  const partR = new THREE.Mesh(new THREE.BoxGeometry(9.6, 5.0, 0.38), wallMat);
  partR.position.set(6.2, 2.5, -5.6);
  const partHeader = new THREE.Mesh(new THREE.BoxGeometry(3.2, 2.4, 0.38), wallMat);
  partHeader.position.set(0, 3.8, -5.6);
  group.add(partL, partR, partHeader);

  colliders.push({ minX: -11, maxX: -1.35, minZ: -5.9, maxZ: -5.3, blocksCamera: true, blocksSight: true });
  colliders.push({ minX: 1.35, maxX: 11, minZ: -5.9, maxZ: -5.3, blocksCamera: true, blocksSight: true });

  // Locked Steel Records Room Door
  const steelDoor = new THREE.Mesh(
    new THREE.BoxGeometry(2.65, 2.65, 0.16),
    new THREE.MeshStandardMaterial({ color: 0x353c45, metalness: 0.72, roughness: 0.42 }),
  );
  steelDoor.position.set(0, 1.325, -5.6);
  steelDoor.castShadow = true;
  group.add(steelDoor);

  const doorStripe = new THREE.Mesh(
    new THREE.BoxGeometry(2.4, 0.12, 0.18),
    new THREE.MeshStandardMaterial({ color: 0xc8a25a, roughness: 0.4, metalness: 0.5 }),
  );
  doorStripe.position.set(0, 0.08, 0);
  steelDoor.add(doorStripe);

  colliders.push({
    id: 'ch2_records_door_col',
    minX: -1.4,
    maxX: 1.4,
    minZ: -5.85,
    maxZ: -5.35,
    active: true,
    blocksCamera: true,
    blocksSight: true,
  });

  // Keypad beside locked door
  const keypad = new THREE.Mesh(
    new THREE.BoxGeometry(0.26, 0.36, 0.1),
    new THREE.MeshStandardMaterial({
      color: 0x161a1f,
      emissive: 0x5c829e,
      emissiveIntensity: 0.65,
      metalness: 0.6,
      roughness: 0.3,
    }),
  );
  keypad.position.set(1.75, 1.35, -5.38);
  group.add(keypad);

  // Frozen Departures Board
  const boardFrame = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.25, 0.25), steelMat);
  boardFrame.position.set(-5.2, 3.0, -5.35);
  const boardFace = new THREE.Mesh(
    new THREE.PlaneGeometry(5.3, 2.0),
    new THREE.MeshStandardMaterial({
      map: boardTex,
      emissive: 0xd0ad66,
      emissiveMap: boardTex,
      emissiveIntensity: 0.55,
      roughness: 0.3,
    }),
  );
  boardFace.position.set(-5.2, 3.0, -5.21);
  group.add(boardFrame, boardFace);

  // Old Ticket Booth + Metal Window Bars
  const boothBase = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 1.15, 2.2),
    new THREE.MeshStandardMaterial({ map: darkConcreteTex, roughness: 0.85 }),
  );
  boothBase.position.set(6.8, 0.575, 4.6);
  const boothGlass = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 1.3, 2.0),
    new THREE.MeshStandardMaterial({
      color: 0x8ea2b3,
      transparent: true,
      opacity: 0.22,
      roughness: 0.2,
    }),
  );
  boothGlass.position.set(6.8, 1.8, 4.6);
  const boothRoof = new THREE.Mesh(new THREE.BoxGeometry(3.7, 0.22, 2.5), steelMat);
  boothRoof.position.set(6.8, 2.56, 4.6);
  group.add(boothBase, boothGlass, boothRoof);
  colliders.push({ minX: 4.95, maxX: 8.65, minZ: 3.35, maxZ: 5.85, blocksCamera: true });

  // Ticket stub (disappears after pickup!)
  const ticketStub = new THREE.Mesh(
    new THREE.BoxGeometry(0.28, 0.02, 0.16),
    new THREE.MeshStandardMaterial({
      color: 0xe6dac2,
      emissive: 0xc8a25a,
      emissiveIntensity: 0.45,
      roughness: 0.8,
    }),
  );
  ticketStub.position.set(5.4, 1.18, 4.6);
  group.add(ticketStub);
  pickupMeshes.set('ch2_ticket', ticketStub);

  // Locker Bank on East Wall (optional interactable!)
  const lockerMat = new THREE.MeshStandardMaterial({ color: 0x2c3640, metalness: 0.52, roughness: 0.48 });
  for (let l = 0; l < 4; l++) {
    const locker = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.0, 0.72), lockerMat);
    locker.position.set(9.8, 1.0, -2.5 + l * 0.76);
    locker.castShadow = true;
    group.add(locker);
  }
  colliders.push({ minX: 9.35, maxX: 10.25, minZ: -3.0, maxZ: 0.3, blocksCamera: true });

  // Abandoned Wooden Station Benches
  const benchPositions: Array<[number, number, number]> = [
    [-6.2, 5.2, 0],
    [-6.2, 1.8, 0.08],
    [2.6, 7.2, -0.06],
  ];
  benchPositions.forEach(([bx, bz, rot]) => {
    const bench = new THREE.Group();
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.1, 0.58), woodBenchMat);
    seat.position.y = 0.48;
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.45, 0.08), woodBenchMat);
    back.position.set(0, 0.78, -0.25);
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.48, 0.5), steelMat);
    legL.position.set(-1.1, 0.24, 0);
    const legR = legL.clone();
    legR.position.x = 1.1;
    bench.add(seat, back, legL, legR);
    bench.position.set(bx, 0, bz);
    bench.rotation.y = rot;
    bench.castShadow = true;
    group.add(bench);
    colliders.push({ minX: bx - 1.35, maxX: bx + 1.35, minZ: bz - 0.35, maxZ: bz + 0.35, blocksCamera: false });
  });

  // === INSIDE LOCKED ARCHIVE RECORDS ROOM ===
  const recDesk = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.82, 1.25),
    new THREE.MeshStandardMaterial({ color: 0x3b3129, roughness: 0.7 }),
  );
  recDesk.position.set(0, 0.41, -10.4);
  recDesk.castShadow = true;
  group.add(recDesk);
  colliders.push({ minX: -1.7, maxX: 1.7, minZ: -11.1, maxZ: -9.7, blocksCamera: false });

  const memoFolder = new THREE.Mesh(
    new THREE.BoxGeometry(0.45, 0.04, 0.32),
    new THREE.MeshStandardMaterial({ color: 0xc2aa82, roughness: 0.85 }),
  );
  memoFolder.position.set(-0.95, 0.84, -10.35);
  group.add(memoFolder);

  const recorder = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.055, 0.28),
    new THREE.MeshStandardMaterial({
      color: 0x20252c,
      emissive: 0xc8a25a,
      emissiveIntensity: 0.8,
      metalness: 0.65,
      roughness: 0.35,
    }),
  );
  recorder.position.set(0.95, 0.85, -10.25);
  group.add(recorder);

  const lightBox = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.9, 1.1),
    new THREE.MeshStandardMaterial({ color: 0x2b3138, roughness: 0.6 }),
  );
  lightBox.position.set(-5.8, 0.45, -9.8);
  const negPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(0.86, 0.64),
    new THREE.MeshStandardMaterial({
      map: negativeTex,
      emissive: 0xe6dcc8,
      emissiveMap: negativeTex,
      emissiveIntensity: 0.45,
      roughness: 0.3,
    }),
  );
  negPanel.rotation.x = -Math.PI / 2;
  negPanel.position.set(-5.8, 0.91, -9.8);
  group.add(lightBox, negPanel);
  colliders.push({ minX: -6.45, maxX: -5.15, minZ: -10.45, maxZ: -9.15, blocksCamera: false });

  for (let cz = -7.6; cz >= -11.8; cz -= 1.4) {
    const cab = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 2.0, 1.1),
      new THREE.MeshStandardMaterial({ color: 0x313840, metalness: 0.55, roughness: 0.5 }),
    );
    cab.position.set(6.8, 1.0, cz);
    cab.castShadow = true;
    group.add(cab);
  }
  colliders.push({ minX: 6.25, maxX: 7.35, minZ: -12.4, maxZ: -6.9, blocksCamera: true });

  // Dust & rain
  const dustCount = graphicsQuality === 'high' ? 240 : graphicsQuality === 'medium' ? 140 : 60;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 18;
    dustPositions[i * 3 + 1] = 0.5 + Math.random() * 4.5;
    dustPositions[i * 3 + 2] = (Math.random() - 0.5) * 20;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustPoints = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: 0xd9cfb8, size: 0.055, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  group.add(dustPoints);

  const rainCount = graphicsQuality === 'low' ? 80 : 220;
  const rainPos = new Float32Array(rainCount * 6);
  for (let r = 0; r < rainCount; r++) {
    const rx = (Math.random() - 0.5) * 28;
    const ry = Math.random() * 8;
    const rz = 12.5 + Math.random() * 8;
    rainPos[r * 6] = rx;
    rainPos[r * 6 + 1] = ry;
    rainPos[r * 6 + 2] = rz;
    rainPos[r * 6 + 3] = rx - 0.08;
    rainPos[r * 6 + 4] = ry - 0.65;
    rainPos[r * 6 + 5] = rz;
  }
  const rainGeo = new THREE.BufferGeometry();
  rainGeo.setAttribute('position', new THREE.BufferAttribute(rainPos, 3));
  const rainLines = new THREE.LineSegments(
    rainGeo,
    new THREE.LineBasicMaterial({ color: 0x8ea7be, transparent: true, opacity: 0.32 }),
  );
  group.add(rainLines);

  // === SARAH ===
  const sarah = createCharacter('sarah');
  sarah.root.position.set(-2.6, 0, 3.6);
  sarah.root.rotation.y = Math.PI * 0.16;
  group.add(sarah.root);

  const makeMarker = (id: string, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.12, 0),
      new THREE.MeshStandardMaterial({
        color: 0xc8a25a,
        emissive: 0xc8a25a,
        emissiveIntensity: 0.72,
        roughness: 0.25,
        metalness: 0.8,
      }),
    );
    m.position.set(x, y, z);
    group.add(m);
    interactMarkers.set(id, m);
  };

  makeMarker('ch2_sarah', -2.6, 2.05, 3.6);
  makeMarker('ch2_board', -5.0, 1.85, -4.4);
  makeMarker('ch2_ticket', 5.2, 1.62, 4.6);
  makeMarker('ch2_keypad', 1.75, 1.82, -5.05);
  makeMarker('ch2_negative', -5.8, 1.38, -9.8);
  makeMarker('ch2_ledger', -0.95, 1.3, -10.35);
  makeMarker('ch2_recorder', 0.95, 1.3, -10.25);

  const interactables: InteractableMeta[] = [
    { id: 'ch2_sarah', label: 'Sarah', verb: 'Talk', chapter: 2, position: [-2.6, 1.0, 3.6], radius: 2.3, locationLabel: 'Ticket Concourse' },
    { id: 'ch2_board', label: 'Frozen Departures Board', verb: 'Examine', chapter: 2, position: [-5.0, 1.4, -4.2], radius: 2.7, locationLabel: 'North Concourse' },
    { id: 'ch2_ticket', label: 'Elias’s Transit Receipt', verb: 'Pick up', chapter: 2, position: [4.6, 1.0, 4.6], radius: 2.3, locationLabel: 'Ticket Booth', hiddenAfterFlag: 'picked_ticket' },
    { id: 'ch2_lockers', label: 'Station Locker 17', verb: 'Examine', chapter: 2, position: [8.8, 1.1, -1.2], radius: 2.2, locationLabel: 'East Walkway' },
    { id: 'ch2_keypad', label: 'Records Room Keypad', verb: 'Use', chapter: 2, position: [1.55, 1.2, -4.85], radius: 2.1, locationLabel: 'Security Door' },
    { id: 'ch2_negative', label: 'Unaltered Photo Negative', verb: 'Examine', chapter: 2, position: [-5.8, 1.0, -8.8], radius: 2.2, requiresFlag: 'records_unlocked', locationLabel: 'Records Room' },
    { id: 'ch2_ledger', label: 'Archive Directive Memo', verb: 'Read', chapter: 2, position: [-0.95, 1.0, -9.35], radius: 2.0, requiresFlag: 'records_unlocked', locationLabel: 'Records Room' },
    { id: 'ch2_recorder', label: 'Hidden Voice Recorder', verb: 'Interact', chapter: 2, position: [0.95, 1.0, -9.35], radius: 2.0, requiresFlag: 'records_unlocked', locationLabel: 'Records Room' },
  ];

  scene.add(group);

  return {
    group,
    interactables,
    colliders,
    interactMarkers,
    pickupMeshes,
    npcs: { sarah },
    npcRoutes: [
      {
        npcId: 'sarah',
        waypoints: [
          [-2.6, 3.6],
          [-2.1, 1.8],
          [-3.4, 2.8],
        ],
        currentIndex: 0,
        waitTimer: 3.0,
        speed: 1.05,
      },
    ],
    vehicles: [],
    pedestrians: [],
    guards: [],
    securityCameras: [],
    flickerLights,
    alarmLights: [],
    dustPoints,
    rainLines,
    lockedDoors: {
      ch2_records_door: {
        mesh: steelDoor,
        colliderId: 'ch2_records_door_col',
        openTargetX: -2.85,
        isOpen: false,
      },
    },
    surface: 'concrete',
    defaultSpawn: [0, 0, 10.5],
    getGroundHeightAt: (x, z) => {
      // Walkable west platform step & records doorway threshold
      if (x <= -9.2 && z >= -3.0 && z <= 9.0) return 0.28;
      if (Math.abs(x) <= 1.5 && z <= -5.1 && z >= -6.1) return 0.16;
      return 0;
    },
    introCameraStart: new THREE.Vector3(-8.5, 4.4, 12.2),
    introCameraStartLook: new THREE.Vector3(-1.2, 1.7, -4.5),
    introCameraEnd: new THREE.Vector3(0, 2.6, 13.8),
    introCameraEndLook: new THREE.Vector3(0, 1.4, 3.0),
    bounds: { minX: -10.2, maxX: 10.2, minZ: -12.8, maxZ: 12.6 },
    cleanup: () => {
      concreteTex.dispose();
      concreteBump.dispose();
      darkConcreteTex.dispose();
      wallTex.dispose();
      wallBump.dispose();
      boardTex.dispose();
      negativeTex.dispose();
      beamTex.dispose();
      disposeObjectTree(group);
      scene.remove(group);
    },
  };
}
