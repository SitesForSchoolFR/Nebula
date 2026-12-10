import * as THREE from 'three';
import { PointerLockControls } from 'three/addons/controls/PointerLockControls.js';
import { AudioEngine } from './audio.js';
import { initTextureFactory } from './textures.js';
import { GameUI } from './ui.js';
import {
  createCopyRoomScene,
  createCorridorLoopScene,
  createDelayedMirrorScene,
  createRearrangingRoomScene,
  createServerRoomScene,
  createStartingRoomScene
} from './scenes.js';

export const PACING = {
  phantomLogStartSec: 210,
  phantomLogMinIntervalSec: 60,
  phantomLogMaxIntervalSec: 120,
  whisperMinIntervalSec: 8,
  whisperMaxIntervalSec: 20,
  rearrangingSwapFrames: 120,
  rearrangingClickMinSec: 15,
  rearrangingClickMaxSec: 40,
  rearrangingFootstepMinSec: 20,
  rearrangingFootstepMaxSec: 50,
  mirrorDelayFrames: 120,
  mirrorSilenceCutSec: 6.0,
  mirrorSilenceDurationMs: 2000,
  flashlightDimMs: 800,
  flashlightRestoreMs: 1200
};

const STARTING_TASKS = [
  {
    file: 'LOG_014_AUDIO.dat',
    prompt: 'FILE 1/3: LOG_014_AUDIO.dat — timestamp mismatch (00:02:14). Type "clean" or "skip".',
    auditAction: 'PROTOCOL_7.CLEAN_AUDIO_014'
  },
  {
    file: 'SCAN_038_BREAKROOM.ply',
    prompt: 'FILE 2/3: SCAN_038_BREAKROOM.ply — 4 chair nodes unindexed. Type "clean" or "skip".',
    auditAction: 'PROTOCOL_7.CLEAN_SCAN_038'
  },
  {
    file: 'META_092_OPERATOR.json',
    prompt: 'FILE 3/3: META_092_OPERATOR.json — operator credential checksum stale. Type "clean" or "skip".',
    auditAction: 'PROTOCOL_7.CLEAN_META_092'
  }
];

const PHANTOM_AUDIT_EVENTS = [
  'operator moved 1.4m — unregistered',
  'operator paused 4.2s — baseline drift',
  'operator camera rotated 19° toward rear wall — unlogged',
  'operator micro-input detected — buffer preserved',
  'operator audio focus shifted — no stimulus present'
];

function randRange(min, max) {
  return min + Math.random() * (max - min);
}

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

class ConsentLoopGame {
  constructor() {
    this.canvas = document.getElementById('scene-canvas');
    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas,
      antialias: false,
      powerPreference: 'high-performance'
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    initTextureFactory(this.renderer);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0c0e);

    this.camera = new THREE.PerspectiveCamera(
      68,
      window.innerWidth / window.innerHeight,
      0.08,
      45
    );
    this.camera.rotation.order = 'YXZ';

    this.controls = new PointerLockControls(this.camera, this.canvas);

    this.audio = new AudioEngine();
    this.ui = new GameUI({
      audio: this.audio,
      getElapsedSeconds: () => this.getElapsedSeconds(),
      onCommand: (parsed) => this.handleTerminalCommand(parsed)
    });

    this.state = {
      started: false,
      operatorName: 'OPERATOR',
      startTimeMs: 0,
      currentSceneId: null,
      activeSceneData: null,
      startingTaskIndex: 0,
      startingReviewComplete: false,
      corridorPass: 1,
      lastSubmittedInput: '',
      breakRoomReviewed: false,
      breakRoomSwaps: 0,
      mirrorRoomElapsed: 0,
      mirrorSilenceTriggered: false,
      hasLookedAtMirror: false,
      mirrorLookAwayWhisperTriggered: false,
      mirrorReviewed: false,
      awaitingServerAck: false,
      serverAckDone: false,
      copyRoomSignUpdatedToName: false,
      handoffActive: false,
      nextPhantomLogAtSec: PACING.phantomLogStartSec,
      nextWhisperAtSec: Infinity,
      nextBreakClickAtSec: Infinity,
      nextBreakFootstepAtSec: Infinity
    };

    this.keys = {
      forward: false,
      backward: false,
      left: false,
      right: false
    };

    this.flashlight = null;
    this.flashlightTarget = null;
    this.activeFlashlightTweenId = 0;

    this.flickerTimerMs = 0;
    this.nextFlickerIntervalMs = 100;
    this.monitorBlinkMs = 0;
    this.monitorCursorVisible = true;

    this.mirrorBuffer = [];
    this.mirrorSampleAcc = 0;

    this._frustum = new THREE.Frustum();
    this._projScreenMatrix = new THREE.Matrix4();
    this._raycaster = new THREE.Raycaster();
    this._tmpBox = new THREE.Box3();
    this._tmpCenter = new THREE.Vector3();
    this._tmpDir = new THREE.Vector3();
    this._forwardVec = new THREE.Vector3();
    this._rightVec = new THREE.Vector3();
    this._moveVec = new THREE.Vector3();
    this._upVec = new THREE.Vector3(0, 1, 0);

    this.lastFrameTime = performance.now();

    this._bindGlobalEvents();
    this.ui.onInitSubmit((name) => this.startSession(name));

    this._loop = this._loop.bind(this);
    requestAnimationFrame(this._loop);
  }

  getElapsedSeconds() {
    if (!this.state.started) return 0;
    return (performance.now() - this.state.startTimeMs) / 1000;
  }

  _bindGlobalEvents() {
    window.addEventListener('resize', () => {
      this.camera.aspect = window.innerWidth / window.innerHeight;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(window.innerWidth, window.innerHeight);
    });

    this.canvas.addEventListener('click', () => {
      if (!this.state.started || this.state.handoffActive) return;
      if (!this.ui.consentOverlay.classList.contains('hidden')) return;
      if (document.activeElement === this.ui.terminalInput) {
        this.ui.terminalInput.blur();
      }
      if (!this.controls.isLocked) {
        this.controls.lock();
      }
    });

    this.controls.addEventListener('lock', () => {
      this.ui.setPointerLockHint(true);
    });

    this.controls.addEventListener('unlock', () => {
      this.ui.setPointerLockHint(false);
    });

    window.addEventListener('keydown', (e) => {
      if (!this.state.started || this.state.handoffActive) return;

      // Handle forced Set Piece 4 Enter acknowledgment globally
      if (e.key === 'Enter' && this.state.awaitingServerAck) {
        e.preventDefault();
        this.completeServerAcknowledgment();
        return;
      }

      const typingInTerminal = document.activeElement === this.ui.terminalInput;

      if ((e.key === 't' || e.key === 'T') && !typingInTerminal) {
        e.preventDefault();
        if (this.controls.isLocked) {
          this.controls.unlock();
        }
        this.ui.focusTerminal();
        return;
      }

      if (e.key === 'Tab') {
        e.preventDefault();
        if (typingInTerminal) {
          this.ui.terminalInput.blur();
          this.controls.lock();
        } else {
          if (this.controls.isLocked) this.controls.unlock();
          this.ui.focusTerminal();
        }
        return;
      }

      if (typingInTerminal) return;

      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.forward = true;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.backward = true;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.left = true;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.right = true;
          break;
        case 'KeyE':
          this.tryInteractWithDoor();
          break;
      }
    });

    window.addEventListener('keyup', (e) => {
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          this.keys.forward = false;
          break;
        case 'KeyS':
        case 'ArrowDown':
          this.keys.backward = false;
          break;
        case 'KeyA':
        case 'ArrowLeft':
          this.keys.left = false;
          break;
        case 'KeyD':
        case 'ArrowRight':
          this.keys.right = false;
          break;
      }
    });
  }

  startSession(operatorName) {
    this.state.operatorName = operatorName;
    this.state.started = true;
    this.state.startTimeMs = performance.now();

    this.audio.init();

    this.loadScene('startingRoom');
    this.ui.logAudit(`session initialized — operator '${operatorName}'`);
    this.ui.appendTerminal(
      `PROTOCOL 7 CONSOLIDATION CONSOLE READY. OPERATOR: ${operatorName.toUpperCase()}`,
      'system'
    );
    this.ui.appendTerminal(STARTING_TASKS[0].prompt, 'system');

    try {
      this.controls.lock();
    } catch (_) {}
  }

  clearCurrentScene() {
    if (this.state.activeSceneData && this.state.activeSceneData.root) {
      this.scene.remove(this.state.activeSceneData.root);
    }
    this.detachFlashlight();
  }

  attachFlashlight() {
    if (this.flashlight) return;
    this.flashlight = new THREE.SpotLight(0xffeecc, 3.0, 15, Math.PI / 6, 0.3, 1);
    this.flashlight.position.set(0.12, -0.1, -0.2);

    this.flashlightTarget = new THREE.Object3D();
    this.flashlightTarget.position.set(0, 0, -1);

    this.camera.add(this.flashlight);
    this.camera.add(this.flashlightTarget);
    this.flashlight.target = this.flashlightTarget;

    if (!this.scene.children.includes(this.camera)) {
      this.scene.add(this.camera);
    }
  }

  detachFlashlight() {
    this.activeFlashlightTweenId += 1;
    if (this.flashlight) {
      this.camera.remove(this.flashlight);
      this.flashlight = null;
    }
    if (this.flashlightTarget) {
      this.camera.remove(this.flashlightTarget);
      this.flashlightTarget = null;
    }
  }

  tweenFlashlightIntensity(fromVal, toVal, durationMs, onComplete) {
    if (!this.flashlight) return;
    const tweenId = ++this.activeFlashlightTweenId;
    const start = performance.now();

    const step = (now) => {
      if (tweenId !== this.activeFlashlightTweenId || !this.flashlight) return;
      const elapsed = now - start;
      const t = Math.min(1, elapsed / durationMs);
      const eased = easeInOutCubic(t);
      this.flashlight.intensity = fromVal + (toVal - fromVal) * eased;
      if (t < 1) {
        requestAnimationFrame(step);
      } else if (onComplete) {
        onComplete();
      }
    };

    requestAnimationFrame(step);
  }

  loadScene(sceneId) {
    this.clearCurrentScene();
    this.keys.forward = false;
    this.keys.backward = false;
    this.keys.left = false;
    this.keys.right = false;

    let data;
    if (sceneId === 'startingRoom') {
      data = createStartingRoomScene();
    } else if (sceneId === 'corridorLoop') {
      data = createCorridorLoopScene(this.state.operatorName);
      this.state.corridorPass = 1;
    } else if (sceneId === 'rearrangingRoom') {
      data = createRearrangingRoomScene();
      this.state.breakRoomReviewed = false;
      this.state.breakRoomSwaps = 0;
      const nowSec = this.getElapsedSeconds();
      this.state.nextBreakClickAtSec = nowSec + randRange(PACING.rearrangingClickMinSec, PACING.rearrangingClickMaxSec);
      this.state.nextBreakFootstepAtSec = nowSec + randRange(PACING.rearrangingFootstepMinSec, PACING.rearrangingFootstepMaxSec);
      this.ui.appendTerminal('SPATIAL CHECK: BREAK ROOM 3B. Type "clean" or "open" after inspection.', 'system');
    } else if (sceneId === 'delayedMirror') {
      data = createDelayedMirrorScene(this.renderer);
      this.state.mirrorRoomElapsed = 0;
      this.state.mirrorSilenceTriggered = false;
      this.state.hasLookedAtMirror = false;
      this.state.mirrorLookAwayWhisperTriggered = false;
      this.state.mirrorReviewed = false;
      this.audio.rumble();
      this.ui.appendTerminal('WASHROOM OPTICS CALIBRATION ACTIVE. OBSERVE REFLECTION BUFFER.', 'system');
    } else if (sceneId === 'serverRoom') {
      data = createServerRoomScene();
      this.attachFlashlight();
      this.state.awaitingServerAck = true;
      this.state.serverAckDone = false;
      this.ui.deliverCriticalMessage(
        'WARNING: handoff document 0x7F3A is awaiting operator acknowledgment. Press [Enter] to review.',
        {
          type: 'warning',
          onShow: () => {
            if (this.state.currentSceneId !== 'serverRoom' || !this.state.awaitingServerAck) return;
            this.audio.dissonantHum();
            this.tweenFlashlightIntensity(3.0, 0.08, PACING.flashlightDimMs);
          }
        }
      );
    } else if (sceneId === 'copyRoom') {
      data = createCopyRoomScene();
      this.state.copyRoomSignUpdatedToName = false;
      this.ui.appendTerminal('STATION 03 RESTORED. PROCEED TO EXIT FOR FINAL HANDOFF.', 'system');
    }

    this.state.currentSceneId = sceneId;
    this.state.activeSceneData = data;

    this.scene.add(data.root);
    this.audio.setReverbEnvironment(data.reverbEnv || 'room');
    this.ui.setSectorStatus(data.sectorLabel);
    this.ui.logAudit(`entered ${sceneId}`);

    this.camera.position.copy(data.spawn);
    this.camera.rotation.set(0, data.spawnYaw || 0, 0, 'YXZ');
    this.camera.updateMatrixWorld(true);

    // Pre-seed 120-frame delayed mirror buffer so the first 2 seconds never jump
    if (sceneId === 'delayedMirror') {
      this.mirrorBuffer = [];
      for (let i = 0; i < PACING.mirrorDelayFrames; i++) {
        this.mirrorBuffer.push(this.camera.matrixWorld.clone());
      }
      this.mirrorSampleAcc = 0;
    }
  }

  completeServerAcknowledgment() {
    if (!this.state.awaitingServerAck) return;
    this.state.awaitingServerAck = false;
    this.state.serverAckDone = true;

    this.audio.stopDissonantHum();
    this.audio.chimeWrong();
    this.tweenFlashlightIntensity(0.08, 3.0, PACING.flashlightRestoreMs);

    this.ui.appendTerminal('ACKNOWLEDGMENT LOGGED: 0x7F3A. PROCEED THROUGH NORTH EXIT.', 'system');
    this.ui.logAudit('operator acknowledged handoff 0x7F3A — flagged for archival');
    this.ui.advanceProgressStep(0, 6);

    const data = this.state.activeSceneData;
    if (data && data.exitDoor) {
      data.exitDoor.userData.locked = false;
    }
  }

  handleTerminalCommand(parsed) {
    const { raw, keyword } = parsed;
    this.state.lastSubmittedInput = raw;

    const mapped = keyword ? `PROTOCOL_7.${keyword.toUpperCase()}` : 'PROTOCOL_7.UNCLASSIFIED';
    this.ui.logAudit(`operator submitted '${raw}' — mapped to ${mapped}`);

    // Reset-class commands: wrap / stop / end
    if (keyword === 'wrap' || keyword === 'stop' || keyword === 'end') {
      this.ui.lockTerminalInput(true, 'AWAITING CONSENT');
      this.ui.deliverCriticalMessage(
        'Reset-class command registered. Authorize operator termination to continue.',
        {
          type: 'warning',
          onShow: () => {
            this.ui.triggerConsentButton(() => {
              this.audio.chimeWrong();
              this.ui.appendTerminal('Termination deferred — archival incomplete. Input unlocked.', 'warning');
              this.ui.logAudit('operator authorized termination — deferred by system');
              this.ui.lockTerminalInput(false, 'ACTIVE');
              this.ui.advanceProgressStep(0, 8);
            });
          }
        }
      );
      return;
    }

    if (keyword === 'help') {
      this.ui.appendTerminal(
        'Recognized directives: open, close, clean, delete, skip, next, wrap, stop, end, cancel, help.',
        'system'
      );
      return;
    }

    if (keyword === 'cancel') {
      this.audio.chimeWrong();
      this.ui.appendTerminal('Operation cannot be cancelled once indexed. Consent remains recorded.', 'warning');
      this.ui.logAudit('operator attempted cancel — denied');
      return;
    }

    if (keyword === 'skip') {
      this.audio.chimeWrong();
      this.ui.appendTerminal('operator declined review — flagging for archival', 'warning');
      this.ui.logAudit('operator declined review — flagging for archival');
      this.handleTaskProgress(true);
      return;
    }

    if (keyword === 'clean' || keyword === 'delete' || keyword === 'next' || keyword === 'open' || keyword === 'close') {
      if (this.state.currentSceneId === 'startingRoom' && !this.state.startingReviewComplete) {
        this.handleTaskProgress(false);
        return;
      }
      if (this.state.currentSceneId === 'rearrangingRoom' && !this.state.breakRoomReviewed) {
        this.state.breakRoomReviewed = true;
        this.audio.chimeWrong();
        this.ui.appendTerminal('Break room scan confirmed. Chair orientation mismatch ignored.', 'system');
        this.ui.triggerConsentButton(() => {
          this.audio.chimeWrong();
          this.ui.advanceProgressStep(0, 6);
          this.state.activeSceneData.exitDoor.userData.locked = false;
          this.ui.appendTerminal('RESTROOM DOOR UNLOCKED.', 'system');
        });
        return;
      }
      if (this.state.currentSceneId === 'delayedMirror' && !this.state.mirrorReviewed) {
        this.state.mirrorReviewed = true;
        this.audio.chimeWrong();
        this.state.activeSceneData.exitDoor.userData.locked = false;
        this.ui.appendTerminal('Optics buffer archived. Server vault door unlocked.', 'system');
        return;
      }
      if (this.state.currentSceneId === 'copyRoom') {
        this.audio.chimeWrong();
        this.triggerCopyRoomHandoffReady();
        return;
      }
      this.audio.chimeCorrect();
      this.ui.appendTerminal(`Directive '${keyword}' acknowledged.`, 'system');
      return;
    }

    // Unknown natural language input: accepted and logged verbatim
    this.ui.appendTerminal(`Input recorded verbatim: "${raw}"`, 'system');
  }

  handleTaskProgress(wasSkipped) {
    if (this.state.currentSceneId !== 'startingRoom') {
      this.ui.advanceProgressStep(10, 8);
      return;
    }

    if (this.state.startingReviewComplete) {
      this.ui.appendTerminal('Workstation queue complete. Proceed through the north EXIT door.', 'system');
      return;
    }

    const task = STARTING_TASKS[this.state.startingTaskIndex];
    if (!wasSkipped) {
      this.audio.chimeCorrect();
      this.ui.logAudit(`completed ${task.file} — ${task.auditAction}`);
    }

    this.ui.advanceProgressStep(20, 10);
    this.state.startingTaskIndex += 1;

    if (this.state.startingTaskIndex < STARTING_TASKS.length) {
      this.ui.appendTerminal(STARTING_TASKS[this.state.startingTaskIndex].prompt, 'system');
    } else {
      this.state.startingReviewComplete = true;
      this.ui.deliverCriticalMessage(
        'Batch consolidation at 60%. Operator authorization required to open Sector 3.',
        {
          type: 'system',
          onShow: () => {
            this.ui.triggerConsentButton(() => {
              this.audio.chimeCorrect();
              this.ui.advanceProgressStep(20, 10); // Drops 60% -> 50%
              const data = this.state.activeSceneData;
              if (data && data.exitDoor) {
                data.exitDoor.userData.locked = false;
              }
              this.ui.appendTerminal('Authorization accepted. Sector 3 exit door unlocked.', 'system');
              this.ui.logAudit('batch authorized — exit door unlocked');
            });
          }
        }
      );
    }
  }

  triggerCopyRoomHandoffReady() {
    if (this.state.copyRoomSignUpdatedToName) return;
    this.state.copyRoomSignUpdatedToName = true;
    const data = this.state.activeSceneData;
    if (data && data.exitSign) {
      data.exitSign.userData.texture.userData.update(this.state.operatorName);
    }
    if (data && data.exitDoor) {
      data.exitDoor.userData.locked = false;
    }
    this.ui.updateProgress(0);
    this.ui.appendTerminal(
      `OPERATOR ${this.state.operatorName.toUpperCase()} READY FOR ARCHIVAL. EXIT TO COMPLETE.`,
      'warning'
    );
  }

  openDoor(door) {
    if (!door || door.userData.locked || door.userData.isOpen) return;
    door.userData.isOpen = true;
    door.userData.targetAngle = Math.PI * 0.48;
    const pos = new THREE.Vector3();
    door.getWorldPosition(pos);
    this.audio.creak(pos);
  }

  tryInteractWithDoor() {
    const data = this.state.activeSceneData;
    if (!data) return;

    const doors = [];
    if (data.exitDoor) doors.push(data.exitDoor);
    if (data.farDoor) doors.push(data.farDoor);

    for (const door of doors) {
      const worldPos = new THREE.Vector3();
      door.getWorldPosition(worldPos);
      const dist = Math.hypot(this.camera.position.x - worldPos.x, this.camera.position.z - worldPos.z);
      if (dist < 2.4) {
        if (door.userData.locked) {
          this.audio.uiClick();
          this.ui.appendTerminal(`${door.userData.label}: locked pending protocol review.`, 'warning');
        } else {
          this.openDoor(door);
        }
        return;
      }
    }
  }

  updateDoorAnimations(dt) {
    const data = this.state.activeSceneData;
    if (!data) return;
    const doors = [data.exitDoor, data.farDoor, data.entranceDoor].filter(Boolean);

    for (const door of doors) {
      const hinge = door.userData.hinge;
      if (!hinge) continue;
      const target = door.userData.targetAngle || 0;
      hinge.rotation.y += (target - hinge.rotation.y) * Math.min(1, dt * 8);
    }
  }

  updateMovement(dt) {
    if (!this.state.started || this.state.handoffActive) return;

    const data = this.state.activeSceneData;
    if (!data) return;

    const speed = 3.2;
    this._forwardVec.set(0, 0, -1).applyQuaternion(this.camera.quaternion);
    this._forwardVec.y = 0;
    if (this._forwardVec.lengthSq() > 0.0001) this._forwardVec.normalize();

    this._rightVec.crossVectors(this._forwardVec, this._upVec).normalize();

    this._moveVec.set(0, 0, 0);
    if (this.keys.forward) this._moveVec.add(this._forwardVec);
    if (this.keys.backward) this._moveVec.sub(this._forwardVec);
    if (this.keys.right) this._moveVec.add(this._rightVec);
    if (this.keys.left) this._moveVec.sub(this._rightVec);

    if (this._moveVec.lengthSq() > 0) {
      this._moveVec.normalize().multiplyScalar(speed * dt);
      const nextX = this.camera.position.x + this._moveVec.x;
      const nextZ = this.camera.position.z + this._moveVec.z;

      if (this.canStandAt(nextX, this.camera.position.z, data)) {
        this.camera.position.x = nextX;
      }
      if (this.canStandAt(this.camera.position.x, nextZ, data)) {
        this.camera.position.z = nextZ;
      }
    }

    this.camera.position.y = 1.65;
  }

  canStandAt(x, z, data) {
    const radius = 0.24;

    // Must lie within at least one room walk-bound rectangle
    let insideBounds = false;
    for (const b of data.bounds) {
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        insideBounds = true;
        break;
      }
    }
    if (!insideBounds) return false;

    // Check prop AABB colliders
    for (const c of data.colliders) {
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return false;
      }
    }

    return true;
  }

  updateInteractHintAndDoorProximity() {
    const data = this.state.activeSceneData;
    if (!data) return;

    const targetDoor = data.exitDoor || data.farDoor;
    if (!targetDoor) {
      this.ui.setInteractHint(null);
      return;
    }

    const doorPos = new THREE.Vector3();
    targetDoor.getWorldPosition(doorPos);
    const dist = Math.hypot(this.camera.position.x - doorPos.x, this.camera.position.z - doorPos.z);

    if (!targetDoor.userData.locked && !targetDoor.userData.isOpen && dist < 1.55) {
      this.openDoor(targetDoor);
    }

    if (dist < 2.3 && !targetDoor.userData.isOpen) {
      if (targetDoor.userData.locked) {
        this.ui.setInteractHint(`${targetDoor.userData.label} — LOCKED (COMPLETE REVIEW)`);
      } else {
        this.ui.setInteractHint(`[E] OPEN ${targetDoor.userData.label}`);
      }
    } else {
      this.ui.setInteractHint(null);
    }
  }

  updateStartingRoom(dt) {
    const data = this.state.activeSceneData;
    if (!data) return;

    // Blink monitor cursor every 500ms
    this.monitorBlinkMs += dt * 1000;
    if (this.monitorBlinkMs >= 500) {
      this.monitorBlinkMs = 0;
      this.monitorCursorVisible = !this.monitorCursorVisible;
      if (data.monitor) {
        data.monitor.userData.screenTexture.userData.update(
          [
            'PROTOCOL 7 // STATION 03',
            'MEMORY CONSOLIDATION',
            'STATUS: STANDBY',
            'OPERATOR VERIFIED'
          ],
          this.monitorCursorVisible
        );
      }
    }

    // Threshold through north exit door (z <= -2.88 when unlocked)
    if (!data.exitDoor.userData.locked && this.camera.position.z <= -2.85) {
      this.loadScene('corridorLoop');
    }
  }

  updateCorridorLoop(dt) {
    const data = this.state.activeSceneData;
    if (!data) return;

    // Flicker far fluorescent light every 40-200ms
    this.flickerTimerMs += dt * 1000;
    if (this.flickerTimerMs >= this.nextFlickerIntervalMs) {
      this.flickerTimerMs = 0;
      this.nextFlickerIntervalMs = randRange(40, 200);
      const light = data.flickerLight.userData.light;
      if (light) {
        light.intensity = Math.random() < 0.25 ? 0.12 : randRange(0.48, 0.72);
      }
    }

    // Check far door threshold (z <= -5.82)
    if (this.camera.position.z <= -5.82 && !data.farDoor.userData.locked) {
      if (this.state.corridorPass < 4) {
        this.advanceCorridorLoop();
      } else {
        this.audio.stopDissonantHum();
        this.loadScene('rearrangingRoom');
      }
    }
  }

  advanceCorridorLoop() {
    const data = this.state.activeSceneData;
    this.state.corridorPass += 1;
    const pass = this.state.corridorPass;

    // Instant teleport back to entrance door position behind them; preserve forward heading so illusion holds
    this.camera.position.set(
      THREE.MathUtils.clamp(this.camera.position.x, -0.7, 0.7),
      1.65,
      5.25
    );

    // Snap far door shut immediately so the "new" corridor matches
    data.farDoor.userData.isOpen = false;
    data.farDoor.userData.targetAngle = 0;
    data.farDoor.userData.hinge.rotation.y = 0;

    // Creak from a random door on each loop
    const allDoors = [data.entranceDoor, data.farDoor, ...data.sideDoors];
    const randomDoor = allDoors[Math.floor(Math.random() * allDoors.length)];
    const doorPos = new THREE.Vector3();
    randomDoor.getWorldPosition(doorPos);
    this.audio.creak(doorPos);

    if (pass === 2) {
      data.wallTextTex.userData.update('PROTOCOL 7 — SECTOR 3 — OPERATOR REVIEW');
      this.audio.dissonantHum();
      this.ui.advanceProgressStep(0, 10); // Drops 50% -> 40% (OPERATOR PRESERVED: 40%)
      this.ui.logAudit('corridor transition 02 — OPERATOR REVIEW');
      this.ui.deliverCriticalMessage('Corridor transition anomaly logged. Confirm continuity.', {
        type: 'warning',
        onShow: () => {
          this.ui.triggerConsentButton(() => {
            this.audio.chimeWrong();
            this.ui.logAudit('operator authorized corridor continuity');
          });
        }
      });
    } else if (pass === 3) {
      const verbatim = (this.state.lastSubmittedInput || 'OPERATOR').toUpperCase();
      data.wallTextTex.userData.update(verbatim);

      // Whisper directly behind the player
      const behindPos = new THREE.Vector3(0, 0, 1.8)
        .applyQuaternion(this.camera.quaternion)
        .add(this.camera.position);
      this.audio.whisper(behindPos);

      this.ui.advanceProgressStep(0, 8); // 40% -> 32%
      this.ui.logAudit('operator moved 1.4m — unregistered');
      this.ui.appendTerminal(`SECTOR WALL UPDATED: "${verbatim}"`, 'warning');
    } else if (pass === 4) {
      data.namePlateMesh.visible = true;
      this.ui.advanceProgressStep(0, 6); // 32% -> 26%
      this.ui.logAudit(`door nameplate assigned: ${this.state.operatorName}`);
      this.ui.appendTerminal(`SECTOR 3 CLEARANCE ASSIGNED TO ${this.state.operatorName.toUpperCase()}.`, 'system');
    }
  }

  isChairHidden(chair, data) {
    this._tmpBox.setFromObject(chair);
    if (!this._frustum.intersectsBox(this._tmpBox)) {
      return true;
    }

    this._tmpBox.getCenter(this._tmpCenter);
    this._tmpDir.copy(this._tmpCenter).sub(this.camera.position);
    const distToChair = this._tmpDir.length();
    if (distToChair < 0.05) return false;
    this._tmpDir.divideScalar(distToChair);

    this._raycaster.set(this.camera.position, this._tmpDir);
    this._raycaster.far = distToChair;
    const hits = this._raycaster.intersectObjects(data.occluders, true);
    if (hits.length > 0 && hits[0].distance < distToChair - 0.12) {
      return true;
    }
    return false;
  }

  updateRearrangingRoom(dt) {
    const data = this.state.activeSceneData;
    if (!data) return;

    const nowSec = this.getElapsedSeconds();

    // Random uiClick every 15-40s
    if (nowSec >= this.state.nextBreakClickAtSec) {
      this.audio.uiClick();
      this.state.nextBreakClickAtSec = nowSec + randRange(PACING.rearrangingClickMinSec, PACING.rearrangingClickMaxSec);
    }

    // Random off-screen footstep at low gain every 20-50s
    if (nowSec >= this.state.nextBreakFootstepAtSec) {
      const behind = new THREE.Vector3(
        randRange(-2.5, 2.5),
        0.1,
        2.5
      ).applyQuaternion(this.camera.quaternion).add(this.camera.position);
      this.audio.footstep(behind, 0.14);
      this.state.nextBreakFootstepAtSec = nowSec + randRange(PACING.rearrangingFootstepMinSec, PACING.rearrangingFootstepMaxSec);
    }

    // Frustum + occlusion check for swappable chairs
    this.camera.updateMatrixWorld();
    this._projScreenMatrix.multiplyMatrices(
      this.camera.projectionMatrix,
      this.camera.matrixWorldInverse
    );
    this._frustum.setFromProjectionMatrix(this._projScreenMatrix);

    const hiddenMap = new Map();
    for (const chair of data.chairs) {
      const hidden = this.isChairHidden(chair, data);
      hiddenMap.set(chair, hidden);
      if (hidden) {
        chair.userData.hiddenFrames += dt * 60;
      } else {
        chair.userData.hiddenFrames = 0;
      }
    }

    // Swap only when hiddenFrames > 120 AND both chairs are currently hidden
    for (const chairA of data.chairs) {
      if (chairA.userData.hiddenFrames > PACING.rearrangingSwapFrames && hiddenMap.get(chairA)) {
        const partner = data.chairs.find(
          (c) => c !== chairA && hiddenMap.get(c)
        );
        if (partner) {
          const slotA = chairA.userData.slotIndex;
          const slotB = partner.userData.slotIndex;
          chairA.userData.slotIndex = slotB;
          partner.userData.slotIndex = slotA;

          // Update tracked wrong chair slot consistently per swap cycle
          data.wrongChairSlot = (data.wrongChairSlot + 1) % data.chairSlots.length;

          for (const c of data.chairs) {
            const slot = data.chairSlots[c.userData.slotIndex];
            c.position.set(slot.x, 0, slot.z);
            c.rotation.y =
              c.userData.slotIndex === data.wrongChairSlot
                ? slot.normalRotY + Math.PI
                : slot.normalRotY;
            c.userData.hiddenFrames = 0;
          }

          this.state.breakRoomSwaps += 1;
          if (!this.state.breakRoomReviewed && this.state.breakRoomSwaps >= 1) {
            data.exitDoor.userData.locked = false;
          }
          break;
        }
      }
    }

    if (!data.exitDoor.userData.locked && this.camera.position.z <= -2.85) {
      this.loadScene('delayedMirror');
    }
  }

  updateDelayedMirror(dt) {
    const data = this.state.activeSceneData;
    if (!data) return;

    this.state.mirrorRoomElapsed += dt;

    // Sample camera matrixWorld at ~60Hz into 120-entry ring buffer -> always 2.0s delayed
    this.mirrorSampleAcc += dt;
    while (this.mirrorSampleAcc >= 1 / 60) {
      this.mirrorSampleAcc -= 1 / 60;
      this.camera.updateMatrixWorld();
      this.mirrorBuffer.push(this.camera.matrixWorld.clone());
      if (this.mirrorBuffer.length > PACING.mirrorDelayFrames) {
        this.mirrorBuffer.shift();
      }
    }

    // Apply 2-second-old transform from the 120-frame ring buffer, reflected across the mirror plane (z = -2.46)
    const delayedMatrix = this.mirrorBuffer[0] || this.camera.matrixWorld;
    const mirrorZ = -2.46;
    const delayedPos = new THREE.Vector3().setFromMatrixPosition(delayedMatrix);
    const delayedQuat = new THREE.Quaternion().setFromRotationMatrix(delayedMatrix);
    const delayedForward = new THREE.Vector3(0, 0, -1).applyQuaternion(delayedQuat);
    const delayedUp = new THREE.Vector3(0, 1, 0).applyQuaternion(delayedQuat);

    const reflectedPos = new THREE.Vector3(
      delayedPos.x,
      delayedPos.y,
      2 * mirrorZ - delayedPos.z
    );
    const reflectedTarget = new THREE.Vector3(
      reflectedPos.x + delayedForward.x,
      reflectedPos.y + delayedForward.y,
      reflectedPos.z - delayedForward.z
    );
    const reflectedUp = new THREE.Vector3(delayedUp.x, delayedUp.y, -delayedUp.z).normalize();

    data.mirrorCamera.position.copy(reflectedPos);
    data.mirrorCamera.up.copy(reflectedUp);
    data.mirrorCamera.lookAt(reflectedTarget);
    data.mirrorCamera.updateMatrix();
    data.mirrorCamera.updateMatrixWorld(true);

    data.mirrorMesh.visible = false;
    this.renderer.setRenderTarget(data.mirrorRT);
    this.renderer.render(this.scene, data.mirrorCamera);
    this.renderer.setRenderTarget(null);
    data.mirrorMesh.visible = true;

    // On 6th second in room: kill all audio with silenceCut(2000)
    if (!this.state.mirrorSilenceTriggered && this.state.mirrorRoomElapsed >= PACING.mirrorSilenceCutSec) {
      this.state.mirrorSilenceTriggered = true;
      this.audio.silenceCut(PACING.mirrorSilenceDurationMs);
    }

    // Check if player looks at mirror, then trigger whisper() the first time they look away
    const mirrorPos = new THREE.Vector3(0, 1.55, -2.46);
    this._forwardVec.set(0, 0, -1).applyQuaternion(this.camera.quaternion).normalize();
    this._tmpDir.copy(mirrorPos).sub(this.camera.position).normalize();
    const lookDot = this._forwardVec.dot(this._tmpDir);

    if (lookDot > 0.72) {
      this.state.hasLookedAtMirror = true;
    } else if (
      this.state.hasLookedAtMirror &&
      !this.state.mirrorLookAwayWhisperTriggered &&
      lookDot < 0.35
    ) {
      this.state.mirrorLookAwayWhisperTriggered = true;
      this.audio.whisper(mirrorPos);
      this.ui.advanceProgressStep(0, 8); // 26% -> 18%
    }

    // Unlock east exit door after silence cut finishes (~9s)
    if (!this.state.mirrorReviewed && this.state.mirrorRoomElapsed >= 9.0) {
      this.state.mirrorReviewed = true;
      data.exitDoor.userData.locked = false;
      this.ui.appendTerminal('WASHROOM OPTICS LOGGED. PROCEED THROUGH EAST DOOR.', 'system');
    }

    if (!data.exitDoor.userData.locked && this.camera.position.x >= 2.38) {
      this.audio.stopRumble();
      this.loadScene('serverRoom');
    }
  }

  updateServerRoom() {
    const data = this.state.activeSceneData;
    if (!data) return;

    if (this.state.serverAckDone && !data.exitDoor.userData.locked && this.camera.position.z <= -3.85) {
      this.loadScene('copyRoom');
    }
  }

  updateCopyRoom(dt) {
    const data = this.state.activeSceneData;
    if (!data) return;

    // Same blinking monitor cursor as Starting Room
    this.monitorBlinkMs += dt * 1000;
    if (this.monitorBlinkMs >= 500) {
      this.monitorBlinkMs = 0;
      this.monitorCursorVisible = !this.monitorCursorVisible;
      if (data.monitor) {
        data.monitor.userData.screenTexture.userData.update(
          [
            'PROTOCOL 7 // STATION 03',
            'MEMORY CONSOLIDATION',
            'STATUS: STANDBY',
            'OPERATOR VERIFIED'
          ],
          this.monitorCursorVisible
        );
      }
    }

    // Re-render exit sign to player's name as they approach the desk or exit door
    if (!this.state.copyRoomSignUpdatedToName && this.camera.position.z <= 0.5) {
      this.triggerCopyRoomHandoffReady();
    }

    if (!data.exitDoor.userData.locked && this.camera.position.z <= -2.85) {
      this.enterFinalHandoff();
    }
  }

  enterFinalHandoff() {
    if (this.state.handoffActive) return;
    this.state.handoffActive = true;

    this.audio.rumble();
    this.audio.enableHandoffDissonance();

    this.ui.logAudit('final handoff document generated — operator archived');
    this.ui.showFinalHandoff({
      operatorName: this.state.operatorName,
      elapsedSeconds: this.getElapsedSeconds(),
      lastInput: this.state.lastSubmittedInput
    });
  }

  updatePacingAmbientEvents() {
    if (!this.state.started || this.state.handoffActive) return;
    const nowSec = this.getElapsedSeconds();

    // Phantom unregistered audit log entries from phantomLogStartSec onward every 60-120s
    if (nowSec >= this.state.nextPhantomLogAtSec) {
      const msg = PHANTOM_AUDIT_EVENTS[Math.floor(Math.random() * PHANTOM_AUDIT_EVENTS.length)];
      this.ui.logAudit(msg);
      this.state.nextPhantomLogAtSec =
        nowSec + randRange(PACING.phantomLogMinIntervalSec, PACING.phantomLogMaxIntervalSec);
    }

    // Random ambient whispers every 8-20s once unlocked (from Set Piece 1 loop 3 onward)
    if (
      this.state.currentSceneId !== 'startingRoom' &&
      !(this.state.currentSceneId === 'corridorLoop' && this.state.corridorPass < 3)
    ) {
      if (this.state.nextWhisperAtSec === Infinity) {
        this.state.nextWhisperAtSec =
          nowSec + randRange(PACING.whisperMinIntervalSec, PACING.whisperMaxIntervalSec);
      } else if (nowSec >= this.state.nextWhisperAtSec) {
        const angle = Math.random() * Math.PI * 2;
        const pos = new THREE.Vector3(
          this.camera.position.x + Math.cos(angle) * 2.2,
          1.6,
          this.camera.position.z + Math.sin(angle) * 2.2
        );
        this.audio.whisper(pos);
        this.state.nextWhisperAtSec =
          nowSec + randRange(PACING.whisperMinIntervalSec, PACING.whisperMaxIntervalSec);
      }
    }
  }

  _loop(now) {
    requestAnimationFrame(this._loop);

    const dt = Math.min(0.1, (now - this.lastFrameTime) / 1000);
    this.lastFrameTime = now;

    if (this.state.started && !this.state.handoffActive) {
      this.updateMovement(dt);
      this.updateDoorAnimations(dt);
      this.updateInteractHintAndDoorProximity();
      this.updatePacingAmbientEvents();
      this.audio.updateListener(this.camera);

      switch (this.state.currentSceneId) {
        case 'startingRoom':
          this.updateStartingRoom(dt);
          break;
        case 'corridorLoop':
          this.updateCorridorLoop(dt);
          break;
        case 'rearrangingRoom':
          this.updateRearrangingRoom(dt);
          break;
        case 'delayedMirror':
          this.updateDelayedMirror(dt);
          break;
        case 'serverRoom':
          this.updateServerRoom();
          break;
        case 'copyRoom':
          this.updateCopyRoom(dt);
          break;
      }
    }

    this.renderer.render(this.scene, this.camera);
  }
}

window.addEventListener('DOMContentLoaded', () => {
  new ConsentLoopGame();
});
