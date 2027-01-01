import * as THREE from 'three';
import { createContactShadowTexture, createServerRackTexture } from './textures';

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  visionCone?: THREE.Mesh;
  flashlight?: THREE.SpotLight;
}

const _sharedShadowTex = createContactShadowTexture();

export function createContactShadow(radius = 0.55, opacity = 0.45): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    map: _sharedShadowTex,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(radius * 2, radius * 2), mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.015;
  return mesh;
}

export function createCharacter(
  role: 'daniel' | 'marcus' | 'sarah' | 'guard' | 'pedestrian',
  seed = 0,
): CharacterRig {
  const palette = {
    daniel: {
      skin: 0x5c3c2a, // Natural dark-brown skin (young African man)
      hair: 0x151414,
      jacket: 0x20262e, // Dark casual jacket
      shirt: 0x3b424c,
      pants: 0x272c33,
      shoes: 0xd6d2c9,
      shoeSole: 0x1b1e22,
      hairStyle: 'short',
    },
    marcus: {
      skin: 0x7b5139,
      hair: 0x171412,
      jacket: 0x3f493e, // Muted olive bomber
      shirt: 0xc2b9aa,
      pants: 0x26292f,
      shoes: 0x2c2a29,
      shoeSole: 0x111214,
      hairStyle: 'short',
    },
    sarah: {
      skin: 0xcda387,
      hair: 0x261b16,
      jacket: 0x6f5f4d, // Muted trench/field jacket
      shirt: 0x1d2228,
      pants: 0x1e242c,
      shoes: 0x1c1b1a,
      shoeSole: 0x0f0f0f,
      hairStyle: 'shoulder',
    },
    guard: {
      skin: seed % 2 === 0 ? 0x6c4835 : 0xc19679,
      hair: 0x1a1a1c,
      jacket: 0x1a2230, // Security navy uniform
      shirt: 0x2b3648,
      pants: 0x141a24,
      shoes: 0x121316,
      shoeSole: 0x0a0b0d,
      hairStyle: 'cap',
    },
    pedestrian: {
      skin: [0x5e3f2d, 0xb88f74, 0x8f664b, 0xd1ad92][seed % 4],
      hair: 0x1e1a18,
      jacket: [0x3b424b, 0x52463d, 0x2d3a46, 0x454341][seed % 4],
      shirt: 0xb9b4aa,
      pants: 0x22252b,
      shoes: 0x2c2c2c,
      shoeSole: 0x141414,
      hairStyle: 'short',
    },
  }[role];

  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  root.add(createContactShadow(0.46, 0.5));

  const skinMat = new THREE.MeshStandardMaterial({
    color: palette.skin,
    roughness: 0.62,
    metalness: 0.02,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: palette.jacket,
    roughness: 0.82,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: palette.shirt,
    roughness: 0.9,
    metalness: 0.0,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: palette.pants,
    roughness: 0.88,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: palette.hair,
    roughness: 0.92,
    metalness: 0.02,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: palette.shoes,
    roughness: 0.52,
    metalness: 0.08,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: palette.shoeSole,
    roughness: 0.85,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xc8a25a,
    roughness: 0.3,
    metalness: 0.8,
  });

  // Legs (pivot at hip y = 0.86)
  const makeLeg = (x: number): THREE.Group => {
    const leg = new THREE.Group();
    leg.position.set(x, 0.86, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.3, 6, 10), pantsMat);
    thigh.position.y = -0.22;
    thigh.castShadow = true;
    leg.add(thigh);

    const calf = new THREE.Mesh(new THREE.CapsuleGeometry(0.072, 0.28, 6, 10), pantsMat);
    calf.position.y = -0.58;
    calf.castShadow = true;
    leg.add(calf);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.085, 0.24), shoeMat);
    shoe.position.set(0, -0.79, 0.045);
    shoe.castShadow = true;
    leg.add(shoe);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.248), soleMat);
    sole.position.set(0, -0.84, 0.045);
    leg.add(sole);

    return leg;
  };

  const leftLeg = makeLeg(-0.105);
  const rightLeg = makeLeg(0.105);
  bodyPivot.add(leftLeg, rightLeg);

  // Pelvis / Belt
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.2), pantsMat);
  pelvis.position.y = 0.91;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.036, 0.21), soleMat);
  belt.position.y = 0.965;
  bodyPivot.add(belt);

  // Torso jacket (slightly athletic V-taper)
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.195, 0.16, 0.48, 12),
    jacketMat,
  );
  torso.scale.set(1.06, 1, 0.68);
  torso.position.y = 1.21;
  torso.castShadow = true;
  bodyPivot.add(torso);

  // Front inner shirt strip for realistic jacket layering
  const innerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.44, 0.04), shirtMat);
  innerShirt.position.set(0, 1.21, 0.115);
  bodyPivot.add(innerShirt);

  // Jacket collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.125, 0.075, 12), jacketMat);
  collar.position.y = 1.46;
  bodyPivot.add(collar);

  // Sarah gets a subtle trench flap & notebook
  if (role === 'sarah') {
    const coatSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.175, 0.215, 0.28, 12),
      jacketMat,
    );
    coatSkirt.scale.set(1.02, 1, 0.72);
    coatSkirt.position.y = 0.87;
    coatSkirt.castShadow = true;
    bodyPivot.add(coatSkirt);
  }

  // Guard badge & subtle shoulder epaulette
  if (role === 'guard') {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.055, 0.015), accentMat);
    badge.position.set(-0.085, 1.32, 0.13);
    bodyPivot.add(badge);
  }

  // Arms
  const makeArm = (side: -1 | 1): THREE.Group => {
    const arm = new THREE.Group();
    arm.position.set(side * 0.235, 1.39, 0);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.24, 6, 10), jacketMat);
    upper.position.y = -0.17;
    upper.castShadow = true;
    arm.add(upper);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.052, 0.23, 6, 10), jacketMat);
    fore.position.y = -0.42;
    fore.castShadow = true;
    arm.add(fore);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.046, 10, 8), skinMat);
    hand.scale.set(0.85, 1.15, 0.72);
    hand.position.y = -0.58;
    arm.add(hand);

    return arm;
  };

  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  bodyPivot.add(leftArm, rightArm);

  // Sarah's notebook in left hand
  if (role === 'sarah') {
    const notebook = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.15, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.7 }),
    );
    notebook.position.set(0.04, -0.58, 0.07);
    notebook.rotation.x = -0.5;
    leftArm.add(notebook);
  }

  // Head group (pivot at neck y = 1.48)
  const head = new THREE.Group();
  head.position.y = 1.48;
  bodyPivot.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.1, 10), skinMat);
  neck.position.y = 0.03;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 14), skinMat);
  skull.scale.set(0.92, 1.08, 0.98);
  skull.position.y = 0.165;
  skull.castShadow = true;
  head.add(skull);

  // Nose bridge & ears for believable human silhouette
  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.026, 0.046, 0.035), skinMat);
  nose.position.set(0, 0.15, 0.112);
  head.add(nose);

  const earGeo = new THREE.SphereGeometry(0.026, 8, 6);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.55, 1.05, 0.75);
  earL.position.set(-0.105, 0.16, -0.005);
  const earR = earL.clone();
  earR.position.x = 0.105;
  head.add(earL, earR);

  // Eyes & eyebrows
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.2 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe6e4de, roughness: 0.35 });
  [-0.038, 0.038].forEach((ex) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), eyeWhiteMat);
    sclera.position.set(ex, 0.18, 0.095);
    sclera.scale.set(1.1, 0.75, 0.6);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), eyeMat);
    pupil.position.set(ex, 0.18, 0.106);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.009, 0.015), hairMat);
    brow.position.set(ex, 0.205, 0.098);
    head.add(sclera, pupil, brow);
  });

  // Hair / Cap
  if (palette.hairStyle === 'short') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.scale.set(0.95, 1.02, 1.01);
    hair.position.set(0, 0.188, -0.006);
    head.add(hair);
  } else if (palette.hairStyle === 'shoulder') {
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat,
    );
    hairTop.scale.set(0.96, 1.05, 1.04);
    hairTop.position.set(0, 0.18, -0.012);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.24, 0.11), hairMat);
    hairBack.position.set(0, 0.08, -0.068);
    head.add(hairTop, hairBack);
  } else if (palette.hairStyle === 'cap') {
    const capCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.118, 0.075, 14),
      jacketMat,
    );
    capCrown.position.y = 0.245;
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.016, 0.11), soleMat);
    capBrim.position.set(0, 0.212, 0.1);
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.01), accentMat);
    emblem.position.set(0, 0.25, 0.115);
    head.add(capCrown, capBrim, emblem);
  }

  let visionCone: THREE.Mesh | undefined;
  let flashlight: THREE.SpotLight | undefined;

  if (role === 'guard') {
    // Flashlight in right hand
    const torch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.024, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, metalness: 0.7, roughness: 0.3 }),
    );
    torch.rotation.x = Math.PI / 2;
    torch.position.set(0, -0.58, 0.09);
    rightArm.add(torch);
    rightArm.rotation.x = -0.35;

    // Ground vision cone indicator for clear, fair stealth gameplay
    const coneShape = new THREE.Shape();
    const range = 7.4;
    const halfAngle = Math.PI * 0.22; // ~40° half-angle
    coneShape.moveTo(0, 0);
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const a = -halfAngle + (i / segs) * halfAngle * 2;
      coneShape.lineTo(Math.sin(a) * range, Math.cos(a) * range);
    }
    coneShape.closePath();

    const coneGeo = new THREE.ShapeGeometry(coneShape);
    coneGeo.rotateX(Math.PI / 2); // map +Y to +Z
    const coneMat = new THREE.MeshBasicMaterial({
      color: 0xc8a25a,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    visionCone = new THREE.Mesh(coneGeo, coneMat);
    visionCone.position.set(0, 0.04, 0.2);
    root.add(visionCone);

    flashlight = new THREE.SpotLight(0xffe4b5, 2.2, 10, 0.42, 0.55, 1.5);
    flashlight.position.set(0.24, 1.15, 0.25);
    const target = new THREE.Object3D();
    target.position.set(0, 0.2, 7);
    root.add(target);
    flashlight.target = target;
    root.add(flashlight);
  }

  return {
    root,
    bodyPivot,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    visionCone,
    flashlight,
  };
}

export function animateCharacter(
  rig: CharacterRig,
  speed: number,
  crouching: boolean,
  time: number,
  dt: number,
): void {
  const isMoving = speed > 0.15;
  const freq = speed > 4.2 ? 10.5 : 6.4;
  const amp = isMoving ? (speed > 4.2 ? 0.62 : 0.36) : 0.025;

  const swing = isMoving ? Math.sin(time * freq) * amp : 0;
  const breathe = Math.sin(time * 2.0) * 0.014;

  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, swing, 12, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, -swing, 12, dt);

  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, -swing * 0.75, 12, dt);
  if (!rig.flashlight) {
    rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, swing * 0.75, 12, dt);
  }

  const targetBodyY = crouching ? -0.26 : isMoving ? Math.abs(Math.sin(time * freq)) * 0.035 : breathe;
  rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetBodyY, 10, dt);
  rig.bodyPivot.rotation.x = THREE.MathUtils.damp(rig.bodyPivot.rotation.x, crouching ? 0.24 : 0, 10, dt);
  rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, crouching ? -0.18 : 0, 10, dt);
}

export function createVehicle(colorHex = 0x2c343e): THREE.Group {
  const car = new THREE.Group();
  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: colorHex,
    roughness: 0.28,
    metalness: 0.65,
    clearcoat: 0.8,
  });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x16202a,
    roughness: 0.12,
    metalness: 0.85,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.92 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8e969f, metalness: 0.85, roughness: 0.3 });

  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.56, 4.3), bodyMat);
  chassis.position.y = 0.62;
  chassis.castShadow = true;
  car.add(chassis);

  const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.52, 2.2), bodyMat);
  cabin.position.set(0, 1.12, -0.15);
  cabin.castShadow = true;
  car.add(cabin);

  const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.38, 2.26), glassMat);
  windshield.position.set(0, 1.1, -0.15);
  car.add(windshield);

  const headMat = new THREE.MeshStandardMaterial({
    color: 0xfff0cc,
    emissive: 0xffe0a0,
    emissiveIntensity: 1.8,
  });
  const tailMat = new THREE.MeshStandardMaterial({
    color: 0xb02828,
    emissive: 0x991b1b,
    emissiveIntensity: 1.5,
  });
  [-0.68, 0.68].forEach((x) => {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.08), headMat);
    hl.position.set(x, 0.66, 2.15);
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.12, 0.08), tailMat);
    tl.position.set(x, 0.68, -2.15);
    car.add(hl, tl);
  });

  [
    [-0.94, 0.36, 1.3],
    [0.94, 0.36, 1.3],
    [-0.94, 0.36, -1.3],
    [0.94, 0.36, -1.3],
  ].forEach(([wx, wy, wz]) => {
    const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.24, 14), tireMat);
    wheel.rotation.z = Math.PI / 2;
    wheel.position.set(wx, wy, wz);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.26, 10), rimMat);
    rim.rotation.z = Math.PI / 2;
    rim.position.set(wx, wy, wz);
    car.add(wheel, rim);
  });

  return car;
}

export function createStreetLamp(height = 5.4): THREE.Group {
  const g = new THREE.Group();
  const metal = new THREE.MeshStandardMaterial({
    color: 0x262c33,
    metalness: 0.72,
    roughness: 0.42,
  });
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.55, 8), metal);
  base.position.y = 0.275;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, height, 8), metal);
  pole.position.y = height / 2;
  const arm = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.07, 0.08), metal);
  arm.position.set(0.5, height - 0.1, 0);
  const bulb = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.08, 0.18),
    new THREE.MeshStandardMaterial({
      color: 0xf4ddb0,
      emissive: 0xe6bf74,
      emissiveIntensity: 1.5,
    }),
  );
  bulb.position.set(0.9, height - 0.18, 0);
  g.add(base, pole, arm, bulb);
  return g;
}

export function createUrbanTree(scale = 1): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x45372b, roughness: 0.94 });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x3a4d3c, roughness: 0.88 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x4b5f47, roughness: 0.85 });

  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 2.2, 8), trunkMat);
  trunk.position.y = 1.1;
  trunk.castShadow = true;
  g.add(trunk);

  const c1 = new THREE.Mesh(new THREE.DodecahedronGeometry(1.15, 1), leafMat1);
  c1.position.set(0, 2.9, 0);
  c1.scale.set(1.1, 0.88, 1.05);
  c1.castShadow = true;

  const c2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.85, 1), leafMat2);
  c2.position.set(0.55, 2.55, 0.35);
  c2.castShadow = true;

  const c3 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.75, 1), leafMat1);
  c3.position.set(-0.5, 2.65, -0.35);
  g.add(c1, c2, c3);

  g.scale.setScalar(scale);
  return g;
}

const _sharedServerTex = createServerRackTexture(4);

export function createServerRack(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x161b22,
    roughness: 0.45,
    metalness: 0.72,
  });
  const frontMat = new THREE.MeshStandardMaterial({
    map: _sharedServerTex,
    roughness: 0.35,
    metalness: 0.6,
    emissive: 0x1b2a38,
    emissiveMap: _sharedServerTex,
    emissiveIntensity: 0.85,
  });
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.0, 2.4, 0.85), bodyMat);
  cabinet.position.y = 1.2;
  cabinet.castShadow = true;
  cabinet.receiveShadow = true;

  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.92, 2.3), frontMat);
  face.position.set(0, 1.2, 0.43);

  const backFace = face.clone();
  backFace.position.z = -0.43;
  backFace.rotation.y = Math.PI;

  const topTrim = new THREE.Mesh(
    new THREE.BoxGeometry(1.04, 0.08, 0.9),
    new THREE.MeshStandardMaterial({ color: 0x2a313b, metalness: 0.8, roughness: 0.3 }),
  );
  topTrim.position.y = 2.42;

  g.add(cabinet, face, backFace, topTrim);
  return g;
}
