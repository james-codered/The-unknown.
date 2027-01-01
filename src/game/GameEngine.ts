import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { ChapterId, GameSettings, InteractableMeta, ScreenMode } from '../types/game';
import { animateCharacter, CharacterRig, createCharacter } from './models';
import { BoxCollider, ChapterSceneBundle } from './sceneTypes';
import { buildChapter1 } from './scenes/buildChapter1';
import { buildChapter2 } from './scenes/buildChapter2';
import { buildChapter3 } from './scenes/buildChapter3';
import { AudioManager } from './audio';

const _vec3A = new THREE.Vector3();
const _vec3B = new THREE.Vector3();
const _camGoal = new THREE.Vector3();
const _lookGoal = new THREE.Vector3();
const _currentLook = new THREE.Vector3();

export interface EngineCallbacks {
  onNearbyInteractable: (item: InteractableMeta | null) => void;
  onSuspicionChange: (suspicion: number, alertState: 'patrol' | 'suspicious' | 'alert') => void;
  onCaught: () => void;
  onIntroComplete: () => void;
  onPlayerPositionSync: (pos: [number, number, number], yaw: number) => void;
  onInteractPressed: (item: InteractableMeta) => void;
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
  private touchCrouch = false;
  private isCrouching = false;

  // Camera state
  private camYaw = 0; // behind player looking -Z
  private camPitch = 0.28;
  private camDragging = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private dialogueCamHint: string | null = null;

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
  private lastAlertState: 'patrol' | 'suspicious' | 'alert' = 'patrol';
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
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();

    // Studio IBL reflections via RoomEnvironment on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.1,
      280,
    );

    // Daniel — persistent main protagonist across all 3 chapters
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
    const maxDpr = this.settings.graphics === 'high' ? 2 : this.settings.graphics === 'medium' ? 1.5 : 1;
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
    this.callbacks.onNearbyInteractable(null);
    this.callbacks.onSuspicionChange(0, 'patrol');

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

    const spawn = spawnOverride ?? (zone === 'underground' && this.bundle.undergroundSpawn ? this.bundle.undergroundSpawn : this.bundle.defaultSpawn);
    this.player.root.position.set(spawn[0], spawn[1], spawn[2]);
    this.player.root.rotation.y = yawOverride ?? Math.PI;
    this.camYaw = 0;
    this.camPitch = 0.28;
    this.isCrouching = false;

    this.camera.position.copy(this.bundle.introCameraStart);
    _currentLook.copy(this.bundle.introCameraStartLook);
    this.camera.lookAt(_currentLook);

    this.audio.setChapterMood(chapter);
    this.syncDoorAndMarkerStates();
  }

  public setZone(zone: 'main' | 'underground'): void {
    if (!this.bundle || !this.bundle.undergroundGroup) return;
    this.currentZone = zone;
    this.bundle.group.visible = zone === 'main';
    this.bundle.undergroundGroup.visible = zone === 'underground';

    const spawn =
      zone === 'underground' && this.bundle.undergroundSpawn
        ? this.bundle.undergroundSpawn
        : this.bundle.defaultSpawn;
    this.player.root.position.set(spawn[0], spawn[1], spawn[2]);
    this.player.root.rotation.y = Math.PI;
    this.camYaw = 0;
    this.audio.playElevatorHum();
    this.callbacks.onPlayerPositionSync([spawn[0], spawn[1], spawn[2]], Math.PI);
  }

  public setScreenMode(mode: ScreenMode): void {
    this.screenMode = mode;
    if (mode === 'intro') {
      this.introProgress = 0;
    }
    if (mode === 'playing') {
      this.dialogueCamHint = null;
    }
    if (mode === 'paused' || mode === 'menu') {
      this.keys.clear();
      this.touchMove.x = 0;
      this.touchMove.y = 0;
    }
  }

  public setFlags(flags: Record<string, boolean>): void {
    this.flags = flags;
    this.syncDoorAndMarkerStates();
  }

  public setDialogueCamera(hint: string | null): void {
    this.dialogueCamHint = hint;
  }

  public setAlarmActive(active: boolean): void {
    this.alarmActive = active;
    if (active) {
      this.audio.playSecurityAlarm();
    } else {
      this.audio.stopAlarm();
    }
  }

  public updateSettings(settings: GameSettings): void {
    const prevGraphics = this.settings.graphics;
    this.settings = settings;
    this.applyPixelRatio();
    this.renderer.shadowMap.enabled = !this.isSoftwareGl && settings.graphics !== 'low';
    this.audio.updateSettings(settings);
    if (prevGraphics !== settings.graphics && this.bundle) {
      // Refresh chapter lighting/particles only when quality preset changes
      const pos: [number, number, number] = [
        this.player.root.position.x,
        this.player.root.position.y,
        this.player.root.position.z,
      ];
      this.loadChapter(this.currentChapter, this.currentZone, pos, this.player.root.rotation.y);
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
    this.touchCrouch = this.isCrouching;
  }

  public rotateCameraBy(dx: number, dy: number): void {
    const sens = this.settings.cameraSensitivity * 0.0055;
    this.camYaw -= dx * sens;
    const signY = this.settings.invertCameraY ? -1 : 1;
    this.camPitch = THREE.MathUtils.clamp(this.camPitch + dy * sens * signY, 0.08, 0.85);
  }

  public triggerInteract(): void {
    if (this.screenMode !== 'playing' || !this.bundle || !this.nearbyId) return;
    const item = this.bundle.interactables.find((i) => i.id === this.nearbyId);
    if (item) {
      this.callbacks.onInteractPressed(item);
    }
  }

  public resetGuardsForCheckpoint(): void {
    if (!this.bundle) return;
    this.bundle.guards.forEach((g) => {
      g.suspicion = 0;
      g.alertState = 'patrol';
      const wp = g.waypoints[0];
      g.rig.root.position.set(wp[0], 0, wp[1]);
      g.currentIndex = 1 % g.waypoints.length;
    });
    this.alarmActive = false;
    this.audio.stopAlarm();
    this.callbacks.onSuspicionChange(0, 'patrol');
  }

  private syncDoorAndMarkerStates(): void {
    if (!this.bundle) return;

    // Chapter 1 exit door
    if (this.flags['ch1_door_open'] && this.bundle.lockedDoors['ch1_door']) {
      this.bundle.lockedDoors['ch1_door'].isOpen = true;
    }

    // Chapter 2 records room steel door
    if (this.flags['records_unlocked'] && this.bundle.lockedDoors['ch2_records_door']) {
      const door = this.bundle.lockedDoors['ch2_records_door'];
      door.isOpen = true;
      const col = this.bundle.colliders.find((c) => c.id === door.colliderId);
      if (col) col.active = false;
    }

    // Toggle interactable markers based on flags & zone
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
      }
    }
  };

  private onKeyUp = (e: KeyboardEvent): void => {
    this.keys.delete(e.code);
  };

  private onPointerDown = (e: PointerEvent): void => {
    this.audio.unlock();
    if (this.screenMode !== 'playing') return;
    if (e.button === 0 || e.pointerType === 'touch') {
      this.camDragging = true;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    }
  };

  private onPointerMove = (e: PointerEvent): void => {
    if (!this.camDragging || this.screenMode !== 'playing') return;
    const dx = e.clientX - this.lastPointerX;
    const dy = e.clientY - this.lastPointerY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.rotateCameraBy(dx, dy);
  };

  private onPointerUp = (): void => {
    this.camDragging = false;
  };

  private onWheel = (e: WheelEvent): void => {
    if (this.screenMode !== 'playing') return;
    this.settings.cameraDistance = THREE.MathUtils.clamp(
      this.settings.cameraDistance + e.deltaY * 0.0025,
      3.4,
      7.4,
    );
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
    const dt = Math.min(0.06, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    if (this.bundle) {
      this.updateAmbientWorld(dt);
      this.updatePlayer(dt);
      this.updateGuards(dt);
      this.updateCamera(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private updateAmbientWorld(dt: number): void {
    if (!this.bundle) return;

    // Moving vehicles in Aster City
    for (let i = 0; i < this.bundle.vehicles.length; i++) {
      const v = this.bundle.vehicles[i];
      v.mesh.position[v.axis] += v.speed * dt;
      if (v.speed > 0 && v.mesh.position[v.axis] > v.max) v.mesh.position[v.axis] = v.min;
      if (v.speed < 0 && v.mesh.position[v.axis] < v.min) v.mesh.position[v.axis] = v.max;
    }

    // Walking pedestrians
    for (let i = 0; i < this.bundle.pedestrians.length; i++) {
      const p = this.bundle.pedestrians[i];
      p.rig.root.position[p.axis] += p.speed * dt;
      if (p.speed > 0 && p.rig.root.position[p.axis] > p.max) p.rig.root.position[p.axis] = p.min;
      if (p.speed < 0 && p.rig.root.position[p.axis] < p.min) p.rig.root.position[p.axis] = p.max;
      animateCharacter(p.rig, Math.abs(p.speed), false, this.elapsed + p.phase, dt);
    }

    // Flickering fluorescent station lights
    for (let i = 0; i < this.bundle.flickerLights.length; i++) {
      const fl = this.bundle.flickerLights[i];
      const wave = Math.sin(this.elapsed * 9.5 + fl.phase) * Math.sin(this.elapsed * 23.0 + fl.phase);
      fl.light.intensity = wave > 0.72 ? fl.baseIntensity * 0.25 : fl.baseIntensity;
    }

    // Security lockdown crimson/amber sweep in Chapter 3 finale
    if (this.alarmActive && this.bundle.alarmLights.length > 0) {
      const pulse = 0.5 + 0.5 * Math.sin(this.elapsed * 7.2);
      this.bundle.alarmLights.forEach((l) => {
        l.color.setRGB(0.88, 0.16 + 0.14 * pulse, 0.1);
        l.intensity = 5.5 + pulse * 8.5;
      });
    }

    // Subtle floating dust motes
    if (this.bundle.dustPoints) {
      const pos = this.bundle.dustPoints.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        let y = pos.getY(i) - 0.08 * dt;
        if (y < 0.3) y = 4.9;
        pos.setY(i, y);
      }
      pos.needsUpdate = true;
    }

    // Ambient rain streaks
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

    // Smooth door opening animations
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

    // Subtle bobbing of golden interaction markers
    this.bundle.interactMarkers.forEach((marker, id) => {
      if (!marker.visible) return;
      marker.rotation.y += dt * 1.4;
      marker.scale.setScalar(id === this.nearbyId ? 1.25 : 0.85);
    });

    // Idle NPC breathing
    Object.values(this.bundle.npcs).forEach((npc) => {
      animateCharacter(npc, 0, false, this.elapsed + 1.2, dt);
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

    const baseSpeed = this.isCrouching ? 2.1 : sprinting ? 5.2 : 3.35;
    let actualSpeed = 0;

    if (len > 0.08 && this.screenMode === 'playing') {
      const nx = moveX / Math.max(1, len);
      const nz = moveZ / Math.max(1, len);

      // Move relative to camera horizontal yaw
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      const worldX = nx * cosY + nz * sinY;
      const worldZ = -nx * sinY + nz * cosY;

      const nextX = this.player.root.position.x + worldX * baseSpeed * dt;
      const nextZ = this.player.root.position.z + worldZ * baseSpeed * dt;

      const activeColliders =
        this.currentZone === 'underground' && this.bundle.undergroundColliders
          ? this.bundle.undergroundColliders
          : this.bundle.colliders;
      const activeBounds =
        this.currentZone === 'underground' && this.bundle.undergroundBounds
          ? this.bundle.undergroundBounds
          : this.bundle.bounds;

      if (!this.hitsCollider(nextX, this.player.root.position.z, 0.36, activeColliders)) {
        this.player.root.position.x = THREE.MathUtils.clamp(nextX, activeBounds.minX, activeBounds.maxX);
      }
      if (!this.hitsCollider(this.player.root.position.x, nextZ, 0.36, activeColliders)) {
        this.player.root.position.z = THREE.MathUtils.clamp(nextZ, activeBounds.minZ, activeBounds.maxZ);
      }

      const targetYaw = Math.atan2(worldX, worldZ);
      let diff = targetYaw - this.player.root.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.player.root.rotation.y += diff * Math.min(1, dt * 11);

      actualSpeed = baseSpeed;
      this.stepAccum += dt * (sprinting ? 1.55 : this.isCrouching ? 0.65 : 1.0);
      if (this.stepAccum > 0.44) {
        this.stepAccum = 0;
        this.audio.playFootstep(this.bundle.surface, sprinting);
      }

      this.syncTimer += dt;
      if (this.syncTimer > 1.2) {
        this.syncTimer = 0;
        this.callbacks.onPlayerPositionSync(
          [
            this.player.root.position.x,
            this.player.root.position.y,
            this.player.root.position.z,
          ],
          this.player.root.rotation.y,
        );
      }
    }

    animateCharacter(this.player, actualSpeed, this.isCrouching, this.elapsed, dt);

    // Check closest interactable in active zone
    if (this.screenMode === 'playing') {
      let closest: InteractableMeta | null = null;
      let bestDist = Infinity;
      const px = this.player.root.position.x;
      const pz = this.player.root.position.z;

      for (let i = 0; i < this.bundle.interactables.length; i++) {
        const it = this.bundle.interactables[i];
        // Zone filtering for Chapter 3
        if (this.currentChapter === 3) {
          const isUnderItem = it.id === 'ch3_terminal' || it.id === 'ch3_subject_file';
          if (this.currentZone === 'underground' && !isUnderItem) continue;
          if (this.currentZone === 'main' && isUnderItem) continue;
        }
        if (it.requiresFlag && !this.flags[it.requiresFlag]) continue;
        if (it.hiddenAfterFlag && this.flags[it.hiddenAfterFlag]) continue;

        const d = Math.hypot(px - it.position[0], pz - it.position[2]);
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

  private updateGuards(dt: number): void {
    if (!this.bundle || this.bundle.guards.length === 0) return;

    const px = this.player.root.position.x;
    const pz = this.player.root.position.z;
    const difficultyMul =
      this.settings.difficulty === 'story' ? 0.55 : this.settings.difficulty === 'tense' ? 1.45 : 1.0;

    let highestSuspicion = 0;
    let highestAlert: 'patrol' | 'suspicious' | 'alert' = 'patrol';

    for (let i = 0; i < this.bundle.guards.length; i++) {
      const g = this.bundle.guards[i];
      if (g.zone !== this.currentZone) continue;

      if (this.screenMode === 'playing' && !this.alarmActive) {
        // Patrol movement along waypoints
        const wp = g.waypoints[g.currentIndex];
        const dx = wp[0] - g.rig.root.position.x;
        const dz = wp[1] - g.rig.root.position.z;
        const dist = Math.hypot(dx, dz);

        if (dist < 0.28) {
          g.waitTimer += dt;
          animateCharacter(g.rig, 0, false, this.elapsed + i, dt);
          if (g.waitTimer > 1.2) {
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
          animateCharacter(g.rig, g.speed, false, this.elapsed + i, dt);
        }

        // Vision cone line-of-sight detection
        const toPx = px - g.rig.root.position.x;
        const toPz = pz - g.rig.root.position.z;
        const pDist = Math.hypot(toPx, toPz);
        let canSee = false;

        const maxRange = this.isCrouching ? 5.6 : 7.4;
        if (pDist < maxRange) {
          const fwdX = Math.sin(g.yaw);
          const fwdZ = Math.cos(g.yaw);
          const dot = (toPx * fwdX + toPz * fwdZ) / Math.max(0.001, pDist);
          if (dot > 0.72) {
            const cols =
              this.currentZone === 'underground' && this.bundle.undergroundColliders
                ? this.bundle.undergroundColliders
                : this.bundle.colliders;
            canSee = !this.segmentBlocked(g.rig.root.position.x, g.rig.root.position.z, px, pz, cols);
          }
        }

        if (canSee) {
          const rate = (this.isCrouching ? 0.52 : 0.92) * difficultyMul * (1.2 - pDist / maxRange);
          g.suspicion = Math.min(1, g.suspicion + Math.max(0.28, rate) * dt);
        } else {
          g.suspicion = Math.max(0, g.suspicion - 0.35 * dt);
        }

        if (g.suspicion >= 0.99) {
          g.alertState = 'alert';
          this.callbacks.onCaught();
        } else if (g.suspicion > 0.18) {
          g.alertState = 'suspicious';
        } else {
          g.alertState = 'patrol';
        }

        // Visual cone color feedback
        if (g.rig.visionCone) {
          const mat = g.rig.visionCone.material as THREE.MeshBasicMaterial;
          if (g.alertState === 'alert') {
            mat.color.setHex(0xd9483b);
            mat.opacity = 0.28;
          } else if (g.alertState === 'suspicious') {
            mat.color.setHex(0xe3a041);
            mat.opacity = 0.22;
          } else {
            mat.color.setHex(0xc8a25a);
            mat.opacity = 0.13;
          }
        }
      }

      if (g.suspicion > highestSuspicion) highestSuspicion = g.suspicion;
      if (g.alertState === 'alert') highestAlert = 'alert';
      else if (g.alertState === 'suspicious' && highestAlert !== 'alert') highestAlert = 'suspicious';
    }

    if (Math.abs(highestSuspicion - this.lastSuspicion) > 0.02 || highestAlert !== this.lastAlertState) {
      this.lastSuspicion = highestSuspicion;
      this.lastAlertState = highestAlert;
      this.callbacks.onSuspicionChange(highestSuspicion, highestAlert);
    }
  }

  private hitsCollider(x: number, z: number, radius: number, cols: BoxCollider[]): boolean {
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.active === false) continue;
      if (
        x + radius > c.minX &&
        x - radius < c.maxX &&
        z + radius > c.minZ &&
        z - radius < c.maxZ
      ) {
        return true;
      }
    }
    return false;
  }

  private segmentBlocked(
    ax: number,
    az: number,
    bx: number,
    bz: number,
    cols: BoxCollider[],
  ): boolean {
    const steps = 8;
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const sx = ax + (bx - ax) * t;
      const sz = az + (bz - az) * t;
      for (let i = 0; i < cols.length; i++) {
        const c = cols[i];
        if (c.active === false) continue;
        if (sx > c.minX && sx < c.maxX && sz > c.minZ && sz < c.maxZ) {
          return true;
        }
      }
    }
    return false;
  }

  private updateCamera(dt: number): void {
    if (!this.bundle) return;

    if (this.screenMode === 'menu' || this.screenMode === 'chapters' || this.screenMode === 'credits') {
      // Sweeping live Aster City cinematic showcase behind main menu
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
      if (this.introProgress >= 1) {
        this.callbacks.onIntroComplete();
      }
      return;
    }

    // Dialogue cinematic framing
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

    // Smooth collision-aware third-person follow camera
    const dist = this.settings.cameraDistance;
    const horizDist = Math.cos(this.camPitch) * dist;
    const vertDist = Math.sin(this.camPitch) * dist + (this.isCrouching ? 0.95 : 1.4);

    _vec3B.set(
      this.player.root.position.x,
      this.player.root.position.y + (this.isCrouching ? 1.05 : 1.38),
      this.player.root.position.z,
    );

    const activeBounds =
      this.currentZone === 'underground' && this.bundle.undergroundBounds
        ? this.bundle.undergroundBounds
        : this.bundle.bounds;

    _camGoal.set(
      THREE.MathUtils.clamp(
        _vec3B.x + Math.sin(this.camYaw) * horizDist,
        activeBounds.minX - 0.1,
        activeBounds.maxX + 0.1,
      ),
      Math.max(1.2, vertDist),
      THREE.MathUtils.clamp(
        _vec3B.z + Math.cos(this.camYaw) * horizDist,
        activeBounds.minZ - 0.1,
        activeBounds.maxZ + 0.25,
      ),
    );

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _camGoal.x, 8.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _camGoal.y, 8.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _camGoal.z, 8.5, dt);

    _currentLook.lerp(_vec3B, Math.min(1, dt * 10));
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
    this.renderer.domElement.removeEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.removeEventListener('wheel', this.onWheel);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.onContextLost);
    this.bundle?.cleanup();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
