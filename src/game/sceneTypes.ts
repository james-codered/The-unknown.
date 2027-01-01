import * as THREE from 'three';
import { InteractableMeta } from '../types/game';
import { CharacterRig } from './models';

export interface BoxCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  active?: boolean;
  id?: string;
  blocksCamera?: boolean;
  blocksSight?: boolean;
}

export interface CoverZone {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  zone: 'main' | 'underground';
}

export interface MovingVehicle {
  mesh: THREE.Group;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
}

export interface WalkingPedestrian {
  rig: CharacterRig;
  axis: 'x' | 'z';
  min: number;
  max: number;
  speed: number;
  phase: number;
}

export interface NpcAutonomousRoute {
  npcId: string;
  waypoints: Array<[number, number]>;
  currentIndex: number;
  waitTimer: number;
  speed: number;
}

export type GuardAlertState = 'patrol' | 'suspicious' | 'investigate' | 'alert';

export interface GuardPatrol {
  id: string;
  rig: CharacterRig;
  waypoints: Array<[number, number]>;
  currentIndex: number;
  waitTimer: number;
  speed: number;
  yaw: number;
  suspicion: number; // 0..1
  alertState: GuardAlertState;
  zone: 'main' | 'underground';
  lastKnownPos?: [number, number];
  searchTimer?: number;
  baseYaw?: number;
}

export interface SecurityCameraUnit {
  id: string;
  pivot: THREE.Group;
  visionCone: THREE.Mesh;
  baseYaw: number;
  sweepAngle: number;
  sweepSpeed: number;
  range: number;
  phase: number;
  zone: 'main' | 'underground';
  suspicion: number;
}

export interface ChapterSceneBundle {
  group: THREE.Group;
  undergroundGroup?: THREE.Group;
  interactables: InteractableMeta[];
  colliders: BoxCollider[];
  undergroundColliders?: BoxCollider[];
  coverZones?: CoverZone[];
  interactMarkers: Map<string, THREE.Object3D>;
  pickupMeshes: Map<string, THREE.Object3D>;
  npcs: Record<string, CharacterRig>;
  npcRoutes: NpcAutonomousRoute[];
  vehicles: MovingVehicle[];
  pedestrians: WalkingPedestrian[];
  guards: GuardPatrol[];
  securityCameras: SecurityCameraUnit[];
  flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }>;
  alarmLights: THREE.PointLight[];
  elevatorDoors?: { left: THREE.Object3D; right: THREE.Object3D; isOpen: boolean };
  dustPoints?: THREE.Points;
  rainLines?: THREE.LineSegments;
  lockedDoors: Record<
    string,
    {
      mesh: THREE.Object3D;
      colliderId: string;
      openTargetY?: number;
      openTargetX?: number;
      openRotY?: number;
      isOpen: boolean;
    }
  >;
  surface: 'wood' | 'concrete' | 'marble';
  defaultSpawn: [number, number, number];
  undergroundSpawn?: [number, number, number];
  getGroundHeightAt: (x: number, z: number, zone: 'main' | 'underground') => number;
  introCameraStart: THREE.Vector3;
  introCameraStartLook: THREE.Vector3;
  introCameraEnd: THREE.Vector3;
  introCameraEndLook: THREE.Vector3;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  undergroundBounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  cleanup: () => void;
}
