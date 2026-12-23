/* SPDX-License-Identifier: AGPL-3.0-only
 * EysnterBlog standalone LangCore player adapter. Model: Misakago, CC BY-NC-ND 4.0.
 * 2026-12-23. See NOTICE.txt and corresponding source.
 */
import { createPlayer } from './vendor/index.js';
const canvas = document.querySelector('canvas');
const origin = location.origin;
const notify = (type, extra = {}) => parent.postMessage({ channel: 'eysnter-langcore', type, ...extra }, origin);
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
let player, suspended = false, expressionTimer, destroyed = false;
let errorMessage = '';
const tellError = (error) => {
  errorMessage = String(error);
  document.documentElement.dataset.status = 'error';
  notify('error', { message: errorMessage });
};
const updatePlaying = () => {
  if (!player) return;
  if (suspended || document.hidden || reduced.matches) { player.pause(); player.step(0); }
  else player.play();
};
const interact = () => {
  if (!player || reduced.matches) return;
  const ids = ['happy','surprised','shy'].filter(id => player.getExpressions().some(e => e.id === id));
  if (ids.length) player.setExpression(ids[Math.floor(Math.random()*ids.length)]);
  clearTimeout(expressionTimer);
  expressionTimer = setTimeout(() => player?.setExpression(null), 1600);
};
window.addEventListener('message', event => {
  if (event.origin !== origin || event.source !== parent || event.data?.channel !== 'eysnter-langcore') return;
  const msg = event.data;
  if (msg.type === 'pointer' && !reduced.matches) player?.setCursor(Number(msg.x), Number(msg.y));
  if (msg.type === 'pause') { suspended = true; updatePlaying(); }
  if (msg.type === 'resume') { suspended = false; updatePlaying(); if (player) notify('ready'); }
  if (msg.type === 'interact') interact();
  if (msg.type === 'status') { if (player) notify('ready'); else if (errorMessage) notify('error', { message: errorMessage }); }
});
canvas.addEventListener('click', () => { interact(); notify('interact'); });
document.addEventListener('visibilitychange', updatePlaying);
reduced.addEventListener('change', updatePlaying);
addEventListener('pagehide', () => { destroyed = true; clearTimeout(expressionTimer); player?.destroy(); });
try {
  const config = await fetch('./pack.json').then(r => { if (!r.ok) throw Error('pack HTTP '+r.status); return r.json(); });
  player = await createPlayer(canvas, {
    rigUrl: new URL('./model/rig.json', location.href).href,
    renderConfig: config.render,
    autoPlay: false, autoBlink: true, autoBreath: true, cursorFollow: true,
    view: { zoom: 0.94, panX: 0, panY: 0 },
    renderOptions: { backgroundStyle: 'transparent' },
    onError: tellError,
  });
  if (destroyed) player.destroy();
  else {
    player.step(1/60);
    document.documentElement.dataset.status = 'ready';
    notify('ready'); updatePlaying();
  }
} catch (error) { tellError(error); }

