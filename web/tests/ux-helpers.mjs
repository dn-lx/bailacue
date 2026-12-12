// Shared setup for these tests.
import { readFileSync } from 'node:fs';

export const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
export const readSources = names => names.map(name => readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')).join('');
export const app = readSources(['app.js', 'app-markup.mjs', 'app-content.mjs', 'app-pages.mjs', 'app-player-view.mjs']);
export const playerSource = readSources(['player.mjs', 'player-controls.mjs', 'player-sources.mjs']);
export const interfaceStyles = ['interface-library.css', 'interface-controls.css', 'interface-player.css', 'interface-player-wide.css', 'interface-player-details.css', 'interface-fullscreen.css', 'interface-fullscreen-controls.css', 'interface-studio.css'];
export const css = readSources(interfaceStyles);
export const studioUi = readFileSync(new URL('../studio-ui.mjs', import.meta.url), 'utf8') + readFileSync(new URL('../label-ui.mjs', import.meta.url), 'utf8');
export const netlifyConfig = readFileSync(new URL('../../netlify.toml', import.meta.url), 'utf8');
