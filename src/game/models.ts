import * as THREE from 'three';
import { createRealisticDaniel } from './danielModel';
import { createContactShadowTexture, createServerRackTexture } from './textures';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'sprint'
  | 'crouchIdle'
  | 'crouchWalk'
  | 'jump'
  | 'fall'
  | 'land'
  | 'talk'
  | 'interact'
  | 'search';

export interface CharacterRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  spine: THREE.Group;
  head: THREE.Group;
  eyelidL: THREE.Mesh;
  eyelidR: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftCalf: THREE.Group;
  rightCalf: THREE.Group;
  visionCone?: THREE.Mesh;
  flashlight?: THREE.SpotLight;
  blinkTimer: number;
  interactTimer: number;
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
  if (role === 'daniel') {
    return createRealisticDaniel();
  }

  const palette = {
    daniel: {
      skin: 0x5c3c2a, // Natural dark-brown skin (young African man)
      hair: 0x141313,
      jacket: 0x20262e, // Dark casual jacket
      jacketTrim: 0x161a20,
      shirt: 0x414852,
      pants: 0x262b32,
      shoes: 0xd9d5cc,
      shoeSole: 0x1a1d21,
      hairStyle: 'short',
    },
    marcus: {
      skin: 0x7b5139,
      hair: 0x171412,
      jacket: 0x3f493e, // Muted olive bomber
      jacketTrim: 0x2e362d,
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
      jacketTrim: 0x514538,
      shirt: 0x1d2228,
      pants: 0x1e242c,
      shoes: 0x1c1b1a,
      shoeSole: 0x0f0f0f,
      hairStyle: 'shoulder',
    },
    guard: {
      skin: seed % 2 === 0 ? 0x6c4835 : 0xc19679,
      hair: 0x1a1a1c,
      jacket: 0x192130,
      jacketTrim: 0x111722,
      shirt: 0x2e3a4d,
      pants: 0x141a24,
      shoes: 0x121316,
      shoeSole: 0x0a0b0d,
      hairStyle: 'cap',
    },
    pedestrian: {
      skin: [0x5e3f2d, 0xb88f74, 0x8f664b, 0xd1ad92][seed % 4],
      hair: 0x1e1a18,
      jacket: [0x3b424b, 0x52463d, 0x2d3a46, 0x454341][seed % 4],
      jacketTrim: 0x23272d,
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
  root.add(createContactShadow(0.46, 0.52));

  const skinMat = new THREE.MeshStandardMaterial({
    color: palette.skin,
    roughness: 0.6,
    metalness: 0.02,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: palette.jacket,
    roughness: 0.82,
    metalness: 0.05,
  });
  const jacketTrimMat = new THREE.MeshStandardMaterial({
    color: palette.jacketTrim,
    roughness: 0.68,
    metalness: 0.12,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: palette.shirt,
    roughness: 0.9,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: palette.pants,
    roughness: 0.88,
    metalness: 0.03,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: palette.hair,
    roughness: 0.92,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: palette.shoes,
    roughness: 0.48,
    metalness: 0.08,
  });
  const soleMat = new THREE.MeshStandardMaterial({
    color: palette.shoeSole,
    roughness: 0.86,
  });
  const metalAccentMat = new THREE.MeshStandardMaterial({
    color: 0xc8a25a,
    roughness: 0.28,
    metalness: 0.82,
  });

  // Articulated legs with hip & knee joints
  const makeLeg = (x: number): { hip: THREE.Group; calf: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(x, 0.86, 0);

    const thigh = new THREE.Mesh(new THREE.CapsuleGeometry(0.086, 0.27, 6, 10), pantsMat);
    thigh.position.y = -0.21;
    thigh.castShadow = true;
    hip.add(thigh);

    // Knee pivot at y = -0.43 relative to hip
    const calf = new THREE.Group();
    calf.position.set(0, -0.43, 0);
    hip.add(calf);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.073, 8, 8), pantsMat);
    calf.add(kneeCap);

    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.25, 6, 10), pantsMat);
    shin.position.y = -0.18;
    shin.castShadow = true;
    calf.add(shin);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.071, 0.075, 0.04, 10), jacketTrimMat);
    cuff.position.y = -0.33;
    calf.add(cuff);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.116, 0.078, 0.235), shoeMat);
    shoe.position.set(0, -0.37, 0.046);
    shoe.castShadow = true;
    calf.add(shoe);

    const toeCap = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.056, 0.08), shoeMat);
    toeCap.position.set(0, -0.38, 0.14);
    calf.add(toeCap);

    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.122, 0.025, 0.258), soleMat);
    sole.position.set(0, -0.415, 0.052);
    calf.add(sole);

    return { hip, calf };
  };

  const leftLegPair = makeLeg(-0.105);
  const rightLegPair = makeLeg(0.105);
  bodyPivot.add(leftLegPair.hip, rightLegPair.hip);

  // Pelvis & Belt with buckle
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.145, 0.2), pantsMat);
  pelvis.position.y = 0.91;
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.036, 0.212), soleMat);
  belt.position.y = 0.968;
  bodyPivot.add(belt);

  const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.04, 0.018), metalAccentMat);
  buckle.position.set(0, 0.968, 0.11);
  bodyPivot.add(buckle);

  // Spine group (waist pivot at y = 0.98) for realistic twist & lean
  const spine = new THREE.Group();
  spine.position.y = 0.98;
  bodyPivot.add(spine);

  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.198, 0.16, 0.48, 12),
    jacketMat,
  );
  torso.scale.set(1.06, 1, 0.68);
  torso.position.y = 0.23;
  torso.castShadow = true;
  spine.add(torso);

  // Layered inner shirt, lapels & chest pockets
  const innerShirt = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.44, 0.042), shirtMat);
  innerShirt.position.set(0, 0.23, 0.115);
  spine.add(innerShirt);

  [-0.068, 0.068].forEach((lx) => {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.43, 0.028), jacketTrimMat);
    lapel.position.set(lx, 0.235, 0.122);
    spine.add(lapel);
  });

  [-0.108, 0.108].forEach((px) => {
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.018, 0.022), jacketTrimMat);
    pocket.position.set(px, 0.14, 0.125);
    spine.add(pocket);
  });

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.08, 12), jacketTrimMat);
  collar.position.y = 0.485;
  spine.add(collar);

  // Sarah's trench coat flap
  if (role === 'sarah') {
    const coatSkirt = new THREE.Mesh(
      new THREE.CylinderGeometry(0.178, 0.22, 0.28, 12),
      jacketMat,
    );
    coatSkirt.scale.set(1.02, 1, 0.72);
    coatSkirt.position.y = -0.1;
    coatSkirt.castShadow = true;
    spine.add(coatSkirt);
  }

  // Guard badge & radio clip
  if (role === 'guard') {
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.056, 0.015), metalAccentMat);
    badge.position.set(-0.088, 0.34, 0.132);
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.07, 0.025), soleMat);
    radio.position.set(0.125, 0.38, 0.11);
    spine.add(badge, radio);
  }

  // Articulated arms with shoulder & elbow joints
  const makeArm = (side: -1 | 1): { shoulder: THREE.Group; forearm: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.24, 0.415, 0);

    const upper = new THREE.Mesh(new THREE.CapsuleGeometry(0.059, 0.22, 6, 10), jacketMat);
    upper.position.y = -0.15;
    upper.castShadow = true;
    shoulder.add(upper);

    // Elbow pivot at y = -0.29 relative to shoulder
    const forearm = new THREE.Group();
    forearm.position.set(0, -0.29, 0);
    shoulder.add(forearm);

    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), jacketMat);
    forearm.add(elbowJoint);

    const fore = new THREE.Mesh(new THREE.CapsuleGeometry(0.049, 0.21, 6, 10), jacketMat);
    fore.position.y = -0.13;
    fore.castShadow = true;
    forearm.add(fore);

    const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.049, 0.046, 0.032, 8), jacketTrimMat);
    cuff.position.y = -0.245;
    forearm.add(cuff);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), skinMat);
    hand.scale.set(0.84, 1.15, 0.7);
    hand.position.y = -0.295;
    forearm.add(hand);

    return { shoulder, forearm };
  };

  const leftArmPair = makeArm(-1);
  const rightArmPair = makeArm(1);
  spine.add(leftArmPair.shoulder, rightArmPair.shoulder);

  if (role === 'sarah') {
    const notebook = new THREE.Mesh(
      new THREE.BoxGeometry(0.11, 0.15, 0.02),
      new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.7 }),
    );
    notebook.position.set(0.03, -0.29, 0.068);
    notebook.rotation.x = -0.5;
    leftArmPair.forearm.add(notebook);
  }

  // Head group attached to spine
  const head = new THREE.Group();
  head.position.y = 0.5;
  spine.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.068, 0.105, 10), skinMat);
  neck.position.y = 0.03;
  head.add(neck);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.118, 16, 14), skinMat);
  skull.scale.set(0.92, 1.08, 0.98);
  skull.position.y = 0.168;
  skull.castShadow = true;
  head.add(skull);

  const nose = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.044, 0.035), skinMat);
  nose.position.set(0, 0.15, 0.112);
  head.add(nose);

  // Subtle mouth line for expressive face readability
  const mouth = new THREE.Mesh(
    new THREE.BoxGeometry(0.042, 0.008, 0.012),
    new THREE.MeshStandardMaterial({ color: 0x3b241b, roughness: 0.75 }),
  );
  mouth.position.set(0, 0.112, 0.101);
  head.add(mouth);

  const earGeo = new THREE.SphereGeometry(0.025, 8, 6);
  const earL = new THREE.Mesh(earGeo, skinMat);
  earL.scale.set(0.55, 1.05, 0.75);
  earL.position.set(-0.106, 0.162, -0.005);
  const earR = earL.clone();
  earR.position.x = 0.106;
  head.add(earL, earR);

  // Eyes, brows & blinking eyelids
  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x161412, roughness: 0.18 });
  const eyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xe8e6e0, roughness: 0.3 });
  const lidGeo = new THREE.BoxGeometry(0.038, 0.024, 0.016);
  const eyelidL = new THREE.Mesh(lidGeo, skinMat);
  const eyelidR = new THREE.Mesh(lidGeo, skinMat);

  [-0.038, 0.038].forEach((ex, idx) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 8, 6), eyeWhiteMat);
    sclera.position.set(ex, 0.182, 0.095);
    sclera.scale.set(1.1, 0.75, 0.6);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.009, 6, 6), eyeMat);
    pupil.position.set(ex, 0.182, 0.106);
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.038, 0.009, 0.016), hairMat);
    brow.position.set(ex, 0.207, 0.098);
    const lid = idx === 0 ? eyelidL : eyelidR;
    lid.position.set(ex, 0.184, 0.105);
    lid.scale.y = 0.05;
    head.add(sclera, pupil, brow, lid);
  });

  if (palette.hairStyle === 'short') {
    const hair = new THREE.Mesh(
      new THREE.SphereGeometry(0.116, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56),
      hairMat,
    );
    hair.scale.set(0.95, 1.02, 1.01);
    hair.position.set(0, 0.19, -0.006);
    head.add(hair);
  } else if (palette.hairStyle === 'shoulder') {
    const hairTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.123, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62),
      hairMat,
    );
    hairTop.scale.set(0.96, 1.05, 1.04);
    hairTop.position.set(0, 0.182, -0.012);
    const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.24, 0.11), hairMat);
    hairBack.position.set(0, 0.082, -0.068);
    head.add(hairTop, hairBack);
  } else if (palette.hairStyle === 'cap') {
    const capCrown = new THREE.Mesh(
      new THREE.CylinderGeometry(0.115, 0.118, 0.075, 14),
      jacketMat,
    );
    capCrown.position.y = 0.246;
    const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.016, 0.11), soleMat);
    capBrim.position.set(0, 0.214, 0.1);
    const emblem = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.01), metalAccentMat);
    emblem.position.set(0, 0.25, 0.115);
    head.add(capCrown, capBrim, emblem);
  }

  let visionCone: THREE.Mesh | undefined;
  let flashlight: THREE.SpotLight | undefined;

  if (role === 'guard') {
    const torch = new THREE.Mesh(
      new THREE.CylinderGeometry(0.018, 0.024, 0.18, 8),
      new THREE.MeshStandardMaterial({ color: 0x1a1e24, metalness: 0.72, roughness: 0.28 }),
    );
    torch.rotation.x = Math.PI / 2;
    torch.position.set(0, -0.295, 0.085);
    rightArmPair.forearm.add(torch);

    const coneShape = new THREE.Shape();
    const range = 7.4;
    const halfAngle = Math.PI * 0.22;
    coneShape.moveTo(0, 0);
    const segs = 16;
    for (let i = 0; i <= segs; i++) {
      const a = -halfAngle + (i / segs) * halfAngle * 2;
      coneShape.lineTo(Math.sin(a) * range, Math.cos(a) * range);
    }
    coneShape.closePath();

    const coneGeo = new THREE.ShapeGeometry(coneShape);
    coneGeo.rotateX(Math.PI / 2);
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

    flashlight = new THREE.SpotLight(0xffe4b5, 2.3, 11, 0.42, 0.55, 1.45);
    flashlight.position.set(0.24, 1.15, 0.25);
    const target = new THREE.Object3D();
    target.position.set(0, 0.2, 7.2);
    root.add(target);
    flashlight.target = target;
    root.add(flashlight);
  }

  return {
    root,
    bodyPivot,
    spine,
    head,
    eyelidL,
    eyelidR,
    leftArm: leftArmPair.shoulder,
    rightArm: rightArmPair.shoulder,
    leftForearm: leftArmPair.forearm,
    rightForearm: rightArmPair.forearm,
    leftLeg: leftLegPair.hip,
    rightLeg: rightLegPair.hip,
    leftCalf: leftLegPair.calf,
    rightCalf: rightLegPair.calf,
    visionCone,
    flashlight,
    blinkTimer: 1.5 + Math.random() * 3.5,
    interactTimer: 0,
  };
}

export function animateCharacter(
  rig: CharacterRig,
  speed: number,
  crouching: boolean,
  time: number,
  dt: number,
  stateOverride?: CharacterAnimState,
  turnLean = 0,
  headLookYaw = 0,
): void {
  // Eyelid blinking cycle
  rig.blinkTimer -= dt;
  let lidScale = 0.05;
  if (rig.blinkTimer <= 0) {
    if (rig.blinkTimer > -0.14) {
      lidScale = 1.05;
    } else {
      rig.blinkTimer = 2.6 + Math.random() * 3.2;
    }
  }
  rig.eyelidL.scale.y = THREE.MathUtils.damp(rig.eyelidL.scale.y, lidScale, 28, dt);
  rig.eyelidR.scale.y = THREE.MathUtils.damp(rig.eyelidR.scale.y, lidScale, 28, dt);

  // Determine animation state
  const state: CharacterAnimState =
    stateOverride ??
    (rig.interactTimer > 0
      ? 'interact'
      : crouching
        ? speed > 0.2
          ? 'crouchWalk'
          : 'crouchIdle'
        : speed > 4.2
          ? 'sprint'
          : speed > 0.2
            ? 'walk'
            : 'idle');

  if (rig.interactTimer > 0) rig.interactTimer = Math.max(0, rig.interactTimer - dt);

  let targetLegL = 0;
  let targetLegR = 0;
  let targetCalfL = 0;
  let targetCalfR = 0;
  let targetArmL = 0;
  let targetArmR = 0;
  let targetForeL = -0.1;
  let targetForeR = -0.1;
  let targetSpineX = 0;
  let targetSpineY = 0;
  let targetBodyY = Math.sin(time * 1.9) * 0.012;
  let targetHeadX = 0;
  let targetHeadY = THREE.MathUtils.clamp(headLookYaw, -0.58, 0.58);

  if (state === 'walk' || state === 'run' || state === 'sprint' || state === 'crouchWalk') {
    const isSprint = state === 'sprint';
    const isCrouch = state === 'crouchWalk';
    const freq = isSprint ? 10.6 : isCrouch ? 5.2 : 6.9;
    const amp = isSprint ? 0.68 : isCrouch ? 0.34 : 0.44;
    const phase = time * freq;
    const s = Math.sin(phase);
    const c = Math.cos(phase);

    targetLegL = s * amp;
    targetLegR = -s * amp;
    targetCalfL = Math.max(0.06, -c * (isSprint ? 0.92 : 0.56) + 0.14);
    targetCalfR = Math.max(0.06, c * (isSprint ? 0.92 : 0.56) + 0.14);

    targetArmL = -s * amp * 0.82;
    targetArmR = rig.flashlight ? -0.36 : s * amp * 0.82;
    targetForeL = -0.22 - Math.max(0, s) * (isSprint ? 0.85 : 0.38);
    targetForeR = rig.flashlight ? -0.45 : -0.22 - Math.max(0, -s) * (isSprint ? 0.85 : 0.38);

    targetSpineX = isCrouch ? 0.28 : isSprint ? 0.16 : 0.05;
    targetSpineY = -s * (isSprint ? 0.11 : 0.06);
    targetBodyY = (isCrouch ? -0.27 : 0) + Math.abs(Math.sin(phase)) * (isSprint ? 0.055 : 0.032);
    targetHeadX = isCrouch ? -0.2 : 0;
  } else if (state === 'crouchIdle') {
    targetBodyY = -0.28 + Math.sin(time * 2.1) * 0.01;
    targetSpineX = 0.26;
    targetLegL = -0.38;
    targetLegR = -0.18;
    targetCalfL = 0.62;
    targetCalfR = 0.54;
    targetArmL = -0.2;
    targetArmR = rig.flashlight ? -0.38 : -0.2;
    targetForeL = -0.5;
    targetForeR = -0.5;
    targetHeadX = -0.22;
  } else if (state === 'jump' || state === 'fall') {
    const air = state === 'jump';
    targetLegL = air ? -0.45 : -0.22;
    targetLegR = air ? 0.28 : -0.35;
    targetCalfL = 0.68;
    targetCalfR = air ? 0.38 : 0.55;
    targetArmL = air ? -0.55 : -0.82;
    targetArmR = air ? -0.35 : -0.78;
    targetForeL = -0.55;
    targetForeR = -0.55;
    targetSpineX = air ? 0.12 : -0.05;
    targetBodyY = 0;
  } else if (state === 'land') {
    targetBodyY = -0.2;
    targetSpineX = 0.22;
    targetLegL = -0.32;
    targetLegR = -0.32;
    targetCalfL = 0.56;
    targetCalfR = 0.56;
    targetForeL = -0.45;
    targetForeR = -0.45;
  } else if (state === 'talk') {
    const gesture = Math.sin(time * 3.1);
    targetArmR = -0.52 + gesture * 0.18;
    targetForeR = -0.78 + Math.cos(time * 4.0) * 0.2;
    targetArmL = -0.22 - gesture * 0.1;
    targetForeL = -0.42;
    targetSpineY = Math.sin(time * 1.4) * 0.05;
    targetHeadX = Math.sin(time * 2.2) * 0.04;
  } else if (state === 'interact') {
    targetArmR = -1.05;
    targetForeR = -0.32;
    targetSpineX = 0.14;
    targetHeadX = 0.12;
  } else if (state === 'search') {
    targetSpineY = Math.sin(time * 1.8) * 0.28;
    targetHeadY = Math.sin(time * 2.4) * 0.42;
    targetArmR = -0.42;
    targetForeR = -0.36;
  } else {
    // Calm natural idle with subtle arm & spine relaxation
    targetArmL = 0.04 + Math.sin(time * 1.5) * 0.02;
    targetArmR = rig.flashlight ? -0.35 : -0.04 - Math.sin(time * 1.5) * 0.02;
    targetForeL = -0.14;
    targetForeR = rig.flashlight ? -0.44 : -0.14;
    targetSpineY = Math.sin(time * 0.85) * 0.025;
  }

  const dampRate = 12;
  rig.leftLeg.rotation.x = THREE.MathUtils.damp(rig.leftLeg.rotation.x, targetLegL, dampRate, dt);
  rig.rightLeg.rotation.x = THREE.MathUtils.damp(rig.rightLeg.rotation.x, targetLegR, dampRate, dt);
  rig.leftCalf.rotation.x = THREE.MathUtils.damp(rig.leftCalf.rotation.x, targetCalfL, dampRate, dt);
  rig.rightCalf.rotation.x = THREE.MathUtils.damp(rig.rightCalf.rotation.x, targetCalfR, dampRate, dt);

  rig.leftArm.rotation.x = THREE.MathUtils.damp(rig.leftArm.rotation.x, targetArmL, dampRate, dt);
  rig.rightArm.rotation.x = THREE.MathUtils.damp(rig.rightArm.rotation.x, targetArmR, dampRate, dt);
  rig.leftForearm.rotation.x = THREE.MathUtils.damp(rig.leftForearm.rotation.x, targetForeL, dampRate, dt);
  rig.rightForearm.rotation.x = THREE.MathUtils.damp(rig.rightForearm.rotation.x, targetForeR, dampRate, dt);

  rig.spine.rotation.x = THREE.MathUtils.damp(rig.spine.rotation.x, targetSpineX, 10, dt);
  rig.spine.rotation.y = THREE.MathUtils.damp(rig.spine.rotation.y, targetSpineY, 8, dt);
  rig.spine.rotation.z = THREE.MathUtils.damp(
    rig.spine.rotation.z,
    THREE.MathUtils.clamp(-turnLean * 0.16, -0.18, 0.18),
    10,
    dt,
  );
  rig.bodyPivot.position.y = THREE.MathUtils.damp(rig.bodyPivot.position.y, targetBodyY, 12, dt);

  rig.head.rotation.x = THREE.MathUtils.damp(rig.head.rotation.x, targetHeadX, 9, dt);
  rig.head.rotation.y = THREE.MathUtils.damp(rig.head.rotation.y, targetHeadY, 7, dt);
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

export function createSecurityCameraModel(range = 6.2): {
  mount: THREE.Group;
  pivot: THREE.Group;
  visionCone: THREE.Mesh;
} {
  const mount = new THREE.Group();
  const metalMat = new THREE.MeshStandardMaterial({
    color: 0x20262f,
    metalness: 0.72,
    roughness: 0.35,
  });
  const base = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.22), metalMat);
  mount.add(base);

  const pivot = new THREE.Group();
  pivot.position.set(0, -0.06, 0.12);
  mount.add(pivot);

  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 0.36), metalMat);
  housing.position.set(0, -0.04, 0.16);
  pivot.add(housing);

  const lens = new THREE.Mesh(
    new THREE.CylinderGeometry(0.042, 0.042, 0.06, 10),
    new THREE.MeshStandardMaterial({
      color: 0xc8a25a,
      emissive: 0xd9483b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    }),
  );
  lens.rotation.x = Math.PI / 2;
  lens.position.set(0, -0.04, 0.35);
  pivot.add(lens);

  // Subtle floor scan cone attached under camera pivot
  const coneShape = new THREE.Shape();
  const halfAngle = 0.28;
  coneShape.moveTo(0, 0);
  for (let i = 0; i <= 10; i++) {
    const a = -halfAngle + (i / 10) * halfAngle * 2;
    coneShape.lineTo(Math.sin(a) * range, Math.cos(a) * range);
  }
  coneShape.closePath();
  const coneGeo = new THREE.ShapeGeometry(coneShape);
  coneGeo.rotateX(Math.PI / 2);
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0x6ea0c4,
    transparent: true,
    opacity: 0.12,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const visionCone = new THREE.Mesh(coneGeo, coneMat);
  visionCone.position.set(0, -3.14, 0.2);
  pivot.add(visionCone);

  return { mount, pivot, visionCone };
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

export function disposeObjectTree(root: THREE.Object3D): void {
  const disposedGeos = new Set<THREE.BufferGeometry>();
  const disposedMats = new Set<THREE.Material>();

  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
      mesh.geometry.dispose();
      disposedGeos.add(mesh.geometry);
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      mats.forEach((m) => {
        if (!disposedMats.has(m)) {
          m.dispose();
          disposedMats.add(m);
        }
      });
    }
  });
}
