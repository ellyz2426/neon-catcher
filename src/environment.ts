import {
  createSystem,
  Vector3,
  Color,
  Mesh,
  SphereGeometry,
  MeshBasicMaterial,
  PointLight,
  PlaneGeometry,
  MeshStandardMaterial,
  CylinderGeometry,
  TorusGeometry,
  Group,
  BoxGeometry,
  ConeGeometry,
  AdditiveBlending,
  DoubleSide,
  FogExp2,
  BufferGeometry,
  Float32BufferAttribute,
  Points,
  PointsMaterial,
} from '@iwsdk/core';

export class EnvironmentSystem extends createSystem({}) {
  private particles!: Points;
  private particlePositions!: Float32Array;
  private particleVelocities!: Float32Array;
  private particleCount = 600;
  private glowFlowers: { mesh: Mesh; baseIntensity: number; light: PointLight; offset: number }[] = [];
  private mushrooms: { mesh: Group; light: PointLight; offset: number }[] = [];

  init() {
    const scene = this.world.scene;

    // Dark foggy atmosphere
    scene.fog = new FogExp2(0x010503, 0.04);

    // Ground — dark mossy earth
    const groundGeo = new PlaneGeometry(40, 40);
    const groundMat = new MeshStandardMaterial({
      color: 0x0a1a0f,
      roughness: 0.95,
      metalness: 0.0,
    });
    const ground = new Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    // Subtle grid lines on ground
    const gridGeo = new PlaneGeometry(40, 40, 40, 40);
    const gridMat = new MeshBasicMaterial({
      color: 0x00ff8c,
      wireframe: true,
      transparent: true,
      opacity: 0.04,
    });
    const grid = new Mesh(gridGeo, gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.y = 0.01;
    scene.add(grid);

    // Trees — dark silhouettes with bioluminescent accents
    const treeMat = new MeshStandardMaterial({ color: 0x0a1510, roughness: 0.9 });
    const trunkGeo = new CylinderGeometry(0.15, 0.25, 4, 8);
    const canopyGeo = new SphereGeometry(1.5, 8, 6);

    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      const radius = 8 + Math.random() * 6;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;

      const trunk = new Mesh(trunkGeo, treeMat);
      trunk.position.set(x, 2, z);
      scene.add(trunk);

      const canopy = new Mesh(canopyGeo, new MeshStandardMaterial({
        color: 0x0a2015,
        roughness: 0.85,
        transparent: true,
        opacity: 0.9,
      }));
      canopy.position.set(x, 4.5, z);
      canopy.scale.set(0.8 + Math.random() * 0.6, 0.6 + Math.random() * 0.4, 0.8 + Math.random() * 0.6);
      scene.add(canopy);
    }

    // Glowing flowers scattered around
    const flowerColors = [0x00ff8c, 0xff00cc, 0x00ccff, 0xffcc00, 0xff6600, 0x8800ff];
    for (let i = 0; i < 18; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 2 + Math.random() * 7;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const color = flowerColors[i % flowerColors.length];

      // Flower head
      const petalGeo = new SphereGeometry(0.12, 6, 4);
      const petalMat = new MeshBasicMaterial({ color, transparent: true, opacity: 0.8 });
      const flower = new Mesh(petalGeo, petalMat);
      flower.position.set(x, 0.25 + Math.random() * 0.15, z);
      scene.add(flower);

      // Stem
      const stemGeo = new CylinderGeometry(0.02, 0.02, 0.25, 4);
      const stemMat = new MeshStandardMaterial({ color: 0x115533 });
      const stem = new Mesh(stemGeo, stemMat);
      stem.position.set(x, 0.12, z);
      scene.add(stem);

      // Glow light
      const light = new PointLight(color, 0.3, 3);
      light.position.set(x, 0.3, z);
      scene.add(light);

      this.glowFlowers.push({ mesh: flower, baseIntensity: 0.3, light, offset: Math.random() * Math.PI * 2 });
    }

    // Bioluminescent mushrooms
    const mushColors = [0x00ff8c, 0x00ccff, 0x8800ff, 0xff00cc];
    for (let i = 0; i < 10; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 1.5 + Math.random() * 8;
      const x = Math.cos(angle) * radius;
      const z = Math.sin(angle) * radius;
      const color = mushColors[i % mushColors.length];

      const group = new Group();
      group.position.set(x, 0, z);

      // Stem
      const mStemGeo = new CylinderGeometry(0.04, 0.06, 0.2, 6);
      const mStemMat = new MeshStandardMaterial({ color: 0x334433 });
      const mStem = new Mesh(mStemGeo, mStemMat);
      mStem.position.y = 0.1;
      group.add(mStem);

      // Cap
      const capGeo = new SphereGeometry(0.12, 8, 4, 0, Math.PI * 2, 0, Math.PI / 2);
      const capMat = new MeshBasicMaterial({ color, transparent: true, opacity: 0.7 });
      const cap = new Mesh(capGeo, capMat);
      cap.position.y = 0.2;
      group.add(cap);

      scene.add(group);

      const mLight = new PointLight(color, 0.2, 2);
      mLight.position.set(x, 0.25, z);
      scene.add(mLight);

      this.mushrooms.push({ mesh: group, light: mLight, offset: Math.random() * Math.PI * 2 });
    }

    // Rocks
    const rockMat = new MeshStandardMaterial({ color: 0x1a2a1f, roughness: 0.95 });
    for (let i = 0; i < 8; i++) {
      const angle = Math.random() * Math.PI * 2;
      const radius = 3 + Math.random() * 8;
      const rockGeo = new BoxGeometry(
        0.3 + Math.random() * 0.5,
        0.2 + Math.random() * 0.3,
        0.3 + Math.random() * 0.5,
      );
      const rock = new Mesh(rockGeo, rockMat);
      rock.position.set(
        Math.cos(angle) * radius,
        0.1 + Math.random() * 0.1,
        Math.sin(angle) * radius,
      );
      rock.rotation.set(
        Math.random() * 0.3,
        Math.random() * Math.PI,
        Math.random() * 0.3,
      );
      scene.add(rock);
    }

    // Ambient floating particles (spores/pollen)
    this.particlePositions = new Float32Array(this.particleCount * 3);
    this.particleVelocities = new Float32Array(this.particleCount * 3);
    const particleColors = new Float32Array(this.particleCount * 3);

    for (let i = 0; i < this.particleCount; i++) {
      const i3 = i * 3;
      this.particlePositions[i3] = (Math.random() - 0.5) * 20;
      this.particlePositions[i3 + 1] = 0.3 + Math.random() * 4;
      this.particlePositions[i3 + 2] = (Math.random() - 0.5) * 20;

      this.particleVelocities[i3] = (Math.random() - 0.5) * 0.1;
      this.particleVelocities[i3 + 1] = (Math.random() - 0.5) * 0.05;
      this.particleVelocities[i3 + 2] = (Math.random() - 0.5) * 0.1;

      const c = new Color().setHSL(0.3 + Math.random() * 0.2, 0.8, 0.5 + Math.random() * 0.3);
      particleColors[i3] = c.r;
      particleColors[i3 + 1] = c.g;
      particleColors[i3 + 2] = c.b;
    }

    const particleGeo = new BufferGeometry();
    particleGeo.setAttribute('position', new Float32BufferAttribute(this.particlePositions, 3));
    particleGeo.setAttribute('color', new Float32BufferAttribute(particleColors, 3));

    const particleMat = new PointsMaterial({
      size: 0.04,
      transparent: true,
      opacity: 0.6,
      blending: AdditiveBlending,
      vertexColors: true,
      depthWrite: false,
    });

    this.particles = new Points(particleGeo, particleMat);
    scene.add(this.particles);

    // Ambient light — very dim
    const ambientColor = 0x0a1510;
    const ambient = new PointLight(ambientColor, 0.5, 50);
    ambient.position.set(0, 8, 0);
    scene.add(ambient);

    // Moonlight from above
    const moonlight = new PointLight(0x334466, 0.8, 40);
    moonlight.position.set(5, 15, -5);
    scene.add(moonlight);
  }

  update(delta: number, time: number) {
    // Animate flower glow
    for (const f of this.glowFlowers) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.5 + f.offset);
      f.light.intensity = f.baseIntensity * (0.6 + 0.4 * pulse);
      (f.mesh.material as MeshBasicMaterial).opacity = 0.5 + 0.4 * pulse;
    }

    // Animate mushroom glow
    for (const m of this.mushrooms) {
      const pulse = 0.5 + 0.5 * Math.sin(time * 1.2 + m.offset);
      m.light.intensity = 0.15 + 0.15 * pulse;
    }

    // Animate floating particles
    for (let i = 0; i < this.particleCount; i++) {
      const i3 = i * 3;
      this.particlePositions[i3] += this.particleVelocities[i3] * delta;
      this.particlePositions[i3 + 1] += this.particleVelocities[i3 + 1] * delta + Math.sin(time * 0.5 + i) * 0.002;
      this.particlePositions[i3 + 2] += this.particleVelocities[i3 + 2] * delta;

      // Wrap around
      if (this.particlePositions[i3] > 10) this.particlePositions[i3] = -10;
      if (this.particlePositions[i3] < -10) this.particlePositions[i3] = 10;
      if (this.particlePositions[i3 + 1] > 5) this.particlePositions[i3 + 1] = 0.3;
      if (this.particlePositions[i3 + 1] < 0.2) this.particlePositions[i3 + 1] = 4;
      if (this.particlePositions[i3 + 2] > 10) this.particlePositions[i3 + 2] = -10;
      if (this.particlePositions[i3 + 2] < -10) this.particlePositions[i3 + 2] = 10;
    }
    this.particles.geometry.attributes.position.needsUpdate = true;
  }
}
