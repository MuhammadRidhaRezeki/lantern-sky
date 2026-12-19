// The Serai Archipelago: a hand-shaped low-poly island chain built entirely
// from code — displaced terrain with painted vertices, a shader sea, instanced
// palm-and-pine forests, harbour villages with lit windows, a lighthouse,
// windmills, boats, clouds, and the grass home field with its hangar and tower.
import * as THREE from 'three';
import { RUNWAY } from './missions.js';

export function seeded(n) { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function noise2(x, z) {
  return Math.sin(x * 0.021 + z * 0.013) * 0.5 + Math.sin(x * 0.007 - z * 0.017 + 2.1) * 0.35
    + Math.sin((x + z) * 0.045) * 0.15;
}
// cx, cz, radius, peak — the home island first, then the ring of neighbours.
export const ISLANDS = [
  [-40, 760, 330, 30], [330, 430, 210, 38], [520, -60, 250, 64], [300, -520, 230, 52],
  [-60, -620, 270, 74], [-470, -430, 220, 58], [-560, -40, 240, 46], [-380, 330, 200, 36],
  [80, -140, 150, 22], [760, 300, 170, 34], [-820, 240, 180, 40], [120, 980, 200, 26],
  [-700, -700, 190, 44], [720, -640, 200, 48],
];
export function terrainHeight(x, z) {
  let h = -7;
  for (const [cx, cz, r, peak] of ISLANDS) {
    const d = Math.hypot(x - cx, z - cz) / r;
    if (d < 1.35) {
      const dome = Math.max(0, 1 - d * d);
      const ridge = 1 + noise2(x, z) * 0.42 + Math.sin(Math.atan2(z - cz, x - cx) * 5 + cx) * 0.08;
      h = Math.max(h, -6 + Math.pow(dome, 1.35) * peak * ridge);
    }
  }
  // flatten the home field so the strip sits on honest grass
  const rd = Math.hypot((x - RUNWAY.x) / 95, (z - RUNWAY.z) / 210);
  if (rd < 1.4) { const k = Math.max(0, Math.min(1, (1.4 - rd) / 0.7)); h = h * (1 - k) + 7.5 * k; }
  return h;
}

let skyMat, waterMat, sunLight, hemi, windmills = [], boats = [], cloudGroup, beacon, runwayLights = [], lanternGlow;
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
function mat(color, opts = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.92, metalness: 0, flatShading: true, ...opts }); }

function buildSky(scene) {
  skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: {
      top: { value: new THREE.Color(0x27356e) }, mid: { value: new THREE.Color(0xb75d7e) },
      low: { value: new THREE.Color(0xffb36b) }, sunColor: { value: new THREE.Color(0xffdf9e) },
      sunDir: { value: V3(-0.62, 0.13, -0.72).normalize() }, night: { value: 0 }, time: { value: 0 },
    },
    vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position);
      vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.0); gl_Position = p.xyww; }`,
    fragmentShader: `
      varying vec3 vDir; uniform vec3 top, mid, low, sunColor, sunDir; uniform float night, time;
      float hash(vec3 p){ return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
      void main(){
        float h = clamp(vDir.y, -0.08, 1.0);
        vec3 c = mix(low, mid, smoothstep(0.0, 0.20, h));
        c = mix(c, top, smoothstep(0.14, 0.62, h));
        float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
        c += sunColor * (pow(s, 350.0) * 1.6 + pow(s, 24.0) * 0.55 + pow(s, 4.0) * 0.16);
        if (night > 0.5) {
          vec3 cell = floor(vDir * 220.0);
          float star = step(0.9975, hash(cell)) * smoothstep(0.05, 0.3, h);
          c += vec3(0.9, 0.95, 1.0) * star * (0.7 + 0.3 * sin(time * 2.0 + hash(cell + 1.0) * 20.0));
          c += sunColor * pow(s, 900.0) * 1.2;
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(4000, 32, 18), skyMat);
  sky.frustumCulled = false; scene.add(sky);
  hemi = new THREE.HemisphereLight(0xbfd9ff, 0x5a6b4a, 0.9); scene.add(hemi);
  sunLight = new THREE.DirectionalLight(0xffb37a, 2.5);
  sunLight.castShadow = true;
  sunLight.shadow.mapSize.set(2048, 2048);
  Object.assign(sunLight.shadow.camera, { left: -260, right: 260, top: 260, bottom: -260, near: 10, far: 1400 });
  sunLight.shadow.bias = -0.0004;
  scene.add(sunLight); scene.add(sunLight.target);
  scene.fog = new THREE.Fog(0xe8a37c, 700, 2900);
}

function buildSea(scene) {
  waterMat = new THREE.ShaderMaterial({
    fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      time: { value: 0 }, deep: { value: new THREE.Color(0x14506e) },
      shallow: { value: new THREE.Color(0x2b9db3) }, sunColor: { value: new THREE.Color(0xffc98a) },
      sunDir: { value: V3(-0.62, 0.13, -0.72).normalize() },
    }]),
    vertexShader: `
      varying vec3 vW; uniform float time;
      #include <fog_pars_vertex>
      void main(){ vec4 w = modelMatrix * vec4(position,1.0);
        w.y += sin(w.x*0.045+time*1.3)*0.35 + cos(w.z*0.06+time*0.9)*0.3; vW = w.xyz;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `
      varying vec3 vW; uniform float time; uniform vec3 deep, shallow, sunColor, sunDir;
      #include <fog_pars_fragment>
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
      void main(){
        float ripple = sin(vW.x*0.11 + time*1.2 + sin(vW.z*0.07)*2.4) * sin(vW.z*0.09 - time*0.9);
        float sparkle = step(0.986, hash(floor(vW.xz*1.4) + floor(time*2.0)));
        vec3 c = mix(deep, shallow, 0.5 + ripple*0.28);
        vec3 viewDir = normalize(cameraPosition - vW);
        float glint = pow(max(dot(reflect(-normalize(sunDir), vec3(ripple*0.14,1.0,ripple*0.1)), viewDir), 0.0), 42.0);
        c += sunColor * (glint*1.15 + sparkle*0.35);
        c = mix(c, shallow*1.25, smoothstep(0.75,1.0,ripple)*0.35);
        gl_FragColor = vec4(c, 1.0);
        #include <fog_fragment>
      }`,
  });
  const sea = new THREE.Mesh(new THREE.PlaneGeometry(5200, 5200, 90, 90), waterMat);
  sea.rotation.x = -Math.PI / 2; sea.position.y = 0; scene.add(sea);
}

function buildTerrain(scene) {
  const SIZE = 2600, SEG = 210;
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, colors = new Float32Array(pos.count * 3);
  const sand = new THREE.Color(0xe8cf9a), grassA = new THREE.Color(0x4d8f57), grassB = new THREE.Color(0x77b06a),
    forest = new THREE.Color(0x2f6b4f), rock = new THREE.Color(0x8a7a72), peak = new THREE.Color(0xd9c9b8),
    reef = new THREE.Color(0x3fa8a0), c = new THREE.Color();
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = terrainHeight(x, z);
    pos.setY(i, h);
    const slope = Math.abs(terrainHeight(x + 9, z) - h) + Math.abs(terrainHeight(x, z + 9) - h);
    const n = seeded(Math.floor(x / 13) * 91 + Math.floor(z / 13) * 57);
    if (h < 0.6) c.copy(reef).lerp(sand, Math.max(0, (h + 4) / 5));
    else if (h < 3.2) c.copy(sand);
    else if (slope > 9.5) c.copy(rock).lerp(peak, Math.min(1, h / 80));
    else if (h > 52) c.copy(forest).lerp(rock, (h - 52) / 34);
    else c.copy(grassA).lerp(grassB, n).lerp(forest, Math.max(0, (h - 18) / 46));
    c.offsetHSL(0, 0, (n - 0.5) * 0.035);
    colors.set([c.r, c.g, c.b], i * 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  const land = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: true }));
  land.receiveShadow = true; scene.add(land);
}

function scatter(count, test) {
  const out = []; let i = 0;
  while (out.length < count && i < count * 40) {
    i++;
    const x = (seeded(i * 3.7) - 0.5) * 2200, z = (seeded(i * 9.1 + 40) - 0.5) * 2200;
    const h = terrainHeight(x, z);
    if (test(x, z, h, i)) out.push([x, h, z, i]);
  }
  return out;
}
const dummy = new THREE.Object3D();
function instanced(scene, geo, material, list, place, shadow = true) {
  const m = new THREE.InstancedMesh(geo, material, list.length);
  list.forEach((p, i) => { place(p, i); dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
  m.castShadow = shadow; m.receiveShadow = true; scene.add(m); return m;
}

function buildForests(scene) {
  const far = (x, z) => Math.hypot((x - RUNWAY.x) / 80, (z - RUNWAY.z) / 190) > 1.15;
  const pines = scatter(1500, (x, z, h) => h > 5 && h < 58 && far(x, z));
  instanced(scene, new THREE.CylinderGeometry(0.35, 0.55, 4, 5), mat(0x6b4a33), pines, ([x, h, z]) => {
    dummy.position.set(x, h + 2, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
  });
  const greens = [0x256b4a, 0x2f7d52, 0x1e5c44, 0x3c8a5a];
  const canopy = instanced(scene, new THREE.ConeGeometry(3.4, 11, 7), mat(0xffffff), pines, ([x, h, z, i]) => {
    const s = 0.75 + seeded(i) * 0.9;
    dummy.position.set(x, h + 4 + 5.5 * s, z); dummy.rotation.set(0, seeded(i * 2) * 6.3, 0); dummy.scale.set(s, s, s);
  });
  pines.forEach((p, i) => canopy.setColorAt(i, new THREE.Color(greens[i % 4])));
  const tops = instanced(scene, new THREE.ConeGeometry(2.1, 7, 7), mat(0xffffff), pines, ([x, h, z, i]) => {
    const s = 0.75 + seeded(i) * 0.9;
    dummy.position.set(x, h + 4 + 11.5 * s, z); dummy.rotation.set(0, seeded(i * 2) * 6.3, 0); dummy.scale.set(s, s, s);
  });
  pines.forEach((p, i) => tops.setColorAt(i, new THREE.Color(greens[(i + 2) % 4]).offsetHSL(0, 0, 0.04)));
  // palms along the beaches: a leaning trunk and a star of fronds
  const palms = scatter(340, (x, z, h) => h > 1.2 && h < 6.5 && far(x, z));
  instanced(scene, new THREE.CylinderGeometry(0.22, 0.4, 9, 5), mat(0x9a7a55), palms, ([x, h, z, i]) => {
    dummy.position.set(x, h + 4.5, z); dummy.rotation.set((seeded(i) - 0.5) * 0.35, seeded(i * 3) * 6.3, (seeded(i * 5) - 0.5) * 0.35); dummy.scale.setScalar(0.85 + seeded(i * 7) * 0.5);
  });
  instanced(scene, new THREE.ConeGeometry(4.6, 2.2, 8), mat(0x3f9a5f), palms, ([x, h, z, i]) => {
    const s = 0.85 + seeded(i * 7) * 0.5;
    dummy.position.set(x, h + 9.4 * s, z); dummy.rotation.set(Math.PI, seeded(i) * 6.3, 0); dummy.scale.set(s, s, s);
  });
  const rocks = scatter(240, (x, z, h) => h > -2 && h < 40);
  instanced(scene, new THREE.DodecahedronGeometry(2.4, 0), mat(0x7d726c), rocks, ([x, h, z, i]) => {
    dummy.position.set(x, Math.max(h, 0) + 0.6, z); dummy.rotation.set(seeded(i) * 3, seeded(i * 2) * 3, 0);
    dummy.scale.set(0.6 + seeded(i * 4) * 1.8, 0.5 + seeded(i * 6), 0.6 + seeded(i * 8) * 1.4);
  });
}

export const VILLAGES = [
  [-330, -40, 'Kala'], [-340, 180, 'Tembaga'], [470, 330, 'Sago'], [180, 640, 'Home harbour'],
  [430, -330, 'Rumbia'], [-140, -470, 'Tinggi'], [90, -180, 'Pasir'], [-520, 90, 'Ombak'],
];
function buildVillages(scene) {
  const houses = [];
  VILLAGES.forEach(([vx, vz], v) => {
    for (let i = 0; i < 17; i++) {
      const a = seeded(v * 100 + i * 7) * Math.PI * 2, r = 8 + seeded(v * 100 + i * 13) * 62;
      const x = vx + Math.cos(a) * r, z = vz + Math.sin(a) * r * 0.8, h = terrainHeight(x, z);
      if (h > 2.2 && h < 34) houses.push([x, h, z, v * 100 + i]);
    }
  });
  const walls = [0xf2e3c8, 0xe8c9a8, 0xd9e6dd, 0xf0d4b8, 0xcfe0e8];
  const body = instanced(scene, new THREE.BoxGeometry(7, 5, 6), mat(0xffffff), houses, ([x, h, z, i]) => {
    dummy.position.set(x, h + 2.5, z); dummy.rotation.set(0, seeded(i * 3) * 6.3, 0);
    dummy.scale.set(0.8 + seeded(i) * 0.6, 0.85 + seeded(i * 5) * 0.7, 0.8 + seeded(i * 7) * 0.5);
  });
  houses.forEach((p, i) => body.setColorAt(i, new THREE.Color(walls[i % 5])));
  const roofs = [0xb8503c, 0x9a4436, 0x2e6f73, 0xc46a3d];
  const roof = instanced(scene, new THREE.ConeGeometry(5.6, 3.6, 4), mat(0xffffff), houses, ([x, h, z, i]) => {
    const sy = 0.85 + seeded(i * 5) * 0.7;
    dummy.position.set(x, h + 5 * sy + 1.7, z); dummy.rotation.set(0, seeded(i * 3) * 6.3 + Math.PI / 4, 0);
    dummy.scale.set(0.85 + seeded(i) * 0.6, 1, 0.78 + seeded(i * 7) * 0.5);
  });
  houses.forEach((p, i) => roof.setColorAt(i, new THREE.Color(roofs[i % 4])));
  // lit windows — the villages glow as the light goes
  const wins = [];
  houses.forEach(([x, h, z, i]) => { for (let k = 0; k < 3; k++) wins.push([x + (seeded(i + k * 31) - 0.5) * 6, h + 2 + seeded(i + k * 17) * 2.4, z + (seeded(i + k * 43) - 0.5) * 6, i + k]); });
  lanternGlow = new THREE.MeshBasicMaterial({ color: 0xffc46b });
  instanced(scene, new THREE.BoxGeometry(0.85, 1.1, 0.85), lanternGlow, wins, ([x, h, z]) => {
    dummy.position.set(x, h, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1);
  }, false);
  // harbour lanterns on poles around every village
  const poles = [];
  VILLAGES.forEach(([vx, vz], v) => { for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28, x = vx + Math.cos(a) * (26 + seeded(v + i) * 40), z = vz + Math.sin(a) * 34; const h = terrainHeight(x, z); if (h > 1) poles.push([x, h, z, i]); } });
  instanced(scene, new THREE.CylinderGeometry(0.12, 0.12, 7, 4), mat(0x4a3a30), poles, ([x, h, z]) => { dummy.position.set(x, h + 3.5, z); dummy.rotation.set(0, 0, 0); dummy.scale.setScalar(1); }, false);
  instanced(scene, new THREE.SphereGeometry(0.85, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffb84d }), poles, ([x, h, z]) => { dummy.position.set(x, h + 7.4, z); dummy.rotation.set(0, 0, 0); dummy.scale.set(1, 1.25, 1); }, false);
}

function buildLighthouse(scene) {
  const g = new THREE.Group(), x = -520, z = -470, h = Math.max(terrainHeight(x, z), 4);
  g.position.set(x, h, z);
  for (let i = 0; i < 5; i++) {
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(4.6 - i * 0.35, 5 - i * 0.35, 8, 14), mat(i % 2 ? 0xc8452f : 0xf4ead6));
    seg.position.y = 4 + i * 8; seg.castShadow = true; g.add(seg);
  }
  const lamp = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 4.4, 10),
    new THREE.MeshBasicMaterial({ color: 0xffe2a0 }));
  lamp.position.y = 43; g.add(lamp);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(4.2, 4, 10), mat(0x24344d)); cap.position.y = 47.4; g.add(cap);
  const house = new THREE.Mesh(new THREE.BoxGeometry(12, 6, 9), mat(0xf2e3c8)); house.position.set(11, 3, 4); house.castShadow = true; g.add(house);
  const roof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 4.5, 4), mat(0xb8503c));
  roof.position.set(11, 8.2, 4); roof.rotation.y = Math.PI / 4; g.add(roof);
  beacon = new THREE.Mesh(new THREE.ConeGeometry(16, 190, 16, 1, true),
    new THREE.MeshBasicMaterial({ color: 0xffe6ae, transparent: true, opacity: 0.13, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  beacon.rotation.z = Math.PI / 2 - 0.06; beacon.position.set(95, 40, 0);
  const pivot = new THREE.Group(); pivot.add(beacon); pivot.position.y = 3; g.add(pivot);
  beacon = pivot;
  scene.add(g);
}

function buildWindmillsAndBoats(scene) {
  [[250, 520], [-250, -180], [420, -430], [-90, -380]].forEach(([x, z], n) => {
    const h = Math.max(terrainHeight(x, z), 6), g = new THREE.Group(); g.position.set(x, h, z);
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 3.6, 26, 8), mat(0xe9dcc2));
    tower.position.y = 13; tower.castShadow = true; g.add(tower);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(3.4, 4.5, 8), mat(0x2e6f73)); cap.position.y = 28; g.add(cap);
    const rotor = new THREE.Group(); rotor.position.set(0, 26, 3.4);
    for (let i = 0; i < 4; i++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(1.7, 13, 0.25), mat(0xf4ead6));
      blade.position.y = 6.5;
      const arm = new THREE.Group(); arm.rotation.z = i * Math.PI / 2; arm.add(blade); rotor.add(arm);
    }
    g.add(rotor); g.rotation.y = n * 1.3; windmills.push(rotor); scene.add(g);
  });
  for (let i = 0; i < 16; i++) {
    const g = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.BoxGeometry(4.4, 2.2, 13), mat([0xb8503c, 0x2e6f73, 0xe9dcc2, 0x33507a][i % 4]));
    hull.position.y = 1; g.add(hull);
    const bow = new THREE.Mesh(new THREE.ConeGeometry(2.2, 5, 4), mat(0x8a6a4a));
    bow.rotation.x = -Math.PI / 2; bow.rotation.y = Math.PI / 4; bow.position.set(0, 1, -8.6); g.add(bow);
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 13, 5), mat(0x6b4a33)); mast.position.y = 8; g.add(mast);
    const sailShape = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0, 10.5), new THREE.Vector2(6.4, 0.8)]);
    const sail = new THREE.Mesh(new THREE.ShapeGeometry(sailShape),
      new THREE.MeshStandardMaterial({ color: i % 3 ? 0xfff3d9 : 0xffb36b, side: THREE.DoubleSide, roughness: 0.9 }));
    sail.position.set(0.2, 2.6, 0); sail.rotation.y = Math.PI / 2; g.add(sail);
    const a = seeded(i * 17) * 6.28, r = 260 + seeded(i * 29) * 620;
    let x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (terrainHeight(x, z) > 0) { x *= 1.35; z *= 1.35; }
    g.position.set(x, 0.4, z); g.rotation.y = seeded(i * 7) * 6.28;
    g.userData = { phase: i * 1.7, speed: 1.2 + seeded(i) * 1.6, heading: g.rotation.y };
    boats.push(g); scene.add(g);
  }
}

function buildHomeField(scene) {
  const g = new THREE.Group(); const y = 7.6;
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(RUNWAY.width, RUNWAY.length), mat(0x4c5058, { roughness: 1 }));
  strip.rotation.x = -Math.PI / 2; strip.position.set(RUNWAY.x, y + 0.15, RUNWAY.z); strip.receiveShadow = true; g.add(strip);
  const paint = new THREE.MeshBasicMaterial({ color: 0xfff3d9 });
  for (let i = -6; i <= 6; i++) {
    const dash = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 10), paint);
    dash.rotation.x = -Math.PI / 2; dash.position.set(RUNWAY.x, y + 0.3, RUNWAY.z + i * 19); g.add(dash);
  }
  [-1, 1].forEach(s => {
    for (let i = 0; i < 6; i++) {
      const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 13), paint);
      bar.rotation.x = -Math.PI / 2;
      bar.position.set(RUNWAY.x - 9 + i * 3.6, y + 0.3, RUNWAY.z + s * (RUNWAY.length / 2 - 12)); g.add(bar);
    }
    const edge = new THREE.Mesh(new THREE.PlaneGeometry(0.7, RUNWAY.length), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    edge.rotation.x = -Math.PI / 2; edge.position.set(RUNWAY.x + s * (RUNWAY.width / 2 - 0.6), y + 0.3, RUNWAY.z); g.add(edge);
  });
  // edge lights, amber one side, teal the other — unmistakable at night
  const lightGeo = new THREE.SphereGeometry(0.75, 8, 6);
  for (let i = 0; i <= 14; i++) [-1, 1].forEach(s => {
    const m = new THREE.Mesh(lightGeo, new THREE.MeshBasicMaterial({ color: s < 0 ? 0xffb84d : 0x4de8d8 }));
    m.position.set(RUNWAY.x + s * (RUNWAY.width / 2 + 2.4), y + 1.1, RUNWAY.z - RUNWAY.length / 2 + i * (RUNWAY.length / 14));
    g.add(m); runwayLights.push(m);
  });
  // hangar with a curved roof, control tower, fuel drums, windsock, parked crates
  const hangar = new THREE.Group(); hangar.position.set(RUNWAY.x + 52, y, RUNWAY.z + 60);
  const walls = new THREE.Mesh(new THREE.BoxGeometry(38, 13, 30), mat(0x2e6f73)); walls.position.y = 6.5; walls.castShadow = true; hangar.add(walls);
  const roof = new THREE.Mesh(new THREE.CylinderGeometry(16, 16, 38, 14, 1, false, 0, Math.PI), mat(0xc46a3d));
  roof.rotation.z = Math.PI / 2; roof.rotation.y = Math.PI / 2; roof.position.y = 13; roof.scale.set(1, 1, 0.55); hangar.add(roof);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(24, 11), mat(0x1c2c3a)); door.position.set(-19.2, 5.5, 0); door.rotation.y = -Math.PI / 2; hangar.add(door);
  g.add(hangar);
  const tower = new THREE.Group(); tower.position.set(RUNWAY.x + 44, y, RUNWAY.z - 46);
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 4.6, 30, 8), mat(0xf2e3c8)); shaft.position.y = 15; shaft.castShadow = true; tower.add(shaft);
  const cab = new THREE.Mesh(new THREE.CylinderGeometry(6.4, 5.2, 6, 8),
    new THREE.MeshStandardMaterial({ color: 0x9fd8e8, roughness: 0.15, metalness: 0.3, emissive: 0x2a4a5a }));
  cab.position.y = 33; tower.add(cab);
  const tcap = new THREE.Mesh(new THREE.ConeGeometry(7.6, 4.4, 8), mat(0xb8503c)); tcap.position.y = 38; tower.add(tcap);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(1.1, 8, 6), new THREE.MeshBasicMaterial({ color: 0x6bffb0 })); lamp.position.y = 41; tower.add(lamp);
  g.add(tower);
  for (let i = 0; i < 9; i++) {
    const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 3.4, 9), mat(i % 2 ? 0xc8452f : 0x33507a));
    drum.position.set(RUNWAY.x + 30 + (i % 3) * 4, y + 1.7, RUNWAY.z + 18 + Math.floor(i / 3) * 4); drum.castShadow = true; g.add(drum);
  }
  for (let i = 0; i < 7; i++) {
    const crate = new THREE.Mesh(new THREE.BoxGeometry(3.4, 3.4, 3.4), mat(0xa97c50));
    crate.position.set(RUNWAY.x - 30 + seeded(i * 9) * 10, y + 1.7 + (i > 4 ? 3.4 : 0), RUNWAY.z - 10 + i * 5);
    crate.rotation.y = seeded(i) * 0.8; crate.castShadow = true; g.add(crate);
  }
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 17, 5), mat(0xd8d8d8));
  pole.position.set(RUNWAY.x - 26, y + 8.5, RUNWAY.z + 44); g.add(pole);
  const sock = new THREE.Mesh(new THREE.ConeGeometry(1.7, 8, 8), mat(0xff7a3c));
  sock.rotation.z = Math.PI / 2.25; sock.position.set(RUNWAY.x - 21.5, y + 16, RUNWAY.z + 44); g.add(sock);
  g.userData.sock = sock;
  scene.add(g); return g;
}

function buildClouds(scene) {
  cloudGroup = new THREE.Group();
  const puffs = [];
  for (let i = 0; i < 86; i++) {
    const cx = (seeded(i * 13) - 0.5) * 3000, cz = (seeded(i * 29 + 7) - 0.5) * 3000;
    const cy = 215 + seeded(i * 7) * 160, n = 5 + Math.floor(seeded(i * 3) * 5);
    for (let k = 0; k < n; k++) puffs.push([cx + (k - n / 2) * 17 + seeded(i + k) * 10, cy + (seeded(i * 5 + k) - 0.5) * 9, cz + (seeded(i * 11 + k) - 0.5) * 26, 13 + seeded(i * 17 + k) * 17]);
  }
  const m = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 16, 12),
    new THREE.MeshStandardMaterial({ color: 0xfff6ec, emissive: 0x8a5f4d, emissiveIntensity: 0.38, roughness: 1, transparent: true, opacity: 0.97 }), puffs.length);
  puffs.forEach(([x, y, z, s], i) => {
    dummy.position.set(x, y, z); dummy.rotation.set(0, seeded(i) * 3, 0); dummy.scale.set(s * 1.45, s * 0.66, s);
    dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix);
  });
  cloudGroup.add(m); cloudGroup.userData.mat = m.material; scene.add(cloudGroup);
}

// A golden objective ring: torus, inner shimmer disc, orbiting lanterns, light pillar.
export function makeRing(radius, active = true) {
  const g = new THREE.Group();
  const gold = new THREE.MeshStandardMaterial({ color: 0xffb84d, emissive: 0xcc7208, emissiveIntensity: active ? 1.15 : 0.25, roughness: 0.3, metalness: 0.55, transparent: !active, opacity: active ? 1 : 0.45 });
  const torus = new THREE.Mesh(new THREE.TorusGeometry(radius, active ? 0.85 : 0.5, 12, 56), gold);
  g.add(torus);
  const inner = new THREE.Mesh(new THREE.TorusGeometry(radius - 1.7, 0.22, 8, 48),
    new THREE.MeshBasicMaterial({ color: 0xffe6ae, transparent: true, opacity: active ? 0.9 : 0.3 }));
  g.add(inner);
  if (active) {
    const disc = new THREE.Mesh(new THREE.CircleGeometry(radius - 0.6, 40),
      new THREE.MeshBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: 0.10, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    g.add(disc);
    const lanterns = new THREE.Group();
    for (let i = 0; i < 10; i++) {
      const l = new THREE.Mesh(new THREE.SphereGeometry(1.05, 8, 6), new THREE.MeshBasicMaterial({ color: i % 2 ? 0xffd166 : 0xff8a5c }));
      const a = i / 10 * Math.PI * 2;
      l.position.set(Math.cos(a) * radius, Math.sin(a) * radius, 0); l.scale.y = 1.3; lanterns.add(l);
    }
    g.add(lanterns); g.userData.lanterns = lanterns;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 2.6, 320, 10, 1, true),
      new THREE.MeshBasicMaterial({ color: 0xffcf7a, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
    pillar.position.y = 90; g.add(pillar);
  }
  g.userData.torus = torus;
  return g;
}
export function makeDropTarget() {
  const g = new THREE.Group();
  [26, 18, 10].forEach((r, i) => {
    const ring = new THREE.Mesh(new THREE.RingGeometry(r - 2.2, r, 44),
      new THREE.MeshBasicMaterial({ color: [0x4de8d8, 0xfff3d9, 0xffb84d][i], side: THREE.DoubleSide, transparent: true, opacity: 0.92 }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.6 + i * 0.15; g.add(ring);
  });
  const pillar = new THREE.Mesh(new THREE.CylinderGeometry(1, 2.4, 300, 10, 1, true),
    new THREE.MeshBasicMaterial({ color: 0x4de8d8, transparent: true, opacity: 0.15, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
  pillar.position.y = 140; g.add(pillar);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * 6.28;
    const flag = new THREE.Mesh(new THREE.ConeGeometry(1.6, 5, 4), mat(i % 2 ? 0xff7a3c : 0x2ec4a6));
    flag.position.set(Math.cos(a) * 28, 3, Math.sin(a) * 28); g.add(flag);
  }
  return g;
}

let homeField;
export function buildWorld(scene) {
  buildSky(scene); buildSea(scene); buildTerrain(scene); buildForests(scene);
  buildVillages(scene); buildLighthouse(scene); buildWindmillsAndBoats(scene);
  homeField = buildHomeField(scene); buildClouds(scene);
}
export function setLight(scene, mission) {
  const s = mission.sky, dir = V3(...s.sunPos).normalize();
  skyMat.uniforms.top.value.set(s.top); skyMat.uniforms.mid.value.set(s.mid);
  skyMat.uniforms.low.value.set(s.low); skyMat.uniforms.sunColor.value.set(s.sun);
  skyMat.uniforms.sunDir.value.copy(dir); skyMat.uniforms.night.value = mission.night ? 1 : 0;
  waterMat.uniforms.sunDir.value.copy(dir);
  waterMat.uniforms.sunColor.value.set(mission.night ? 0x8fa8d8 : 0xffc98a);
  waterMat.uniforms.deep.value.set(mission.night ? 0x0a2438 : mission.storm ? 0x1d3d4a : 0x14506e);
  waterMat.uniforms.shallow.value.set(mission.night ? 0x17445e : mission.storm ? 0x2e5a66 : 0x2b9db3);
  scene.fog.color.set(s.fog);
  scene.fog.near = mission.storm ? 380 : 700; scene.fog.far = mission.storm ? 1700 : 2900;
  hemi.intensity = s.hemi; sunLight.intensity = s.dir; sunLight.color.set(s.dirColor);
  sunLight.userData.dir = dir;
  cloudGroup.userData.mat.color.set(mission.night ? 0x46587a : mission.storm ? 0x7c8a99 : 0xffe4cf);
  cloudGroup.userData.mat.emissive.set(mission.night ? 0x141e33 : mission.storm ? 0x2c353d
    : (mission.id === 'medicine' || mission.id === 'morning') ? 0x5a6a78 : 0x8a5f4d);
  cloudGroup.position.y = mission.storm ? -95 : 0;
  beacon.visible = !!(mission.night || mission.storm || mission.id === 'lanterns' || mission.id === 'regatta');
  return dir;
}
export function animateWorld(t, dt, focus) {
  skyMat.uniforms.time.value = t; waterMat.uniforms.time.value = t;
  windmills.forEach((w, i) => { w.rotation.z += dt * (0.7 + i * 0.13); });
  boats.forEach(b => {
    b.position.y = 0.4 + Math.sin(t * 1.2 + b.userData.phase) * 0.45;
    b.rotation.z = Math.sin(t + b.userData.phase) * 0.05;
    b.position.x += Math.sin(b.userData.heading) * b.userData.speed * dt;
    b.position.z += Math.cos(b.userData.heading) * b.userData.speed * dt;
    if (Math.hypot(b.position.x, b.position.z) > 1250) b.userData.heading += Math.PI;
  });
  cloudGroup.position.x = Math.sin(t * 0.004) * 60;
  if (beacon.visible) beacon.rotation.y = t * 0.45;
  runwayLights.forEach((l, i) => { const s = 1 + Math.sin(t * 4 - i * 0.55) * 0.22; l.scale.setScalar(s); });
  if (homeField) homeField.userData.sock.rotation.y = Math.sin(t * 1.7) * 0.3;
  if (focus && sunLight.userData.dir) {
    sunLight.position.copy(focus).addScaledVector(sunLight.userData.dir, 700);
    sunLight.target.position.copy(focus);
  }
}
