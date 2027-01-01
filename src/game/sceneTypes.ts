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

export interface GuardPatrol {
  id: string;
  rig: CharacterRig;
  waypoints: Array<[number, number]>;
  currentIndex: number;
  waitTimer: number;
  speed: number;
  yaw: number;
  suspicion: number; // 0..1
  alertState: 'patrol' | 'suspicious' | 'alert';
  zone: 'main' | 'underground';
}

export interface ChapterSceneBundle {
  group: THREE.Group;
  undergroundGroup?: THREE.Group;
  interactables: InteractableMeta[];
  colliders: BoxCollider[];
  undergroundColliders?: BoxCollider[];
  interactMarkers: Map<string, THREE.Object3D>;
  npcs: Record<string, CharacterRig>;
  vehicles: MovingVehicle[];
  pedestrians: WalkingPedestrian[];
  guards: GuardPatrol[];
  flickerLights: Array<{ light: THREE.PointLight; baseIntensity: number; phase: number }>;
  alarmLights: THREE.PointLight[];
  dustPoints?: THREE.Points;
  rainLines?: THREE.LineSegments;
  lockedDoors: Record<string, { mesh: THREE.Object3D; colliderId: string; openTargetY?: number; openTargetX?: number; openRotY?: number; isOpen: boolean }>;
  surface: 'wood' | 'concrete' | 'marble';
  defaultSpawn: [number, number, number];
  undergroundSpawn?: [number, number, number];
  introCameraStart: THREE.Vector3;
  introCameraStartLook: THREE.Vector3;
  introCameraEnd: THREE.Vector3;
  introCameraEndLook: THREE.Vector3;
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  undergroundBounds?: { minX: number; maxX: number; minZ: number; maxZ: number };
  cleanup: () => void;
}
