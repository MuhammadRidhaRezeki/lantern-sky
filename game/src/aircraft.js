// "Matahari", the Serai Air Post's cream-and-teal seaplane, modelled from
// primitives: tapered fuselage, glass canopy with a pilot inside, high wing
// with struts and lantern pods, twin floats, a spinning three-blade prop with
// a translucent blur disc, control surfaces that actually move, and nav lights.
import * as THREE from 'three';

const M = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.08, ...o });
const CREAM = M(0xf6ead2), TEAL = M(0x146b6e), ORANGE = M(0xe86a2e), DARK = M(0x22303e, { roughness: 0.7 }),
  WOOD = M(0x7a5230, { roughness: 0.8 }), BRASS = M(0xc9973f, { metalness: 0.7, roughness: 0.3 });
function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, material); m.position.set(x, y, z);
  m.castShadow = true; m.receiveShadow = true; return m;
}
function box(w, h, d, material, x, y, z) { return mesh(new THREE.BoxGeometry(w, h, d), material, x, y, z); }
function strut(a, b, r = 0.09, material = DARK) {
  const dir = new THREE.Vector3().subVectors(b, a), len = dir.length();
  const m = mesh(new THREE.CylinderGeometry(r, r, len, 6), material);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return m;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);

export function buildSeaplane() {
  const plane = new THREE.Group();
  // fuselage: a lathe profile, fat at the cabin and fine at the tail
  const profile = [[0.01, -6.4], [0.85, -6.1], [1.28, -5.2], [1.45, -3.4], [1.5, -1.2], [1.38, 1.2],
    [1.08, 3.2], [0.72, 5.0], [0.42, 6.6], [0.16, 7.8], [0.01, 8.1]]
    .map(([r, y]) => new THREE.Vector2(r, y));
  const body = mesh(new THREE.LatheGeometry(profile, 22), CREAM);
  body.rotation.x = Math.PI / 2; plane.add(body);
  // teal belly and cheatline, orange cowling
  const belly = mesh(new THREE.LatheGeometry(profile.slice(1, 9).map(p => new THREE.Vector2(p.x * 1.012, p.y)), 22, Math.PI * 1.12, Math.PI * 0.76), TEAL);
  belly.rotation.x = Math.PI / 2; plane.add(belly);
  const cowl = mesh(new THREE.CylinderGeometry(1.34, 1.44, 1.7, 20), ORANGE, 0, 0, -5.55);
  cowl.rotation.x = Math.PI / 2; plane.add(cowl);
  const intake = mesh(new THREE.CylinderGeometry(1.02, 1.02, 0.35, 20), DARK, 0, 0, -6.42);
  intake.rotation.x = Math.PI / 2; plane.add(intake);
  for (let i = 0; i < 9; i++) { // radial cylinders peeking from the cowl
    const a = i / 9 * Math.PI * 2;
    plane.add(box(0.34, 0.5, 0.4, DARK, Math.cos(a) * 0.82, Math.sin(a) * 0.82, -6.45));
  }
  [-1, 1].forEach(s => {
    const exhaust = mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.5, 7), BRASS, s * 1.15, -0.85, -4.6);
    exhaust.rotation.x = Math.PI / 2.3; plane.add(exhaust);
    // cabin windows
    for (let i = 0; i < 3; i++) {
      const w = mesh(new THREE.CircleGeometry(0.42, 14),
        new THREE.MeshStandardMaterial({ color: 0x1d3a4d, roughness: 0.1, metalness: 0.4, emissive: 0x12303e }),
        s * 1.46, 0.42, -0.4 + i * 1.35);
      w.rotation.y = s * Math.PI / 2; w.scale.y = 0.82; plane.add(w);
      const rim = mesh(new THREE.TorusGeometry(0.44, 0.05, 6, 16), BRASS, s * 1.47, 0.42, -0.4 + i * 1.35);
      rim.rotation.y = Math.PI / 2; plane.add(rim);
    }
  });
  // canopy with frames and a pilot who leans into the turns
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.28, 20, 14),
    new THREE.MeshPhysicalMaterial({ color: 0x9fd4e8, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.42 }));
  glass.scale.set(0.92, 0.78, 1.75); glass.position.set(0, 1.05, -2.5); plane.add(glass);
  [-4.2, -3.1, -1.9, -0.9].forEach(z => {
    const frame = mesh(new THREE.TorusGeometry(1.13, 0.07, 6, 18, Math.PI), TEAL, 0, 0.95, z);
    frame.scale.y = 0.85; plane.add(frame);
  });
  const pilot = new THREE.Group(); pilot.position.set(0, 0.55, -2.2);
  pilot.add(mesh(new THREE.CapsuleGeometry(0.52, 0.7, 6, 10), M(0x8a4a2e), 0, 0.25, 0));
  pilot.add(mesh(new THREE.SphereGeometry(0.42, 14, 12), M(0xc98a62), 0, 1.18, -0.05));
  const helmet = mesh(new THREE.SphereGeometry(0.47, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.58), M(0x5a3a22), 0, 1.24, -0.02);
  pilot.add(helmet);
  const goggles = box(0.72, 0.2, 0.16, DARK, 0, 1.2, -0.42); pilot.add(goggles);
  const scarf = mesh(new THREE.ConeGeometry(0.3, 2.2, 7), ORANGE, 0.25, 0.95, 1.15);
  scarf.rotation.x = Math.PI / 2.15; pilot.add(scarf);
  plane.add(pilot);

  // high wing: two tapered panels, teal tips, sun roundels, ailerons that move
  const ailerons = [];
  [-1, 1].forEach(s => {
    const shape = new THREE.Shape();
    shape.moveTo(0, -1.65); shape.lineTo(s * 10.6, -1.05); shape.quadraticCurveTo(s * 11.6, -0.4, s * 11.3, 0.5);
    shape.lineTo(s * 10.4, 1.15); shape.lineTo(0, 1.7); shape.closePath();
    const wing = mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.14, bevelSegments: 2 }), CREAM);
    wing.rotation.x = Math.PI / 2; wing.position.set(0, 2.25, -1.9); plane.add(wing);
    const tip = box(2.5, 0.42, 2.15, ORANGE, s * 10.1, 2.28, -1.95); tip.rotation.y = -s * 0.045; plane.add(tip);
    const stripe = box(0.7, 0.44, 2.7, TEAL, s * 8.5, 2.28, -1.9); plane.add(stripe);
    const roundel = mesh(new THREE.CircleGeometry(1.25, 22), new THREE.MeshBasicMaterial({ color: 0x146b6e }), s * 5.6, 2.62, -1.9);
    roundel.rotation.x = -Math.PI / 2; plane.add(roundel);
    const sun = mesh(new THREE.CircleGeometry(0.78, 18), new THREE.MeshBasicMaterial({ color: 0xffb84d }), s * 5.6, 2.64, -1.9);
    sun.rotation.x = -Math.PI / 2; plane.add(sun);
    for (let i = 0; i < 7; i++) plane.add(box(0.09, 0.06, 2.9 - i * 0.12, M(0xd8c8a8), s * (1.6 + i * 1.35), 2.6, -1.9)); // ribs
    const aileron = new THREE.Group(); aileron.position.set(s * 7.6, 2.22, -0.35);
    aileron.add(box(4.6, 0.16, 0.95, TEAL, 0, 0, 0.45)); plane.add(aileron); ailerons.push(aileron);
    // struts, nav light, lantern pod under each wing
    plane.add(strut(V(s * 1.0, -0.7, -3.2), V(s * 5.4, 2.1, -3.0), 0.1, TEAL));
    plane.add(strut(V(s * 1.0, -0.7, -0.6), V(s * 5.4, 2.1, -0.8), 0.1, TEAL));
    const nav = new THREE.Mesh(new THREE.SphereGeometry(0.22, 8, 6),
      new THREE.MeshBasicMaterial({ color: s < 0 ? 0xff3b30 : 0x2eff8a }));
    nav.position.set(s * 11.5, 2.3, -2.2); plane.add(nav);
    const pod = new THREE.Group(); pod.position.set(s * 4.2, 1.35, -1.9);
    pod.add(mesh(new THREE.CapsuleGeometry(0.5, 1.5, 6, 10), ORANGE)).children;
    pod.children[0].rotation.x = Math.PI / 2;
    const glow = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
    glow.position.z = 1.25; pod.add(glow); plane.add(pod);
  });
  plane.add(box(2.6, 0.5, 3.6, TEAL, 0, 2.3, -1.9)); // centre section

  // tail: fin with the air-post sun, rudder, stabiliser and elevator
  const finShape = new THREE.Shape();
  finShape.moveTo(0, 0); finShape.quadraticCurveTo(0.4, 2.6, 1.7, 3.1);
  finShape.quadraticCurveTo(2.9, 3.2, 3.1, 2.2); finShape.lineTo(3.2, 0); finShape.closePath();
  const fin = mesh(new THREE.ExtrudeGeometry(finShape, { depth: 0.24, bevelEnabled: false }), TEAL);
  fin.rotation.y = Math.PI / 2; fin.position.set(0.12, 0.5, 4.6); plane.add(fin);
  [-1, 1].forEach(s => {
    const sun = mesh(new THREE.CircleGeometry(0.95, 20), new THREE.MeshBasicMaterial({ color: 0xffb84d }), s * 0.16, 2.35, 6.2);
    sun.rotation.y = s * Math.PI / 2; plane.add(sun);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      const ray = box(0.05, 0.55, 0.13, new THREE.MeshBasicMaterial({ color: 0xffb84d }),
        s * 0.16, 2.35 + Math.sin(a) * 1.25, 6.2 + Math.cos(a) * 1.25);
      ray.rotation.x = -a; plane.add(ray);
    }
  });
  const rudder = new THREE.Group(); rudder.position.set(0, 0.6, 7.4);
  rudder.add(box(0.2, 2.5, 1.15, ORANGE, 0, 1.15, 0.55)); plane.add(rudder);
  const stab = box(7.6, 0.24, 1.9, CREAM, 0, 0.75, 6.9); plane.add(stab);
  [-1, 1].forEach(s => plane.add(box(1.3, 0.3, 1.7, ORANGE, s * 3.4, 0.75, 6.9)));
  const elevator = new THREE.Group(); elevator.position.set(0, 0.75, 7.8);
  elevator.add(box(7.2, 0.16, 0.95, TEAL, 0, 0, 0.45)); plane.add(elevator);

  // twin floats with steps, spreader bars and a forest of struts
  [-1, 1].forEach(s => {
    const pts = [[0.01, -5.6], [0.5, -5.0], [0.66, -3.2], [0.68, -0.4], [0.58, 1.8], [0.4, 3.8], [0.14, 5.2], [0.01, 5.5]]
      .map(([r, y]) => new THREE.Vector2(r, y));
    const float = mesh(new THREE.LatheGeometry(pts, 14), TEAL, s * 2.5, -3.3, -0.6);
    float.rotation.x = Math.PI / 2; plane.add(float);
    const deck = box(0.9, 0.18, 6.4, CREAM, s * 2.5, -2.68, -1.2); plane.add(deck);
    const nose = mesh(new THREE.SphereGeometry(0.5, 10, 8), ORANGE, s * 2.5, -3.3, -5.9); plane.add(nose);
    plane.add(strut(V(s * 2.5, -2.8, -3.6), V(s * 0.8, -1.1, -3.4), 0.09));
    plane.add(strut(V(s * 2.5, -2.8, -3.6), V(s * 0.8, -1.1, -0.8), 0.09));
    plane.add(strut(V(s * 2.5, -2.8, 1.2), V(s * 0.7, -1.0, -0.4), 0.09));
    plane.add(strut(V(s * 2.5, -2.8, 1.2), V(s * 0.6, -0.8, 2.4), 0.09));
  });
  plane.add(strut(V(-2.5, -3.0, -3.4), V(2.5, -3.0, -3.4), 0.09));
  plane.add(strut(V(-2.5, -3.0, 1.0), V(2.5, -3.0, 1.0), 0.09));
  // cargo crate slung between the floats — it really falls when you drop it
  const cargo = new THREE.Group(); cargo.position.set(0, -2.5, -0.6);
  cargo.add(box(1.9, 1.5, 2.4, WOOD, 0, 0, 0));
  [-0.8, 0.8].forEach(z => cargo.add(box(2.0, 1.6, 0.22, DARK, 0, 0, z)));
  const tag = new THREE.Mesh(new THREE.SphereGeometry(0.34, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffd166 }));
  tag.position.y = 1.0; cargo.add(tag); plane.add(cargo);

  // propeller: three wooden blades, brass spinner, blur disc that fades in with rpm
  const prop = new THREE.Group(); prop.position.set(0, 0, -6.75);
  for (let i = 0; i < 3; i++) {
    const arm = new THREE.Group(); arm.rotation.z = i * Math.PI * 2 / 3;
    const blade = box(0.52, 3.5, 0.13, WOOD, 0, 1.95, 0); blade.rotation.y = 0.42; arm.add(blade);
    const tip = box(0.54, 0.62, 0.15, ORANGE, 0, 3.55, 0); tip.rotation.y = 0.42; arm.add(tip);
    prop.add(arm);
  }
  const spinner = mesh(new THREE.ConeGeometry(0.52, 1.25, 14), BRASS, 0, 0, -0.45);
  spinner.rotation.x = -Math.PI / 2; prop.add(spinner);
  plane.add(prop);
  const blur = new THREE.Mesh(new THREE.CircleGeometry(3.95, 36),
    new THREE.MeshBasicMaterial({ color: 0x3a2c20, transparent: true, opacity: 0.16, side: THREE.DoubleSide, depthWrite: false }));
  blur.position.z = -6.78; plane.add(blur);
  const blurRim = new THREE.Mesh(new THREE.RingGeometry(3.72, 3.95, 36),
    new THREE.MeshBasicMaterial({ color: 0xffb36b, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false }));
  blurRim.position.z = -6.79; plane.add(blurRim);
  // landing lamp and tail strobe
  const lamp = new THREE.SpotLight(0xffe2b0, 0, 260, 0.42, 0.55);
  lamp.position.set(0, -0.4, -5); lamp.target.position.set(0, -8, -90);
  plane.add(lamp); plane.add(lamp.target);
  const strobe = new THREE.Mesh(new THREE.SphereGeometry(0.2, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  strobe.position.set(0, 0.8, 8.2); plane.add(strobe);

  plane.userData = { prop, blur, blurRim, ailerons, elevator, rudder, pilot, scarf, cargo, lamp, strobe };
  return plane;
}

export function animateSeaplane(plane, t, dt, f) {
  const u = plane.userData;
  u.prop.rotation.z -= dt * (6 + f.throttle * 46);
  u.prop.visible = f.throttle < 0.92;
  u.blur.material.opacity = 0.05 + f.throttle * 0.15;
  u.blurRim.material.opacity = 0.08 + f.throttle * 0.24;
  u.ailerons[0].rotation.x = f.rollInput * 0.5;
  u.ailerons[1].rotation.x = -f.rollInput * 0.5;
  u.elevator.rotation.x = -f.pitchInput * 0.45;
  u.rudder.rotation.y = f.rollInput * 0.3;
  u.pilot.rotation.z = -f.bank * 0.22;
  u.pilot.rotation.y = f.rollInput * 0.3;
  u.scarf.rotation.z = Math.sin(t * 13) * 0.22 * (0.4 + f.speed / 160);
  u.scarf.rotation.x = Math.PI / 2.15 + Math.sin(t * 9.3) * 0.14;
  u.strobe.visible = (t % 1.1) < 0.07;
  u.cargo.visible = f.cargoAboard;
}

// Wingtip vapour and lantern sparks: one Points cloud, recycled forever.
export class Trails {
  constructor(scene, count = 900) {
    this.count = count; this.head = 0;
    this.pos = new Float32Array(count * 3); this.col = new Float32Array(count * 3);
    this.life = new Float32Array(count); this.vel = new Float32Array(count * 3); this.max = new Float32Array(count).fill(1);
    this.pos.fill(9999);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    const sprite = document.createElement('canvas'); sprite.width = sprite.height = 64;
    const sg = sprite.getContext('2d');
    const grad = sg.createRadialGradient(32, 32, 0, 32, 32, 32);
    grad.addColorStop(0, 'rgba(255,255,255,1)'); grad.addColorStop(0.4, 'rgba(255,255,255,.55)'); grad.addColorStop(1, 'rgba(255,255,255,0)');
    sg.fillStyle = grad; sg.fillRect(0, 0, 64, 64);
    this.points = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 1.35, map: new THREE.CanvasTexture(sprite), vertexColors: true, transparent: true, opacity: 0.72,
      depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true,
    }));
    this.points.frustumCulled = false; scene.add(this.points);
    this.base = new Float32Array(count * 3);
  }
  emit(p, v, color, life = 1.4, spread = 0.4) {
    const i = this.head; this.head = (this.head + 1) % this.count;
    this.pos.set([p.x + (Math.random() - 0.5) * spread, p.y + (Math.random() - 0.5) * spread, p.z + (Math.random() - 0.5) * spread], i * 3);
    this.vel.set([v.x, v.y, v.z], i * 3);
    this.base.set([color.r, color.g, color.b], i * 3);
    this.life[i] = this.max[i] = life * (0.7 + Math.random() * 0.6);
  }
  burst(p, color, n = 70, power = 16) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * 6.28, b = (Math.random() - 0.5) * 3, s = power * (0.3 + Math.random());
      this.emit(p, new THREE.Vector3(Math.cos(a) * Math.cos(b) * s, Math.sin(b) * s + 3, Math.sin(a) * Math.cos(b) * s), color, 1.5, 1.5);
    }
  }
  update(dt) {
    for (let i = 0; i < this.count; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = 9999; continue; }
      this.vel[j + 1] -= 2.2 * dt;
      this.pos[j] += this.vel[j] * dt; this.pos[j + 1] += this.vel[j + 1] * dt; this.pos[j + 2] += this.vel[j + 2] * dt;
      const k = Math.min(1, this.life[i] / this.max[i] * 1.6);
      this.col[j] = this.base[j] * k; this.col[j + 1] = this.base[j + 1] * k; this.col[j + 2] = this.base[j + 2] * k;
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.color.needsUpdate = true;
  }
}
