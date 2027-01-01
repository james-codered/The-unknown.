import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChapterId, GameSettings, InteractableMeta, ScreenMode } from '../types/game';
import { animateCharacter, CharacterAnimState, CharacterRig, createCharacter } from './models';
import { BoxCollider, ChapterSceneBundle, GuardAlertState } from './sceneTypes';
import { buildChapter1 } from './scenes/buildChapter1';
import { buildChapter2 } from './scenes/buildChapter2';
import { buildChapter3 } from './scenes/buildChapter3';
import { AudioManager } from './audio';
import {
  CustomDanielController,
  CustomDanielStoryPose,
  CustomDanielSummary,
  loadCustomDanielModel,
} from './customDanielController';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _currentLook = new THREE.Vector3();

export interface EngineCallbacks {
  onNearbyInteractable: (item: InteractableMeta | null) => void;
  onSuspicionChange: (
    suspicion: number,
    alertState: GuardAlertState,
    isHidden: boolean,
  ) => void;
  onCaught: () => void;
  onIntroComplete: () => void;
  onPlayerPositionSync: (pos: [number, number, number], yaw: number) => void;
  onInteractPressed: (item: InteractableMeta) => void;
  onCameraDistanceChange?: (distance: number) => void;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private isSoftwareGl: boolean;
  private callbacks: EngineCallbacks;
  private audio: AudioManager;

  private player: CharacterRig;
  private customDaniel: CustomDanielController | null = null;
  private proceduralDanielDisposed = false;
  private storyPose: CustomDanielStoryPose = null;
  private confidentPulseTimer = 0;
  private bundle: ChapterSceneBundle | null = null;
  private currentChapter: ChapterId = 1;
  private currentZone: 'main' | 'underground' = 'main';
  private screenMode: ScreenMode = 'menu';
  private flags: Record<string, boolean> = {};
  private settings: GameSettings;

  // Input state
  private keys = new Set<string>();
  private touchMove = { x: 0, y: 0 };
  private touchSprint = false;
  private isCrouching = false;

  // Physics & locomotion state
  private velX = 0;
  private velZ = 0;
  private velY = 0;
  private isGrounded = true;
  private coyoteTimer = 0;
  private jumpBufferTimer = 0;
  private landRecoveryTimer = 0;
  private prevYaw = Math.PI;
  private turnLean = 0;
  private pendingElevatorTransition: number | null = null;

  // Camera state
  private camYaw = 0;
  private camPitch = 0.28;
  private camDragging = false;
  private activeCamPointerId: number | null = null;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dialogueCamHint: string | null = null;
  private activeTalkNpc: string | null = null;

  // Loop & timers
  private frameId = 0;
  private disposed = false;
  private lastTime = 0;
  private elapsed = 0;
  private introProgress = 0;
  private stepAccum = 0;
  private syncTimer = 0;
  private alarmActive = false;
  private nearbyId: string | null = null;
  private lastSuspicion = -1;
  private lastAlertState: GuardAlertState = 'patrol';
  private lastIsHidden = false;
  private resizeObserver: ResizeObserver;

  constructor(
    container: HTMLElement,
    settings: GameSettings,
    audio: AudioManager,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = settings;
    this.audio = audio;
    this.callbacks = callbacks;

    this.isSoftwareGl = (() => {
      try {
        const probe = document.createElement('canvas').getContext('webgl2');
        if (!probe) return true;
        const ext = probe.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
        const gpu = String(probe.getParameter(param));
        probe.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl && settings.graphics !== 'low',
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphics !== 'low';
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(
      container.clientWidth || window.innerWidth,
      container.clientHeight || window.innerHeight,
    );

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) /
        Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      280,
    );

    this.player = createCharacter('daniel');
    this.scene.add(this.player.root);

    this.loadChapter(1, 'main');

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(container);

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private applyPixelRatio(): void {
    if (this.isSoftwareGl) {
      this.renderer.setPixelRatio(1);
      return;
    }
    const maxDpr =
      this.settings.graphics === 'high' ? 2 : this.settings.graphics === 'medium' ? 1.5 : 1;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
  }

  public loadChapter(
    chapter: ChapterId,
    zone: 'main' | 'underground' = 'main',
    spawnOverride?: [number, number, number],
    yawOverride?: number,
  ): void {
    if (this.bundle) {
      this.bundle.cleanup();
      this.bundle = null;
    }
    this.currentChapter = chapter;
    this.currentZone = zone;
    this.alarmActive = false;
    this.introProgress = 0;
    this.nearbyId = null;
    this.velX = 0;
    this.velZ = 0;
    this.velY = 0;
    this.isGrounded = true;
    this.pendingElevatorTransition = null;
    this.callbacks.onNearbyInteractable(null);
    this.callbacks.onSuspicionChange(0, 'patrol', false);

    const anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    if (chapter === 1) {
      this.bundle = buildChapter1(this.scene, anisotropy, this.settings.graphics);
    } else if (chapter === 2) {
      this.bundle = buildChapter2(this.scene, anisotropy, this.settings.graphics);
    } else {
      this.bundle = buildChapter3(this.scene, anisotropy, this.settings.graphics);
      if (this.bundle.undergroundGroup) {
        this.bundle.group.visible = zone === 'main';
        this.bundle.undergroundGroup.visible = zone === 'underground';
      }
    }

    const spawn =
      spawnOverride ??
      (zone === 'underground' && this.bundle.undergroundSpawn
        ? this.bundle.undergroundSpawn
        : this.bundle.defaultSpawn);
    this.player.root.position.set(spawn[0], spawn[1], spawn[2]);
    this.player.root.rotation.y = yawOverride ?? Math.PI;
    this.prevYaw = this.player.root.rotation.y;
    this.camYaw = 0;
    this.camPitch = 0.28;
    this.isCrouching = false;

    this.camera.position.copy(this.bundle.introCameraStart);
    _currentLook.copy(this.bundle.introCameraStartLook);
    this.camera.lookAt(_currentLook);

    this.audio.setChapterMood(chapter);
    this.syncDoorAndMarkerStates();
  }

  public startElevatorDescent(): void {
    if (!this.bundle?.elevatorDoors) {
      this.setZone('underground');
      return;
    }
    this.bundle.elevatorDoors.isOpen = true;
    this.audio.playElevatorHum();
    this.pendingElevatorTransition = 0.85;
  }

  public setZone(zone: 'main' | 'underground'): void {
    if (!this.bundle || !this.bundle.undergroundGroup) return;
    this.currentZone = zone;
    this.bundle.group.visible = zone === 'main';
    this.bundle.undergroundGroup.visible = zone === 'underground';
    if (this.bundle.elevatorDoors) {
      this.bundle.elevatorDoors.isOpen = false;
    }

    const spawn =
      zone === 'underground' && this.bundle.undergroundSpawn
        ? this.bundle.undergroundSpawn
        : this.bundle.defaultSpawn;
    this.player.root.position.set(spawn[0], spawn[1], spawn[2]);
    this.player.root.rotation.y = Math.PI;
    this.velX = 0;
    this.velZ = 0;
    this.velY = 0;
    this.camYaw = 0;
    this.audio.playElevatorHum();
    this.callbacks.onPlayerPositionSync([spawn[0], spawn[1], spawn[2]], Math.PI);
  }

  public setScreenMode(mode: ScreenMode): void {
    this.screenMode = mode;
    if (mode === 'intro') this.introProgress = 0;
    if (mode === 'playing') {
      this.dialogueCamHint = null;
      this.activeTalkNpc = null;
    }
    if (mode === 'paused' || mode === 'menu') {
      this.keys.clear();
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.velX = 0;
      this.velZ = 0;
    }
  }

  public setFlags(flags: Record<string, boolean>): void {
    this.flags = flags;
    this.syncDoorAndMarkerStates();
  }

  public setDialogueCamera(hint: string | null): void {
    this.dialogueCamHint = hint;
    if (hint === 'marcus' || hint === 'sarah') {
      this.activeTalkNpc = hint;
    } else if (hint === null) {
      this.activeTalkNpc = null;
    }
  }

  public setAlarmActive(active: boolean): void {
    this.alarmActive = active;
    if (active) this.audio.playSecurityAlarm();
    else this.audio.stopAlarm();
  }

  public updateSettings(settings: GameSettings): void {
    const prevGraphics = this.settings.graphics;
    this.settings = settings;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphics !== 'low';
    this.audio.updateSettings(settings);
    this.customDaniel?.applyGraphicsQuality(settings.graphics);
    if (prevGraphics !== settings.graphics && this.bundle) {
      const pos: [number, number, number] = [
        this.player.root.position.x,
        this.player.root.position.y,
        this.player.root.position.z,
      ];
      this.loadChapter(this.currentChapter, this.currentZone, pos, this.player.root.rotation.y);
    }
  }

  public isUsingCustomDaniel(): boolean {
    return this.customDaniel !== null;
  }

  public setStoryPose(pose: CustomDanielStoryPose): void {
    this.storyPose = pose;
  }

  public pulseConfident(durationSec = 3.2): void {
    this.confidentPulseTimer = Math.max(this.confidentPulseTimer, durationSec);
  }

  private disposeProceduralDanielMeshes(): void {
    if (this.proceduralDanielDisposed) return;
    const geos = new Set<THREE.BufferGeometry>();
    const mats = new Set<THREE.Material>();
    const texs = new Set<THREE.Texture>();

    const children = [...this.player.root.children];
    children.forEach((child) => {
      if (this.customDaniel && child === this.customDaniel.root) return;
      child.traverse((obj) => {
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
            const isSharedShadow =
              (m as THREE.MeshBasicMaterial).isMeshBasicMaterial && !m.depthWrite;
            if (!isSharedShadow) {
              const rec = m as unknown as Record<string, unknown>;
              Object.values(rec).forEach((val) => {
                if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
                  const t = val as THREE.Texture;
                  if (!texs.has(t)) {
                    t.dispose();
                    texs.add(t);
                  }
                }
              });
            }
            m.dispose();
          });
        }
      });
      this.player.root.remove(child);
    });
    this.proceduralDanielDisposed = true;
  }

  public async loadCustomDanielFromBuffer(buffer: ArrayBuffer): Promise<CustomDanielSummary> {
    const maxAniso = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const controller = await loadCustomDanielModel(buffer, this.settings.graphics, maxAniso);

    if (this.disposed) {
      controller.dispose();
      throw new Error('Game engine was disposed while loading model.');
    }

    // Swap cleanly with zero duplicate models left in VRAM
    if (this.customDaniel) {
      this.customDaniel.dispose();
      this.customDaniel = null;
    }
    this.disposeProceduralDanielMeshes();
    this.customDaniel = controller;
    this.player.root.add(controller.root);
    return controller.getSummary();
  }

  public restoreProceduralDaniel(): void {
    if (!this.customDaniel && !this.proceduralDanielDisposed) return;

    const px = this.player.root.position.x;
    const py = this.player.root.position.y;
    const pz = this.player.root.position.z;
    const yaw = this.player.root.rotation.y;

    if (this.customDaniel) {
      this.customDaniel.dispose();
      this.customDaniel = null;
    }

    if (this.proceduralDanielDisposed) {
      this.scene.remove(this.player.root);
      this.player = createCharacter('daniel');
      this.player.root.position.set(px, py, pz);
      this.player.root.rotation.y = yaw;
      this.scene.add(this.player.root);
      this.proceduralDanielDisposed = false;
    }
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMove.x = THREE.MathUtils.clamp(x, -1, 1);
    this.touchMove.y = THREE.MathUtils.clamp(y, -1, 1);
  }

  public setTouchSprint(active: boolean): void {
    this.touchSprint = active;
  }

  public toggleCrouch(): void {
    this.isCrouching = !this.isCrouching;
  }

  public triggerJump(): void {
    if (this.screenMode !== 'playing') return;
    this.jumpBufferTimer = 0.14;
  }

  public rotateCameraBy(dx: number, dy: number): void {
    const sens = this.settings.cameraSensitivity * 0.0055;
    this.camYaw -= dx * sens;
    const signY = this.settings.invertCameraY ? -1 : 1;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * signY, 0.06, 0.85);
  }

  public triggerInteract(): void {
    if (this.screenMode !== 'playing' || !this.bundle || !this.nearbyId) return;
    const item = this.bundle.interactables.find((i) => i.id === this.nearbyId);
    if (item) {
      this.player.interactTimer = 0.45;
      this.callbacks.onInteractPressed(item);
    }
  }

  public resetGuardsForCheckpoint(): void {
    if (!this.bundle) return;
    this.bundle.guards.forEach((g) => {
      g.suspicion = 0;
      g.alertState = 'patrol';
      g.lastKnownPos = undefined;
      g.searchTimer = 0;
      const wp = g.waypoints[0];
      g.rig.root.position.set(wp[0], 0, wp[1]);
      g.currentIndex = 1 % g.waypoints.length;
    });
    this.bundle.securityCameras.forEach((c) => {
      c.suspicion = 0;
    });
    this.alarmActive = false;
    this.audio.stopAlarm();
    this.callbacks.onSuspicionChange(0, 'patrol', false);
  }

  private syncDoorAndMarkerStates(): void {
    if (!this.bundle) return;

    // Chapter 1 exit door
    if (this.flags['ch1_door_open'] && this.bundle.lockedDoors['ch1_door']) {
      this.bundle.lockedDoors['ch1_door'].isOpen = true;
      const col = this.bundle.colliders.find((c) => c.id === 'ch1_door_col');
      if (col) col.active = false;
    }

    // Chapter 2 records room steel door
    if (this.flags['records_unlocked'] && this.bundle.lockedDoors['ch2_records_door']) {
      const door = this.bundle.lockedDoors['ch2_records_door'];
      door.isOpen = true;
      const col = this.bundle.colliders.find((c) => c.id === door.colliderId);
      if (col) col.active = false;
    }

    // Hide picked-up physical 3D props
    const ticketMesh = this.bundle.pickupMeshes.get('ch2_ticket');
    if (ticketMesh) ticketMesh.visible = !this.flags['picked_ticket'];
    const keycardMesh = this.bundle.pickupMeshes.get('ch3_keycard');
    if (keycardMesh) keycardMesh.visible = !this.flags['has_keycard'];

    // Sync floating markers
    this.bundle.interactables.forEach((it) => {
      const marker = this.bundle!.interactMarkers.get(it.id);
      if (!marker) return;
      const reqOk = !it.requiresFlag || Boolean(this.flags[it.requiresFlag]);
      const notHidden = !it.hiddenAfterFlag || !this.flags[it.hiddenAfterFlag];
      marker.visible = reqOk && notHidden && this.settings.interactionAssist;
    });
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.addEventListener('wheel', this.onWheel, { passive: true });
    this.renderer.domElement.addEventListener('webglcontextlost', this.onContextLost);
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    this.audio.unlock();
    const code = e.code;
    this.keys.add(code);
    if (this.screenMode === 'playing') {
      if (code === 'KeyE' || code === 'Enter') {
        this.triggerInteract();
      } else if (code === 'KeyC') {
        this.toggleCrouch();
      } else if (code === 'Space') {
        e.preventDefault();
        this.triggerJump();
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.screenMode !== 'playing' || this.activeCamPointerId !== null) return;
    if (e.button === 0 || e.pointerType === 'touch') {
      this.camDragging = true;
      this.activeCamPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.camDragging || e.pointerId !== this.activeCamPointerId || this.screenMode !== 'playing') {
      return;
    }
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.rotateCameraBy(dx, dy);
  };

  private onPointerUp = (e: PointerEvent): void => {
    if (e.pointerId === this.activeCamPointerId) {
      this.camDragging = false;
      this.activeCamPointerId = null;
    }
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screenMode !== 'playing') return;
    const next = THREE.MathUtils.clamp(
      this.settings.cameraDistance + e.deltaY * 0.0025,
      3.4,
      7.4,
    );
    this.settings.cameraDistance = next;
    this.callbacks.onCameraDistanceChange?.(next);
  };

  private onContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private handleResize(): void {
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.055, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.bundle) {
      if (this.pendingElevatorTransition !== null) {
        this.pendingElevatorTransition -= dt;
        if (this.pendingElevatorTransition <= 0) {
          this.pendingElevatorTransition = null;
          this.setZone('underground');
        }
      }
      this.updateAmbientWorld(dt);
      this.updatePlayer(dt);
      this.updateNpcs(dt);
      this.updateStealthAndCameras(dt);
      this.updateCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private updateAmbientWorld(dt: number): void {
    if (!this.bundle) return;

    for (let i = 0; i < this.bundle.vehicles.length; i++) {
      const v = this.bundle.vehicles[i];
      v.mesh.position[v.axis] += v.speed * dt;
      if (v.speed > 0 && v.mesh.position[v.axis] > v.max) v.mesh.position[v.axis] = v.min;
      if (v.speed < 0 && v.mesh.position[v.axis] < v.min) v.mesh.position[v.axis] = v.max;
    }

    for (let i = 0; i < this.bundle.pedestrians.length; i++) {
      const p = this.bundle.pedestrians[i];
      p.rig.root.position[p.axis] += p.speed * dt;
      if (p.speed > 0 && p.rig.root.position[p.axis] > p.max) p.rig.root.position[p.axis] = p.min;
      if (p.speed < 0 && p.rig.root.position[p.axis] < p.min) p.rig.root.position[p.axis] = p.max;
      animateCharacter(p.rig, Math.abs(p.speed), false, this.elapsed + p.phase, dt);
    }

    for (let i = 0; i < this.bundle.flickerLights.length; i++) {
      const fl = this.bundle.flickerLights[i];
      const wave = Math.sin(this.elapsed * 9.5 + fl.phase) * Math.sin(this.elapsed * 23.0 + fl.phase);
      fl.light.intensity = wave > 0.72 ? fl.baseIntensity * 0.25 : fl.baseIntensity;
    }

    if (this.alarmActive && this.bundle.alarmLights.length > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 7.2);
      this.bundle.alarmLights.forEach((l) => {
        l.color.setRGB(0.88, 0.16 + 0.14 * pulse, 0.1);
        l.intensity = 5.5 + pulse * 8.5;
      });
    }

    if (this.bundle.dustPoints) {
      const pos = this.bundle.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 0.08 * dt;
        if (y < 0.3) y = 4.9;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    if (this.bundle.rainLines) {
      const pos = this.bundle.rainLines.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i += 2) {
        let y = pos.getY(i) - 11.0 * dt;
        if (y < 0) y = 8.2;
        pos.setY(i, y);
        pos.setY(i + 1, y - 0.65);
      }
      pos.needsUpdate = true;
    }

    Object.values(this.bundle.lockedDoors).forEach((d) => {
      if (d.isOpen) {
        if (d.openTargetX !== undefined) {
          d.mesh.position.x = THREE.MathUtils.damp(d.mesh.position.x, d.openTargetX, 3.2, dt);
        }
        if (d.openRotY !== undefined) {
          d.mesh.rotation.y = THREE.MathUtils.damp(d.mesh.rotation.y, d.openRotY, 3.5, dt);
        }
      }
    });

    // Smooth sliding elevator doors in Chapter 3
    if (this.bundle.elevatorDoors) {
      const openOffset = this.bundle.elevatorDoors.isOpen ? 1.15 : 0;
      this.bundle.elevatorDoors.left.position.x = THREE.MathUtils.damp(
        this.bundle.elevatorDoors.left.position.x,
        -0.68 - openOffset,
        4.0,
        dt,
      );
      this.bundle.elevatorDoors.right.position.x = THREE.MathUtils.damp(
        this.bundle.elevatorDoors.right.position.x,
        0.68 + openOffset,
        4.0,
        dt,
      );
    }

    this.bundle.interactMarkers.forEach((marker, id) => {
      if (!marker.visible) return;
      marker.rotation.y += dt * 1.4;
      marker.scale.setScalar(id === this.nearbyId ? 1.25 : 0.85);
    });
  }

  private updateNpcs(dt: number): void {
    if (!this.bundle) return;
    const px = this.player.root.position.x;
    const pz = this.player.root.position.z;

    Object.entries(this.bundle.npcs).forEach(([npcId, npc]) => {
      const distToPlayer = Math.hypot(px - npc.root.position.x, pz - npc.root.position.z);
      const isTalking = this.screenMode === 'dialogue' && this.activeTalkNpc === npcId;
      let movingSpeed = 0;

      // Autonomous patrol / shift between calm positions when Daniel isn't close
      const route = this.bundle!.npcRoutes.find((r) => r.npcId === npcId);
      if (route && !isTalking && distToPlayer > 2.6 && this.screenMode === 'playing') {
        const wp = route.waypoints[route.currentIndex];
        const dx = wp[0] - npc.root.position.x;
        const dz = wp[1] - npc.root.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.16) {
          route.waitTimer -= dt;
          if (route.waitTimer <= 0) {
            route.waitTimer = 3.2 + Math.random() * 2.4;
            route.currentIndex = (route.currentIndex + 1) % route.waypoints.length;
          }
        } else {
          const step = Math.min(dist, route.speed * dt);
          npc.root.position.x += (dx / dist) * step;
          npc.root.position.z += (dz / dist) * step;
          const targetYaw = Math.atan2(dx, dz);
          let diff = targetYaw - npc.root.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          npc.root.rotation.y += diff * Math.min(1, dt * 4.5);
          movingSpeed = route.speed;
        }
      } else if (distToPlayer < 4.0 || isTalking) {
        // Turn gently to face Daniel when near or talking
        const faceYaw = Math.atan2(px - npc.root.position.x, pz - npc.root.position.z);
        let diff = faceYaw - npc.root.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        npc.root.rotation.y += diff * Math.min(1, dt * 5.0);
      }

      // Sync NPC interactable position & marker if they shifted
      const npcInteractId = `${this.currentChapter === 1 ? 'ch1' : this.currentChapter === 2 ? 'ch2' : 'ch3'}_${npcId}`;
      const it = this.bundle!.interactables.find((x) => x.id === npcInteractId);
      if (it) {
        it.position[0] = npc.root.position.x;
        it.position[2] = npc.root.position.z;
      }
      const marker = this.bundle!.interactMarkers.get(npcInteractId);
      if (marker) {
        marker.position.x = npc.root.position.x;
        marker.position.z = npc.root.position.z;
      }

      const animOverride: CharacterAnimState | undefined = isTalking ? 'talk' : undefined;
      animateCharacter(npc, movingSpeed, false, this.elapsed + 1.2, dt, animOverride);
    });
  }

  private updatePlayer(dt: number): void {
    if (!this.bundle) return;

    let moveX = this.touchMove.x;
    let moveZ = this.touchMove.y;

    if (this.screenMode === 'playing') {
      if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) moveX -= 1;
      if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) moveX += 1;
      if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) moveZ -= 1;
      if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) moveZ += 1;
    } else {
      moveX = 0;
      moveZ = 0;
    }

    const len = Math.hypot(moveX, moveZ);
    const sprinting =
      (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) &&
      !this.isCrouching &&
      len > 0.1;

    const targetMaxSpeed = this.isCrouching ? 2.15 : sprinting ? 5.35 : 3.45;
    let goalVx = 0;
    let goalVz = 0;

    if (len > 0.08 && this.screenMode === 'playing') {
      const nx = moveX / Math.max(1, len);
      const nz = moveZ / Math.max(1, len);
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      goalVx = (nx * cosY + nz * sinY) * targetMaxSpeed;
      goalVz = (-nx * sinY + nz * cosY) * targetMaxSpeed;
    }

    // Smooth acceleration & deceleration curves
    const accel = len > 0.08 ? 13.5 : 11.0;
    this.velX = THREE.MathUtils.damp(this.velX, goalVx, accel, dt);
    this.velZ = THREE.MathUtils.damp(this.velZ, goalVz, accel, dt);

    const activeColliders =
      this.currentZone === 'underground' && this.bundle.undergroundColliders
        ? this.bundle.undergroundColliders
        : this.bundle.colliders;
    const activeBounds =
      this.currentZone === 'underground' && this.bundle.undergroundBounds
        ? this.bundle.undergroundBounds
        : this.bundle.bounds;

    // Horizontal position + smooth circle-vs-AABB sliding resolution
    let nextX = THREE.MathUtils.clamp(
      this.player.root.position.x + this.velX * dt,
      activeBounds.minX,
      activeBounds.maxX,
    );
    let nextZ = THREE.MathUtils.clamp(
      this.player.root.position.z + this.velZ * dt,
      activeBounds.minZ,
      activeBounds.maxZ,
    );
    const resolved = this.resolveCircleCollisions(nextX, nextZ, 0.36, activeColliders);
    nextX = THREE.MathUtils.clamp(resolved.x, activeBounds.minX, activeBounds.maxX);
    nextZ = THREE.MathUtils.clamp(resolved.z, activeBounds.minZ, activeBounds.maxZ);
    this.player.root.position.x = nextX;
    this.player.root.position.z = nextZ;

    // Vertical physics: gravity, coyote time, jump buffer, ground height query
    const groundY = this.bundle.getGroundHeightAt(nextX, nextZ, this.currentZone);
    if (this.isGrounded) this.coyoteTimer = 0.12;
    else this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);

    if (this.jumpBufferTimer > 0) this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);

    if (this.jumpBufferTimer > 0 && this.coyoteTimer > 0 && this.screenMode === 'playing') {
      this.velY = 4.95;
      this.isGrounded = false;
      this.coyoteTimer = 0;
      this.jumpBufferTimer = 0;
      this.audio.playJump();
    }

    this.velY -= 14.2 * dt; // natural gravity
    let nextY = this.player.root.position.y + this.velY * dt;
    if (nextY <= groundY) {
      if (!this.isGrounded && this.velY < -2.2) {
        this.landRecoveryTimer = 0.16;
        this.audio.playLand(this.bundle.surface);
      }
      nextY = groundY;
      this.velY = 0;
      this.isGrounded = true;
    } else if (nextY > groundY + 0.04) {
      this.isGrounded = false;
    }
    this.player.root.position.y = nextY;
    if (this.landRecoveryTimer > 0) this.landRecoveryTimer = Math.max(0, this.landRecoveryTimer - dt);

    // Smooth facing + turn lean banking
    const actualSpeed = Math.hypot(this.velX, this.velZ);
    if (actualSpeed > 0.25 && this.screenMode === 'playing') {
      const targetYaw = Math.atan2(this.velX, this.velZ);
      let diff = targetYaw - this.player.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.player.root.rotation.y += diff * Math.min(1, dt * 11);

      const yawRate = (this.player.root.rotation.y - this.prevYaw) / dt;
      this.turnLean = THREE.MathUtils.damp(this.turnLean, THREE.MathUtils.clamp(yawRate * 0.22, -1, 1), 8, dt);
      this.prevYaw = this.player.root.rotation.y;

      // Stride-synced footsteps (silent when crouched!)
      if (this.isGrounded) {
        const strideMul = sprinting ? 1.5 : this.isCrouching ? 0.6 : 1.0;
        this.stepAccum += dt * strideMul;
        if (this.stepAccum > 0.44) {
          this.stepAccum = 0;
          this.audio.playFootstep(this.bundle.surface, sprinting, this.isCrouching);
        }
      }

      this.syncTimer += dt;
      if (this.syncTimer > 1.0) {
        this.syncTimer = 0;
        this.callbacks.onPlayerPositionSync(
          [nextX, nextY, nextZ],
          this.player.root.rotation.y,
        );
      }
    } else {
      this.turnLean = THREE.MathUtils.damp(this.turnLean, 0, 8, dt);
    }

    // Subtle head look-at toward closest nearby interactable
    let headLookYaw = 0;
    if (this.nearbyId && this.bundle) {
      const target = this.bundle.interactables.find((i) => i.id === this.nearbyId);
      if (target) {
        const want = Math.atan2(target.position[0] - nextX, target.position[2] - nextZ);
        let d = want - this.player.root.rotation.y;
        while (d > Math.PI) d -= Math.PI * 2;
        while (d < -Math.PI) d += Math.PI * 2;
        headLookYaw = d;
      }
    }

    const animState: CharacterAnimState | undefined =
      !this.isGrounded
        ? this.velY > 0.4
          ? 'jump'
          : 'fall'
        : this.landRecoveryTimer > 0
          ? 'land'
          : this.screenMode === 'dialogue'
            ? 'idle'
            : undefined;

    if (this.confidentPulseTimer > 0) {
      this.confidentPulseTimer = Math.max(0, this.confidentPulseTimer - dt);
    }

    if (this.customDaniel) {
      const activePose: CustomDanielStoryPose =
        this.storyPose ?? (this.confidentPulseTimer > 0 ? 'confident' : null);
      this.customDaniel.update({
        speed: actualSpeed,
        isCrouching: this.isCrouching,
        isSprinting: sprinting,
        isGrounded: this.isGrounded,
        velY: this.velY,
        landRecoveryTimer: this.landRecoveryTimer,
        turnLean: this.turnLean,
        headLookYaw,
        storyPose: activePose,
        dt,
      });
    } else {
      animateCharacter(
        this.player,
        actualSpeed,
        this.isCrouching,
        this.elapsed,
        dt,
        animState,
        this.turnLean,
        headLookYaw,
      );
    }

    // Closest interactable lookup
    if (this.screenMode === 'playing') {
      let closest: InteractableMeta | null = null;
      let bestDist = Infinity;
      for (let i = 0; i < this.bundle.interactables.length; i++) {
        const it = this.bundle.interactables[i];
        if (this.currentChapter === 3) {
          const isUnderItem = it.id === 'ch3_terminal' || it.id === 'ch3_subject_file';
          if (this.currentZone === 'underground' && !isUnderItem) continue;
          if (this.currentZone === 'main' && isUnderItem) continue;
        }
        if (it.requiresFlag && !this.flags[it.requiresFlag]) continue;
        if (it.hiddenAfterFlag && this.flags[it.hiddenAfterFlag]) continue;

        const d = Math.hypot(nextX - it.position[0], nextZ - it.position[2]);
        if (d < it.radius && d < bestDist) {
          bestDist = d;
          closest = it;
        }
      }
      const nextId = closest?.id ?? null;
      if (nextId !== this.nearbyId) {
        this.nearbyId = nextId;
        this.callbacks.onNearbyInteractable(closest);
      }
    }
  }

  private resolveCircleCollisions(
    x: number,
    z: number,
    radius: number,
    cols: BoxCollider[],
  ): { x: number; z: number } {
    let rx = x;
    let rz = z;
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.active === false) continue;
        const cx = THREE.MathUtils.clamp(rx, c.minX, c.maxX);
        const cz = THREE.MathUtils.clamp(rz, c.minZ, c.maxZ);
        const dx = rx - cx;
        const dz = rz - cz;
        const distSq = dx * dx + dz * dz;
        if (distSq < radius * radius) {
          if (distSq > 0.00001) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            rx += (dx / dist) * push;
            rz += (dz / dist) * push;
          } else {
            // Inside box fallback: push out along shallowest axis
            const dL = Math.abs(rx - c.minX);
            const dR = Math.abs(c.maxX - rx);
            const dT = Math.abs(rz - c.minZ);
            const dB = Math.abs(c.maxZ - rz);
            const m = Math.min(dL, dR, dT, dB);
            if (m === dL) rx = c.minX - radius;
            else if (m === dR) rx = c.maxX + radius;
            else if (m === dT) rz = c.minZ - radius;
            else rz = c.maxZ + radius;
          }
        }
      }
    }
    return { x: rx, z: rz };
  }

  private rayBlockedBySight(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    cols: BoxCollider[],
    sightOnly: boolean,
  ): boolean {
    const dx = bx - ax;
    const dz = bz - az;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.active === false) continue;
      if (sightOnly && c.blocksSight === false) continue;
      if (!sightOnly && c.blocksCamera === false) continue;

      let tmin = 0;
      let tmax = 1;
      if (Math.abs(dx) < 1e-6) {
        if (ax < c.minX || ax > c.maxX) continue;
      } else {
        const inv = 1 / dx;
        let t1 = (c.minX - ax) * inv;
        let t2 = (c.maxX - ax) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (Math.abs(dz) < 1e-6) {
        if (az < c.minZ || az > c.maxZ) continue;
      } else {
        const inv = 1 / dz;
        let t1 = (c.minZ - az) * inv;
        let t2 = (c.maxZ - az) * inv;
        if (t1 > t2) { const tmp = t1; t1 = t2; t2 = tmp; }
        tmin = Math.max(tmin, t1);
        tmax = Math.min(tmax, t2);
        if (tmin > tmax) continue;
      }
      if (tmax > 0.02 && tmin < 0.98) return true;
    }
    return false;
  }

  private updateStealthAndCameras(dt: number): void {
    if (!this.bundle) return;
    if (this.bundle.guards.length === 0 && this.bundle.securityCameras.length === 0) return;

    const px = this.player.root.position.x;
    const pz = this.player.root.position.z;
    const playerSpeed = Math.hypot(this.velX, this.velZ);
    const isSprinting = playerSpeed > 4.2 && !this.isCrouching;
    const cols =
      this.currentZone === 'underground' && this.bundle.undergroundColliders
        ? this.bundle.undergroundColliders
        : this.bundle.colliders;

    // Cover hiding detection
    const inCoverZone = Boolean(
      this.bundle.coverZones?.some(
        (cz) =>
          cz.zone === this.currentZone &&
          px >= cz.minX &&
          px <= cz.maxX &&
          pz >= cz.minZ &&
          pz <= cz.maxZ,
      ),
    );
    const isHidden = this.isCrouching && inCoverZone;

    const difficultyMul =
      this.settings.difficulty === 'story' ? 0.52 : this.settings.difficulty === 'tense' ? 1.48 : 1.0;

    let highestSuspicion = 0;
    let highestAlert: GuardAlertState = 'patrol';

    // === SECURITY CAMERAS ===
    for (let i = 0; i < this.bundle.securityCameras.length; i++) {
      const cam = this.bundle.securityCameras[i];
      if (cam.zone !== this.currentZone) continue;

      const sweep = Math.sin(this.elapsed * cam.sweepSpeed + cam.phase) * cam.sweepAngle;
      cam.pivot.rotation.y = cam.baseYaw + sweep;

      if (this.screenMode === 'playing' && !this.alarmActive) {
        const cx = cam.pivot.parent ? cam.pivot.parent.position.x : 0;
        const cz = cam.pivot.parent ? cam.pivot.parent.position.z : 0;
        const dx = px - cx;
        const dz = pz - cz;
        const dist = Math.hypot(dx, dz);
        const yaw = cam.pivot.rotation.y;
        const fwdX = Math.sin(yaw);
        const fwdZ = Math.cos(yaw);
        const dot = (dx * fwdX + dz * fwdZ) / Math.max(0.001, dist);

        const seesPlayer =
          dist < cam.range &&
          dot > 0.88 &&
          !isHidden &&
          !this.rayBlockedBySight(cx, cz, px, pz, cols, true);

        cam.suspicion = seesPlayer
          ? Math.min(1, cam.suspicion + 0.72 * difficultyMul * dt)
          : Math.max(0, cam.suspicion - 0.45 * dt);

        const cMat = cam.visionCone.material as THREE.MeshBasicMaterial;
        if (cam.suspicion > 0.25) {
          cMat.color.setHex(0xe3a041);
          cMat.opacity = 0.24;
        } else {
          cMat.color.setHex(0x6ea0c4);
          cMat.opacity = 0.12;
        }

        if (cam.suspicion > highestSuspicion) highestSuspicion = cam.suspicion;
        if (cam.suspicion > 0.22 && highestAlert === 'patrol') highestAlert = 'suspicious';
        if (cam.suspicion >= 0.99) {
          highestAlert = 'alert';
          this.callbacks.onCaught();
        }
      }
    }

    // === PATROLLING GUARDS WITH INVESTIGATE STATE & NOISE RADIUS ===
    for (let i = 0; i < this.bundle.guards.length; i++) {
      const g = this.bundle.guards[i];
      if (g.zone !== this.currentZone) continue;

      if (this.screenMode === 'playing' && !this.alarmActive) {
        const gx = g.rig.root.position.x;
        const gz = g.rig.root.position.z;
        const toPx = px - gx;
        const toPz = pz - gz;
        const pDist = Math.hypot(toPx, toPz);

        // Sprint noise detection from behind!
        const heardSprint = isSprinting && pDist < 5.2;
        const maxRange = isHidden ? 3.2 : this.isCrouching ? 5.4 : 7.4;
        let canSee = false;

        if (pDist < maxRange) {
          const fwdX = Math.sin(g.yaw);
          const fwdZ = Math.cos(g.yaw);
          const dot = (toPx * fwdX + toPz * fwdZ) / Math.max(0.001, pDist);
          if (dot > 0.72) {
            canSee = !this.rayBlockedBySight(gx, gz, px, pz, cols, true);
          }
        }

        const prevAlert = g.alertState;
        if (canSee) {
          const rate = (this.isCrouching ? 0.5 : 0.92) * difficultyMul * (1.25 - pDist / maxRange);
          g.suspicion = Math.min(1, g.suspicion + Math.max(0.3, rate) * dt);
          g.lastKnownPos = [px, pz];
          g.searchTimer = 3.2;
        } else if (heardSprint) {
          g.suspicion = Math.min(0.75, g.suspicion + 0.55 * difficultyMul * dt);
          g.lastKnownPos = [px, pz];
          g.searchTimer = 3.0;
        } else {
          g.suspicion = Math.max(0, g.suspicion - 0.24 * dt);
        }

        if (g.suspicion >= 0.99) {
          g.alertState = 'alert';
          this.callbacks.onCaught();
        } else if (g.suspicion > 0.48 && g.lastKnownPos) {
          g.alertState = 'investigate';
        } else if (g.suspicion > 0.16) {
          g.alertState = 'suspicious';
        } else {
          g.alertState = 'patrol';
          g.lastKnownPos = undefined;
        }

        if (prevAlert === 'patrol' && (g.alertState === 'suspicious' || g.alertState === 'investigate')) {
          this.audio.playAlertChime();
        }

        // Guard movement per state
        let guardAnim: CharacterAnimState | undefined;
        let moveSpeed = 0;

        if (g.alertState === 'investigate' && g.lastKnownPos) {
          const tx = g.lastKnownPos[0] - gx;
          const tz = g.lastKnownPos[1] - gz;
          const tDist = Math.hypot(tx, tz);
          if (tDist > 0.65) {
            const step = Math.min(tDist, g.speed * 1.15 * dt);
            const r = this.resolveCircleCollisions(
              gx + (tx / tDist) * step,
              gz + (tz / tDist) * step,
              0.38,
              cols,
            );
            g.rig.root.position.x = r.x;
            g.rig.root.position.z = r.z;
            const targetYaw = Math.atan2(tx, tz);
            let diff = targetYaw - g.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            g.yaw += diff * Math.min(1, dt * 6.5);
            g.rig.root.rotation.y = g.yaw;
            moveSpeed = g.speed * 1.15;
          } else {
            g.searchTimer = (g.searchTimer ?? 0) - dt;
            guardAnim = 'search';
            if ((g.searchTimer ?? 0) <= 0) {
              g.lastKnownPos = undefined;
            }
          }
        } else if (g.alertState === 'suspicious' && canSee) {
          const targetYaw = Math.atan2(toPx, toPz);
          let diff = targetYaw - g.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          g.yaw += diff * Math.min(1, dt * 5.0);
          g.rig.root.rotation.y = g.yaw;
          guardAnim = 'search';
        } else {
          // Normal patrol route
          const wp = g.waypoints[g.currentIndex];
          const dx = wp[0] - gx;
          const dz = wp[1] - gz;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.28) {
            g.waitTimer += dt;
            guardAnim = 'search';
            if (g.waitTimer > 1.35) {
              g.waitTimer = 0;
              g.currentIndex = (g.currentIndex + 1) % g.waypoints.length;
            }
          } else {
            const step = Math.min(dist, g.speed * dt);
            g.rig.root.position.x += (dx / dist) * step;
            g.rig.root.position.z += (dz / dist) * step;
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - g.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            g.yaw += diff * Math.min(1, dt * 6);
            g.rig.root.rotation.y = g.yaw;
            moveSpeed = g.speed;
          }
        }

        animateCharacter(g.rig, moveSpeed, false, this.elapsed + i, dt, guardAnim);

        if (g.rig.visionCone) {
          const mat = g.rig.visionCone.material as THREE.MeshBasicMaterial;
          if (g.alertState === 'alert') {
            mat.color.setHex(0xd9483b);
            mat.opacity = 0.28;
          } else if (g.alertState === 'investigate') {
            mat.color.setHex(0xe37e3c);
            mat.opacity = 0.24;
          } else if (g.alertState === 'suspicious') {
            mat.color.setHex(0xe3a041);
            mat.opacity = 0.2;
          } else {
            mat.color.setHex(0xc8a25a);
            mat.opacity = 0.13;
          }
        }
      }

      if (g.suspicion > highestSuspicion) highestSuspicion = g.suspicion;
      const rank = { patrol: 0, suspicious: 1, investigate: 2, alert: 3 };
      if (rank[g.alertState] > rank[highestAlert]) highestAlert = g.alertState;
    }

    if (
      Math.abs(highestSuspicion - this.lastSuspicion) > 0.02 ||
      highestAlert !== this.lastAlertState ||
      isHidden !== this.lastIsHidden
    ) {
      this.lastSuspicion = highestSuspicion;
      this.lastAlertState = highestAlert;
      this.lastIsHidden = isHidden;
      this.callbacks.onSuspicionChange(highestSuspicion, highestAlert, isHidden);
    }
  }

  private updateCamera(dt: number): void {
    if (!this.bundle) return;

    if (this.screenMode === 'menu' || this.screenMode === 'chapters' || this.screenMode === 'credits') {
      const drift = Math.sin(this.elapsed * 0.12) * 14;
      _camGoal.set(-18 + drift, 8.5 + Math.sin(this.elapsed * 0.18) * 1.6, -42);
      _lookGoal.set(2, -1.5, -24);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 1.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 1.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 1.5, dt);
      _currentLook.lerp(_lookGoal, Math.min(1, dt * 1.8));
      this.camera.lookAt(_currentLook);
      return;
    }

    if (this.screenMode === 'intro') {
      this.introProgress = Math.min(1, this.introProgress + dt * 0.24);
      const ease = this.introProgress * this.introProgress * (3 - 2 * this.introProgress);
      this.camera.position.lerpVectors(
        this.bundle.introCameraStart,
        this.bundle.introCameraEnd,
        ease,
      );
      _currentLook.lerpVectors(
        this.bundle.introCameraStartLook,
        this.bundle.introCameraEndLook,
        ease,
      );
      this.camera.lookAt(_currentLook);
      if (this.introProgress >= 1) this.callbacks.onIntroComplete();
      return;
    }

    if (this.screenMode === 'dialogue' && this.dialogueCamHint) {
      const px = this.player.root.position.x;
      const pz = this.player.root.position.z;
      const npc =
        this.dialogueCamHint === 'marcus'
          ? this.bundle.npcs['marcus']
          : this.dialogueCamHint === 'sarah'
            ? this.bundle.npcs['sarah']
            : null;
      if (npc) {
        _vec3A.copy(npc.root.position);
        _camGoal.set(_vec3A.x + 1.15, 1.68, _vec3A.z + 2.35);
        _lookGoal.set(_vec3A.x, 1.48, _vec3A.z);
      } else {
        _camGoal.set(px + Math.sin(this.camYaw) * 2.8, 1.85, pz + Math.cos(this.camYaw) * 2.8);
        _lookGoal.set(px, 1.42, pz);
      }
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 4.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 4.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 4.2, dt);
      _currentLook.lerp(_lookGoal, Math.min(1, dt * 5));
      this.camera.lookAt(_currentLook);
      return;
    }

    // Collision-aware third-person over-the-shoulder camera with pullback against interior walls & pillars
    const dist = this.settings.cameraDistance;
    const horizDist = Math.cos(this.camPitch) * dist;
    const vertDist = Math.sin(this.camPitch) * dist + (this.isCrouching ? 0.92 : 1.38);
    const shoulderOffset = 0.28;

    _vec3B.set(
      this.player.root.position.x + Math.cos(this.camYaw) * shoulderOffset + this.velX * 0.08,
      this.player.root.position.y + (this.isCrouching ? 1.05 : 1.38),
      this.player.root.position.z - Math.sin(this.camYaw) * shoulderOffset + this.velZ * 0.08,
    );

    const activeBounds =
      this.currentZone === 'underground' && this.bundle.undergroundBounds
        ? this.bundle.undergroundBounds
        : this.bundle.bounds;
    const activeColliders =
      this.currentZone === 'underground' && this.bundle.undergroundColliders
        ? this.bundle.undergroundColliders
        : this.bundle.colliders;

    const rawCamX = _vec3B.x + Math.sin(this.camYaw) * horizDist;
    const rawCamZ = _vec3B.z + Math.cos(this.camYaw) * horizDist;

    // Pull camera inward along ray if blocked by walls, pillars, or server racks
    let safeFrac = 1.0;
    for (let step = 1; step <= 8; step++) {
      const f = step / 8;
      const sx = _vec3B.x + (rawCamX - _vec3B.x) * f;
      const sz = _vec3B.z + (rawCamZ - _vec3B.z) * f;
      if (this.rayBlockedBySight(_vec3B.x, _vec3B.z, sx, sz, activeColliders, false)) {
        safeFrac = Math.max(0.28, (step - 1) / 8);
        break;
      }
    }

    _camGoal.set(
      THREE.MathUtils.clamp(
        _vec3B.x + (rawCamX - _vec3B.x) * safeFrac,
        activeBounds.minX - 0.1,
        activeBounds.maxX + 0.1,
      ),
      Math.max(1.15, vertDist),
      THREE.MathUtils.clamp(
        _vec3B.z + (rawCamZ - _vec3B.z) * safeFrac,
        activeBounds.minZ - 0.1,
        activeBounds.maxZ + 0.25,
      ),
    );

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 9.0, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 9.0, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 9.0, dt);

    _currentLook.lerp(_vec3B, Math.min(1, dt * 11));
    this.camera.lookAt(_currentLook);
  }

  public getPlayerTransform(): { position: [number, number, number]; yaw: number } {
    return {
      position: [
        this.player.root.position.x,
        this.player.root.position.y,
        this.player.root.position.z,
      ],
      yaw: this.player.root.rotation.y,
    };
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    this.resizeObserver.disconnect();
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('pointercancel', this.onPointerUp);
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    if (this.customDaniel) {
      this.customDaniel.dispose();
      this.customDaniel = null;
    }
    if (!this.proceduralDanielDisposed) {
      this.disposeProceduralDanielMeshes();
    }
    this.bundle?.cleanup();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
