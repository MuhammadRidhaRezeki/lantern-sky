// The six sorties of the Serai Air Post. Each is a route of golden rings over
// the same hand-built archipelago, a cargo drop, and a landing back home —
// but the light, the wind, the fuel and the flying change every time.
export const MISSIONS = [
  {
    id: 'morning', name: 'Morning Post', when: 'DAWN', cargo: 'Letters & seed',
    blurb: 'A gentle first route over the home lagoon.',
    sky: { top: 0x2e5f9e, mid: 0x7fb6d9, low: 0xffd9a0, sun: 0xfff0c0, sunPos: [0.75, 0.22, -0.4], fog: 0xc7d9e8, hemi: 1.05, dir: 2.2, dirColor: 0xffe3b0 },
    wind: [2, 1], windLabel: 'Wind E 4 kt', fuel: 100, par: 150,
    start: { x: -40, z: 620, y: 62, heading: 0 },
    rings: [[0, 66, 380], [90, 78, 150], [230, 92, -60], [180, 84, -300], [-40, 76, -420], [-230, 88, -260]],
    drop: { x: -330, z: -40, label: 'Kala village' }, ringR: 17,
  },
  {
    id: 'lanterns', name: 'Lantern Run', when: 'SUNSET', cargo: 'Festival lanterns',
    blurb: 'Golden hour. Every harbour is waiting to glow.',
    sky: { top: 0x27356e, mid: 0xb75d7e, low: 0xffb36b, sun: 0xffdf9e, sunPos: [-0.62, 0.13, -0.72], fog: 0xe8a37c, hemi: 0.85, dir: 2.5, dirColor: 0xffb37a },
    wind: [-4, 2], windLabel: 'Wind NE 8 kt', fuel: 92, par: 165,
    start: { x: -40, z: 640, y: 58, heading: 0 },
    rings: [[30, 70, 360], [190, 96, 140], [380, 82, -120], [300, 118, -380], [40, 96, -500], [-260, 112, -380], [-400, 84, -90]],
    drop: { x: -340, z: 180, label: 'Tembaga harbour' }, ringR: 16,
  },
  {
    id: 'medicine', name: 'Fever Medicine', when: 'MIDDAY', cargo: 'Medicine chest',
    blurb: 'High, fast and precise — the clinic cannot wait.',
    sky: { top: 0x1d63b8, mid: 0x5db3e8, low: 0xcfeef5, sun: 0xffffff, sunPos: [0.35, 0.8, -0.3], fog: 0xbfe0ee, hemi: 1.2, dir: 2.6, dirColor: 0xffffff },
    wind: [6, -3], windLabel: 'Wind SW 12 kt', fuel: 84, par: 145,
    start: { x: -40, z: 640, y: 66, heading: 0 },
    rings: [[-120, 110, 340], [-360, 140, 60], [-300, 104, -280], [-40, 150, -470], [280, 126, -420], [460, 96, -140], [360, 80, 160]],
    drop: { x: 470, z: 330, label: 'Sago clinic' }, ringR: 15,
  },
  {
    id: 'storm', name: 'Squall Line', when: 'STORM', cargo: 'Radio batteries',
    blurb: 'Low cloud, honest wind, and a lighthouse to save.',
    sky: { top: 0x232f45, mid: 0x4a5d74, low: 0x93a7b4, sun: 0xd8e4ea, sunPos: [0.6, 0.35, -0.5], fog: 0x6d8091, hemi: 0.75, dir: 1.3, dirColor: 0xcfe0ea },
    wind: [-7, 4], windLabel: 'Wind NE 22 kt', fuel: 88, par: 180, storm: true,
    start: { x: -40, z: 640, y: 54, heading: 0 },
    rings: [[80, 58, 330], [300, 72, 80], [470, 58, -220], [260, 84, -470], [-60, 66, -540], [-360, 78, -360], [-470, 60, -60], [-300, 70, 220]],
    drop: { x: -520, z: -470, label: 'Batu lighthouse' }, ringR: 16,
  },
  {
    id: 'night', name: 'Night Mail', when: 'NIGHT', cargo: 'Star charts',
    blurb: 'Lanterns, moonlight and the lit runway home.',
    sky: { top: 0x060d2b, mid: 0x14264f, low: 0x33507a, sun: 0xf2f0dc, sunPos: [0.55, 0.42, -0.65], fog: 0x16263f, hemi: 0.5, dir: 1.15, dirColor: 0xbcd2ff },
    wind: [3, 2], windLabel: 'Wind SE 6 kt', fuel: 90, par: 170, night: true,
    start: { x: -40, z: 640, y: 64, heading: 0 },
    rings: [[60, 82, 350], [260, 110, 90], [430, 92, -200], [240, 128, -460], [-80, 104, -520], [-370, 122, -330], [-450, 88, -20]],
    drop: { x: -330, z: 240, label: 'Observatory hill' }, ringR: 17,
  },
  {
    id: 'regatta', name: 'Regatta Final', when: 'GOLDEN', cargo: 'The silver cup',
    blurb: 'The whole archipelago, against the clock, for glory.',
    sky: { top: 0x2c3a78, mid: 0xd9766a, low: 0xffc978, sun: 0xffe9ae, sunPos: [-0.8, 0.16, -0.35], fog: 0xeaa57e, hemi: 0.9, dir: 2.6, dirColor: 0xffc08a },
    wind: [-6, -4], windLabel: 'Wind NW 13 kt', fuel: 78, par: 190,
    start: { x: -40, z: 660, y: 60, heading: 0 },
    rings: [[140, 72, 380], [400, 94, 160], [560, 96, -180], [360, 132, -460], [20, 108, -580], [-340, 140, -470], [-560, 98, -180], [-460, 86, 160], [-180, 96, 380]],
    drop: { x: 120, z: 520, label: 'Regatta pontoon' }, ringR: 14,
  },
];

// Home field: a grass strip on the south island, runway running north-south.
export const RUNWAY = { x: -40, z: 700, length: 260, width: 26, heading: 0 };
export const WORLD_R = 1150;
