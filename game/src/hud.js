// Instruments a pilot can read at a glance: compass tape, airspeed and
// altitude gauges, fuel and hull, the objective card, and a painted chart
// of the archipelago with the route, the villages and you on it.
import { ISLANDS, VILLAGES, terrainHeight } from './world.js';
import { RUNWAY } from './missions.js';

const $ = id => document.getElementById(id);
let tape, chart, chartBase, toastTimer = null;

export function initHud() {
  tape = $('compass-tape');
  const names = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  let html = '';
  for (let d = -180; d <= 540; d += 15) {
    const m = ((d % 360) + 360) % 360;
    html += `<span>${names[m] ? `<b>${names[m]}</b>` : (m % 30 === 0 ? String(m / 10).padStart(2, '0') : '·')}</span>`;
  }
  tape.innerHTML = html;
  chart = $('minimap').getContext('2d');
  chartBase = paintChart();
}
function paintChart() {
  const c = document.createElement('canvas'); c.width = c.height = 176;
  const g = c.getContext('2d');
  const sea = g.createLinearGradient(0, 0, 0, 176);
  sea.addColorStop(0, '#175a74'); sea.addColorStop(1, '#0e3a56');
  g.fillStyle = sea; g.fillRect(0, 0, 176, 176);
  g.strokeStyle = 'rgba(160,220,220,.14)';
  for (let i = 1; i < 6; i++) { g.beginPath(); g.moveTo(i * 29.3, 0); g.lineTo(i * 29.3, 176); g.stroke(); g.beginPath(); g.moveTo(0, i * 29.3); g.lineTo(176, i * 29.3); g.stroke(); }
  const px = (x, z) => [88 + x * 0.072, 88 + z * 0.072];
  for (const [cx, cz, r] of ISLANDS) {
    const [x, y] = px(cx, cz);
    g.beginPath();
    for (let a = 0; a <= 24; a++) {
      const t = a / 24 * 6.283, rr = r * 0.072 * (0.82 + Math.sin(t * 5 + cx) * 0.09 + Math.sin(t * 3 + cz) * 0.07);
      const X = x + Math.cos(t) * rr, Y = y + Math.sin(t) * rr;
      a ? g.lineTo(X, Y) : g.moveTo(X, Y);
    }
    g.closePath();
    g.fillStyle = '#e8cf9a'; g.fill();
    g.save(); g.clip();
    g.fillStyle = '#3f7d52'; g.beginPath(); g.arc(x, y, r * 0.055, 0, 7); g.fill();
    g.fillStyle = '#2c5f46'; g.beginPath(); g.arc(x, y, r * 0.034, 0, 7); g.fill();
    g.restore();
  }
  g.fillStyle = '#ffd166';
  VILLAGES.forEach(([x, z]) => { const [X, Y] = px(x, z); g.beginPath(); g.arc(X, Y, 1.8, 0, 7); g.fill(); });
  const [rx, ry] = px(RUNWAY.x, RUNWAY.z);
  g.fillStyle = '#fff3d9'; g.fillRect(rx - 1.4, ry - 8, 2.8, 16);
  g.strokeStyle = '#ffb84d'; g.strokeRect(rx - 3.4, ry - 10, 6.8, 20);
  return c;
}
export function toast(main, sub = '') {
  const el = $('toast');
  el.innerHTML = main + (sub ? `<small>${sub}</small>` : '');
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 1900);
}
export const fmtTime = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export function updateHud(f, game) {
  const deg = f.headingDeg;
  tape.style.transform = `translateX(${-((deg + 180) / 15) * 44 - 22}px)`;
  $('heading').textContent = String(Math.round(deg)).padStart(3, '0') + '°';
  $('speed').textContent = Math.round(f.speed);
  $('speed').style.color = f.stalled ? '#ff8a6b' : '';
  $('speed-fill').style.width = Math.min(100, f.speed / 1.9) + '%';
  $('throttle-label').textContent = f.fuel <= 0 ? 'ENGINE OUT' : `THROTTLE ${Math.round(f.throttle * 100)}%`;
  $('altitude').textContent = f.altitudeFt.toLocaleString('en-US');
  $('alt-fill').style.width = Math.min(100, f.y / 2.6) + '%';
  const v = Math.round(f.vertical * 60);
  $('vertical').textContent = `${v >= 0 ? '▲' : '▼'} ${Math.abs(v)} ft/min`;
  $('fuel-fill').style.width = Math.max(0, f.fuel) + '%';
  $('fuel').textContent = Math.max(0, Math.round(f.fuel)) + '%';
  $('fuel').style.color = f.fuel < 18 ? '#ff8a6b' : '';
  $('hull-fill').style.width = Math.max(0, f.hull) + '%';
  $('hull').textContent = Math.round(f.hull) + '%';
  $('cargo').textContent = f.cargoAboard ? game.mission.cargo + ' aboard' : 'Cargo delivered';
  $('wind').textContent = game.mission.windLabel;
  $('score-value').textContent = game.score.toLocaleString('en-US');
  $('clock').textContent = fmtTime(game.time);
  $('mission-name').textContent = game.mission.name.toUpperCase() + ' · ' + game.mission.when;
  $('objective-text').textContent = game.objectiveText;
  $('ring-count').textContent = game.objectiveSub;
  $('distance').textContent = game.distance != null ? Math.round(game.distance * 4) + ' m' : '';
  $('progress-fill').style.width = (game.progress * 100) + '%';
  drawChart(f, game);
}
function drawChart(f, game) {
  const g = chart, px = (x, z) => [88 + x * 0.072, 88 + z * 0.072];
  g.drawImage(chartBase, 0, 0);
  // route so far and to come
  g.lineWidth = 1.4; g.setLineDash([3, 3]);
  g.strokeStyle = 'rgba(255,214,130,.75)';
  g.beginPath();
  game.mission.rings.forEach(([x, , z], i) => { const [X, Y] = px(x, z); i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
  g.stroke(); g.setLineDash([]);
  game.mission.rings.forEach(([x, , z], i) => {
    const [X, Y] = px(x, z);
    g.beginPath(); g.arc(X, Y, i === game.ringIndex ? 5 : 3, 0, 7);
    g.strokeStyle = i < game.ringIndex ? 'rgba(140,240,200,.9)' : i === game.ringIndex ? '#ffd166' : 'rgba(255,230,180,.55)';
    g.lineWidth = i === game.ringIndex ? 2.2 : 1.2; g.stroke();
    if (i < game.ringIndex) { g.fillStyle = '#8cf0c8'; g.fill(); }
  });
  const [dx, dy] = px(game.mission.drop.x, game.mission.drop.z);
  g.strokeStyle = '#4de8d8'; g.lineWidth = 1.6;
  g.beginPath(); g.arc(dx, dy, 5.5, 0, 7); g.stroke();
  g.beginPath(); g.moveTo(dx - 7, dy); g.lineTo(dx + 7, dy); g.moveTo(dx, dy - 7); g.lineTo(dx, dy + 7); g.stroke();
  // guidance line to the live objective
  if (game.target) {
    const [X, Y] = px(f.x, f.z), [TX, TY] = px(game.target.x, game.target.z);
    g.strokeStyle = 'rgba(255,255,255,.5)'; g.setLineDash([2, 4]);
    g.beginPath(); g.moveTo(X, Y); g.lineTo(TX, TY); g.stroke(); g.setLineDash([]);
  }
  const [X, Y] = px(f.x, f.z);
  g.save(); g.translate(X, Y); g.rotate(f.heading);
  g.fillStyle = '#fff3d9'; g.strokeStyle = '#e86a2e'; g.lineWidth = 1.2;
  g.beginPath(); g.moveTo(0, -8); g.lineTo(2.2, 1); g.lineTo(8, 3.4); g.lineTo(8, 5.4); g.lineTo(2, 4.4);
  g.lineTo(1.4, 8); g.lineTo(-1.4, 8); g.lineTo(-2, 4.4); g.lineTo(-8, 5.4); g.lineTo(-8, 3.4); g.lineTo(-2.2, 1);
  g.closePath(); g.fill(); g.stroke(); g.restore();
  g.fillStyle = 'rgba(255,243,217,.9)'; g.font = 'bold 9px Verdana'; g.fillText('N', 84.5, 11);
}
export { terrainHeight };
