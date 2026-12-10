import * as THREE from 'three';
import {
  makeConcreteTexture,
  makeNoiseTexture,
  makeScanlineTexture,
  makeScreenTexture,
  makeExitSignTexture,
  makeStickyNoteTexture,
  makeVendingFrontTexture
} from './textures.js';

export function createMug({ upsideDown = true } = {}) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x2a2a2a,
    roughness: 0.45,
    metalness: 0.05
  });

  const inner = new THREE.Group();
  const bodyGeo = new THREE.CylinderGeometry(0.04, 0.04, 0.10, 12);
  const body = new THREE.Mesh(bodyGeo, mat);

  // Handle rotated 90 degrees on Y as specified
  const handleGeo = new THREE.TorusGeometry(0.025, 0.008, 8, 12);
  const handle = new THREE.Mesh(handleGeo, mat);
  handle.rotation.y = Math.PI / 2;
  handle.position.set(0, 0, 0.04);

  inner.add(body, handle);

  if (upsideDown) {
    inner.rotation.z = Math.PI;
  }
  inner.position.y = 0.05;

  group.add(inner);
  group.userData.propType = 'mug';
  group.userData.upsideDown = upsideDown;
  return group;
}

export function createChair() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x3a3a3a,
    roughness: 0.9
  });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.05, 0.45), mat);
  seat.position.set(0, 0.475, 0);

  const back = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.5, 0.05), mat);
  back.position.set(0, 0.725, -0.20);

  const legGeo = new THREE.CylinderGeometry(0.015, 0.015, 0.45, 8);
  const legOffsets = [
    [-0.19, 0.225, -0.19],
    [0.19, 0.225, -0.19],
    [-0.19, 0.225, 0.19],
    [0.19, 0.225, 0.19]
  ];
  for (const [lx, ly, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, mat);
    leg.position.set(lx, ly, lz);
    group.add(leg);
  }

  group.add(seat, back);
  group.userData.propType = 'chair';
  return group;
}

export function createDesk() {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x4a4238,
    roughness: 0.8
  });

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.05, 0.6), mat);
  top.position.set(0, 0.725, 0);

  const legGeo = new THREE.BoxGeometry(0.05, 0.7, 0.05);
  const legOffsets = [
    [-0.56, 0.35, -0.26],
    [0.56, 0.35, -0.26],
    [-0.56, 0.35, 0.26],
    [0.56, 0.35, 0.26]
  ];
  for (const [lx, ly, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, mat);
    leg.position.set(lx, ly, lz);
    group.add(leg);
  }

  group.add(top);
  group.userData.propType = 'desk';
  return group;
}

export function createBreakTable() {
  const group = new THREE.Group();
  const topMat = new THREE.MeshStandardMaterial({
    color: 0x76787a,
    roughness: 0.75
  });
  const legMat = new THREE.MeshStandardMaterial({
    color: 0x2e3033,
    roughness: 0.6,
    metalness: 0.3
  });

  const top = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.05, 0.9), topMat);
  top.position.set(0, 0.745, 0);

  const legGeo = new THREE.CylinderGeometry(0.025, 0.025, 0.72, 8);
  const legOffsets = [
    [-0.62, 0.36, -0.37],
    [0.62, 0.36, -0.37],
    [-0.62, 0.36, 0.37],
    [0.62, 0.36, 0.37]
  ];
  for (const [lx, ly, lz] of legOffsets) {
    const leg = new THREE.Mesh(legGeo, legMat);
    leg.position.set(lx, ly, lz);
    group.add(leg);
  }

  group.add(top);
  group.userData.propType = 'table';
  return group;
}

export function createMonitor(initialLines = ['PROTOCOL 7 // READY', 'STATUS: IDLE'], cursorVisible = true) {
  const group = new THREE.Group();
  const plasticMat = new THREE.MeshStandardMaterial({
    color: 0x232528,
    roughness: 0.7
  });

  const base = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.02, 0.10), plasticMat);
  base.position.set(0, 0.01, 0);

  const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.15, 8), plasticMat);
  stand.position.set(0, 0.095, -0.02);

  const frame = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.35, 0.03), plasticMat);
  frame.position.set(0, 0.32, 0);

  const screenTexture = makeScreenTexture(initialLines, cursorVisible);
  const screenMat = new THREE.MeshBasicMaterial({ map: screenTexture });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.30), screenMat);
  // Mounted 0.02 in front of frame center (frame half-depth 0.015 + 0.005 clearance)
  screen.position.set(0, 0.32, 0.02);

  group.add(base, stand, frame, screen);
  group.userData.screenTexture = screenTexture;
  group.userData.propType = 'monitor';
  return group;
}

export function createDoor({ color = 0x5c5349, locked = false, label = 'DOOR' } = {}) {
  const group = new THREE.Group();
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2b2d30, roughness: 0.85 });
  const doorMat = new THREE.MeshStandardMaterial({
    color,
    map: makeNoiseTexture(color, 10, 128, 256),
    roughness: 0.8
  });
  const knobMat = new THREE.MeshStandardMaterial({
    color: 0xb8b2a6,
    metalness: 0.65,
    roughness: 0.35
  });

  // Door frame posts & lintel surrounding 0.9 x 2.0 opening
  const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.04, 0.12), frameMat);
  leftPost.position.set(-0.485, 1.02, 0);
  const rightPost = new THREE.Mesh(new THREE.BoxGeometry(0.07, 2.04, 0.12), frameMat);
  rightPost.position.set(0.485, 1.02, 0);
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.07, 0.12), frameMat);
  lintel.position.set(0, 2.035, 0);

  // Hinge pivot at left edge (-0.45, 0, 0)
  const hingePivot = new THREE.Group();
  hingePivot.position.set(-0.45, 0, 0);

  const leaf = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.0, 0.05), doorMat);
  leaf.position.set(0.45, 1.0, 0);

  const knobFront = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), knobMat);
  knobFront.position.set(0.81, 0.98, 0.045);

  const knobBack = new THREE.Mesh(new THREE.SphereGeometry(0.03, 8, 8), knobMat);
  knobBack.position.set(0.81, 0.98, -0.045);

  hingePivot.add(leaf, knobFront, knobBack);
  group.add(leftPost, rightPost, lintel, hingePivot);

  group.userData.propType = 'door';
  group.userData.hinge = hingePivot;
  group.userData.isOpen = false;
  group.userData.locked = locked;
  group.userData.label = label;
  group.userData.targetAngle = 0;

  return group;
}

export function createFluorescentLight({ withLight = true, intensity = 0.6 } = {}) {
  const group = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x8e9296,
    roughness: 0.6,
    metalness: 0.2
  });
  const diffuserMat = new THREE.MeshBasicMaterial({ color: 0xffffe0 });

  const housing = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.06, 0.2), housingMat);
  housing.position.set(0, -0.03, 0);

  const diffuser = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.02, 0.18), diffuserMat);
  diffuser.position.set(0, -0.065, 0);

  group.add(housing, diffuser);

  let pointLight = null;
  if (withLight) {
    pointLight = new THREE.PointLight(0xffffe0, intensity, 8);
    pointLight.position.set(0, -0.18, 0);
    group.add(pointLight);
  }

  group.userData.propType = 'fluorescentLight';
  group.userData.light = pointLight;
  group.userData.diffuserMat = diffuserMat;
  return group;
}

export function createInstancedFluorescentLights(positions) {
  const group = new THREE.Group();
  const count = positions.length;
  const housingGeo = new THREE.BoxGeometry(1.2, 0.06, 0.2);
  const housingMat = new THREE.MeshStandardMaterial({
    color: 0x8e9296,
    roughness: 0.6,
    metalness: 0.2
  });
  const diffuserGeo = new THREE.BoxGeometry(1.15, 0.02, 0.18);
  const diffuserMat = new THREE.MeshBasicMaterial({ color: 0xffffe0 });

  const housingInst = new THREE.InstancedMesh(housingGeo, housingMat, count);
  const diffuserInst = new THREE.InstancedMesh(diffuserGeo, diffuserMat, count);

  const dummy = new THREE.Object3D();
  for (let i = 0; i < count; i++) {
    const pos = positions[i];
    dummy.position.set(pos.x, pos.y - 0.03, pos.z);
    dummy.rotation.set(0, pos.rotY || 0, 0);
    dummy.updateMatrix();
    housingInst.setMatrixAt(i, dummy.matrix);

    dummy.position.set(pos.x, pos.y - 0.065, pos.z);
    dummy.updateMatrix();
    diffuserInst.setMatrixAt(i, dummy.matrix);
  }
  housingInst.instanceMatrix.needsUpdate = true;
  diffuserInst.instanceMatrix.needsUpdate = true;

  group.add(housingInst, diffuserInst);
  return group;
}

export function createServerRack() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x1e2124,
    map: makeNoiseTexture(0x22252a, 8, 128, 256),
    roughness: 0.75,
    metalness: 0.35
  });
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x141618,
    roughness: 0.85
  });
  const driveMat = new THREE.MeshStandardMaterial({
    color: 0x333940,
    roughness: 0.6,
    metalness: 0.4
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.6, 1.8, 0.8), bodyMat);
  body.position.set(0, 0.9, 0);

  const frontPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.55, 1.7), panelMat);
  frontPanel.position.set(0, 0.9, 0.402);

  // 24 drive slots vertically, skipping index 11 -> 23 instances
  const driveGeo = new THREE.BoxGeometry(0.5, 0.04, 0.02);
  const driveInst = new THREE.InstancedMesh(driveGeo, driveMat, 23);
  const dummy = new THREE.Object3D();
  let instanceIdx = 0;
  for (let slot = 0; slot < 24; slot++) {
    if (slot === 11) continue; // Missing drive slot 11
    const y = 0.14 + slot * 0.066;
    dummy.position.set(0, y, 0.415);
    dummy.updateMatrix();
    driveInst.setMatrixAt(instanceIdx++, dummy.matrix);
  }
  driveInst.instanceMatrix.needsUpdate = true;

  // Small status LED indicator strip (non-missing slots)
  const ledGeo = new THREE.BoxGeometry(0.015, 0.015, 0.005);
  const ledMat = new THREE.MeshBasicMaterial({ color: 0x52a861 });
  const ledInst = new THREE.InstancedMesh(ledGeo, ledMat, 23);
  instanceIdx = 0;
  for (let slot = 0; slot < 24; slot++) {
    if (slot === 11) continue;
    const y = 0.14 + slot * 0.066;
    dummy.position.set(0.21, y, 0.427);
    dummy.updateMatrix();
    ledInst.setMatrixAt(instanceIdx++, dummy.matrix);
  }
  ledInst.instanceMatrix.needsUpdate = true;

  group.add(body, frontPanel, driveInst, ledInst);
  group.userData.propType = 'serverRack';
  return group;
}

export function createBathroomSink() {
  const group = new THREE.Group();
  const porcelainMat = new THREE.MeshStandardMaterial({
    color: 0xd8dce0,
    roughness: 0.35,
    metalness: 0.05
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xc2c8ce,
    roughness: 0.25,
    metalness: 0.85
  });

  // Basin bowl formed via LatheGeometry profile curve
  const points = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.06, 0.0),
    new THREE.Vector2(0.14, 0.03),
    new THREE.Vector2(0.22, 0.10),
    new THREE.Vector2(0.25, 0.18),
    new THREE.Vector2(0.27, 0.20),
    new THREE.Vector2(0.23, 0.20),
    new THREE.Vector2(0.20, 0.13),
    new THREE.Vector2(0.11, 0.05),
    new THREE.Vector2(0.04, 0.025),
    new THREE.Vector2(0.0, 0.025)
  ];
  const basin = new THREE.Mesh(new THREE.LatheGeometry(points, 20), porcelainMat);
  basin.position.set(0, 0.72, 0);

  // Pedestal column supporting basin
  const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.11, 0.73, 12), porcelainMat);
  pedestal.position.set(0, 0.365, -0.02);

  // Bent tap approximated with two cylinders and a sphere joint
  const tapVertical = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.15, 8), chromeMat);
  tapVertical.position.set(0, 0.995, -0.21);

  const tapJoint = new THREE.Mesh(new THREE.SphereGeometry(0.014, 8, 8), chromeMat);
  tapJoint.position.set(0, 1.07, -0.21);

  const tapSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.01, 0.15, 8), chromeMat);
  tapSpout.rotation.x = Math.PI / 2;
  tapSpout.position.set(0, 1.07, -0.135);

  group.add(pedestal, basin, tapVertical, tapJoint, tapSpout);
  group.userData.propType = 'sink';
  return group;
}

export function createExitSign(initialText = 'EXIT') {
  const group = new THREE.Group();
  const housingMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, roughness: 0.7 });
  const housing = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.04), housingMat);

  const signTex = makeExitSignTexture(initialText);
  const faceMat = new THREE.MeshBasicMaterial({ map: signTex });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 0.2), faceMat);
  face.position.z = 0.022;

  group.add(housing, face);
  group.userData.texture = signTex;
  group.userData.propType = 'exitSign';
  return group;
}

export function createFilingCabinet() {
  const group = new THREE.Group();
  const cabinetMat = new THREE.MeshStandardMaterial({
    color: 0x4f5459,
    map: makeNoiseTexture(0x4f5459, 8, 128, 256),
    roughness: 0.7,
    metalness: 0.25
  });
  const drawerMat = new THREE.MeshStandardMaterial({
    color: 0x44494e,
    roughness: 0.65,
    metalness: 0.25
  });
  const handleMat = new THREE.MeshStandardMaterial({
    color: 0xb6bcc2,
    roughness: 0.3,
    metalness: 0.8
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.2, 0.6), cabinetMat);
  body.position.set(0, 0.6, 0);
  group.add(body);

  const drawerHeights = [0.22, 0.60, 0.98];
  const drawerGeo = new THREE.PlaneGeometry(0.45, 0.35);
  const handleGeo = new THREE.CylinderGeometry(0.008, 0.008, 0.06, 6);

  for (const dy of drawerHeights) {
    const front = new THREE.Mesh(drawerGeo, drawerMat);
    front.position.set(0, dy, 0.302);

    const handle = new THREE.Mesh(handleGeo, handleMat);
    handle.rotation.z = Math.PI / 2;
    handle.position.set(0, dy + 0.04, 0.312);

    group.add(front, handle);
  }

  group.userData.propType = 'filingCabinet';
  return group;
}

export function createStickyNote(text = 'verify #7') {
  const tex = makeStickyNoteTexture(text);
  const mat = new THREE.MeshBasicMaterial({ map: tex, side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.08), mat);
  mesh.userData.propType = 'stickyNote';
  return mesh;
}

export function createVendingMachine() {
  const group = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: 0x2f343a,
    map: makeNoiseTexture(0x2f343a, 10, 256, 256),
    roughness: 0.65,
    metalness: 0.3
  });

  const body = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.9, 0.8), bodyMat);
  body.position.set(0, 0.95, 0);

  const frontMat = new THREE.MeshStandardMaterial({
    map: makeVendingFrontTexture(),
    roughness: 0.5
  });
  const frontPanel = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 1.84), frontMat);
  frontPanel.position.set(0, 0.95, 0.402);

  // Recessed display interior behind glass panel
  const bayMat = new THREE.MeshStandardMaterial({ color: 0x16191c, roughness: 0.9 });
  const bayBack = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.98), bayMat);
  bayBack.position.set(-0.14, 1.15, 0.405);

  const shelfMat = new THREE.MeshStandardMaterial({ color: 0x62686f, roughness: 0.5 });
  const canMat = new THREE.MeshStandardMaterial({ color: 0x8c969e, metalness: 0.5, roughness: 0.4 });
  const canGeo = new THREE.CylinderGeometry(0.028, 0.028, 0.1, 8);

  for (let row = 0; row < 4; row++) {
    const sy = 0.78 + row * 0.22;
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.015, 0.08), shelfMat);
    shelf.position.set(-0.14, sy, 0.42);
    group.add(shelf);

    for (let col = 0; col < 4; col++) {
      const can = new THREE.Mesh(canGeo, canMat);
      can.position.set(-0.32 + col * 0.12, sy + 0.058, 0.42);
      group.add(can);
    }
  }

  // Glass panel in front of display bay
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xd8f0ea,
    transparent: true,
    opacity: 0.22,
    roughness: 0.15,
    metalness: 0.1
  });
  const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.58, 1.0), glassMat);
  glass.position.set(-0.14, 1.15, 0.465);

  group.add(body, frontPanel, bayBack, glass);
  group.userData.propType = 'vendingMachine';
  return group;
}

export function createConcreteWallPanel(width, height, repeatX = 2, repeatY = 1) {
  const group = new THREE.Group();
  const concreteTex = makeConcreteTexture(repeatX, repeatY);
  const scanlineTex = makeScanlineTexture(repeatX * 2, repeatY * 2);

  const wallMat = new THREE.MeshStandardMaterial({
    map: concreteTex,
    roughness: 0.92,
    metalness: 0.02
  });
  const basePlane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), wallMat);

  // Second UV-mapped plane overlaid at 20% opacity with scanline texture
  const scanMat = new THREE.MeshBasicMaterial({
    map: scanlineTex,
    transparent: true,
    opacity: 0.20,
    depthWrite: false
  });
  const scanPlane = new THREE.Mesh(new THREE.PlaneGeometry(width, height), scanMat);
  scanPlane.position.z = 0.002;

  group.add(basePlane, scanPlane);
  return group;
}

export function createWallWithDoorway(totalWidth, totalHeight, doorWidth = 0.96, doorHeight = 2.04) {
  const group = new THREE.Group();
  const sideWidth = Math.max(0.05, (totalWidth - doorWidth) / 2);

  const leftSeg = createConcreteWallPanel(
    sideWidth,
    totalHeight,
    Math.max(0.5, sideWidth / 2),
    Math.max(1, totalHeight / 2)
  );
  leftSeg.position.set(-(doorWidth / 2 + sideWidth / 2), totalHeight / 2, 0);

  const rightSeg = createConcreteWallPanel(
    sideWidth,
    totalHeight,
    Math.max(0.5, sideWidth / 2),
    Math.max(1, totalHeight / 2)
  );
  rightSeg.position.set(doorWidth / 2 + sideWidth / 2, totalHeight / 2, 0);

  const topHeight = Math.max(0.1, totalHeight - doorHeight);
  const topSeg = createConcreteWallPanel(
    doorWidth,
    topHeight,
    Math.max(0.5, doorWidth / 2),
    Math.max(0.25, topHeight / 2)
  );
  topSeg.position.set(0, doorHeight + topHeight / 2, 0);

  group.add(leftSeg, rightSeg, topSeg);
  return group;
}
