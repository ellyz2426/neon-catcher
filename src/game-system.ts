import {
  createSystem,
  InputComponent,
  Vector3,
  Mesh,
  SphereGeometry,
  MeshBasicMaterial,
  CylinderGeometry,
  ConeGeometry,
  Group,
  PointLight,
  AdditiveBlending,
} from '@iwsdk/core';
import { Insect } from './components.js';
import { InsectSystem, INSECT_FIREFLY, INSECT_BUTTERFLY, INSECT_DRAGONFLY, INSECT_PHOENIX } from './insect-system.js';
import { AudioSystem } from './audio-system.js';
import { UISystem } from './ui-system.js';

type GameState = 'menu' | 'playing' | 'paused' | 'gameover';

interface WaveConfig {
  fireflies: number;
  butterflies: number;
  dragonflies: number;
  phoenixMoths: number;
  timeLimit: number;
  catchTarget: number;
}

export class GameSystem extends createSystem(
  { insects: { required: [Insect] } },
) {
  // State
  private state: GameState = 'menu';
  private score = 0;
  private lives = 3;
  private wave = 1;
  private maxWaves = 8;
  private waveTimer = 0;
  private combo = 0;
  private bestCombo = 0;
  private comboTimer = 0;
  private comboDecay = 3;
  private totalCaught = 0;
  private waveCaught = 0;
  private waveCatchTarget = 0;
  private hardMode = false;
  private lureActive = false;
  private lureCooldown = 0;
  private lureCooldownMax = 4;
  private lureRadius = 5;

  // Net visual
  private netGroup!: Group;
  private netLight!: PointLight;
  private netVisible = false;

  // Lure visual
  private lureRing: Mesh | null = null;
  private lureExpanding = false;
  private lureScale = 0;

  // Catch particles
  private catchParticles: { mesh: Mesh; velocity: Vector3; life: number }[] = [];

  // Systems
  private insectSystem!: InsectSystem;
  private audioSystem!: AudioSystem;
  private uiSystem!: UISystem;

  // Input tracking
  private prevTrigger = false;
  private prevGrip = false;
  private prevClick = false;
  private prevRightClick = false;
  private prevSpace = false;
  private prevEscape = false;
  private prevLeftSqueeze = false;

  // Temp vectors
  private tempVec = new Vector3();
  private aimPos = new Vector3();

  // Spawn area
  private spawnArea = 8;

  init() {
    this.insectSystem = this.world.getSystem(InsectSystem)!;
    this.audioSystem = this.world.getSystem(AudioSystem)!;
    this.uiSystem = this.world.getSystem(UISystem)!;

    // Create net visual
    this.createNet();

    // Wire UI callbacks
    this.uiSystem.onPlay(() => {
      this.audioSystem.playClick();
      this.startGame();
    });
    this.uiSystem.onResume(() => {
      this.audioSystem.playClick();
      this.resumeGame();
    });
    this.uiSystem.onQuit(() => {
      this.audioSystem.playClick();
      this.quitToMenu();
    });
    this.uiSystem.onVolumeChange((level) => {
      this.audioSystem.setVolume(level);
    });
    this.uiSystem.onDifficultyChange((hard) => {
      this.hardMode = hard;
    });

    // Listen for right-click prevention
    const canvas = this.world.renderer.domElement;
    canvas.addEventListener('contextmenu', (e: Event) => e.preventDefault());
  }

  private createNet() {
    this.netGroup = new Group();

    // Handle
    const handleGeo = new CylinderGeometry(0.015, 0.02, 0.5, 6);
    const handleMat = new MeshBasicMaterial({ color: 0x00ff8c, transparent: true, opacity: 0.8 });
    const handle = new Mesh(handleGeo, handleMat);
    handle.position.y = -0.25;
    this.netGroup.add(handle);

    // Net ring
    const ringGeo = new CylinderGeometry(0.2, 0.2, 0.015, 16, 1, true);
    const ringMat = new MeshBasicMaterial({ color: 0x00ff8c, transparent: true, opacity: 0.6 });
    const ring = new Mesh(ringGeo, ringMat);
    this.netGroup.add(ring);

    // Net mesh (cone)
    const netGeo = new ConeGeometry(0.19, 0.3, 12, 1, true);
    const netMat = new MeshBasicMaterial({
      color: 0x00ff8c,
      transparent: true,
      opacity: 0.15,
      wireframe: true,
    });
    const netMesh = new Mesh(netGeo, netMat);
    netMesh.rotation.x = Math.PI;
    netMesh.position.y = -0.15;
    this.netGroup.add(netMesh);

    // Net glow light
    this.netLight = new PointLight(0x00ff8c, 0.5, 2);
    this.netGroup.add(this.netLight);

    this.netGroup.visible = false;
    this.world.scene.add(this.netGroup);
  }

  private getWaveConfig(waveNum: number): WaveConfig {
    const difficulty = this.hardMode ? 1.5 : 1;
    const base = Math.min(waveNum, 8);
    return {
      fireflies: Math.floor((3 + base) * difficulty),
      butterflies: Math.floor(Math.max(0, base - 1) * difficulty),
      dragonflies: Math.floor(Math.max(0, base - 3) * difficulty),
      phoenixMoths: base >= 4 ? Math.floor(Math.max(1, (base - 3) * 0.5) * difficulty) : 0,
      timeLimit: Math.max(20, 45 - base * 2),
      catchTarget: Math.floor((3 + base * 1.5) * difficulty),
    };
  }

  private startGame() {
    this.state = 'playing';
    this.score = 0;
    this.lives = 3;
    this.wave = 1;
    this.combo = 0;
    this.bestCombo = 0;
    this.comboTimer = 0;
    this.totalCaught = 0;
    this.waveCaught = 0;
    this.lureCooldown = 0;

    this.uiSystem.showHUD();
    this.audioSystem.startAmbient();
    this.startWave();
  }

  private startWave() {
    // Clear existing insects
    for (const entity of [...this.queries.insects.entities]) {
      entity.dispose();
    }

    const config = this.getWaveConfig(this.wave);
    this.waveTimer = config.timeLimit;
    this.waveCaught = 0;
    this.waveCatchTarget = config.catchTarget;

    // Spawn insects
    this.spawnInsects(INSECT_FIREFLY, config.fireflies);
    this.spawnInsects(INSECT_BUTTERFLY, config.butterflies);
    this.spawnInsects(INSECT_DRAGONFLY, config.dragonflies);
    this.spawnInsects(INSECT_PHOENIX, config.phoenixMoths);

    this.audioSystem.playWaveStart();
    this.updateHUD();
  }

  private spawnInsects(type: number, count: number) {
    const configs = [
      { speed: 1.2, points: 10 },
      { speed: 1.8, points: 25 },
      { speed: 2.5, points: 50 },
      { speed: 1.5, points: 100 },
    ];
    const cfg = configs[type] || configs[0];

    for (let i = 0; i < count; i++) {
      const entity = this.world.createTransformEntity();
      const x = (Math.random() - 0.5) * this.spawnArea * 2;
      const y = 0.5 + Math.random() * 3;
      const z = (Math.random() - 0.5) * this.spawnArea * 2;

      entity.addComponent(Insect, {
        type,
        speed: cfg.speed * (0.8 + Math.random() * 0.4),
        points: cfg.points,
        alive: true,
        spawnTime: performance.now() / 1000,
        wobbleOffset: Math.random() * Math.PI * 2,
        targetX: x + (Math.random() - 0.5) * 3,
        targetY: 0.5 + Math.random() * 3,
        targetZ: z + (Math.random() - 0.5) * 3,
        changeTimer: 1 + Math.random() * 2,
      });
    }
  }

  private tryCatch(worldPos: Vector3, radius: number): boolean {
    let caught = false;
    for (const entity of this.queries.insects.entities) {
      const alive = entity.getValue(Insect, 'alive');
      if (!alive) continue;

      const insectPos = this.insectSystem.getVisualPosition(entity);
      if (!insectPos) continue;

      const dist = worldPos.distanceTo(insectPos);
      if (dist < radius) {
        const type = entity.getValue(Insect, 'type') as number;
        const points = entity.getValue(Insect, 'points') as number;

        // Combo
        this.combo++;
        this.comboTimer = this.comboDecay;
        if (this.combo > this.bestCombo) this.bestCombo = this.combo;

        const multiplier = Math.min(this.combo, 10);
        this.score += points * multiplier;
        this.totalCaught++;
        this.waveCaught++;

        // Effects
        this.audioSystem.playCatch(type);
        if (this.combo > 1) this.audioSystem.playCombo(Math.min(this.combo, 8));
        this.spawnCatchParticles(insectPos, type);

        // Remove insect
        entity.dispose();
        caught = true;
        break; // One catch per swing
      }
    }
    return caught;
  }

  private spawnCatchParticles(pos: Vector3, type: number) {
    const colors = [0xffee44, 0x8844ff, 0x00ff88, 0xff4400];
    const color = colors[type] || 0xffffff;

    for (let i = 0; i < 8; i++) {
      const geo = new SphereGeometry(0.03, 4, 3);
      const mat = new MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0.8,
        blending: AdditiveBlending,
        depthWrite: false,
      });
      const mesh = new Mesh(geo, mat);
      mesh.position.copy(pos);
      this.world.scene.add(mesh);

      this.catchParticles.push({
        mesh,
        velocity: new Vector3(
          (Math.random() - 0.5) * 3,
          Math.random() * 2 + 1,
          (Math.random() - 0.5) * 3,
        ),
        life: 0.8,
      });
    }
  }

  private activateLure(pos: Vector3) {
    if (this.lureCooldown > 0) return;
    this.lureCooldown = this.lureCooldownMax;
    this.lureActive = true;
    this.lureScale = 0;
    this.lureExpanding = true;

    this.audioSystem.playLurePulse();

    // Create lure ring visual
    if (this.lureRing) {
      this.world.scene.remove(this.lureRing);
    }
    const ringGeo = new CylinderGeometry(1, 1, 0.02, 24, 1, true);
    const ringMat = new MeshBasicMaterial({
      color: 0x00ff8c,
      transparent: true,
      opacity: 0.4,
      blending: AdditiveBlending,
      depthWrite: false,
    });
    this.lureRing = new Mesh(ringGeo, ringMat);
    this.lureRing.position.copy(pos);
    this.world.scene.add(this.lureRing);

    // Attract nearby insects
    for (const entity of this.queries.insects.entities) {
      const insectPos = this.insectSystem.getVisualPosition(entity);
      if (!insectPos) continue;

      const dist = pos.distanceTo(insectPos);
      if (dist < this.lureRadius) {
        // Set target toward lure position
        entity.setValue(Insect, 'targetX', pos.x + (Math.random() - 0.5) * 1.5);
        entity.setValue(Insect, 'targetY', pos.y + (Math.random() - 0.5) * 0.5);
        entity.setValue(Insect, 'targetZ', pos.z + (Math.random() - 0.5) * 1.5);
        entity.setValue(Insect, 'changeTimer', 2);
      }
    }
  }

  private pauseGame() {
    if (this.state !== 'playing') return;
    this.state = 'paused';
    this.uiSystem.showPanel('pause');
  }

  private resumeGame() {
    if (this.state !== 'paused') return;
    this.state = 'playing';
    this.uiSystem.showHUD();
  }

  private quitToMenu() {
    this.state = 'menu';
    for (const entity of [...this.queries.insects.entities]) {
      entity.dispose();
    }
    this.netGroup.visible = false;
    this.audioSystem.stopAmbient();
    this.uiSystem.showPanel('menu');
  }

  private endGame() {
    this.state = 'gameover';
    this.netGroup.visible = false;
    this.audioSystem.playGameOver();
    this.audioSystem.stopAmbient();
    this.uiSystem.saveHighScore(this.score);
    this.uiSystem.showGameOver(this.score, this.wave, this.totalCaught, this.bestCombo);

    for (const entity of [...this.queries.insects.entities]) {
      entity.dispose();
    }
  }

  private updateHUD() {
    const totalInsects = this.queries.insects.entities.size;
    const minutes = Math.floor(this.waveTimer / 60);
    const seconds = Math.floor(this.waveTimer % 60);
    const timeStr = `${minutes}:${seconds.toString().padStart(2, '0')}`;

    this.uiSystem.updateHUD({
      score: this.score,
      wave: `${this.wave} / ${this.maxWaves}`,
      caught: `${this.waveCaught} / ${this.waveCatchTarget}`,
      combo: this.combo > 0 ? `x${Math.min(this.combo, 10)}` : 'x1',
      timer: timeStr,
      lives: this.lives,
    });
  }

  update(delta: number, time: number) {
    // Input
    this.handleInput(delta, time);

    if (this.state !== 'playing') return;

    // Timer
    this.waveTimer -= delta;

    // Combo decay
    if (this.comboTimer > 0) {
      this.comboTimer -= delta;
      if (this.comboTimer <= 0) {
        this.combo = 0;
      }
    }

    // Lure cooldown
    if (this.lureCooldown > 0) {
      this.lureCooldown -= delta;
    }

    // Lure ring animation
    if (this.lureRing && this.lureExpanding) {
      this.lureScale += delta * 8;
      const s = this.lureScale;
      this.lureRing.scale.set(s, 1, s);
      const mat = this.lureRing.material as MeshBasicMaterial;
      mat.opacity = Math.max(0, 0.4 * (1 - s / 5));
      if (s > 5) {
        this.world.scene.remove(this.lureRing);
        this.lureRing = null;
        this.lureExpanding = false;
        this.lureActive = false;
      }
    }

    // Update catch particles
    for (let i = this.catchParticles.length - 1; i >= 0; i--) {
      const p = this.catchParticles[i];
      p.life -= delta;
      p.velocity.y -= 5 * delta;
      p.mesh.position.addScaledVector(p.velocity, delta);
      (p.mesh.material as MeshBasicMaterial).opacity = Math.max(0, p.life);
      p.mesh.scale.setScalar(p.life);

      if (p.life <= 0) {
        this.world.scene.remove(p.mesh);
        this.catchParticles.splice(i, 1);
      }
    }

    // Check wave end conditions
    const insectsRemaining = this.queries.insects.entities.size;
    if (this.waveTimer <= 0 || insectsRemaining === 0) {
      if (this.waveCaught >= this.waveCatchTarget) {
        // Wave cleared
        if (this.wave >= this.maxWaves) {
          this.endGame();
          return;
        }
        this.wave++;
        this.audioSystem.playWaveComplete();
        this.startWave();
      } else if (this.waveTimer <= 0) {
        // Time ran out — lose a life
        this.lives--;
        if (this.lives <= 0) {
          this.endGame();
          return;
        }
        this.audioSystem.playMiss();
        // Restart wave
        this.startWave();
      }
    }

    this.updateHUD();
  }

  private handleInput(delta: number, time: number) {
    const input = this.world.input;
    const keyboard = input.keyboard;

    // Pause (Escape or left squeeze)
    const escapeDown = keyboard?.getKeyDown('Escape') ?? false;
    const leftPad = input.xr?.gamepads?.left;
    const leftSqueeze = leftPad?.getButtonDown(InputComponent.Squeeze) ?? false;

    if (escapeDown || leftSqueeze) {
      if (this.state === 'playing') {
        this.pauseGame();
        return;
      } else if (this.state === 'paused') {
        this.resumeGame();
        return;
      }
    }

    if (this.state !== 'playing') return;

    // Get aim position
    const rightPad = input.xr?.gamepads?.right;
    const isXR = !!rightPad;

    if (isXR) {
      // XR: net follows right controller
      const rightGrip = this.world.player?.gripSpaces?.right;
      if (rightGrip) {
        rightGrip.getWorldPosition(this.aimPos);
        this.netGroup.position.copy(this.aimPos);
        this.netGroup.quaternion.copy(rightGrip.quaternion);
        this.netGroup.visible = true;
      }

      // Trigger = catch
      const triggerDown = rightPad.getButtonDown(InputComponent.Trigger);
      if (triggerDown) {
        const caught = this.tryCatch(this.aimPos, 0.6);
        if (!caught) this.audioSystem.playMiss();
      }

      // Grip = lure pulse
      const gripDown = rightPad.getButtonDown(InputComponent.Squeeze);
      if (gripDown) {
        this.activateLure(this.aimPos);
      }
    } else {
      // Browser mode: net follows mouse ray
      // Aim into the scene at a fixed distance
      const camera = this.world.camera;
      const ray = new Vector3(0, 0, -1).applyQuaternion(camera.quaternion);
      this.aimPos.copy(camera.position).addScaledVector(ray, 4);
      this.netGroup.position.copy(this.aimPos);
      this.netGroup.visible = true;

      // Left click = catch
      const clickDown = keyboard?.getKeyDown('MouseLeft') ?? false;
      if (clickDown) {
        const caught = this.tryCatch(this.aimPos, 0.8);
        if (!caught) this.audioSystem.playMiss();
      }

      // Right click or Space = lure
      const rightClickDown = keyboard?.getKeyDown('MouseRight') ?? false;
      const spaceDown = keyboard?.getKeyDown('Space') ?? false;
      if (rightClickDown || spaceDown) {
        this.activateLure(this.aimPos);
      }
    }
  }
}
