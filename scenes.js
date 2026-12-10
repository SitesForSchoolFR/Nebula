import * as THREE from 'three';
import {
  createBathroomSink,
  createBreakTable,
  createChair,
  createConcreteWallPanel,
  createDesk,
  createDoor,
  createExitSign,
  createFilingCabinet,
  createFluorescentLight,
  createMonitor,
  createMug,
  createServerRack,
  createStickyNote,
  createVendingMachine,
  createWallWithDoorway
} from './geometry.js';
import {
  makeCarpetTexture,
  makeNamePlateTexture,
  makeNoiseTexture,
  makeTileTexture,
  makeWallTextTexture
} from './textures.js';

function addBoxCollider(colliders, cx, cz, width, depth) {
  colliders.push({
    minX: cx - width / 2,
    maxX: cx + width / 2,
    minZ: cz - depth / 2,
    maxZ: cz + depth / 2
  });
}

function createRoomShell({
  width,
  depth,
  height,
  floorType = 'carpet',
  northDoor = false,
  southDoor = false,
  eastDoor = false,
  westDoor = false
}) {
  const group = new THREE.Group();
  const halfW = width / 2;
  const halfD = depth / 2;

  // Floor
  let floorTex;
  if (floorType === 'tile') {
    floorTex = makeTileTexture(Math.max(1, width / 1.5), Math.max(1, depth / 1.5));
  } else if (floorType === 'concrete') {
    floorTex = makeNoiseTexture(0x2a2d30, 12, 256, 256, {
      repeatX: Math.max(1, width / 2),
      repeatY: Math.max(1, depth / 2)
    });
  } else {
    floorTex = makeCarpetTexture(Math.max(1, width / 2), Math.max(1, depth / 2));
  }

  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.92 })
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);

  // Ceiling
  const ceilingTex = makeNoiseTexture(0x7c8084, 6, 256, 256, {
    repeatX: Math.max(1, width / 2),
    repeatY: Math.max(1, depth / 2)
  });
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(width, depth),
    new THREE.MeshStandardMaterial({ map: ceilingTex, roughness: 0.95 })
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = height;
  group.add(ceiling);

  // North wall (z = -halfD, faces +Z)
  const northWall = northDoor
    ? createWallWithDoorway(width, height)
    : createConcreteWallPanel(width, height, Math.max(1, width / 2), Math.max(1, height / 2));
  if (!northDoor) northWall.position.set(0, height / 2, -halfD);
  else northWall.position.set(0, 0, -halfD);
  group.add(northWall);

  // South wall (z = +halfD, faces -Z)
  const southWall = southDoor
    ? createWallWithDoorway(width, height)
    : createConcreteWallPanel(width, height, Math.max(1, width / 2), Math.max(1, height / 2));
  southWall.rotation.y = Math.PI;
  if (!southDoor) southWall.position.set(0, height / 2, halfD);
  else southWall.position.set(0, 0, halfD);
  group.add(southWall);

  // West wall (x = -halfW, faces +X)
  const westWall = westDoor
    ? createWallWithDoorway(depth, height)
    : createConcreteWallPanel(depth, height, Math.max(1, depth / 2), Math.max(1, height / 2));
  westWall.rotation.y = Math.PI / 2;
  if (!westDoor) westWall.position.set(-halfW, height / 2, 0);
  else westWall.position.set(-halfW, 0, 0);
  group.add(westWall);

  // East wall (x = +halfW, faces -X)
  const eastWall = eastDoor
    ? createWallWithDoorway(depth, height)
    : createConcreteWallPanel(depth, height, Math.max(1, depth / 2), Math.max(1, height / 2));
  eastWall.rotation.y = -Math.PI / 2;
  if (!eastDoor) eastWall.position.set(halfW, height / 2, 0);
  else eastWall.position.set(halfW, 0, 0);
  group.add(eastWall);

  return group;
}

function buildOfficeStationLayout({ upsideDownMug = true, exitText = 'EXIT' }) {
  const root = new THREE.Group();
  const colliders = [];

  // Main office 6m x 6m x 3m (x: -3..3, z: -3..3)
  const officeShell = createRoomShell({
    width: 6,
    depth: 6,
    height: 3,
    floorType: 'carpet',
    northDoor: true,
    southDoor: true,
    eastDoor: false,
    westDoor: false
  });
  root.add(officeShell);

  // Clean entry vestibule corridor attached at south door (z: +3..+9, width 2.4m)
  const entryFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 6),
    new THREE.MeshStandardMaterial({ map: makeCarpetTexture(1.2, 3), roughness: 0.92 })
  );
  entryFloor.rotation.x = -Math.PI / 2;
  entryFloor.position.set(0, 0, 6);
  root.add(entryFloor);

  const entryCeil = new THREE.Mesh(
    new THREE.PlaneGeometry(2.4, 6),
    new THREE.MeshStandardMaterial({ map: makeNoiseTexture(0x7c8084, 6, 128, 256), roughness: 0.95 })
  );
  entryCeil.rotation.x = Math.PI / 2;
  entryCeil.position.set(0, 3, 6);
  root.add(entryCeil);

  const entryWest = createConcreteWallPanel(6, 3, 3, 1.5);
  entryWest.rotation.y = Math.PI / 2;
  entryWest.position.set(-1.2, 1.5, 6);
  const entryEast = createConcreteWallPanel(6, 3, 3, 1.5);
  entryEast.rotation.y = -Math.PI / 2;
  entryEast.position.set(1.2, 1.5, 6);
  const entrySouth = createConcreteWallPanel(2.4, 3, 1.2, 1.5);
  entrySouth.rotation.y = Math.PI;
  entrySouth.position.set(0, 1.5, 9);
  root.add(entryWest, entryEast, entrySouth);

  const entryDoor = createDoor({ locked: true, label: 'ENTRY AIRLOCK' });
  entryDoor.position.set(0, 0, 9);
  entryDoor.rotation.y = Math.PI;
  root.add(entryDoor);

  const entryLight = createFluorescentLight({ withLight: true, intensity: 0.65 });
  entryLight.position.set(0, 2.98, 6);
  root.add(entryLight);

  // Two clean fluorescent lights in main office
  const lightA = createFluorescentLight({ withLight: true, intensity: 0.75 });
  lightA.position.set(0, 2.98, -1.2);
  const lightB = createFluorescentLight({ withLight: true, intensity: 0.7 });
  lightB.position.set(0, 2.98, 1.5);
  root.add(lightA, lightB);

  // Ambient fill for sterile, well-lit feel
  const ambient = new THREE.AmbientLight(0xdde2e6, 0.38);
  root.add(ambient);

  // Desk
  const desk = createDesk();
  desk.position.set(0, 0, -1.55);
  root.add(desk);
  addBoxCollider(colliders, 0, -1.55, 1.25, 0.65);

  // Chair at specific offset & rotation (duplicated 1:1 in Set Piece 5)
  const chair = createChair();
  chair.position.set(0.14, 0, -0.82);
  chair.rotation.y = Math.PI + 0.18;
  root.add(chair);
  addBoxCollider(colliders, 0.14, -0.82, 0.5, 0.5);

  // Monitor on desk with exact makeScreenTexture content
  const monitorLines = [
    'PROTOCOL 7 // STATION 03',
    'MEMORY CONSOLIDATION',
    'STATUS: STANDBY',
    'OPERATOR VERIFIED'
  ];
  const monitor = createMonitor(monitorLines, true);
  monitor.position.set(-0.14, 0.75, -1.62);
  root.add(monitor);

  // Sticky note on monitor frame
  const sticky = createStickyNote('verify #7');
  sticky.position.set(0.08, 1.07, -1.602);
  root.add(sticky);

  // Mug: upsideDown = true in Starting Room, false in Copy Room (Set Piece 5)
  const mug = createMug({ upsideDown: upsideDownMug });
  mug.position.set(0.38, 0.75, -1.48);
  root.add(mug);

  // Filing cabinet in corner
  const cabinet = createFilingCabinet();
  cabinet.position.set(-2.45, 0, -2.35);
  cabinet.rotation.y = Math.PI / 5;
  root.add(cabinet);
  addBoxCollider(colliders, -2.45, -2.35, 0.65, 0.65);

  // Exit door + exit sign on North wall (z = -3)
  const exitDoor = createDoor({ locked: true, label: 'EXIT DOOR' });
  exitDoor.position.set(0, 0, -3);
  root.add(exitDoor);

  const exitSign = createExitSign(exitText);
  exitSign.position.set(0, 2.32, -2.97);
  root.add(exitSign);

  return {
    root,
    colliders,
    bounds: [
      { minX: -2.68, maxX: 2.68, minZ: -2.72, maxZ: 2.72 },
      { minX: -0.28, maxX: 0.28, minZ: -3.1, maxZ: -2.65 },
      { minX: -0.28, maxX: 0.28, minZ: 2.65, maxZ: 3.35 },
      { minX: -0.92, maxX: 0.92, minZ: 3.25, maxZ: 8.65 }
    ],
    spawn: new THREE.Vector3(0, 1.65, 7.6),
    spawnYaw: 0,
    exitDoor,
    exitSign,
    monitor,
    mug
  };
}

export function createStartingRoomScene() {
  const layout = buildOfficeStationLayout({ upsideDownMug: true, exitText: 'EXIT' });
  return {
    id: 'startingRoom',
    sectorLabel: 'SECTOR 3 · WORKSTATION',
    reverbEnv: 'room',
    ...layout
  };
}

export function createCorridorLoopScene(operatorName) {
  const root = new THREE.Group();
  const colliders = [];

  // 12m long (z: -6 to +6) x 2.4m wide (x: -1.2 to +1.2) x 3m tall
  const shell = createRoomShell({
    width: 2.4,
    depth: 12,
    height: 3,
    floorType: 'carpet',
    northDoor: true,
    southDoor: true,
    eastDoor: true,
    westDoor: true
  });
  root.add(shell);

  // Wait: side walls in createRoomShell put doorways at z=0 on east/west; let's keep 4 doors:
  // North far door (0, 0, -6), South entrance door (0, 0, +6), West door (-1.2, 0, 0), East door (+1.2, 0, 0)
  const farDoor = createDoor({ locked: false, label: 'SECTOR 3 DOOR' });
  farDoor.position.set(0, 0, -6);

  const entranceDoor = createDoor({ locked: true, label: 'ENTRANCE DOOR' });
  entranceDoor.position.set(0, 0, 6);
  entranceDoor.rotation.y = Math.PI;

  const westDoor = createDoor({ locked: true, label: 'SIDE DOOR A' });
  westDoor.position.set(-1.2, 0, 0);
  westDoor.rotation.y = Math.PI / 2;

  const eastDoor = createDoor({ locked: true, label: 'SIDE DOOR B' });
  eastDoor.position.set(1.2, 0, 0);
  eastDoor.rotation.y = -Math.PI / 2;

  root.add(farDoor, entranceDoor, westDoor, eastDoor);

  // Two fluorescent lights; the far one flickers every 40-200ms
  const nearLight = createFluorescentLight({ withLight: true, intensity: 0.65 });
  nearLight.position.set(0, 2.98, 2.8);

  const farLight = createFluorescentLight({ withLight: true, intensity: 0.65 });
  farLight.position.set(0, 2.98, -2.8);

  root.add(nearLight, farLight);

  const ambient = new THREE.AmbientLight(0xd0d4d8, 0.28);
  root.add(ambient);

  // Text on far wall PlaneGeometry(1.5, 0.3)
  const wallTextTex = makeWallTextTexture('PROTOCOL 7 — SECTOR 3');
  const wallTextMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.5, 0.3),
    new THREE.MeshBasicMaterial({ map: wallTextTex })
  );
  wallTextMesh.position.set(0, 2.38, -5.97);
  root.add(wallTextMesh);

  // Nameplate next to far door (revealed on Pass 4)
  const namePlateTex = makeNamePlateTexture(operatorName);
  const namePlateMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(0.55, 0.14),
    new THREE.MeshBasicMaterial({ map: namePlateTex })
  );
  namePlateMesh.position.set(0.82, 1.55, -5.97);
  namePlateMesh.visible = false;
  root.add(namePlateMesh);

  return {
    id: 'corridorLoop',
    sectorLabel: 'PROTOCOL 7 · CORRIDOR',
    reverbEnv: 'corridor',
    root,
    colliders,
    bounds: [
      { minX: -0.92, maxX: 0.92, minZ: -5.72, maxZ: 5.72 },
      { minX: -0.28, maxX: 0.28, minZ: -6.15, maxZ: -5.65 }
    ],
    spawn: new THREE.Vector3(0, 1.65, 5.2),
    spawnYaw: 0,
    farDoor,
    entranceDoor,
    sideDoors: [westDoor, eastDoor],
    flickerLight: farLight,
    wallTextTex,
    namePlateMesh
  };
}

export function createRearrangingRoomScene() {
  const root = new THREE.Group();
  const colliders = [];

  // Break room: 6m x 6m x 3m
  const shell = createRoomShell({
    width: 6,
    depth: 6,
    height: 3,
    floorType: 'carpet',
    northDoor: true,
    southDoor: true
  });
  root.add(shell);

  const ceilingLight = createFluorescentLight({ withLight: true, intensity: 0.8 });
  ceilingLight.position.set(0, 2.98, 0);
  root.add(ceilingLight);

  const ambient = new THREE.AmbientLight(0xd8dde2, 0.34);
  root.add(ambient);

  const entranceDoor = createDoor({ locked: true, label: 'CORRIDOR DOOR' });
  entranceDoor.position.set(0, 0, 3);
  entranceDoor.rotation.y = Math.PI;

  const exitDoor = createDoor({ locked: true, label: 'RESTROOM DOOR' });
  exitDoor.position.set(0, 0, -3);

  const exitSign = createExitSign('EXIT');
  exitSign.position.set(0, 2.32, -2.97);

  root.add(entranceDoor, exitDoor, exitSign);

  // Center table
  const table = createBreakTable();
  table.position.set(0, 0, 0);
  root.add(table);
  addBoxCollider(colliders, 0, 0, 1.45, 0.95);

  // 1 mug (upside down) on table
  const mug = createMug({ upsideDown: true });
  mug.position.set(0.24, 0.77, -0.14);
  root.add(mug);

  // 4 chairs around the table, marked as swappable
  const chairSlots = [
    { x: 0, z: -0.82, normalRotY: 0 },
    { x: 1.05, z: 0, normalRotY: -Math.PI / 2 },
    { x: 0, z: 0.82, normalRotY: Math.PI },
    { x: -1.05, z: 0, normalRotY: Math.PI / 2 }
  ];

  const chairs = [];
  const wrongChairSlot = 2; // One chair starts facing the wrong way

  for (let i = 0; i < chairSlots.length; i++) {
    const slot = chairSlots[i];
    const chair = createChair();
    chair.position.set(slot.x, 0, slot.z);
    chair.rotation.y = i === wrongChairSlot ? slot.normalRotY + Math.PI : slot.normalRotY;
    chair.userData.swappable = true;
    chair.userData.swapType = 'chair';
    chair.userData.slotIndex = i;
    chair.userData.hiddenFrames = 0;
    root.add(chair);
    chairs.push(chair);
  }

  // Vending machine
  const vending = createVendingMachine();
  vending.position.set(-2.45, 0, -1.65);
  vending.rotation.y = Math.PI / 2;
  root.add(vending);
  addBoxCollider(colliders, -2.45, -1.65, 0.9, 1.1);

  return {
    id: 'rearrangingRoom',
    sectorLabel: 'SECTOR 3 · BREAK ROOM',
    reverbEnv: 'room',
    root,
    colliders,
    bounds: [
      { minX: -2.68, maxX: 2.68, minZ: -2.72, maxZ: 2.68 },
      { minX: -0.28, maxX: 0.28, minZ: -3.15, maxZ: -2.65 }
    ],
    spawn: new THREE.Vector3(0, 1.65, 2.35),
    spawnYaw: 0,
    entranceDoor,
    exitDoor,
    exitSign,
    chairs,
    chairSlots,
    wrongChairSlot,
    occluders: [vending, table, shell]
  };
}

export function createDelayedMirrorScene(renderer) {
  const root = new THREE.Group();
  const colliders = [];

  // Bathroom 5m x 5m x 3m
  const shell = createRoomShell({
    width: 5,
    depth: 5,
    height: 3,
    floorType: 'tile',
    northDoor: false,
    southDoor: true,
    eastDoor: true
  });
  root.add(shell);

  const light = createFluorescentLight({ withLight: true, intensity: 0.78 });
  light.position.set(0, 2.98, -0.4);
  root.add(light);

  const ambient = new THREE.AmbientLight(0xdce2e6, 0.36);
  root.add(ambient);

  const entranceDoor = createDoor({ locked: true, label: 'BREAK ROOM DOOR' });
  entranceDoor.position.set(0, 0, 2.5);
  entranceDoor.rotation.y = Math.PI;

  const exitDoor = createDoor({ locked: true, label: 'SERVER CORRIDOR' });
  exitDoor.position.set(2.5, 0, 0);
  exitDoor.rotation.y = -Math.PI / 2;

  const exitSign = createExitSign('EXIT');
  exitSign.position.set(2.47, 2.32, 0);
  exitSign.rotation.y = -Math.PI / 2;

  root.add(entranceDoor, exitDoor, exitSign);

  // Mirror render target (512x512) + mirrorCamera
  const mirrorRT = new THREE.WebGLRenderTarget(512, 512);
  mirrorRT.texture.flipY = true;
  mirrorRT.texture.magFilter = THREE.NearestFilter;
  mirrorRT.texture.minFilter = THREE.NearestFilter;
  mirrorRT.texture.generateMipmaps = false;
  if (renderer && renderer.capabilities) {
    mirrorRT.texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  }

  const mirrorCamera = new THREE.PerspectiveCamera(65, 1.5 / 1.0, 0.1, 30);
  mirrorCamera.matrixAutoUpdate = false;

  // Mirror PlaneGeometry(1.5, 1.0) with mirrored UVs
  const mirrorGeo = new THREE.PlaneGeometry(1.5, 1.0);
  const uvAttr = mirrorGeo.attributes.uv;
  for (let i = 0; i < uvAttr.count; i++) {
    uvAttr.setX(i, 1 - uvAttr.getX(i));
  }
  uvAttr.needsUpdate = true;

  const mirrorMat = new THREE.MeshBasicMaterial({ map: mirrorRT.texture });
  const mirrorMesh = new THREE.Mesh(mirrorGeo, mirrorMat);
  mirrorMesh.position.set(0, 1.55, -2.46);
  root.add(mirrorMesh);

  // BoxGeometry mirror frame
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x2c2f33, roughness: 0.6, metalness: 0.3 });
  const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.04, 0.04), frameMat);
  topBar.position.set(0, 2.07, -2.46);
  const botBar = new THREE.Mesh(new THREE.BoxGeometry(1.58, 0.04, 0.04), frameMat);
  botBar.position.set(0, 1.03, -2.46);
  const leftBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.08, 0.04), frameMat);
  leftBar.position.set(-0.77, 1.55, -2.46);
  const rightBar = new THREE.Mesh(new THREE.BoxGeometry(0.04, 1.08, 0.04), frameMat);
  rightBar.position.set(0.77, 1.55, -2.46);
  root.add(topBar, botBar, leftBar, rightBar);

  // Bathroom sink prop to the right of the mirror
  const sink = createBathroomSink();
  sink.position.set(1.3, 0, -2.18);
  root.add(sink);
  addBoxCollider(colliders, 1.3, -2.18, 0.6, 0.55);

  return {
    id: 'delayedMirror',
    sectorLabel: 'SECTOR 3 · WASHROOM',
    reverbEnv: 'room',
    root,
    colliders,
    bounds: [
      { minX: -2.22, maxX: 2.22, minZ: -2.22, maxZ: 2.22 },
      { minX: 2.15, maxX: 2.65, minZ: -0.28, maxZ: 0.28 }
    ],
    spawn: new THREE.Vector3(0, 1.65, 1.85),
    spawnYaw: 0,
    entranceDoor,
    exitDoor,
    exitSign,
    mirrorMesh,
    mirrorRT,
    mirrorCamera
  };
}

export function createServerRoomScene() {
  const root = new THREE.Group();
  const colliders = [];

  // Dark server room: 10m wide x 8m deep x 3.2m tall, NO ceiling lights
  const shell = createRoomShell({
    width: 10,
    depth: 8,
    height: 3.2,
    floorType: 'concrete',
    northDoor: true,
    southDoor: true
  });
  root.add(shell);

  // Near-total darkness except player's flashlight
  const ambient = new THREE.AmbientLight(0x8899aa, 0.035);
  root.add(ambient);

  const entranceDoor = createDoor({ locked: true, label: 'WASHROOM DOOR' });
  entranceDoor.position.set(0, 0, 4);
  entranceDoor.rotation.y = Math.PI;

  const exitDoor = createDoor({ locked: true, label: 'WORKSTATION RETURN' });
  exitDoor.position.set(0, 0, -4);

  const exitSign = createExitSign('EXIT');
  exitSign.position.set(0, 2.35, -3.97);

  root.add(entranceDoor, exitDoor, exitSign);

  // Rows of Server Racks (each using InstancedMesh with drive index 11 missing)
  const rackConfigs = [
    { x: -2.1, z: -1.8, rotY: Math.PI / 2 },
    { x: -2.1, z: 0.0, rotY: Math.PI / 2 },
    { x: -2.1, z: 1.8, rotY: Math.PI / 2 },
    { x: 2.1, z: -1.8, rotY: -Math.PI / 2 },
    { x: 2.1, z: 0.0, rotY: -Math.PI / 2 },
    { x: 2.1, z: 1.8, rotY: -Math.PI / 2 }
  ];

  for (const cfg of rackConfigs) {
    const rack = createServerRack();
    rack.position.set(cfg.x, 0, cfg.z);
    rack.rotation.y = cfg.rotY;
    root.add(rack);
    addBoxCollider(colliders, cfg.x, cfg.z, 0.9, 0.7);
  }

  return {
    id: 'serverRoom',
    sectorLabel: 'SECTOR 3 · SERVER VAULT 0x7F3A',
    reverbEnv: 'room',
    root,
    colliders,
    bounds: [
      { minX: -4.65, maxX: 4.65, minZ: -3.72, maxZ: 3.65 },
      { minX: -0.28, maxX: 0.28, minZ: -4.15, maxZ: -3.65 }
    ],
    spawn: new THREE.Vector3(0, 1.65, 3.2),
    spawnYaw: 0,
    entranceDoor,
    exitDoor,
    exitSign
  };
}

export function createCopyRoomScene() {
  // Exact duplicate of Starting Room geometry, prop positions, lighting, chair offset, and monitor text
  // Differences: Exit sign re-rendered to "OPERATOR" (then player's name), and mug is RIGHT-SIDE UP
  const layout = buildOfficeStationLayout({ upsideDownMug: false, exitText: 'OPERATOR' });
  return {
    id: 'copyRoom',
    sectorLabel: 'SECTOR 3 · STATION 03 (COPY)',
    reverbEnv: 'room',
    ...layout
  };
}
