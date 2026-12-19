import * as THREE from 'three';

export interface MonsterModel {
  root: THREE.Group;
  torsoPivot: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  eyeMat: THREE.MeshStandardMaterial;
  stateLight: THREE.PointLight;
}

export interface ExitDoorModel {
  group: THREE.Group;
  panelMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  light: THREE.PointLight;
}

export function buildMonsterModel(): MonsterModel {
  const root = new THREE.Group();

  const fleshMat = new THREE.MeshStandardMaterial({ color: 0x1d191b, roughness: 0.88, metalness: 0.08 });
  const boneMat = new THREE.MeshStandardMaterial({ color: 0x766c63, roughness: 0.42, metalness: 0.18 });
  const clawMat = new THREE.MeshStandardMaterial({ color: 0x262022, roughness: 0.28, metalness: 0.55 });
  const eyeMat = new THREE.MeshStandardMaterial({
    color: 0xffc899,
    emissive: 0xff8c2b,
    emissiveIntensity: 3.2,
    roughness: 0.15,
  });

  const legGeo = new THREE.CylinderGeometry(0.08, 0.055, 1.18, 8);
  const footGeo = new THREE.BoxGeometry(0.16, 0.08, 0.34);
  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.22, 1.22, 0);
  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.22, 1.22, 0);
  for (const lg of [leftLeg, rightLeg]) {
    const limb = new THREE.Mesh(legGeo, fleshMat);
    limb.position.y = -0.59;
    limb.castShadow = true;
    const knee = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 6), boneMat);
    knee.position.set(0, -0.56, 0.04);
    const foot = new THREE.Mesh(footGeo, clawMat);
    foot.position.set(0, -1.18, 0.08);
    lg.add(limb, knee, foot);
    root.add(lg);
  }

  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.22, 0);
  root.add(torsoPivot);

  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.28, 0.32), fleshMat);
  pelvis.position.y = 0.08;
  pelvis.castShadow = true;
  torsoPivot.add(pelvis);

  const ribcage = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.23, 0.96, 8), fleshMat);
  ribcage.position.y = 0.62;
  ribcage.scale.set(1.12, 1, 0.72);
  ribcage.castShadow = true;
  torsoPivot.add(ribcage);

  for (let i = 0; i < 4; i++) {
    const rib = new THREE.Mesh(
      new THREE.TorusGeometry(0.28 + i * 0.025, 0.022, 6, 12, Math.PI * 1.15),
      boneMat
    );
    rib.rotation.set(Math.PI / 2, 0, -Math.PI * 0.07);
    rib.position.set(0, 0.34 + i * 0.16, 0.04);
    torsoPivot.add(rib);
  }

  const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.2, 0.34), fleshMat);
  shoulder.position.set(0, 1.06, 0.04);
  torsoPivot.add(shoulder);

  const armGeo = new THREE.CylinderGeometry(0.065, 0.042, 1.16, 7);
  const clawGeo = new THREE.ConeGeometry(0.026, 0.26, 5);
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.52, 1.04, 0.02);
  const rightArm = new THREE.Group();
  rightArm.position.set(0.52, 1.04, 0.02);
  for (const arm of [leftArm, rightArm]) {
    const a = new THREE.Mesh(armGeo, fleshMat);
    a.position.y = -0.58;
    a.castShadow = true;
    const elbow = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), boneMat);
    elbow.position.set(0, -0.55, -0.02);
    arm.add(a, elbow);
    for (let k = -1; k <= 1; k++) {
      const claw = new THREE.Mesh(clawGeo, clawMat);
      claw.position.set(k * 0.045, -1.24, 0.06);
      claw.rotation.x = Math.PI * 0.86;
      arm.add(claw);
    }
    torsoPivot.add(arm);
  }

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.38, 0.14);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.24, 10, 8), boneMat);
  skull.scale.set(0.84, 1.22, 0.96);
  skull.castShadow = true;
  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.26), fleshMat);
  jaw.position.set(0, -0.18, 0.08);
  headGroup.add(skull, jaw);

  const eyeGeo = new THREE.SphereGeometry(0.045, 8, 8);
  const eyeL = new THREE.Mesh(eyeGeo, eyeMat);
  eyeL.position.set(-0.085, 0.04, 0.21);
  const eyeR = new THREE.Mesh(eyeGeo, eyeMat);
  eyeR.position.set(0.085, 0.04, 0.21);
  headGroup.add(eyeL, eyeR);

  const hornGeo = new THREE.ConeGeometry(0.042, 0.62, 6);
  const hornL = new THREE.Mesh(hornGeo, clawMat);
  hornL.position.set(-0.18, 0.34, -0.04);
  hornL.rotation.set(-0.35, 0, 0.42);
  const hornR = new THREE.Mesh(hornGeo, clawMat);
  hornR.position.set(0.18, 0.34, -0.04);
  hornR.rotation.set(-0.35, 0, -0.42);
  headGroup.add(hornL, hornR);

  const stateLight = new THREE.PointLight(0xff8c2b, 1.8, 7.5, 2);
  stateLight.position.set(0, 0.08, 0.35);
  headGroup.add(stateLight);

  torsoPivot.add(headGroup);

  return { root, torsoPivot, headGroup, leftLeg, rightLeg, leftArm, rightArm, eyeMat, stateLight };
}

export function buildKeyModel(): THREE.Group {
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffc857,
    emissive: 0xd97706,
    emissiveIntensity: 1.5,
    metalness: 0.9,
    roughness: 0.22,
  });
  const bow = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.042, 10, 18), mat);
  bow.position.y = 0.25;
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.46, 8), mat);
  shaft.position.y = -0.14;
  const tooth1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.04), mat);
  tooth1.position.set(0.08, -0.26, 0);
  const tooth2 = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.04), mat);
  tooth2.position.set(0.065, -0.35, 0);
  const light = new THREE.PointLight(0xf59e0b, 3.2, 8.5, 2);
  g.add(bow, shaft, tooth1, tooth2, light);
  return g;
}

export function buildLockerModel(): THREE.Group {
  const g = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.52, metalness: 0.65 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x161c20, roughness: 0.35, metalness: 0.8 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.35, 0.72), bodyMat);
  body.position.y = 1.175;
  body.castShadow = true;
  body.receiveShadow = true;
  const frame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.09, 0.78), trimMat);
  frame.position.y = 2.38;
  const handle = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.24, 0.06),
    new THREE.MeshStandardMaterial({ color: 0xb0bec5, metalness: 0.9, roughness: 0.25 })
  );
  handle.position.set(0.32, 1.2, 0.39);
  g.add(body, frame, handle);
  for (let i = 0; i < 4; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.035, 0.04), trimMat);
    slat.position.set(0, 1.98 - i * 0.09, 0.36);
    g.add(slat);
  }
  const strip = new THREE.Mesh(
    new THREE.BoxGeometry(0.84, 0.04, 0.02),
    new THREE.MeshStandardMaterial({ color: 0x64748b, emissive: 0x334155, emissiveIntensity: 0.65 })
  );
  strip.position.set(0, 1.54, 0.37);
  g.add(strip);
  return g;
}

export function buildExitDoor(): ExitDoorModel {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x20262b, roughness: 0.5, metalness: 0.75 });
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x3b1515,
    roughness: 0.65,
    metalness: 0.4,
    emissive: 0x7a1212,
    emissiveIntensity: 0.9,
  });
  const frameL = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.42), frameMat);
  frameL.position.set(-1.15, 1.6, 0);
  const frameR = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.2, 0.42), frameMat);
  frameR.position.set(1.15, 1.6, 0);
  const frameT = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.32, 0.42), frameMat);
  frameT.position.set(0, 3.16, 0);
  const panel = new THREE.Mesh(new THREE.BoxGeometry(2.04, 2.98, 0.16), panelMat);
  panel.position.set(0, 1.49, 0);
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xef4444,
    emissive: 0xef4444,
    emissiveIntensity: 2.2,
  });
  const beacon = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.22, 0.22), beaconMat);
  beacon.position.set(0, 3.38, 0.12);
  const light = new THREE.PointLight(0xef4444, 3.6, 11, 2);
  light.position.set(0, 2.6, 0.6);
  g.add(frameL, frameR, frameT, panel, beacon, light);
  return { group: g, panelMat, beaconMat, light };
}

export function buildBatteryModel(): THREE.Group {
  const g = new THREE.Group();
  const body = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.14, 0.42, 12),
    new THREE.MeshStandardMaterial({ color: 0x222629, roughness: 0.38, metalness: 0.72 })
  );
  const band = new THREE.Mesh(
    new THREE.CylinderGeometry(0.145, 0.145, 0.16, 12),
    new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.6 })
  );
  const cap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10),
    new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 })
  );
  cap.position.y = 0.24;
  g.add(body, band, cap);
  return g;
}

export function buildFragmentModel(): THREE.Group {
  const g = new THREE.Group();
  const core = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.24, 0),
    new THREE.MeshStandardMaterial({
      color: 0x7dd3fc,
      emissive: 0x0ea5e9,
      emissiveIntensity: 2.0,
      roughness: 0.2,
      metalness: 0.35,
    })
  );
  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.34, 0.022, 8, 22),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 1.4 })
  );
  const light = new THREE.PointLight(0x38bdf8, 2.2, 6.5, 2);
  g.add(core, ring, light);
  return g;
}
