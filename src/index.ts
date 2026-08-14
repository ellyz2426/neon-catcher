import { World } from '@iwsdk/core';
import projectOptions from 'virtual:iwsdk-project';
import { GameSystem } from './game-system.js';
import { InsectSystem } from './insect-system.js';
import { EnvironmentSystem } from './environment.js';
import { AudioSystem } from './audio-system.js';
import { UISystem } from './ui-system.js';

World.create(
  document.getElementById('scene-container') as HTMLDivElement,
  projectOptions,
).then((world) => {
  world.registerSystem(EnvironmentSystem);
  world.registerSystem(AudioSystem);
  world.registerSystem(UISystem);
  world.registerSystem(InsectSystem);
  world.registerSystem(GameSystem);
});
