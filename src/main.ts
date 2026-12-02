import Phaser from 'phaser';
import './styles/main.css';
import { audio } from './game/audio/audio.ts';
import { HillScene } from './game/scenes/hill.ts';
import { MissionScene } from './game/scenes/mission.ts';
import { app } from './game/ui/app.ts';

class Boot extends Phaser.Scene {
  constructor() { super('boot'); }
  preload(): void { this.load.atlas('atlas', 'assets/atlas.png', 'assets/atlas.json'); this.load.json('atlasData', 'assets/atlas.json'); }
  create(): void { app.start(this.game); this.scene.start('hill'); }
}

const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', backgroundColor: '#4c6478', pixelArt: true, banner: false, disableContextMenu: false,
  scale: { mode: Phaser.Scale.RESIZE, width: '100%', height: '100%' }, audio: { noAudio: true }, scene: [Boot, HillScene, MissionScene],
});

// Test access exists only on the dev server; the production build drops this block.
if (import.meta.env.DEV) Object.assign(window, { __wh: { game, app, audio, get mission() { return game.scene.getScene('mission'); }, get hill() { return game.scene.getScene('hill'); } } });
