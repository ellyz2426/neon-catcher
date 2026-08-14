import { createSystem, UIKitMLAsset } from '@iwsdk/core';

type PanelName = 'menu' | 'hud' | 'game-over' | 'settings' | 'tutorial' | 'highscore' | 'pause';

export class UISystem extends createSystem({}) {
  private panels: Map<PanelName, UIKitMLAsset | null> = new Map();
  private currentPanel: PanelName = 'menu';
  private onPlayCallback: (() => void) | null = null;
  private onResumeCallback: (() => void) | null = null;
  private onQuitCallback: (() => void) | null = null;
  private onVolumeChangeCallback: ((level: number) => void) | null = null;
  private onDifficultyChangeCallback: ((hard: boolean) => void) | null = null;
  private volumeLevel = 2; // 0=off, 1=low, 2=high
  private hardMode = false;

  init() {
    const panelNames: PanelName[] = ['menu', 'hud', 'game-over', 'settings', 'tutorial', 'highscore', 'pause'];

    for (const name of panelNames) {
      const panel = this.world.getSceneObject<UIKitMLAsset>(`${name}-panel`);
      this.panels.set(name, panel || null);
      if (panel) panel.visible = false;
    }

    // Show menu initially
    this.showPanel('menu');

    // Wire menu buttons
    const menu = this.panels.get('menu');
    menu?.getElementById('btn-play')?.addEventListener('click', () => {
      if (this.onPlayCallback) this.onPlayCallback();
    });
    menu?.getElementById('btn-tutorial')?.addEventListener('click', () => {
      this.showPanel('tutorial');
    });
    menu?.getElementById('btn-highscore')?.addEventListener('click', () => {
      this.refreshHighScores();
      this.showPanel('highscore');
    });
    menu?.getElementById('btn-settings')?.addEventListener('click', () => {
      this.showPanel('settings');
    });

    // Wire game over buttons
    const gameOver = this.panels.get('game-over');
    gameOver?.getElementById('btn-retry')?.addEventListener('click', () => {
      if (this.onPlayCallback) this.onPlayCallback();
    });
    gameOver?.getElementById('btn-menu')?.addEventListener('click', () => {
      this.showPanel('menu');
    });

    // Wire settings
    const settings = this.panels.get('settings');
    settings?.getElementById('btn-volume')?.addEventListener('click', () => {
      this.volumeLevel = (this.volumeLevel + 1) % 3;
      const labels = ['OFF', 'LOW', 'HIGH'];
      settings?.getElementById('volume-text')?.setProperties({ text: labels[this.volumeLevel] });
      if (this.onVolumeChangeCallback) this.onVolumeChangeCallback(this.volumeLevel);
    });
    settings?.getElementById('btn-difficulty')?.addEventListener('click', () => {
      this.hardMode = !this.hardMode;
      settings?.getElementById('difficulty-text')?.setProperties({ text: this.hardMode ? 'HARD' : 'NORMAL' });
      if (this.onDifficultyChangeCallback) this.onDifficultyChangeCallback(this.hardMode);
    });
    settings?.getElementById('btn-settings-back')?.addEventListener('click', () => {
      this.showPanel('menu');
    });

    // Wire tutorial
    const tutorial = this.panels.get('tutorial');
    tutorial?.getElementById('btn-tutorial-back')?.addEventListener('click', () => {
      this.showPanel('menu');
    });

    // Wire highscore
    const highscore = this.panels.get('highscore');
    highscore?.getElementById('btn-hs-back')?.addEventListener('click', () => {
      this.showPanel('menu');
    });

    // Wire pause
    const pause = this.panels.get('pause');
    pause?.getElementById('btn-resume')?.addEventListener('click', () => {
      if (this.onResumeCallback) this.onResumeCallback();
    });
    pause?.getElementById('btn-quit')?.addEventListener('click', () => {
      if (this.onQuitCallback) this.onQuitCallback();
    });
  }

  showPanel(name: PanelName) {
    for (const [pName, panel] of this.panels) {
      if (panel) panel.visible = (pName === name);
    }
    this.currentPanel = name;
  }

  showHUD() {
    for (const [pName, panel] of this.panels) {
      if (panel) panel.visible = (pName === 'hud');
    }
    this.currentPanel = 'hud';
  }

  getCurrentPanel(): PanelName {
    return this.currentPanel;
  }

  updateHUD(data: { score?: number; wave?: string; caught?: string; combo?: string; timer?: string; lives?: number }) {
    const hud = this.panels.get('hud');
    if (!hud) return;
    if (data.score !== undefined) hud.getElementById('score')?.setProperties({ text: String(data.score) });
    if (data.wave) hud.getElementById('wave')?.setProperties({ text: data.wave });
    if (data.caught) hud.getElementById('caught')?.setProperties({ text: data.caught });
    if (data.combo) hud.getElementById('combo')?.setProperties({ text: data.combo });
    if (data.timer) hud.getElementById('timer')?.setProperties({ text: data.timer });
    if (data.lives !== undefined) hud.getElementById('lives')?.setProperties({ text: String(data.lives) });
  }

  showGameOver(score: number, wave: number, caught: number, bestCombo: number) {
    const panel = this.panels.get('game-over');
    if (panel) {
      panel.getElementById('go-score')?.setProperties({ text: String(score) });
      panel.getElementById('go-wave')?.setProperties({ text: String(wave) });
      panel.getElementById('go-caught')?.setProperties({ text: String(caught) });
      panel.getElementById('go-combo')?.setProperties({ text: `x${bestCombo}` });
    }
    this.showPanel('game-over');
  }

  private refreshHighScores() {
    const scores = this.getHighScores();
    const hs = this.panels.get('highscore');
    if (!hs) return;
    for (let i = 0; i < 5; i++) {
      const entry = scores[i];
      hs.getElementById(`hs-name-${i + 1}`)?.setProperties({ text: entry ? entry.name : '---' });
      hs.getElementById(`hs-score-${i + 1}`)?.setProperties({ text: entry ? String(entry.score) : '0' });
    }
  }

  private getHighScores(): { name: string; score: number }[] {
    try {
      const data = localStorage.getItem('neon-catcher-highscores');
      return data ? JSON.parse(data) : [];
    } catch {
      return [];
    }
  }

  saveHighScore(score: number) {
    const scores = this.getHighScores();
    scores.push({ name: 'PLAYER', score });
    scores.sort((a, b) => b.score - a.score);
    while (scores.length > 5) scores.pop();
    try {
      localStorage.setItem('neon-catcher-highscores', JSON.stringify(scores));
    } catch {
      // localStorage unavailable
    }
  }

  onPlay(cb: () => void) { this.onPlayCallback = cb; }
  onResume(cb: () => void) { this.onResumeCallback = cb; }
  onQuit(cb: () => void) { this.onQuitCallback = cb; }
  onVolumeChange(cb: (level: number) => void) { this.onVolumeChangeCallback = cb; }
  onDifficultyChange(cb: (hard: boolean) => void) { this.onDifficultyChangeCallback = cb; }

  isHardMode(): boolean { return this.hardMode; }

  update(_delta: number, _time: number) {
    // No per-frame UI work needed
  }
}
