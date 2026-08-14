import {
  createSystem,
  Vector3,
  Color,
  Mesh,
  SphereGeometry,
  MeshBasicMaterial,
  PointLight,
  ConeGeometry,
  Group,
  AdditiveBlending,
} from '@iwsdk/core';
import { Insect } from './components.js';

// Insect types
export const INSECT_FIREFLY = 0;
export const INSECT_BUTTERFLY = 1;
export const INSECT_DRAGONFLY = 2;
export const INSECT_PHOENIX = 3;

interface InsectVisual {
  group: Group;
  light: PointLight;
  wings?: Mesh[];
}

export class InsectSystem extends createSystem(
  { insects: { required: [Insect] } },
) {
  private visuals: WeakMap<object, InsectVisual> = new WeakMap();
  private tempVec = new Vector3();
  private spawnArea = 8;

  private insectConfigs = [
    { color: 0xffee44, speed: 1.2, points: 10, name: 'Firefly', emissive: 0xffee44 },
    { color: 0x8844ff, speed: 1.8, points: 25, name: 'Butterfly', emissive: 0x8844ff },
    { color: 0x00ff88, speed: 2.5, points: 50, name: 'Dragonfly', emissive: 0x00ff88 },
    { color: 0xff4400, speed: 1.5, points: 100, name: 'Phoenix Moth', emissive: 0xff6622 },
  ];

  init() {
    this.queries.insects.subscribe('qualify', (entity) => {
      this.createVisual(entity);
    });
    this.queries.insects.subscribe('disqualify', (entity) => {
      this.removeVisual(entity);
    });
  }

  private createVisual(entity: any) {
    const type = entity.getValue(Insect, 'type') as number;
    const config = this.insectConfigs[type] || this.insectConfigs[0];
    const group = new Group();

    // Body
    const bodyGeo = new SphereGeometry(type === 3 ? 0.12 : 0.06 + type * 0.015, 6, 4);
    const bodyMat = new MeshBasicMaterial({
      color: config.color,
      transparent: true,
      opacity: 0.9,
    });
    const body = new Mesh(bodyGeo, bodyMat);
    group.add(body);

    // Glow sphere
    const glowGeo = new SphereGeometry(type === 3 ? 0.2 : 0.1 + type * 0.02, 8, 6);
    const glowMat = new MeshBasicMaterial({
      color: config.color,
      transparent: true,
      opacity: 0.3,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    const glow = new Mesh(glowGeo, glowMat);
    group.add(glow);

    const wings: Mesh[] = [];
    if (type === INSECT_BUTTERFLY || type === INSECT_PHOENIX) {
      // Butterfly/Phoenix wings
      const wingGeo = new ConeGeometry(0.12 + type * 0.02, 0.15, 4);
      const wingMat = new MeshBasicMaterial({
        color: config.color,
        transparent: true,
        opacity: 0.6,
        side: 2,
      });
      const leftWing = new Mesh(wingGeo, wingMat);
      leftWing.position.set(-0.08, 0, 0);
      leftWing.rotation.z = Math.PI / 4;
      group.add(leftWing);
      wings.push(leftWing);

      const rightWing = new Mesh(wingGeo, wingMat.clone());
      rightWing.position.set(0.08, 0, 0);
      rightWing.rotation.z = -Math.PI / 4;
      group.add(rightWing);
      wings.push(rightWing);
    } else if (type === INSECT_DRAGONFLY) {
      // Dragonfly elongated wings
      const wingGeo = new ConeGeometry(0.06, 0.2, 3);
      const wingMat = new MeshBasicMaterial({
        color: config.color,
        transparent: true,
        opacity: 0.4,
        side: 2,
      });
      for (let i = 0; i < 4; i++) {
        const wing = new Mesh(wingGeo, wingMat.clone());
        const side = i < 2 ? -1 : 1;
        const offset = i % 2 === 0 ? 0.03 : -0.03;
        wing.position.set(side * 0.07, 0, offset);
        wing.rotation.z = side * Math.PI / 5;
        group.add(wing);
        wings.push(wing);
      }
    }

    // Point light
    const light = new PointLight(config.color, 0.5, 3);
    group.add(light);

    // Position from entity
    const px = entity.getValue(Insect, 'targetX') as number;
    const py = entity.getValue(Insect, 'targetY') as number;
    const pz = entity.getValue(Insect, 'targetZ') as number;
    group.position.set(px, py, pz);

    this.world.scene.add(group);
    this.visuals.set(entity, { group, light, wings });
  }

  private removeVisual(entity: any) {
    const visual = this.visuals.get(entity);
    if (visual) {
      this.world.scene.remove(visual.group);
      this.visuals.delete(entity);
    }
  }

  update(delta: number, time: number) {
    for (const entity of this.queries.insects.entities) {
      const alive = entity.getValue(Insect, 'alive');
      if (!alive) continue;

      const visual = this.visuals.get(entity);
      if (!visual) continue;

      const type = entity.getValue(Insect, 'type') as number;
      const speed = entity.getValue(Insect, 'speed') as number;
      const wobble = entity.getValue(Insect, 'wobbleOffset') as number;
      const targetX = entity.getValue(Insect, 'targetX') as number;
      const targetY = entity.getValue(Insect, 'targetY') as number;
      const targetZ = entity.getValue(Insect, 'targetZ') as number;

      // Move toward target
      this.tempVec.set(targetX, targetY, targetZ);
      const pos = visual.group.position;
      const dx = this.tempVec.x - pos.x;
      const dy = this.tempVec.y - pos.y;
      const dz = this.tempVec.z - pos.z;
      const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);

      if (dist > 0.1) {
        const moveSpeed = speed * delta;
        pos.x += (dx / dist) * moveSpeed;
        pos.y += (dy / dist) * moveSpeed;
        pos.z += (dz / dist) * moveSpeed;
      }

      // Check if reached target — pick new one
      let changeTimer = entity.getValue(Insect, 'changeTimer') as number;
      changeTimer -= delta;
      if (changeTimer <= 0 || dist < 0.15) {
        // New random target within spawn area
        entity.setValue(Insect, 'targetX', (Math.random() - 0.5) * this.spawnArea * 2);
        entity.setValue(Insect, 'targetY', 0.5 + Math.random() * 3);
        entity.setValue(Insect, 'targetZ', (Math.random() - 0.5) * this.spawnArea * 2);
        entity.setValue(Insect, 'changeTimer', 2 + Math.random() * 3);
      } else {
        entity.setValue(Insect, 'changeTimer', changeTimer);
      }

      // Wobble animation
      pos.y += Math.sin(time * 3 + wobble) * 0.003;

      // Wing animation
      if (visual.wings) {
        for (let i = 0; i < visual.wings.length; i++) {
          const wing = visual.wings[i];
          const side = i % 2 === 0 ? 1 : -1;
          const wingSpeed = type === INSECT_DRAGONFLY ? 15 : 6;
          wing.rotation.z = side * (Math.PI / 5 + Math.sin(time * wingSpeed + wobble) * 0.4);
        }
      }

      // Glow pulsing
      const pulse = 0.4 + 0.2 * Math.sin(time * 4 + wobble);
      visual.light.intensity = pulse;

      // Phoenix moth teleport behavior
      if (type === INSECT_PHOENIX && Math.random() < 0.002) {
        const newX = (Math.random() - 0.5) * this.spawnArea * 2;
        const newY = 0.8 + Math.random() * 2.5;
        const newZ = (Math.random() - 0.5) * this.spawnArea * 2;
        pos.set(newX, newY, newZ);
        entity.setValue(Insect, 'targetX', newX + (Math.random() - 0.5) * 2);
        entity.setValue(Insect, 'targetY', newY + (Math.random() - 0.5));
        entity.setValue(Insect, 'targetZ', newZ + (Math.random() - 0.5) * 2);
      }
    }
  }

  getVisualPosition(entity: any): Vector3 | null {
    const visual = this.visuals.get(entity);
    return visual ? visual.group.position : null;
  }
}
