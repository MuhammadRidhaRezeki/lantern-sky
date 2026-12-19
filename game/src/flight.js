// Arcade-honest flight: throttle and pitch trade speed for height, banking
// turns you, slow flight mushes and stalls, wind pushes, fuel burns faster
// at full power, and the sea and the hills both have opinions.
import { terrainHeight } from './world.js';
import { RUNWAY, WORLD_R } from './missions.js';

export const keys = new Set();
export const mouse = { x: 0, y: 0, active: false, down: false };
export function bindInput(onKey) {
  addEventListener('keydown', e => {
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!keys.has(e.code)) onKey(e.code);
    keys.add(e.code);
  });
  addEventListener('keyup', e => keys.delete(e.code));
  addEventListener('mousemove', e => {
    mouse.x = (e.clientX / innerWidth - 0.5) * 2;
    mouse.y = (e.clientY / innerHeight - 0.5) * 2;
    mouse.active = true;
  });
  addEventListener('mousedown', () => mouse.down = true);
  addEventListener('mouseup', () => mouse.down = false);
  addEventListener('touchmove', e => {
    const t = e.touches[0];
    mouse.x = (t.clientX / innerWidth - 0.5) * 2; mouse.y = (t.clientY / innerHeight - 0.5) * 2; mouse.active = true;
  }, { passive: true });
  addEventListener('blur', () => keys.clear());
}
const down = (...c) => c.some(k => keys.has(k));
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;

export class Flight {
  constructor() { this.reset({ x: 0, z: 600, y: 60, heading: 0 }, 100); }
  reset(start, fuel) {
    this.x = start.x; this.z = start.z; this.y = start.y;
    this.heading = start.heading || 0; // radians, 0 = north (-z), clockwise
    this.pitch = 0; this.bank = 0; this.speed = 112; this.throttle = 0.68;
    this.fuel = fuel; this.hull = 100; this.vertical = 0;
    this.rollInput = 0; this.pitchInput = 0; this.cargoAboard = true;
    this.stalled = false; this.landed = false; this.crashed = false; this.splash = false;
    this.gForce = 1; this.shake = 0;
  }
  get headingDeg() { return ((this.heading * 180 / Math.PI) % 360 + 360) % 360; }
  get altitudeFt() { return Math.max(0, Math.round(this.y * 10)); }
  get groundY() { return Math.max(terrainHeight(this.x, this.z), 0); }
  forward() { return { x: Math.sin(this.heading), z: -Math.cos(this.heading) }; }

  update(dt, mission, autopilot = null) {
    if (this.landed || this.crashed) { this.speed = Math.max(0, this.speed - dt * 26); return null; }
    let roll = 0, pitchIn = 0;
    if (autopilot) { roll = autopilot.roll; pitchIn = autopilot.pitch; this.throttle = autopilot.throttle ?? this.throttle; }
    else {
      if (down('KeyA', 'ArrowLeft')) roll -= 1;
      if (down('KeyD', 'ArrowRight')) roll += 1;
      if (down('KeyW', 'ArrowUp')) pitchIn -= 1;      // nose down, like pushing the stick
      if (down('KeyS', 'ArrowDown')) pitchIn += 1;    // pull back to climb
      if (mouse.active && !roll) roll = clamp(mouse.x * 1.25, -1, 1);
      if (mouse.active && !pitchIn) pitchIn = clamp(mouse.y * 1.05, -1, 1);
      if (down('ShiftLeft', 'ShiftRight', 'KeyR')) this.throttle = clamp(this.throttle + dt * 0.55, 0, 1);
      if (down('ControlLeft', 'KeyF')) this.throttle = clamp(this.throttle - dt * 0.65, 0, 1);
      if (down('Digit1')) this.throttle = 0.35;
      if (down('Digit2')) this.throttle = 0.68;
      if (down('Digit3')) this.throttle = 1;
    }
    if (this.fuel <= 0) this.throttle = 0;
    this.rollInput = lerp(this.rollInput, roll, 1 - Math.exp(-dt * 7));
    this.pitchInput = lerp(this.pitchInput, pitchIn, 1 - Math.exp(-dt * 6));

    const authority = clamp((this.speed - 34) / 70, 0.12, 1); // controls go soft when slow
    const targetBank = this.rollInput * 1.02 * authority;
    this.bank = lerp(this.bank, targetBank, 1 - Math.exp(-dt * 3.4));
    this.heading += Math.sin(this.bank) * dt * (46 / Math.max(52, this.speed)) * 1.55;
    const targetPitch = this.pitchInput * 0.46 * authority - Math.abs(this.bank) * 0.05;
    this.pitch = lerp(this.pitch, targetPitch, 1 - Math.exp(-dt * 2.6));

    // energy: the engine adds, drag and climbing take away, diving gives back
    const thrust = this.throttle * 34;
    const drag = 0.00135 * this.speed * this.speed + Math.abs(this.bank) * 3.2 + (down('KeyB') && !autopilot ? 17 : 0);
    this.speed += (thrust - drag - Math.sin(this.pitch) * 38) * dt;
    this.speed = clamp(this.speed, 26, 196);
    this.stalled = this.speed < 58;
    if (this.stalled) { this.pitch = lerp(this.pitch, -0.34, dt * 1.4); this.shake = Math.max(this.shake, 0.35); }

    const f = this.forward();
    const v = this.speed * 0.28; // world units per second
    const gust = mission.storm ? Math.sin(performance.now() * 0.0011) * 5 + Math.sin(performance.now() * 0.0037) * 3 : 0;
    this.x += (f.x * v * Math.cos(this.pitch) + mission.wind[0] + gust * 0.4) * dt;
    this.z += (f.z * v * Math.cos(this.pitch) + mission.wind[1]) * dt;
    const lift = clamp((this.speed - 46) / 40, 0, 1);
    this.vertical = Math.sin(this.pitch) * v * lift - (1 - lift) * 13 + (mission.storm ? gust * 0.55 : 0);
    this.y += this.vertical * dt;
    this.y = Math.min(this.y, 340);
    this.gForce = 1 + Math.abs(this.bank) * 1.1 + Math.max(0, this.pitchInput) * 0.7;
    this.fuel = Math.max(0, this.fuel - dt * (0.07 + this.throttle * this.throttle * 0.36));
    this.shake = Math.max(0, this.shake - dt * 1.6);

    const r = Math.hypot(this.x, this.z);
    if (r > WORLD_R) { // the archipelago ends; a kind current turns you home
      const home = Math.atan2(-this.x, this.z);
      let d = home - this.heading;
      while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
      this.heading += clamp(d, -dt * 0.5, dt * 0.5);
    }
    return this.touchGround();
  }

  touchGround() {
    const ground = this.groundY, clearance = this.y - 3.4;
    if (clearance > ground) return null;
    const onRunway = Math.abs(this.x - RUNWAY.x) < RUNWAY.width / 2 + 4
      && Math.abs(this.z - RUNWAY.z) < RUNWAY.length / 2 + 8;
    const onSea = terrainHeight(this.x, this.z) < 0.5;
    const aligned = Math.abs(Math.sin(this.heading)) < 0.34;
    const gentle = this.vertical > -7.5 && Math.abs(this.bank) < 0.42;
    this.y = ground + 3.4;
    if (onRunway && aligned && gentle && this.speed < 118) {
      this.landed = true; this.splash = false;
      return { kind: 'landed', quality: this.vertical > -3 && this.speed < 88 ? 'greased' : 'firm', speed: this.speed, vertical: this.vertical };
    }
    if (onSea && gentle && this.speed < 104) {
      this.landed = true; this.splash = true;
      return { kind: 'splashed', quality: 'water', speed: this.speed, vertical: this.vertical };
    }
    if (this.speed < 72 && this.vertical > -9) { // a survivable arrival in a field
      this.hull = Math.max(6, this.hull - 34); this.landed = true;
      return { kind: 'field', quality: 'rough', speed: this.speed, vertical: this.vertical };
    }
    this.hull = 0; this.crashed = true; this.shake = 1;
    return { kind: 'crashed', speed: this.speed, vertical: this.vertical, sea: onSea };
  }

  // A gentle hand on the stick for the title screen and the demo circuit.
  autopilotTo(tx, ty, tz) {
    const want = Math.atan2(tx - this.x, -(tz - this.z));
    let d = want - this.heading;
    while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2;
    return {
      roll: clamp(d * 1.7, -0.85, 0.85),
      pitch: clamp((ty - this.y) / 46, -0.62, 0.62),
      throttle: 0.74,
    };
  }
}
export { clamp, lerp };
