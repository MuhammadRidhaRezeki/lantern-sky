// Lantern Sky — the evening courier of the Serai Archipelago.
// Six sorties in one brave seaplane: thread the golden rings, drop the cargo
// under its parachute, watch the fuel and the weather, and land her home.
import * as THREE from 'three';
import { MISSIONS, RUNWAY } from './missions.js';
import { buildWorld, setLight, animateWorld, makeRing, makeDropTarget, terrainHeight } from './world.js';
import { buildSeaplane, animateSeaplane, Trails } from './aircraft.js';
import { Flight, bindInput, clamp, lerp, keys } from './flight.js';
import { initHud, updateHud, toast, fmtTime } from './hud.js';
import * as Snd from './audio.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const renderer = new THREE.WebGLRenderer({ canvas: $('sky'), antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.12;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(62, 1, 0.5, 6000);
function resize() {
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
}
addEventListener('resize', resize); resize();

buildWorld(scene);
const plane = buildSeaplane(); scene.add(plane);
const trails = new Trails(scene);
const flight = new Flight();
initHud();

const saved = JSON.parse(localStorage.getItem('lantern-sky') || '{}');
const game = {
  state: 'title', mission: MISSIONS[1], missionIndex: 1, selected: 1,
  ringIndex: 0, phase: 'rings', score: 0, time: 0, ringsHit: 0, perfects: 0,
  dropScore: 0, dropDistance: null, camera: 0, assist: false, combo: 0,
  objectiveText: '', objectiveSub: '', distance: null, progress: 0, target: null,
  titleWaypoint: 0, warned: {},
};
let ringMeshes = [], dropMesh = null, fallingCargo = null, guideArrow = null;

{ // a small brass arrow above the wing, always pointing at the work
  guideArrow = new THREE.Group();
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.85, 3.2, 10),
    new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  cone.rotation.x = Math.PI / 2; guideArrow.add(cone);
  scene.add(guideArrow);
}

function clearRoute() {
  ringMeshes.forEach(m => scene.remove(m)); ringMeshes = [];
  if (dropMesh) { scene.remove(dropMesh); dropMesh = null; }
  if (fallingCargo) { scene.remove(fallingCargo.group); fallingCargo = null; }
}
function buildRoute() {
  clearRoute();
  const m = game.mission;
  m.rings.forEach(([x, y, z], i) => {
    const ring = makeRing(m.ringR, i === game.ringIndex);
    ring.position.set(x, y, z);
    const prev = i === 0 ? [m.start.x, m.start.y, m.start.z] : m.rings[i - 1];
    ring.lookAt(prev[0], prev[1], prev[2]);
    ring.visible = i >= game.ringIndex;
    scene.add(ring); ringMeshes.push(ring);
  });
  dropMesh = makeDropTarget();
  dropMesh.position.set(m.drop.x, Math.max(terrainHeight(m.drop.x, m.drop.z), 0) + 0.5, m.drop.z);
  dropMesh.visible = game.phase === 'drop';
  scene.add(dropMesh);
}

function startMission(index, quiet = false) {
  game.missionIndex = index; game.mission = MISSIONS[index]; game.selected = index;
  const m = game.mission;
  setLight(scene, m);
  flight.reset(m.start, m.fuel);
  Object.assign(game, {
    state: 'flying', ringIndex: 0, phase: 'rings', score: 0, time: 0, ringsHit: 0,
    perfects: 0, dropScore: 0, dropDistance: null, combo: 0, assist: false, warned: {}, approachDone: false,
  });
  plane.userData.lamp.intensity = (m.night || m.storm) ? 900 : 0;
  buildRoute();
  $('title').classList.add('hidden'); $('panel').classList.add('hidden'); $('hud').classList.remove('hidden');
  snapCamera();
  if (!quiet) {
    Snd.initAudio(); Snd.stopTheme();
    toast(m.name, `${m.cargo.toUpperCase()} · ${m.rings.length} RINGS · THEN HOME`);
  }
  refreshObjective();
}

function refreshObjective() {
  const m = game.mission;
  if (game.phase === 'rings') {
    const [x, y, z] = m.rings[game.ringIndex];
    game.target = { x, y, z };
    game.objectiveText = game.ringIndex === 0 ? 'Thread the golden ring' : 'Next golden ring';
    game.objectiveSub = `Ring ${game.ringIndex + 1} / ${m.rings.length}`;
    game.progress = game.ringIndex / (m.rings.length + 2);
  } else if (game.phase === 'drop') {
    game.target = { x: m.drop.x, y: Math.max(terrainHeight(m.drop.x, m.drop.z), 0), z: m.drop.z };
    game.objectiveText = `Drop the cargo — ${m.drop.label}`;
    game.objectiveSub = 'SPACE over the teal rings';
    game.progress = m.rings.length / (m.rings.length + 2);
  } else {
    game.target = { x: RUNWAY.x, y: 12, z: RUNWAY.z };
    game.objectiveText = 'Bring her home — land on the strip';
    game.objectiveSub = 'Slow · aligned · gentle';
    game.progress = (m.rings.length + 1) / (m.rings.length + 2);
  }
}

function hitRing(dist) {
  const m = game.mission, perfect = dist < m.ringR * 0.38;
  game.combo++;
  const pts = (perfect ? 650 : 400) + (game.combo - 1) * 60 + Math.round(flight.speed);
  game.score += pts; game.ringsHit++; if (perfect) game.perfects++;
  const [x, y, z] = m.rings[game.ringIndex];
  trails.burst(new THREE.Vector3(x, y, z), new THREE.Color(perfect ? 0xffe6ae : 0xffb84d), perfect ? 110 : 70, 19);
  trails.burst(new THREE.Vector3(x, y, z), new THREE.Color(0x4de8d8), 26, 12);
  Snd.ringChime(game.ringIndex, perfect);
  toast(perfect ? 'Perfect ring ✦' : 'Ring threaded', `+${pts} · ${game.ringsHit} OF ${m.rings.length}`);
  game.ringIndex++;
  if (game.ringIndex >= m.rings.length) { game.phase = 'drop'; setTimeout(() => toast(m.drop.label, 'CARGO AWAY WHEN YOU ARE OVER THE RINGS'), 1500); }
  buildRoute(); refreshObjective();
}

function dropCargo() {
  if (game.state !== 'flying' || !flight.cargoAboard || game.phase !== 'drop') return;
  flight.cargoAboard = false;
  const g = new THREE.Group();
  const crate = new THREE.Mesh(new THREE.BoxGeometry(1.9, 1.5, 2.4),
    new THREE.MeshStandardMaterial({ color: 0x7a5230, roughness: 0.8 }));
  crate.castShadow = true; g.add(crate);
  const chute = new THREE.Mesh(new THREE.SphereGeometry(4.4, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    new THREE.MeshStandardMaterial({ color: 0xff8a4d, side: THREE.DoubleSide, roughness: 0.85 }));
  chute.position.y = 6.4; chute.scale.y = 0.72; g.add(chute);
  const lineMat = new THREE.LineBasicMaterial({ color: 0xfff3d9 });
  [[-4, -4], [4, -4], [-4, 4], [4, 4]].forEach(([x, z]) => {
    const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0.7, 0), new THREE.Vector3(x * 0.92, 6.2, z * 0.92)]);
    g.add(new THREE.Line(geo, lineMat));
  });
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.5, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  lamp.position.y = 1.4; g.add(lamp);
  g.position.set(flight.x, flight.y - 3, flight.z);
  scene.add(g);
  const f = flight.forward();
  fallingCargo = { group: g, vx: f.x * flight.speed * 0.30, vz: f.z * flight.speed * 0.30, vy: flight.vertical, age: 0 };
  Snd.dropWhistle();
  toast('Cargo away!', 'WATCH HER DRIFT');
}
function updateCargo(dt) {
  if (!fallingCargo) return;
  const c = fallingCargo, p = c.group.position;
  c.age += dt;
  c.vy = Math.max(c.vy - dt * 16, c.age > 0.7 ? -6.5 : -26); // the chute bites
  c.vx = lerp(c.vx, game.mission.wind[0] * 0.8, dt * 0.55);
  c.vz = lerp(c.vz, game.mission.wind[1] * 0.8, dt * 0.55);
  p.x += c.vx * dt; p.z += c.vz * dt; p.y += c.vy * dt;
  c.group.rotation.z = Math.sin(c.age * 1.6) * 0.14;
  c.group.rotation.x = Math.cos(c.age * 1.3) * 0.1;
  const ground = Math.max(terrainHeight(p.x, p.z), 0);
  if (p.y <= ground + 1) {
    p.y = ground + 1;
    const d = Math.hypot(p.x - game.mission.drop.x, p.z - game.mission.drop.z);
    game.dropDistance = d;
    game.dropScore = d < 12 ? 1200 : d < 26 ? 850 : d < 55 ? 520 : d < 110 ? 260 : 90;
    game.score += game.dropScore;
    trails.burst(p.clone().add(new THREE.Vector3(0, 3, 0)), new THREE.Color(0x4de8d8), 80, 13);
    trails.burst(p.clone().add(new THREE.Vector3(0, 3, 0)), new THREE.Color(0xffd166), 50, 10);
    Snd.ringChime(7, d < 26); Snd.thud(0.5);
    toast(d < 12 ? 'Dead centre! ✦' : d < 55 ? 'Delivered' : 'The village will fetch it',
      `${Math.round(d * 4)} M FROM THE MARK · +${game.dropScore}`);
    fallingCargo = null;
    game.phase = 'land'; buildRoute(); refreshObjective();
  }
}

function panel(html) { $('panel').innerHTML = html; $('panel').classList.remove('hidden'); }
function finishMission(event) {
  const m = game.mission;
  const timeBonus = Math.max(0, Math.round((m.par - game.time) * 9));
  const fuelBonus = Math.round(flight.fuel * 7);
  const hullBonus = Math.round(flight.hull * 6);
  const landingBonus = event.quality === 'greased' ? 900 : event.quality === 'firm' ? 550 : 200;
  const total = game.score + timeBonus + fuelBonus + hullBonus + landingBonus;
  const max = m.rings.length * 760 + 1200 + 900 + 1300;
  const stars = total > max * 0.78 ? 3 : total > max * 0.55 ? 2 : 1;
  game.state = 'done'; game.score = total;
  saved[m.id] = Math.max(saved[m.id] || 0, stars);
  saved.best = Math.max(saved.best || 0, total);
  saved.sorties = (saved.sorties || 0) + 1;
  localStorage.setItem('lantern-sky', JSON.stringify(saved));
  Snd.fanfare(true);
  trails.burst(new THREE.Vector3(flight.x, flight.y + 8, flight.z), new THREE.Color(0xffd166), 130, 20);
  const verdict = event.quality === 'greased' ? 'A greased landing — the tower is applauding.'
    : 'Firm, honest, and home. The kettle is already on.';
  panel(`<div class="card">
    <div class="kicker">${m.name.toUpperCase()} · COMPLETE</div>
    <h2>Home before <em>dark</em></h2>
    <div class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</div>
    <p>${verdict}</p>
    <div class="rows">
      <div><span>Golden rings</span><b>${game.ringsHit} / ${m.rings.length}${game.perfects ? ` · ${game.perfects} perfect` : ''}</b></div>
      <div><span>Cargo — ${m.drop.label}</span><b>${game.dropDistance != null ? Math.round(game.dropDistance * 4) + ' m' : '—'} · +${game.dropScore}</b></div>
      <div><span>Time ${fmtTime(game.time)} (par ${fmtTime(m.par)})</span><b>+${timeBonus}</b></div>
      <div><span>Fuel ${Math.round(flight.fuel)}% · Hull ${Math.round(flight.hull)}%</span><b>+${fuelBonus + hullBonus}</b></div>
      <div><span>Landing</span><b>+${landingBonus}</b></div>
      <div class="total"><span>Sortie score</span><b>${total.toLocaleString('en-US')}</b></div>
    </div>
    <div class="btns">
      ${game.missionIndex < MISSIONS.length - 1 ? '<button class="btn primary" id="p-next">Next sortie ✈</button>' : ''}
      <button class="btn" id="p-again">Fly it again</button>
      <button class="btn" id="p-home">Air post</button>
    </div></div>`);
  wirePanel();
}
function failMission(event) {
  game.state = 'done'; Snd.fanfare(false); Snd.thud(1.4);
  trails.burst(new THREE.Vector3(flight.x, flight.y + 4, flight.z),
    new THREE.Color(event.sea ? 0xbfeef5 : 0xff9a5c), 150, 22);
  panel(`<div class="card">
    <div class="kicker">${game.mission.name.toUpperCase()}</div>
    <h2>${event.sea ? 'A very wet <em>arrival</em>' : 'The hill <em>won</em>'}</h2>
    <p>${event.sea ? 'Matahari is bobbing bravely and the pilot is unhurt, but the mail is damp and the sortie is over.'
      : 'She came in too fast and too steep. The pilot walks away; the mechanics sigh in unison.'}</p>
    <div class="rows">
      <div><span>Rings threaded</span><b>${game.ringsHit} / ${game.mission.rings.length}</b></div>
      <div><span>Touchdown</span><b>${Math.round(event.speed)} kt · ${Math.abs(Math.round(event.vertical * 60))} ft/min</b></div>
      <div><span>Score kept</span><b>${game.score.toLocaleString('en-US')}</b></div>
    </div>
    <p style="font-size:13px">Land slow, aligned and gentle — under 118 knots on the strip, or set her on the sea and take off again.</p>
    <div class="btns"><button class="btn primary" id="p-again">Fly it again</button><button class="btn" id="p-home">Air post</button></div>
  </div>`);
  wirePanel();
}
function wirePanel() {
  const on = (id, fn) => { const el = $(id); if (el) el.onclick = () => { Snd.initAudio(); Snd.uiClick(); fn(); }; };
  on('p-again', () => startMission(game.missionIndex));
  on('p-next', () => startMission(Math.min(MISSIONS.length - 1, game.missionIndex + 1)));
  on('p-home', showTitle);
  on('p-resume', () => { game.state = 'flying'; $('panel').classList.add('hidden'); });
  on('p-takeoff', takeOffAgain);
}
function takeOffAgain() {
  flight.landed = false; flight.y += 26; flight.speed = 96; flight.throttle = 0.85; flight.pitch = 0.08;
  game.state = 'flying'; $('panel').classList.add('hidden');
  toast('Airborne again', 'THE MAIL STILL MATTERS');
}
function handleTouchdown(event) {
  if (!event) return;
  Snd.thud(event.kind === 'crashed' ? 1.2 : 0.7);
  if (event.kind === 'crashed') return failMission(event);
  if (event.kind === 'landed' && game.phase === 'land') return finishMission(event);
  game.state = 'down';
  const where = event.kind === 'splashed' ? 'Down on the lagoon' : event.kind === 'landed' ? 'Down at home — early' : 'Down in a field';
  panel(`<div class="card">
    <div class="kicker">${game.mission.name.toUpperCase()}</div><h2>${where}</h2>
    <p>${game.phase === 'land' ? 'So close — the strip is the long lit one on the south island. Take off and set her down properly.'
      : 'A seaplane can always leave again. Hull ' + Math.round(flight.hull) + '%, fuel ' + Math.round(flight.fuel) + '% — the route is still waiting.'}</p>
    <div class="btns"><button class="btn primary" id="p-takeoff">Take off again ✈</button>
    <button class="btn" id="p-again">Restart sortie</button><button class="btn" id="p-home">Air post</button></div></div>`);
  wirePanel();
}

function showTitle() {
  game.state = 'title'; game.mission = MISSIONS[1];
  setLight(scene, game.mission);
  flight.reset({ x: 180, z: 430, y: 74, heading: -0.5 }, 100);
  game.ringIndex = 0; game.phase = 'rings'; buildRoute();
  $('hud').classList.add('hidden'); $('panel').classList.add('hidden'); $('title').classList.remove('hidden');
  renderMissions();
}
function renderMissions() {
  $('missions').innerHTML = MISSIONS.map((m, i) => `
    <button class="mission ${i === game.selected ? 'selected' : ''}" data-i="${i}">
      <div class="num">SORTIE ${i + 1} · ${m.when} ${saved[m.id] ? '· ' + '★'.repeat(saved[m.id]) : ''}</div>
      <h3>${m.name}</h3><p>${m.blurb}</p>
      <div class="tags">${m.rings.length} RINGS · DROP · LAND</div>
    </button>`).join('');
  document.querySelectorAll('.mission').forEach(el => {
    el.onclick = () => { Snd.initAudio(); Snd.uiClick(); startMission(+el.dataset.i); };
    el.onmouseenter = () => { game.selected = +el.dataset.i; document.querySelectorAll('.mission').forEach(x => x.classList.toggle('selected', +x.dataset.i === game.selected)); };
  });
  $('pilot-record').textContent = saved.sorties
    ? `Pilot record — ${saved.sorties} sorties home · best ${saved.best.toLocaleString('en-US')}`
    : 'Pilot record — no sorties yet';
}
$('fly-now').onclick = () => { Snd.initAudio(); startMission(game.selected); };

bindInput(code => {
  if (code === 'Space') dropCargo();
  if (code === 'KeyC' && game.state === 'flying') {
    game.camera = (game.camera + 1) % 4;
    toast(['Chase camera', 'Cockpit', 'Wing camera', 'Harbour camera'][game.camera], '');
    snapCamera();
  }
  if (code === 'KeyM') toast(Snd.toggleMute() ? 'Sound off' : 'Sound on');
  if (code === 'KeyH' && game.state === 'flying') {
    game.assist = !game.assist;
    toast(game.assist ? 'Harbour autopilot on' : 'You have the aeroplane', game.assist ? 'H TO TAKE HER BACK' : '');
  }
  if (code === 'KeyP' || code === 'Escape') {
    if (game.state === 'flying') {
      game.state = 'paused';
      panel(`<div class="card"><div class="kicker">PAUSED OVER THE SERAI SEA</div><h2>Lantern <em>Sky</em></h2>
        <div class="keys">
          <span><b>Mouse</b> steer</span><span><b>W A S D</b> stick</span>
          <span><b>Shift / Ctrl</b> throttle</span><span><b>1 2 3</b> power settings</span>
          <span><b>Space</b> drop cargo</span><span><b>B</b> air brake</span>
          <span><b>C</b> camera</span><span><b>H</b> harbour autopilot</span>
          <span><b>P</b> pause</span><span><b>M</b> mute</span>
        </div>
        <p>Pull back (S) to climb, bank to turn, and remember: speed is height in the bank, and fuel is neither.</p>
        <div class="btns"><button class="btn primary" id="p-resume">Back to the sky</button>
        <button class="btn" id="p-again">Restart</button><button class="btn" id="p-home">Air post</button></div></div>`);
      wirePanel();
    } else if (game.state === 'paused') { game.state = 'flying'; $('panel').classList.add('hidden'); }
  }
  if (code === 'Enter' && game.state === 'title') { Snd.initAudio(); startMission(game.selected); }
});

// ---- cameras -------------------------------------------------------------
const camPos = new THREE.Vector3(0, 90, 700), camLook = new THREE.Vector3();
function planePos() { return new THREE.Vector3(flight.x, flight.y, flight.z); }
function snapCamera() { camPos.copy(desiredCamera(0).pos); }
function desiredCamera(t) {
  const p = planePos(), f = flight.forward();
  const fwd = new THREE.Vector3(f.x, Math.sin(flight.pitch) * 0.7, f.z).normalize();
  const right = new THREE.Vector3(-f.z, 0, f.x);
  if (game.state === 'title') {
    // off the starboard quarter, plane held right of the title copy
    return {
      pos: p.clone().addScaledVector(fwd, -34).addScaledVector(right, 26)
        .add(new THREE.Vector3(0, 5 + Math.sin(t * 0.11) * 3, 0)),
      look: p.clone().addScaledVector(fwd, 14).addScaledVector(right, -7).add(new THREE.Vector3(0, 0, 0)),
    };
  }
  if (game.camera === 1) { // cockpit: over the cowling, instruments on the glass
    const pos = p.clone().addScaledVector(fwd, -0.5).add(new THREE.Vector3(0, 2.6, 0));
    return { pos, look: pos.clone().addScaledVector(fwd, 120).add(new THREE.Vector3(0, -3, 0)), hard: true };
  }
  if (game.camera === 2) { // bolted to the left wingtip
    const pos = p.clone().addScaledVector(right, -12.5).add(new THREE.Vector3(0, 3.4, 0)).addScaledVector(fwd, -3);
    return { pos, look: p.clone().addScaledVector(fwd, 34), hard: true };
  }
  if (game.camera === 3) { // harbour camera: low, long lens, the world goes by
    return { pos: p.clone().addScaledVector(fwd, -95).addScaledVector(right, 55).add(new THREE.Vector3(0, -6, 0)), look: p.clone().addScaledVector(fwd, 30) };
  }
  const back = 33 + flight.speed * 0.05;
  return {
    pos: p.clone().addScaledVector(fwd, -back).addScaledVector(right, -flight.bank * 8 + 5)
      .add(new THREE.Vector3(0, 6.2 - Math.sin(flight.pitch) * 12, 0)),
    look: p.clone().addScaledVector(fwd, 52).add(new THREE.Vector3(0, 2.5, 0)),
  };
}
function updateCamera(t, dt) {
  const d = desiredCamera(t);
  if (d.hard) camPos.copy(d.pos);
  else camPos.lerp(d.pos, 1 - Math.exp(-dt * (game.state === 'title' ? 1.6 : 4.2)));
  const floor = Math.max(terrainHeight(camPos.x, camPos.z), 0) + 4;
  if (game.camera === 0 || game.state === 'title') camPos.y = Math.max(camPos.y, floor);
  camera.position.copy(camPos);
  if (flight.shake > 0.02 && game.state === 'flying') {
    camera.position.x += (Math.random() - 0.5) * flight.shake * 1.6;
    camera.position.y += (Math.random() - 0.5) * flight.shake * 1.6;
  }
  camLook.lerp(d.look, d.hard ? 1 : 1 - Math.exp(-dt * 7));
  camera.lookAt(camLook);
  if (game.camera !== 1) camera.rotation.z += flight.bank * (game.state === 'title' ? 0.06 : 0.16);
  const wantFov = game.state === 'flying' ? 60 + clamp((flight.speed - 105) / 7, 0, 11) : 58;
  if (Math.abs(camera.fov - wantFov) > 0.05) { camera.fov = lerp(camera.fov, wantFov, dt * 3); camera.updateProjectionMatrix(); }
}

// ---- the sortie ----------------------------------------------------------
function updateFlying(dt, t) {
  game.time += dt;
  let auto = null;
  if (game.assist && game.target) {
    const tg = game.target;
    if (game.phase === 'land') {
      if (Math.hypot(flight.x - RUNWAY.x, flight.z - (RUNWAY.z - 380)) < 75) game.approachDone = true;
      if (!game.approachDone) { auto = flight.autopilotTo(RUNWAY.x, 76, RUNWAY.z - 400); auto.throttle = 0.68; }
      else {
        // a proper glide slope: height bought with distance, power right back,
        // and the nose crabbed into the wind so the strip stays under her
        const glide = 9.6 + Math.max(0, RUNWAY.z - 40 - flight.z) * 0.135;
        auto = flight.autopilotTo(RUNWAY.x - game.mission.wind[0] * 7 - (flight.x - RUNWAY.x) * 0.4, glide, RUNWAY.z + 80);
        auto.pitch = clamp((glide - flight.y) / 16, -0.52, 0.3);
        auto.roll = clamp(auto.roll, -0.55, 0.55);
        auto.throttle = flight.speed > 90 ? 0.04 : 0.3;
      }
    } else if (game.phase === 'drop') {
      auto = flight.autopilotTo(tg.x, tg.y + 58, tg.z); auto.throttle = 0.66;
      if (Math.hypot(flight.x - tg.x, flight.z - tg.z) < 30) dropCargo();
    } else auto = flight.autopilotTo(tg.x, tg.y, tg.z);
  }
  const event = flight.update(dt, game.mission, auto);
  updateCargo(dt);
  if (game.target) game.distance = Math.hypot(flight.x - game.target.x, flight.y - game.target.y, flight.z - game.target.z);
  if (game.phase === 'rings' && game.distance < game.mission.ringR * 1.02) hitRing(game.distance);
  if (flight.fuel < 18 && !game.warned.fuel) { game.warned.fuel = 1; toast('Fuel low', 'EASE THE THROTTLE · HOME IS SOUTH'); }
  if (flight.fuel <= 0 && !game.warned.out) { game.warned.out = 1; toast('Engine out', 'GLIDE HER TO THE SEA OR THE STRIP'); }
  if (flight.stalled && Math.floor(t * 2) !== game.warned.stall) { game.warned.stall = Math.floor(t * 2); Snd.stallHorn(true); }
  if (event) handleTouchdown(event);
  updateHud(flight, game);
}
const TITLE_ROUTE = [[180, 78, 180], [380, 92, -80], [180, 104, -360], [-160, 92, -420], [-380, 80, -120], [-240, 72, 260], [40, 76, 520]];
function updateTitle(dt) {
  const [x, y, z] = TITLE_ROUTE[game.titleWaypoint % TITLE_ROUTE.length];
  flight.update(dt, game.mission, flight.autopilotTo(x, y, z));
  if (Math.hypot(flight.x - x, flight.z - z) < 70) game.titleWaypoint++;
  flight.fuel = 100; flight.hull = 100;
}

let last = performance.now(), trailClock = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = clamp((now - last) / 1000, 0, 0.05); last = now;
  const t = now / 1000;
  if (params.get('shot')) { /* a staged view holds still for the shutter */ }
  else if (game.state === 'flying') updateFlying(dt, t);
  else if (game.state === 'title') updateTitle(dt);
  else if (game.state === 'done' || game.state === 'down') { flight.update(dt, game.mission); updateCargo(dt); }

  plane.position.copy(planePos());
  plane.rotation.set(0, 0, 0);
  plane.rotateY(-flight.heading);
  plane.rotateX(-flight.pitch);
  plane.rotateZ(flight.bank);
  animateSeaplane(plane, t, dt, flight);
  ringMeshes.forEach((r, i) => {
    if (r.userData.lanterns) r.userData.lanterns.rotation.z = t * 0.5;
    if (i === game.ringIndex) { const s = 1 + Math.sin(t * 3.2) * 0.022; r.scale.setScalar(s); }
  });
  if (dropMesh && dropMesh.visible) dropMesh.rotation.y = t * 0.25;
  guideArrow.visible = game.state === 'flying' && !!game.target;
  if (guideArrow.visible) {
    guideArrow.position.set(flight.x, flight.y + 9.5 + Math.sin(t * 2.4) * 0.7, flight.z);
    guideArrow.lookAt(game.target.x, game.target.y + 6, game.target.z);
  }
  // wingtip vapour when she is working, spray when she skims the sea
  trailClock += dt;
  if (trailClock > 0.016 && (game.state === 'flying' || game.state === 'title')) {
    trailClock = 0;
    const f = flight.forward(), right = new THREE.Vector3(-f.z, 0, f.x);
    if (flight.speed > 96 || Math.abs(flight.bank) > 0.55) [-11.3, 11.3].forEach(s => {
      trails.emit(planePos().addScaledVector(right, s).add(new THREE.Vector3(0, 2.3, 0)),
        new THREE.Vector3(-f.x * 4, -1.2, -f.z * 4), new THREE.Color(0x8a7a68), 1.5, 0.5);
    });
    if (flight.y - Math.max(terrainHeight(flight.x, flight.z), 0) < 13 && flight.speed > 70) {
      trails.emit(planePos().add(new THREE.Vector3(0, -3, 0)),
        new THREE.Vector3(-f.x * 14, 6, -f.z * 14), new THREE.Color(0x9fc8d4), 0.9, 2.4);
    }
  }
  trails.update(dt);
  animateWorld(t, dt, planePos());
  updateCamera(t, dt);
  Snd.flightAudio(flight.throttle, flight.speed, game.state === 'flying' || game.state === 'title');
  renderer.render(scene, camera);
}

// ---- staged views for the maker's screenshots, and a test handle ----------
function stage(shot) {
  if (shot === 'title') { showTitle(); flight.x = 240; flight.z = 240; flight.y = 82; flight.heading = -0.7; flight.bank = 0.32; snapCamera(); camLook.copy(planePos()); return; }
  if (shot === 'night') {
    startMission(4, true);
    game.ringIndex = 3; game.ringsHit = 3; game.score = 2480; game.time = 74; buildRoute(); refreshObjective();
    Object.assign(flight, { x: 390, z: -300, y: 116, heading: -0.72, bank: 0.38, speed: 126, throttle: 0.78, fuel: 71 });
  } else if (shot === 'landing') {
    startMission(1, true);
    game.ringIndex = game.mission.rings.length; game.ringsHit = game.mission.rings.length;
    game.phase = 'land'; game.score = 6420; game.time = 158; flight.cargoAboard = false;
    buildRoute(); refreshObjective();
    Object.assign(flight, { x: RUNWAY.x + 6, z: RUNWAY.z - 285, y: 40, heading: Math.PI - 0.04, bank: 0.06, pitch: -0.07, speed: 84, throttle: 0.32, fuel: 38 });
  } else if (shot === 'drop') {
    startMission(2, true);
    game.ringIndex = game.mission.rings.length; game.ringsHit = 7; game.phase = 'drop'; game.score = 4890; game.time = 112;
    buildRoute(); refreshObjective();
    Object.assign(flight, { x: 380, z: 210, y: 74, heading: 2.45, bank: 0.3, speed: 108, throttle: 0.62, fuel: 57 });
    dropCargo();
    if (fallingCargo) { fallingCargo.age = 1.6; fallingCargo.group.position.set(424, 52, 282); }
  } else { // cover: sunset, banking for the ring over the high island
    startMission(1, true);
    game.ringIndex = 3; game.ringsHit = 3; game.perfects = 1; game.score = 2860; game.time = 68;
    buildRoute(); refreshObjective();
    Object.assign(flight, { x: 386, z: -292, y: 110, heading: -0.80, bank: 0.40, pitch: 0.05, speed: 132, throttle: 0.82, fuel: 76 });
  }
  if (game.target) game.distance = Math.hypot(flight.x - game.target.x, flight.y - game.target.y, flight.z - game.target.z);
  updateHud(flight, game);
  snapCamera(); camLook.copy(desiredCamera(0).look);
  // let the vapour trails draw themselves before the shutter
  for (let i = 0; i < 46; i++) {
    const f = flight.forward(), right = new THREE.Vector3(-f.z, 0, f.x);
    [-11.3, 11.3].forEach(s => trails.emit(
      planePos().addScaledVector(right, s).add(new THREE.Vector3(-f.x * i * 1.7, 2.3 - i * 0.05, -f.z * i * 1.7)),
      new THREE.Vector3(), new THREE.Color(0x7a6a58), 3, 0.7));
  }
}
if (params.get('shot')) stage(params.get('shot'));
else showTitle();
requestAnimationFrame(frame);

window.LanternSky = {
  game, flight, startMission, dropCargo, MISSIONS, camera, plane, desiredCamera,
  // Flies a whole sortie on the harbour autopilot in fast-forward: the
  // maker's proof that rings, cargo and the landing all really happen.
  proveSortie(index = 0, maxSeconds = 600) {
    startMission(index, true); game.assist = true;
    const log = [];
    let lastPhase = game.phase, lastRing = 0;
    for (let s = 0; s < maxSeconds * 20 && game.state === 'flying'; s++) {
      updateFlying(0.05, s * 0.05);
      if (game.ringIndex !== lastRing) { lastRing = game.ringIndex; log.push(`ring ${lastRing} at ${fmtTime(game.time)}`); }
      if (game.phase !== lastPhase) { lastPhase = game.phase; log.push(`phase ${lastPhase} at ${fmtTime(game.time)}`); }
      if (game.state === 'down') { log.push('down early — taking off again'); takeOffAgain(); game.assist = true; }
    }
    return { state: game.state, phase: game.phase, rings: game.ringsHit, of: game.mission.rings.length,
      dropDistance: game.dropDistance, score: game.score, time: Math.round(game.time),
      fuel: Math.round(flight.fuel), hull: Math.round(flight.hull), landed: flight.landed, log };
  },
};
