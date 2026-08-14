import { createComponent, defineComponents, Types } from '@iwsdk/core';

export const Insect = createComponent('Insect', {
  type: { type: Types.Int32, default: 0 },
  speed: { type: Types.Float32, default: 1 },
  points: { type: Types.Int32, default: 10 },
  alive: { type: Types.Boolean, default: true },
  spawnTime: { type: Types.Float32, default: 0 },
  wobbleOffset: { type: Types.Float32, default: 0 },
  targetX: { type: Types.Float32, default: 0 },
  targetY: { type: Types.Float32, default: 0 },
  targetZ: { type: Types.Float32, default: 0 },
  changeTimer: { type: Types.Float32, default: 0 },
});

export const NetTool = createComponent('NetTool', {
  active: { type: Types.Boolean, default: true },
  swingSpeed: { type: Types.Float32, default: 0 },
  catchRadius: { type: Types.Float32, default: 0.6 },
});

export const GlowParticle = createComponent('GlowParticle', {
  lifetime: { type: Types.Float32, default: 1 },
  age: { type: Types.Float32, default: 0 },
  velocityX: { type: Types.Float32, default: 0 },
  velocityY: { type: Types.Float32, default: 0 },
  velocityZ: { type: Types.Float32, default: 0 },
});

export default defineComponents([Insect, NetTool, GlowParticle]);
