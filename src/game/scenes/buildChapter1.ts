import * as THREE from 'three';
import { ChapterSceneBundle, BoxCollider, MovingVehicle, WalkingPedestrian } from '../sceneTypes';
import {
  createBuildingFacadeTexture,
  createErasedPhotoTexture,
  createPlasterWallTexture,
  createSkyGradientTexture,
  createSurfaceBumpTexture,
  createWetAsphaltTexture,
  createWoodFloorTexture,
} from '../textures';
import { createCharacter, createStreetLamp, createUrbanTree, createVehicle, disposeObjectTree } from '../models';
import { InteractableMeta } from '../../types/game';

export function buildChapter1(
  scene: THREE.Scene,
  anisotropy: number,
  graphicsQuality: 'low' | 'medium' | 'high',
): ChapterSceneBundle {
  const group = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const interactMarkers = new Map<string, THREE.Object3D>();
  const pickupMeshes = new Map<string, THREE.Object3D>();
  const vehicles: MovingVehicle[] = [];
  const pedestrians: WalkingPedestrian[] = [];

  scene.background = createSkyGradientTexture('#3b5169', '#6e8091', '#b7a999');
  scene.fog = new THREE.FogExp2('#8c949c', 0.0082);

  const hemi = new THREE.HemisphereLight(0xaec4dc, 0x4d433a, 0.95);
  group.add(hemi);

  const sun = new THREE.DirectionalLight(0xffe1b5, 2.05);
  sun.position.set(16, 18, -22);
  sun.castShadow = graphicsQuality !== 'low';
  sun.shadow.mapSize.set(graphicsQuality === 'high' ? 2048 : 1024, graphicsQuality === 'high' ? 2048 : 1024);
  sun.shadow.camera.left = -12;
  sun.shadow.camera.right = 12;
  sun.shadow.camera.top = 12;
  sun.shadow.camera.bottom = -12;
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  group.add(sun);

  const livingLamp = new THREE.PointLight(0xffd296, 5.8, 11, 1.5);
  livingLamp.position.set(1.5, 2.55, 0.35);
  group.add(livingLamp);

  const deskLamp = new THREE.PointLight(0xffe0b2, 4.4, 6, 1.6);
  deskLamp.position.set(2.3, 1.35, -3.45);
  group.add(deskLamp);

  // Paired PBR textures
  const woodTex = createWoodFloorTexture(anisotropy);
  const woodBump = createSurfaceBumpTexture('wood', 3, 3);
  const wallTex = createPlasterWallTexture('#c3bcb0', anisotropy);
  const wallBump = createSurfaceBumpTexture('plaster', 2, 1);
  const wallDarkTex = createPlasterWallTexture('#8e8b86', anisotropy);
  const asphaltTex = createWetAsphaltTexture(anisotropy);
  const facadeWarm = createBuildingFacadeTexture('warm', anisotropy);
  const facadeCool = createBuildingFacadeTexture('cool', anisotropy);
  const facadeDark = createBuildingFacadeTexture('dark', anisotropy);
  const erasedPhotoTex = createErasedPhotoTexture(false, anisotropy);

  const aptFloorMat = new THREE.MeshStandardMaterial({
    map: woodTex,
    bumpMap: woodBump,
    bumpScale: 0.025,
    roughness: 0.58,
    metalness: 0.04,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    bumpMap: wallBump,
    bumpScale: 0.015,
    roughness: 0.88,
  });
  const accentWallMat = new THREE.MeshStandardMaterial({
    map: wallDarkTex,
    bumpMap: wallBump,
    bumpScale: 0.018,
    roughness: 0.85,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0x262b32,
    roughness: 0.48,
    metalness: 0.38,
  });

  // Floor
  const floor = new THREE.Mesh(new THREE.BoxGeometry(10, 0.3, 9), aptFloorMat);
  floor.position.set(0, -0.15, 0);
  floor.receiveShadow = true;
  group.add(floor);

  const ceiling = new THREE.Mesh(
    new THREE.BoxGeometry(10.2, 0.25, 4.5),
    new THREE.MeshStandardMaterial({ color: 0xdbd5ca, roughness: 0.92 }),
  );
  ceiling.position.set(0, 3.65, -2.35);
  group.add(ceiling);

  // Pendant ceiling fixture over coffee table
  const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 6), trimMat);
  cord.position.set(1.5, 3.05, 0.15);
  const shade = new THREE.Mesh(
    new THREE.ConeGeometry(0.32, 0.22, 14, 1, true),
    new THREE.MeshStandardMaterial({
      color: 0x22262d,
      emissive: 0xd9a857,
      emissiveIntensity: 0.25,
      side: THREE.DoubleSide,
      roughness: 0.55,
    }),
  );
  shade.position.set(1.5, 2.58, 0.15);
  group.add(cord, shade);

  // Walls + Baseboards
  const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.6, 9), wallMat);
  leftWall.position.set(-5, 1.8, 0);
  leftWall.receiveShadow = true;
  const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 3.6, 9), accentWallMat);
  rightWall.position.set(5, 1.8, 0);
  rightWall.receiveShadow = true;
  const baseboardL = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.14, 9), trimMat);
  baseboardL.position.set(-4.85, 0.07, 0);
  const baseboardR = baseboardL.clone();
  baseboardR.position.x = 4.85;
  group.add(leftWall, rightWall, baseboardL, baseboardR);

  // South wall (Hallway door wall)
  const southWallL = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.7, 0.25), wallMat);
  southWallL.position.set(-3.3, 1.35, 4.5);
  const southWallR = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.7, 0.25), wallMat);
  southWallR.position.set(2.6, 1.35, 4.5);
  group.add(southWallL, southWallR);
  colliders.push({ minX: -5, maxX: -1.6, minZ: 4.35, maxZ: 4.65, blocksCamera: true, blocksSight: true });
  colliders.push({ minX: -0.2, maxX: 5, minZ: 4.35, maxZ: 4.65, blocksCamera: true, blocksSight: true });

  // Hallway exit door + blocking collider while closed
  const doorGroup = new THREE.Group();
  doorGroup.position.set(-1.6, 0, 4.45);
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 2.35, 0.3), trimMat);
  doorFrame.position.set(0.7, 1.175, 0);
  const doorLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(1.2, 2.25, 0.09),
    new THREE.MeshStandardMaterial({ color: 0x3b2f26, roughness: 0.6 }),
  );
  doorLeaf.position.set(0.7, 1.125, -0.02);
  doorLeaf.castShadow = true;
  const knob = new THREE.Mesh(
    new THREE.SphereGeometry(0.045, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xc8a25a, metalness: 0.85, roughness: 0.25 }),
  );
  knob.position.set(1.16, 1.05, -0.1);
  doorGroup.add(doorFrame, doorLeaf, knob);
  group.add(doorGroup);
  colliders.push({
    id: 'ch1_door_col',
    minX: -1.6,
    maxX: -0.2,
    minZ: 4.32,
    maxZ: 4.62,
    active: true,
    blocksCamera: true,
  });

  // North Panoramic Window Wall + Side Drapes
  const northKnee = new THREE.Mesh(new THREE.BoxGeometry(10, 0.72, 0.25), wallMat);
  northKnee.position.set(0, 0.36, -4.5);
  const northHeader = new THREE.Mesh(new THREE.BoxGeometry(10, 0.45, 0.28), trimMat);
  northHeader.position.set(0, 3.38, -4.5);
  group.add(northKnee, northHeader);

  [-4.9, -1.65, 1.65, 4.9].forEach((mx) => {
    const mullion = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.9, 0.18), trimMat);
    mullion.position.set(mx, 2.0, -4.5);
    group.add(mullion);
  });

  // Subtle vertical window drapes framing skyline
  const drapeMat = new THREE.MeshStandardMaterial({ color: 0x35393f, roughness: 0.94 });
  [-4.55, 4.55].forEach((dx) => {
    const drape = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.7, 0.14), drapeMat);
    drape.position.set(dx, 2.0, -4.32);
    group.add(drape);
  });

  const windowGlass = new THREE.Mesh(
    new THREE.PlaneGeometry(9.8, 2.45),
    new THREE.MeshPhysicalMaterial({
      color: 0xb7cadb,
      transparent: true,
      opacity: 0.12,
      roughness: 0.1,
      metalness: 0.2,
      depthWrite: false,
    }),
  );
  windowGlass.position.set(0, 1.94, -4.46);
  group.add(windowGlass);

  // Outer Balcony ledge + glass railing
  const balcony = new THREE.Mesh(
    new THREE.BoxGeometry(10.2, 0.26, 2.0),
    new THREE.MeshStandardMaterial({ color: 0x454b52, roughness: 0.85 }),
  );
  balcony.position.set(0, -0.18, -5.5);
  const rail = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.06, 0.08), trimMat);
  rail.position.set(0, 1.05, -6.45);
  group.add(balcony, rail);

  // Area rug
  const rug = new THREE.Mesh(
    new THREE.BoxGeometry(3.8, 0.03, 2.7),
    new THREE.MeshStandardMaterial({ color: 0x35393e, roughness: 0.96 }),
  );
  rug.position.set(1.5, 0.015, 0.5);
  rug.receiveShadow = true;
  group.add(rug);

  // Bed
  const bedBase = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.36, 2.45),
    new THREE.MeshStandardMaterial({ color: 0x3b312a, roughness: 0.72 }),
  );
  bedBase.position.set(-3.45, 0.18, -2.2);
  bedBase.castShadow = true;
  bedBase.receiveShadow = true;
  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(1.96, 0.26, 2.3),
    new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.92 }),
  );
  mattress.position.set(-3.45, 0.48, -2.2);
  const blanket = new THREE.Mesh(
    new THREE.BoxGeometry(1.98, 0.28, 1.5),
    new THREE.MeshStandardMaterial({ color: 0x374757, roughness: 0.95 }),
  );
  blanket.position.set(-3.45, 0.5, -1.75);
  const pillowL = new THREE.Mesh(
    new THREE.BoxGeometry(0.75, 0.16, 0.48),
    new THREE.MeshStandardMaterial({ color: 0xe5e0d5, roughness: 0.95 }),
  );
  pillowL.position.set(-3.9, 0.66, -3.05);
  const pillowR = pillowL.clone();
  pillowR.position.x = -3.0;
  group.add(bedBase, mattress, blanket, pillowL, pillowR);
  colliders.push({ minX: -4.6, maxX: -2.3, minZ: -3.55, maxZ: -0.9, blocksCamera: false });

  // Sofa & Coffee Table
  const sofaMat = new THREE.MeshStandardMaterial({ color: 0x3a4046, roughness: 0.92 });
  const sofaSeat = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.44, 0.95), sofaMat);
  sofaSeat.position.set(1.5, 0.22, 1.55);
  sofaSeat.castShadow = true;
  const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.85, 0.24), sofaMat);
  sofaBack.position.set(1.5, 0.48, 1.95);
  const sofaArmL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.65, 0.95), sofaMat);
  sofaArmL.position.set(0.35, 0.325, 1.55);
  const sofaArmR = sofaArmL.clone();
  sofaArmR.position.x = 2.65;
  group.add(sofaSeat, sofaBack, sofaArmL, sofaArmR);
  colliders.push({ minX: 0.2, maxX: 2.8, minZ: 1.0, maxZ: 2.15, blocksCamera: false });

  const tableMat = new THREE.MeshStandardMaterial({ color: 0x523f30, roughness: 0.54 });
  const coffeeTable = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.08, 0.82), tableMat);
  coffeeTable.position.set(1.5, 0.42, 0.15);
  coffeeTable.castShadow = true;
  group.add(coffeeTable);
  [
    [0.85, -0.15],
    [2.15, -0.15],
    [0.85, 0.45],
    [2.15, 0.45],
  ].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.42, 8), trimMat);
    leg.position.set(lx, 0.21, lz);
    group.add(leg);
  });
  const mug = new THREE.Mesh(
    new THREE.CylinderGeometry(0.055, 0.05, 0.11, 10),
    new THREE.MeshStandardMaterial({ color: 0xd9d1c2, roughness: 0.4 }),
  );
  mug.position.set(1.18, 0.515, 0.2);
  group.add(mug);
  colliders.push({ minX: 0.65, maxX: 2.35, minZ: -0.32, maxZ: 0.62, blocksCamera: false });

  // Desk with Phone & Laptop
  const desk = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 0.88), tableMat);
  desk.position.set(2.3, 0.78, -3.5);
  desk.castShadow = true;
  group.add(desk);
  [
    [1.22, -3.82],
    [3.38, -3.82],
    [1.22, -3.18],
    [3.38, -3.18],
  ].forEach(([dx, dz]) => {
    const dleg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.78, 0.07), trimMat);
    dleg.position.set(dx, 0.39, dz);
    group.add(dleg);
  });

  const phone = new THREE.Mesh(
    new THREE.BoxGeometry(0.11, 0.018, 0.21),
    new THREE.MeshStandardMaterial({
      color: 0x161c24,
      emissive: 0xc8a25a,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.7,
    }),
  );
  phone.position.set(1.75, 0.83, -3.32);
  group.add(phone);

  const laptopBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.025, 0.32),
    new THREE.MeshStandardMaterial({ color: 0x2f353d, metalness: 0.75, roughness: 0.3 }),
  );
  laptopBase.position.set(2.65, 0.832, -3.45);
  const laptopScreen = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.3, 0.02),
    new THREE.MeshStandardMaterial({
      color: 0x1a2632,
      emissive: 0x456582,
      emissiveIntensity: 0.75,
      roughness: 0.2,
    }),
  );
  laptopScreen.position.set(2.65, 0.98, -3.6);
  laptopScreen.rotation.x = -0.18;
  group.add(laptopBase, laptopScreen);
  colliders.push({ minX: 1.05, maxX: 3.55, minZ: -4.05, maxZ: -2.95, blocksCamera: false });

  // Bookshelf + Erased Photograph + Stacked Books
  const shelf = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 1.15, 2.2),
    new THREE.MeshStandardMaterial({ color: 0x382d25, roughness: 0.65 }),
  );
  shelf.position.set(4.55, 0.575, -0.9);
  shelf.castShadow = true;
  group.add(shelf);
  colliders.push({ minX: 4.18, maxX: 4.95, minZ: -2.05, maxZ: 0.25, blocksCamera: true });

  [
    [-1.4, 0x3b4854],
    [-1.25, 0x6b5340],
    [-1.1, 0x2c3438],
  ].forEach(([bz, bcol]) => {
    const book = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.22, 0.06),
      new THREE.MeshStandardMaterial({ color: bcol, roughness: 0.8 }),
    );
    book.position.set(4.55, 1.26, bz);
    group.add(book);
  });

  const photoFrame = new THREE.Mesh(
    new THREE.BoxGeometry(0.06, 0.68, 0.88),
    new THREE.MeshStandardMaterial({ color: 0x1e1c1a, roughness: 0.45 }),
  );
  photoFrame.position.set(4.84, 1.68, -0.9);
  const photoPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.78, 0.58),
    new THREE.MeshStandardMaterial({ map: erasedPhotoTex, roughness: 0.5 }),
  );
  photoPlane.rotation.y = -Math.PI / 2;
  photoPlane.position.set(4.8, 1.68, -0.9);
  group.add(photoFrame, photoPlane);

  // Kitchenette Counter + Coffee Maker
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(1.1, 0.92, 2.6),
    new THREE.MeshStandardMaterial({ color: 0x2a3037, roughness: 0.52, metalness: 0.2 }),
  );
  counter.position.set(-4.35, 0.46, 2.1);
  counter.castShadow = true;
  const counterTop = new THREE.Mesh(
    new THREE.BoxGeometry(1.18, 0.06, 2.68),
    new THREE.MeshStandardMaterial({ color: 0xc2bcb2, roughness: 0.35 }),
  );
  counterTop.position.set(-4.35, 0.95, 2.1);
  const coffeeMaker = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.38, 0.28),
    new THREE.MeshStandardMaterial({ color: 0x1b1e23, metalness: 0.65, roughness: 0.35 }),
  );
  coffeeMaker.position.set(-4.35, 1.17, 1.35);
  group.add(counter, counterTop, coffeeMaker);
  colliders.push({ minX: -5.0, maxX: -3.7, minZ: 0.75, maxZ: 3.45, blocksCamera: false });

  // Framed minimalist wall print above sofa
  const artFrame = new THREE.Mesh(
    new THREE.BoxGeometry(1.35, 0.85, 0.05),
    new THREE.MeshStandardMaterial({ color: 0x1b1f26, roughness: 0.5 }),
  );
  artFrame.position.set(-4.85, 1.85, -2.2);
  artFrame.rotation.y = Math.PI / 2;
  group.add(artFrame);

  // Floor plant
  const pot = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.18, 0.44, 12),
    new THREE.MeshStandardMaterial({ color: 0x5c534b, roughness: 0.88 }),
  );
  pot.position.set(-0.35, 0.22, -3.95);
  const foliage = new THREE.Mesh(
    new THREE.DodecahedronGeometry(0.42, 1),
    new THREE.MeshStandardMaterial({ color: 0x3b533e, roughness: 0.84 }),
  );
  foliage.position.set(-0.35, 0.78, -3.95);
  foliage.scale.set(1, 1.35, 1);
  group.add(pot, foliage);

  // === MARCUS ===
  const marcus = createCharacter('marcus');
  marcus.root.position.set(-1.35, 0, -1.6);
  marcus.root.rotation.y = Math.PI * 0.25;
  group.add(marcus.root);

  // === ASTER CITY BELOW & SKYLINE ===
  const cityGroundY = -12;
  const cityGroup = new THREE.Group();
  group.add(cityGroup);

  const cityGround = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 340),
    new THREE.MeshStandardMaterial({ color: 0x262b32, roughness: 0.9 }),
  );
  cityGround.rotation.x = -Math.PI / 2;
  cityGround.position.set(0, cityGroundY, -60);
  cityGroup.add(cityGround);

  const roadMat = new THREE.MeshStandardMaterial({
    map: asphaltTex,
    roughness: 0.28,
    metalness: 0.22,
  });
  const road = new THREE.Mesh(new THREE.PlaneGeometry(240, 14), roadMat);
  road.rotation.x = -Math.PI / 2;
  road.rotation.z = Math.PI / 2;
  road.position.set(0, cityGroundY + 0.04, -22);
  cityGroup.add(road);

  const walkMat = new THREE.MeshStandardMaterial({ color: 0x52575e, roughness: 0.85 });
  [-13.5, -30.5].forEach((sz) => {
    const sw = new THREE.Mesh(new THREE.BoxGeometry(240, 0.22, 4.5), walkMat);
    sw.position.set(0, cityGroundY + 0.1, sz);
    cityGroup.add(sw);
  });

  for (let lx = -54; lx <= 54; lx += 18) {
    const lamp = createStreetLamp(5.6);
    lamp.position.set(lx, cityGroundY + 0.2, -14.2);
    cityGroup.add(lamp);
    if (lx % 36 === 0) {
      const tree = createUrbanTree(1.25);
      tree.position.set(lx + 7, cityGroundY + 0.2, -31.0);
      cityGroup.add(tree);
    }
  }

  const facades = [facadeWarm, facadeCool, facadeDark];
  const buildingSpecs: Array<[number, number, number, number, number, number]> = [
    [-46, -48, 16, 48, 14, 0],
    [-26, -54, 18, 62, 16, 1],
    [-6, -66, 20, 74, 18, 2],
    [16, -50, 16, 54, 15, 0],
    [36, -58, 20, 68, 17, 1],
    [58, -46, 18, 42, 14, 2],
    [-62, -78, 24, 58, 18, 1],
    [-34, -88, 22, 82, 20, 2],
    [4, -95, 26, 92, 22, 1],
    [34, -90, 22, 70, 18, 0],
    [66, -80, 24, 60, 20, 2],
    [-58, -22, 16, 28, 14, 0],
    [52, -20, 16, 32, 15, 1],
    [-28, 18, 18, 36, 16, 2],
    [28, 20, 18, 34, 16, 1],
  ];

  buildingSpecs.forEach(([x, z, w, h, d, fIdx]) => {
    const bMat = new THREE.MeshStandardMaterial({
      map: facades[fIdx],
      roughness: fIdx === 2 ? 0.35 : 0.6,
      metalness: fIdx === 2 ? 0.45 : 0.15,
    });
    const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), bMat);
    bldg.position.set(x, cityGroundY + h / 2, z);
    cityGroup.add(bldg);

    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.65, 2.2, d * 0.65),
      new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.7 }),
    );
    roof.position.set(x, cityGroundY + h + 1.1, z);
    cityGroup.add(roof);
  });

  const carColors = [0x262f3b, 0x6f757b, 0x4b2f2f, 0x2c3c34, 0x1b1e23, 0x9aa0a6];
  for (let i = 0; i < 6; i++) {
    const dir = i % 2 === 0 ? 1 : -1;
    const car = createVehicle(carColors[i]);
    car.position.set(-55 + i * 22, cityGroundY + 0.05, dir > 0 ? -18.8 : -25.2);
    car.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    cityGroup.add(car);
    vehicles.push({
      mesh: car,
      axis: 'x',
      min: -78,
      max: 78,
      speed: dir * (7.5 + (i % 3) * 2.2),
    });
  }

  for (let p = 0; p < 5; p++) {
    const ped = createCharacter('pedestrian', p);
    const dir = p % 2 === 0 ? 1 : -1;
    ped.root.position.set(-36 + p * 18, cityGroundY + 0.22, p % 2 === 0 ? -13.5 : -30.5);
    ped.root.rotation.y = dir > 0 ? Math.PI / 2 : -Math.PI / 2;
    cityGroup.add(ped.root);
    pedestrians.push({
      rig: ped,
      axis: 'x',
      min: -56,
      max: 56,
      speed: dir * (1.2 + (p % 2) * 0.4),
      phase: p * 1.4,
    });
  }

  const makeMarker = (id: string, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.11, 0),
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

  makeMarker('ch1_phone', 1.75, 1.25, -3.32);
  makeMarker('ch1_marcus', -1.35, 2.05, -1.6);
  makeMarker('ch1_photo', 4.35, 1.72, -0.9);
  makeMarker('ch1_laptop', 2.65, 1.38, -3.45);
  makeMarker('ch1_door', -0.9, 1.55, 3.85);
  makeMarker('ch1_coffee', 1.18, 0.92, 0.2);

  const interactables: InteractableMeta[] = [
    { id: 'ch1_phone', label: 'Daniel’s Phone', verb: 'Examine', chapter: 1, position: [1.75, 0.9, -3.2], radius: 1.9, locationLabel: 'Desk by Window' },
    { id: 'ch1_marcus', label: 'Marcus', verb: 'Talk', chapter: 1, position: [-1.35, 1.0, -1.6], radius: 2.2, locationLabel: 'Apartment 4B' },
    { id: 'ch1_photo', label: 'Framed Photograph', verb: 'Examine', chapter: 1, position: [4.25, 1.4, -0.9], radius: 2.1, locationLabel: 'East Shelf' },
    { id: 'ch1_laptop', label: 'Personal Laptop', verb: 'Read', chapter: 1, position: [2.65, 0.9, -3.25], radius: 1.75, locationLabel: 'Study Desk' },
    { id: 'ch1_coffee', label: 'Coffee Mug & Note', verb: 'Examine', chapter: 1, position: [1.18, 0.6, 0.2], radius: 1.7, locationLabel: 'Living Room' },
    { id: 'ch1_window', label: 'Aster City Overlook', verb: 'Examine', chapter: 1, position: [-0.9, 1.2, -3.9], radius: 1.9, locationLabel: 'North Window' },
    { id: 'ch1_door', label: 'Apartment Exit Door', verb: 'Open', chapter: 1, position: [-0.9, 1.1, 3.95], radius: 2.1, locationLabel: 'Hallway' },
  ];

  scene.add(group);

  return {
    group,
    interactables,
    colliders,
    interactMarkers,
    pickupMeshes,
    npcs: { marcus },
    npcRoutes: [
      {
        npcId: 'marcus',
        waypoints: [
          [-1.35, -1.6],
          [-0.55, -2.9],
          [-1.8, -0.6],
        ],
        currentIndex: 0,
        waitTimer: 2.5,
        speed: 0.9,
      },
    ],
    vehicles,
    pedestrians,
    guards: [],
    securityCameras: [],
    flickerLights: [],
    alarmLights: [],
    lockedDoors: {
      ch1_door: {
        mesh: doorLeaf,
        colliderId: 'ch1_door_col',
        openRotY: -1.1,
        isOpen: false,
      },
    },
    surface: 'wood',
    defaultSpawn: [-1.8, 0, 1.5],
    getGroundHeightAt: () => 0,
    introCameraStart: new THREE.Vector3(-34, 18, -58),
    introCameraStartLook: new THREE.Vector3(0, -3, -24),
    introCameraEnd: new THREE.Vector3(-1.4, 2.35, 3.8),
    introCameraEndLook: new THREE.Vector3(0.4, 1.35, -3.2),
    bounds: { minX: -4.4, maxX: 4.4, minZ: -3.9, maxZ: 3.95 },
    cleanup: () => {
      woodTex.dispose();
      woodBump.dispose();
      wallTex.dispose();
      wallBump.dispose();
      wallDarkTex.dispose();
      asphaltTex.dispose();
      facadeWarm.dispose();
      facadeCool.dispose();
      facadeDark.dispose();
      erasedPhotoTex.dispose();
      disposeObjectTree(group);
      scene.remove(group);
    },
  };
}
