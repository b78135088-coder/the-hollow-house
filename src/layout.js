// Static house layout + pure random-layout / solvability logic.
// Coordinates are metres. X = east, Z = south, Y = up.
import { LORE_NOTES } from './config.js';
// Expanded plan (v2): 24 x 18 m footprint, 1.5x the original room grid, storey heights unchanged.
export const FOOTPRINT = { x1: -12, x2: 12, z1: -9, z2: 9 };
export const LEVEL_Y = { ground: 0, upstairs: 3.2, basement: -3.0 };
export const YARD = { x1: 1.5, x2: 12, z1: -18, z2: -9 };

export const ROOMS = {
  foyer: { name: 'Foyer', floor: 'ground', x1: -4.5, x2: 4.5, z1: 1.5, z2: 9, theme: 'foyer' },
  living: { name: 'Living Room', floor: 'ground', x1: -12, x2: -4.5, z1: 1.5, z2: 9, theme: 'living' },
  dining: { name: 'Dining Room', floor: 'ground', x1: 4.5, x2: 12, z1: 1.5, z2: 9, theme: 'dining' },
  kitchen: { name: 'Kitchen', floor: 'ground', x1: 3, x2: 12, z1: -9, z2: 1.5, theme: 'kitchen' },
  pantry: { name: 'Pantry & Back Hall', floor: 'ground', x1: -3, x2: 3, z1: -9, z2: 1.5, theme: 'pantry' },
  laundry: { name: 'Laundry Room', floor: 'ground', x1: -12, x2: -3, z1: -3, z2: 1.5, theme: 'laundry' },
  store: { name: 'Store Room', floor: 'ground', x1: -12, x2: -3, z1: -9, z2: -3, theme: 'store' },
  yard: { name: 'Walled Yard', floor: 'yard', x1: 1.5, x2: 12, z1: -18, z2: -9, theme: 'yard' },

  landing: { name: 'Landing', floor: 'upstairs', x1: -4.5, x2: 4.5, z1: 1.5, z2: 9, theme: 'landing' },
  master: { name: 'Master Bedroom', floor: 'upstairs', x1: -12, x2: -4.5, z1: 1.5, z2: 9, theme: 'master' },
  child: { name: "Child's Bedroom", floor: 'upstairs', x1: 4.5, x2: 12, z1: 1.5, z2: 9, theme: 'child' },
  guest: { name: 'Guest Room', floor: 'upstairs', x1: -12, x2: -3, z1: -9, z2: 1.5, theme: 'guest' },
  backlanding: { name: 'Back Landing', floor: 'upstairs', x1: -3, x2: 3, z1: -9, z2: 1.5, theme: 'backlanding' },
  study: { name: 'Study', floor: 'upstairs', x1: 3, x2: 12, z1: -9, z2: -3, theme: 'study' },
  bath: { name: 'Bathroom', floor: 'upstairs', x1: 3, x2: 12, z1: -3, z2: 1.5, theme: 'bath' },

  bhall: { name: 'Basement Hall', floor: 'basement', x1: -3, x2: 3, z1: -9, z2: 3, theme: 'bhall' },
  boiler: { name: 'Boiler Room', floor: 'basement', x1: -12, x2: -3, z1: -9, z2: -3, theme: 'boiler' },
  workshop: { name: 'Workshop', floor: 'basement', x1: -12, x2: -3, z1: -3, z2: 3, theme: 'workshop' },
  drying: { name: 'Drying Room', floor: 'basement', x1: 3, x2: 12, z1: -9, z2: 3, theme: 'drying' },
  cold: { name: 'Cold Storage', floor: 'basement', x1: -12, x2: 0, z1: 3, z2: 9, theme: 'cold' },
  root: { name: 'Root Cellar', floor: 'basement', x1: 0, x2: 12, z1: 3, z2: 9, theme: 'root' },
};

export const STAIRS = [
  {
    id: 'main', name: 'Grand Staircase', level: 'ground',
    x1: -4.43, x2: -2.47, z1: 3.0, z2: 7.57, yAtZ1: 3.2, yAtZ2: 0, steps: 16, width: 1.96,
    hole: { floor: 'upstairs', x1: -4.5, x2: -2.4, z1: 3.0, z2: 7.57 },
    bottom: { x: -3.45, y: 0, z: 8.97 }, top: { x: -3.45, y: 3.2, z: 3.3 },
  },
  {
    id: 'back', name: 'Back Staircase', level: 'ground',
    x1: 0.98, x2: 2.93, z1: -7.2, z2: -0.6, yAtZ1: 3.2, yAtZ2: 0, steps: 16, width: 1.95,
    hole: { floor: 'upstairs', x1: 0.9, x2: 3.0, z1: -7.2, z2: -0.6 },
    bottom: { x: 1.95, y: 0, z: -0.3 }, top: { x: 1.95, y: 3.2, z: -7.47 },
  },
  {
    id: 'cellar', name: 'Cellar Staircase', level: 'ground',
    x1: -2.92, x2: -0.98, z1: -7.2, z2: -0.6, yAtZ1: -3.0, yAtZ2: 0, steps: 15, width: 1.94,
    hole: { floor: 'ground', x1: -2.92, x2: -0.98, z1: -7.2, z2: -0.6 },
    bottom: { x: -1.95, y: 0, z: -0.3 }, top: { x: -1.95, y: -3.0, z: -7.47 },
  },
];

export function stairY(stair, z) {
  const t = (stair.z2 - z) / (stair.z2 - stair.z1);
  return stair.yAtZ2 + (stair.yAtZ1 - stair.yAtZ2) * Math.max(0, Math.min(1, t));
}
export function inStairRect(s, x, z, pad = 0) {
  return x >= s.x1 - pad && x <= s.x2 + pad && z >= Math.min(s.z1, s.z2) - pad && z <= Math.max(s.z1, s.z2) + pad;
}

// Doors. axis 'x' = wall runs along X (door plane faces Z); axis 'z' = wall runs along Z.
export const DOORS = [
  { id: 'main', name: 'Front Door', level: 'ground', x: 0, z: 9, axis: 'x', w: 1.9, h: 2.6, kind: 'main', hinge: -1, swing: 1, enemyBlocked: true, exterior: true },
  { id: 'yard_door', name: 'Garden Door', level: 'ground', x: 8.4, z: -9, axis: 'x', w: 1.15, h: 2.3, kind: 'door', hinge: 1, swing: -1, locked: true, key: 'rusty', enemyBlocked: true, exterior: true },
  { id: 'living_foyer', name: 'Living Room Door', level: 'ground', x: -4.5, z: 8.22, axis: 'z', w: 1.2, h: 2.25, kind: 'door', hinge: 1, swing: 1 },
  { id: 'dining_foyer', name: 'Dining Room Door', level: 'ground', x: 4.5, z: 5.18, axis: 'z', w: 1.25, h: 2.25, kind: 'door', hinge: -1, swing: -1 },
  { id: 'living_laundry', name: 'Laundry Door', level: 'ground', x: -8.25, z: 1.5, axis: 'x', w: 1.25, h: 2.25, kind: 'door', hinge: -1, swing: -1 },
  { id: 'dining_kitchen', name: 'Kitchen Door', level: 'ground', x: 8.4, z: 1.5, axis: 'x', w: 1.25, h: 2.25, kind: 'door', hinge: 1, swing: -1 },
  { id: 'foyer_pantry', name: 'Pantry Archway', level: 'ground', x: 0, z: 1.5, axis: 'x', w: 2.4, h: 2.6, kind: 'arch' },
  { id: 'laundry_pantry', name: 'Pantry Side Door', level: 'ground', x: -3, z: 0.68, axis: 'z', w: 1.25, h: 2.25, kind: 'door', hinge: -1, swing: -1 },
  { id: 'store_laundry', name: 'Store Door', level: 'ground', x: -8.25, z: -3, axis: 'x', w: 1.25, h: 2.25, kind: 'door', hinge: 1, swing: -1 },
  { id: 'store_pantry', name: 'Store Back Door', level: 'ground', x: -3, z: -8.07, axis: 'z', w: 1.25, h: 2.25, kind: 'door', hinge: 1, swing: -1 },
  { id: 'kitchen_pantry', name: 'Kitchen Side Door', level: 'ground', x: 3, z: 0.22, axis: 'z', w: 1.25, h: 2.25, kind: 'door', hinge: 1, swing: 1 },

  { id: 'landing_master', name: 'Master Bedroom Door', level: 'upstairs', x: -4.5, z: 2.2, axis: 'z', w: 1.2, h: 2.2, kind: 'door', hinge: -1, swing: 1 },
  { id: 'landing_child', name: "Child's Bedroom Door", level: 'upstairs', x: 4.5, z: 5.25, axis: 'z', w: 1.25, h: 2.2, kind: 'door', hinge: 1, swing: -1 },
  { id: 'landing_back', name: 'Back Landing Archway', level: 'upstairs', x: 0, z: 1.5, axis: 'x', w: 2.4, h: 2.55, kind: 'arch' },
  { id: 'master_guest', name: 'Connecting Door', level: 'upstairs', x: -8.25, z: 1.5, axis: 'x', w: 1.25, h: 2.2, kind: 'door', hinge: 1, swing: 1 },
  { id: 'guest_back', name: 'Guest Room Door', level: 'upstairs', x: -3, z: -1.5, axis: 'z', w: 1.25, h: 2.2, kind: 'door', hinge: -1, swing: 1 },
  { id: 'back_study', name: 'Study Door', level: 'upstairs', x: 3, z: -8.02, axis: 'z', w: 1.25, h: 2.2, kind: 'door', hinge: 1, swing: -1 },
  { id: 'back_bath', name: 'Bathroom Door', level: 'upstairs', x: 3, z: 0.45, axis: 'z', w: 1.25, h: 2.2, kind: 'door', hinge: -1, swing: -1 },
  { id: 'child_bath', name: 'Bathroom Door', level: 'upstairs', x: 8.25, z: 1.5, axis: 'x', w: 1.25, h: 2.2, kind: 'door', hinge: -1, swing: 1 },
  { id: 'bath_study', name: 'Study Bath Door', level: 'upstairs', x: 8.25, z: -3, axis: 'x', w: 1.25, h: 2.2, kind: 'door', hinge: 1, swing: -1 },

  { id: 'bhall_boiler', name: 'Boiler Door', level: 'basement', x: -3, z: -8.02, axis: 'z', w: 1.25, h: 2.15, kind: 'door', hinge: 1, swing: 1 },
  { id: 'bhall_workshop', name: 'Workshop Door', level: 'basement', x: -3, z: 1.2, axis: 'z', w: 1.25, h: 2.15, kind: 'door', hinge: -1, swing: 1 },
  { id: 'boiler_workshop', name: 'Workshop Side Door', level: 'basement', x: -7.5, z: -3, axis: 'x', w: 1.25, h: 2.15, kind: 'door', hinge: -1, swing: -1 },
  { id: 'bhall_drying', name: 'Drying Room Door', level: 'basement', x: 3, z: -3, axis: 'z', w: 1.25, h: 2.15, kind: 'door', hinge: 1, swing: 1 },
  { id: 'workshop_cold', name: 'Cold Storage Door', level: 'basement', x: -7.5, z: 3, axis: 'x', w: 1.25, h: 2.15, kind: 'door', hinge: 1, swing: 1 },
  { id: 'bhall_cold', name: 'Cold Storage Door', level: 'basement', x: -1.5, z: 3, axis: 'x', w: 1.25, h: 2.15, kind: 'door', hinge: -1, swing: 1 },
  { id: 'bhall_root', name: 'Root Cellar Door', level: 'basement', x: 1.5, z: 3, axis: 'x', w: 1.25, h: 2.15, kind: 'door', hinge: 1, swing: 1 },
  { id: 'drying_root', name: 'Root Cellar Side Door', level: 'basement', x: 7.5, z: 3, axis: 'x', w: 1.25, h: 2.15, kind: 'door', hinge: -1, swing: 1 },
  { id: 'cold_root', name: 'Root Cellar Door', level: 'basement', x: 0, z: 6, axis: 'z', w: 1.25, h: 2.15, kind: 'door', hinge: 1, swing: -1 },
];

// Wall segments. a/b are [x,z]. Openings (doors + windows) are derived by position.
const W = (id, level, a, b, o = {}) => ({ id, level, a, b, ...o });
const win = (at, w, bottom, top) => ({ at, w, bottom, top });

export const WALLS = [
  // ---------------- GROUND FLOOR ----------------
  W('g_s', 'ground', [-12, 9], [12, 9], { kind: 'ext', t: 0.26, h: 3.2, windows: [win(-8.55, 1.4, 0.95, 2.35), win(8.55, 1.4, 0.95, 2.35)] }),
  W('g_n', 'ground', [-12, -9], [12, -9], { kind: 'ext', t: 0.26, h: 3.2, windows: [win(-8.25, 1.3, 1.0, 2.2), win(10.5, 0.9, 1.1, 2.2)] }),
  W('g_w', 'ground', [-12, -9], [-12, 9], { kind: 'ext', t: 0.26, h: 3.2, windows: [win(-6.3, 1.2, 1.0, 2.2), win(-0.9, 1.0, 1.0, 2.2), win(5.7, 1.3, 0.95, 2.3)] }),
  W('g_e', 'ground', [12, -9], [12, 9], { kind: 'ext', t: 0.26, h: 3.2, windows: [win(-4.2, 1.3, 1.0, 2.25), win(5.7, 1.3, 0.95, 2.3)] }),
  W('g_i1', 'ground', [-4.5, 1.5], [-4.5, 9], { kind: 'int', t: 0.16, h: 3.2, theme: 'living' }),
  W('g_i2', 'ground', [4.5, 1.5], [4.5, 9], { kind: 'int', t: 0.16, h: 3.2, theme: 'dining' }),
  W('g_i3', 'ground', [-12, 1.5], [-3, 1.5], { kind: 'int', t: 0.16, h: 3.2, theme: 'living' }),
  W('g_i4', 'ground', [-3, 1.5], [3, 1.5], { kind: 'int', t: 0.16, h: 3.2, theme: 'foyer' }),
  W('g_i5', 'ground', [3, 1.5], [12, 1.5], { kind: 'int', t: 0.16, h: 3.2, theme: 'dining' }),
  W('g_i6', 'ground', [-3, -9], [-3, 1.5], { kind: 'int', t: 0.16, h: 3.2, theme: 'pantry' }),
  W('g_i7', 'ground', [3, -9], [3, 1.5], { kind: 'int', t: 0.16, h: 3.2, theme: 'kitchen' }),
  W('g_i8', 'ground', [-12, -3], [-3, -3], { kind: 'int', t: 0.16, h: 3.2, theme: 'store' }),
  // Yard walls
  W('y_w', 'ground', [1.5, -18], [1.5, -9], { kind: 'yard', t: 0.3, h: 2.75 }),
  W('y_e', 'ground', [12, -18], [12, -9], { kind: 'yard', t: 0.3, h: 2.75 }),
  W('y_n', 'ground', [1.5, -18], [12, -18], { kind: 'yard', t: 0.3, h: 2.75 }),
  // ---------------- UPSTAIRS ----------------
  W('u_s', 'upstairs', [-12, 9], [12, 9], { kind: 'ext', t: 0.26, h: 3.0, windows: [win(-8.55, 1.4, 0.9, 2.25), win(1.5, 1.1, 0.95, 2.3), win(8.55, 1.4, 0.9, 2.25)] }),
  W('u_n', 'upstairs', [-12, -9], [12, -9], { kind: 'ext', t: 0.26, h: 3.0, windows: [win(-8.55, 1.4, 0.9, 2.25), win(7.8, 1.4, 0.9, 2.25)] }),
  W('u_w', 'upstairs', [-12, -9], [-12, 9], { kind: 'ext', t: 0.26, h: 3.0, windows: [win(-4.35, 1.2, 0.95, 2.25), win(5.7, 1.3, 0.95, 2.25)] }),
  W('u_e', 'upstairs', [12, -9], [12, 9], { kind: 'ext', t: 0.26, h: 3.0, windows: [win(-4.65, 1.1, 0.95, 2.25), win(-0.6, 0.9, 1.15, 2.25), win(5.7, 1.3, 0.95, 2.25)] }),
  W('u_i1', 'upstairs', [-4.5, 1.5], [-4.5, 9], { kind: 'int', t: 0.16, h: 3.0, theme: 'master' }),
  W('u_i2', 'upstairs', [4.5, 1.5], [4.5, 9], { kind: 'int', t: 0.16, h: 3.0, theme: 'child' }),
  W('u_i3', 'upstairs', [-12, 1.5], [-3, 1.5], { kind: 'int', t: 0.16, h: 3.0, theme: 'master' }),
  W('u_i4', 'upstairs', [-3, 1.5], [3, 1.5], { kind: 'int', t: 0.16, h: 3.0, theme: 'landing' }),
  W('u_i5', 'upstairs', [3, 1.5], [12, 1.5], { kind: 'int', t: 0.16, h: 3.0, theme: 'child' }),
  W('u_i6', 'upstairs', [-3, -9], [-3, 1.5], { kind: 'int', t: 0.16, h: 3.0, theme: 'guest' }),
  W('u_i7', 'upstairs', [3, -9], [3, 1.5], { kind: 'int', t: 0.16, h: 3.0, theme: 'study' }),
  W('u_i8', 'upstairs', [3, -3], [12, -3], { kind: 'int', t: 0.16, h: 3.0, theme: 'bath' }),
  // ---------------- BASEMENT ----------------
  W('b_s', 'basement', [-12, 9], [12, 9], { kind: 'ext', t: 0.26, h: 3.0, windows: [win(-7.5, 1.0, 1.7, 2.5), win(7.5, 1.0, 1.7, 2.5)] }),
  W('b_n', 'basement', [-12, -9], [12, -9], { kind: 'ext', t: 0.26, h: 3.0, windows: [win(-8.25, 1.0, 1.7, 2.5), win(7.5, 1.0, 1.7, 2.5)] }),
  W('b_w', 'basement', [-12, -9], [-12, 9], { kind: 'ext', t: 0.26, h: 3.0, windows: [win(-6.0, 1.0, 1.7, 2.5), win(1.05, 0.8, 1.7, 2.5)] }),
  W('b_e', 'basement', [12, -9], [12, 9], { kind: 'ext', t: 0.26, h: 3.0, windows: [win(-3.0, 1.0, 1.7, 2.5), win(6.0, 1.0, 1.7, 2.5)] }),
  W('b_i1', 'basement', [-3, -9], [-3, 3], { kind: 'int', t: 0.16, h: 3.0, theme: 'basement' }),
  W('b_i2', 'basement', [3, -9], [3, 3], { kind: 'int', t: 0.16, h: 3.0, theme: 'basement' }),
  W('b_i3', 'basement', [-12, -3], [-3, -3], { kind: 'int', t: 0.16, h: 3.0, theme: 'basement' }),
  W('b_i4', 'basement', [-12, 3], [3, 3], { kind: 'int', t: 0.16, h: 3.0, theme: 'basement' }),
  W('b_i5', 'basement', [0, 3], [0, 9], { kind: 'int', t: 0.16, h: 3.0, theme: 'basement' }),
  W('b_i6', 'basement', [3, 3], [12, 3], { kind: 'int', t: 0.16, h: 3.0, theme: 'basement' }),
];

// Hiding places. camY is height above the floor; yaw is the camera yaw looking out.
// Offsets from walls are kept at normal (unscaled) furniture depth so every piece stays flush.
export const HIDING_SPOTS = [
  { id: 'foyer_cupboard', type: 'cupboard', label: 'Wardrobe', room: 'foyer', level: 'ground', x: 4.12, z: 7.4, enter: [3.27, 7.4], camY: 1.35, yaw: Math.PI / 2 },
  { id: 'master_bed', type: 'bed', label: 'Under the bed', room: 'master', level: 'upstairs', x: -9.2, z: 6.3, enter: [-9.2, 4.75], camY: 0.3, yaw: 0 },
  { id: 'master_wardrobe', type: 'cupboard', label: 'Wardrobe', room: 'master', level: 'upstairs', x: -11.62, z: 2.4, enter: [-10.77, 2.4], camY: 1.35, yaw: -Math.PI / 2 },
  { id: 'guest_bed', type: 'bed', label: 'Under the bed', room: 'guest', level: 'upstairs', x: -9.3, z: -5.0, enter: [-9.3, -3.45], camY: 0.3, yaw: Math.PI },
  { id: 'guest_wardrobe', type: 'cupboard', label: 'Wardrobe', room: 'guest', level: 'upstairs', x: -10.6, z: 1.12, enter: [-10.6, 0.27], camY: 1.35, yaw: 0 },
  { id: 'child_bed', type: 'bed', label: 'Under the bed', room: 'child', level: 'upstairs', x: 10.95, z: 5.6, enter: [9.4, 5.6], camY: 0.3, yaw: -Math.PI / 2, rot: Math.PI / 2 },
  { id: 'child_wardrobe', type: 'cupboard', label: 'Wardrobe', room: 'child', level: 'upstairs', x: 10.3, z: 1.88, enter: [10.3, 2.73], camY: 1.35, yaw: Math.PI },
  { id: 'study_cupboard', type: 'cupboard', label: 'Cupboard', room: 'study', level: 'upstairs', x: 11.62, z: -6.8, enter: [10.77, -6.8], camY: 1.35, yaw: Math.PI / 2 },
  { id: 'workshop_cupboard', type: 'cupboard', label: 'Metal Locker', room: 'workshop', level: 'basement', x: -11.62, z: -0.7, enter: [-10.77, -0.7], camY: 1.35, yaw: Math.PI / 2 },
  { id: 'cold_cupboard', type: 'cupboard', label: 'Cellar Cupboard', room: 'cold', level: 'basement', x: -11.62, z: 5.2, enter: [-10.77, 5.2], camY: 1.35, yaw: Math.PI / 2 },
];

// Searchable containers. w = width along local X, d = depth along local Z, h = height.
// rot = -PI/2 turns the container so its front faces west (against an east wall).
export const CONTAINERS = [
  { id: 'foyer_drawer', name: 'Foyer Console Drawer', room: 'foyer', level: 'ground', x: 4.14, z: 3.0, kind: 'drawer', w: 0.85, d: 0.42, h: 0.86, rot: -Math.PI / 2, solid: true },
  { id: 'foyer_clock', name: 'Grandfather Clock', room: 'foyer', level: 'ground', x: -2.4, z: 1.8, kind: 'clock', w: 0.58, d: 0.36, h: 2.1, rot: 0, solid: true },
  { id: 'living_side_table', name: 'Living Room Side Table', room: 'living', level: 'ground', x: -6.0, z: 1.82, kind: 'drawer', w: 0.65, d: 0.42, h: 0.72, rot: 0, solid: true },
  { id: 'living_bookshelf', name: 'Living Room Bookshelf', room: 'living', level: 'ground', x: -10.6, z: 1.79, kind: 'shelf', w: 1.1, d: 0.34, h: 1.9, rot: 0, solid: true },
  { id: 'living_sofa', name: 'Sofa Cushions', room: 'living', level: 'ground', x: -8.45, z: 7.82, kind: 'cushion', w: 0.6, d: 0.5, h: 0.55, rot: 0, solid: false, yOff: 0.48 },
  { id: 'dining_sideboard', name: 'Dining Sideboard', room: 'dining', level: 'ground', x: 11.62, z: 7.4, kind: 'cabinet', w: 1.2, d: 0.42, h: 0.95, rot: -Math.PI / 2, solid: true },
  { id: 'dining_hutch', name: 'China Cabinet', room: 'dining', level: 'ground', x: 5.6, z: 1.83, kind: 'cabinet', w: 1.0, d: 0.42, h: 1.15, rot: 0, solid: true },
  { id: 'kitchen_fridge', name: 'Refrigerator', room: 'kitchen', level: 'ground', x: 3.6, z: -8.5, kind: 'fridge', w: 0.75, d: 0.68, h: 1.85, rot: 0, solid: true },
  { id: 'kitchen_cabinet', name: 'Kitchen Cabinet', room: 'kitchen', level: 'ground', x: 6.6, z: -8.6, kind: 'cabinet', w: 0.9, d: 0.45, h: 0.86, rot: 0, solid: true },
  { id: 'pantry_shelf', name: 'Pantry Shelves', room: 'pantry', level: 'ground', x: 0.3, z: -8.68, kind: 'shelf', w: 0.85, d: 0.35, h: 1.85, rot: 0, solid: true },
  { id: 'pantry_crate', name: 'Pantry Crate', room: 'pantry', level: 'ground', x: 2.0, z: 0.55, kind: 'crate', w: 0.62, d: 0.52, h: 0.52, rot: 0, solid: true },
  { id: 'laundry_basket', name: 'Laundry Basket', room: 'laundry', level: 'ground', x: -10.9, z: 0.3, kind: 'basket', w: 0.55, d: 0.5, h: 0.44, rot: 0, solid: true },
  { id: 'laundry_cabinet', name: 'Laundry Cabinet', room: 'laundry', level: 'ground', x: -10.6, z: -2.71, kind: 'cabinet', w: 1.0, d: 0.42, h: 0.92, rot: 0, solid: true },
  { id: 'store_trunk', name: 'Old Trunk', room: 'store', level: 'ground', x: -10.2, z: -8.62, kind: 'chest', w: 0.95, d: 0.5, h: 0.52, rot: 0, solid: true },
  { id: 'store_shelf', name: 'Store Shelving', room: 'store', level: 'ground', x: -6.2, z: -8.68, kind: 'shelf', w: 1.1, d: 0.38, h: 1.9, rot: 0, solid: true },
  { id: 'store_crate', name: 'Store Crate', room: 'store', level: 'ground', x: -10.4, z: -4.1, kind: 'crate', w: 0.62, d: 0.55, h: 0.54, rot: 0, solid: true },
  { id: 'yard_shed_crate', name: 'Shed Crate', room: 'yard', level: 'ground', x: 3.0, z: -17.15, kind: 'crate', w: 0.62, d: 0.52, h: 0.52, rot: 0, solid: true },
  { id: 'yard_bucket', name: 'Well Bucket', room: 'yard', level: 'ground', x: 10.72, z: -11.02, kind: 'basket', w: 0.4, d: 0.4, h: 0.36, rot: 0, solid: false, yOff: 0.86 },

  { id: 'master_nightstand', name: 'Master Nightstand', room: 'master', level: 'upstairs', x: -8.05, z: 8.62, kind: 'drawer', w: 0.5, d: 0.42, h: 0.6, rot: Math.PI, solid: true },
  { id: 'master_dresser', name: 'Master Dresser', room: 'master', level: 'upstairs', x: -4.82, z: 3.6, kind: 'drawer', w: 1.1, d: 0.45, h: 0.9, rot: -Math.PI / 2, solid: true },
  { id: 'guest_desk', name: 'Guest Desk Drawer', room: 'guest', level: 'upstairs', x: -5.2, z: -8.62, kind: 'drawer', w: 1.0, d: 0.45, h: 0.78, rot: 0, solid: true },
  { id: 'child_toychest', name: 'Toy Chest', room: 'child', level: 'upstairs', x: 6.0, z: 8.62, kind: 'chest', w: 0.9, d: 0.5, h: 0.5, rot: Math.PI, solid: true },
  { id: 'child_shelf', name: "Child's Shelf", room: 'child', level: 'upstairs', x: 6.1, z: 1.75, kind: 'shelf', w: 0.9, d: 0.34, h: 1.6, rot: 0, solid: true },
  { id: 'study_desk', name: 'Study Desk Drawer', room: 'study', level: 'upstairs', x: 6.4, z: -8.62, kind: 'drawer', w: 1.3, d: 0.5, h: 0.8, rot: 0, solid: true },
  { id: 'study_shelf', name: 'Study Bookshelf', room: 'study', level: 'upstairs', x: 5.4, z: -3.3, kind: 'shelf', w: 1.1, d: 0.36, h: 1.9, rot: Math.PI, solid: true },
  { id: 'backlanding_cabinet', name: 'Back Landing Cabinet', room: 'backlanding', level: 'upstairs', x: -2.67, z: -4.2, kind: 'cabinet', w: 0.8, d: 0.4, h: 0.92, rot: Math.PI / 2, solid: true },
  { id: 'bath_cabinet', name: 'Bathroom Cabinet', room: 'bath', level: 'upstairs', x: 5.2, z: 1.19, kind: 'cabinet', w: 0.8, d: 0.35, h: 0.9, rot: Math.PI, solid: true },

  { id: 'bhall_shelf', name: 'Basement Shelving', room: 'bhall', level: 'basement', x: 0.9, z: -8.69, kind: 'shelf', w: 0.85, d: 0.36, h: 1.8, rot: 0, solid: true },
  { id: 'boiler_crate', name: 'Boiler Room Crate', room: 'boiler', level: 'basement', x: -4.0, z: -4.2, kind: 'crate', w: 0.62, d: 0.52, h: 0.52, rot: 0, solid: true },
  { id: 'workshop_bench', name: 'Workshop Drawer', room: 'workshop', level: 'basement', x: -4.4, z: -2.62, kind: 'drawer', w: 1.4, d: 0.55, h: 0.9, rot: 0, solid: true },
  { id: 'cold_shelf', name: 'Cold Storage Shelf', room: 'cold', level: 'basement', x: -4.6, z: 8.69, kind: 'shelf', w: 1.0, d: 0.36, h: 1.85, rot: Math.PI, solid: true },
  { id: 'root_chest', name: 'Root Cellar Chest', room: 'root', level: 'basement', x: 9.2, z: 8.62, kind: 'chest', w: 0.95, d: 0.5, h: 0.52, rot: Math.PI, solid: true },
  { id: 'drying_crate', name: 'Drying Room Crate', room: 'drying', level: 'basement', x: 10.2, z: -8.53, kind: 'crate', w: 0.65, d: 0.55, h: 0.54, rot: 0, solid: true },
];

export const TRAPS = [
  { id: 'trap_foyer', x: -0.2, z: 4.8, level: 'ground' },
  { id: 'trap_landing', x: 0.9, z: 3.4, level: 'upstairs' },
  { id: 'trap_kitchen', x: 7.2, z: -1.4, level: 'ground' },
  { id: 'trap_pantry', x: 0, z: -3.4, level: 'ground' },
  { id: 'trap_bhall', x: 0.1, z: -1.6, level: 'basement' },
  { id: 'trap_study', x: 5.0, z: -5.2, level: 'upstairs' },
];

export const PATROL_POINTS = [
  { x: 0.6, y: 0, z: 4.2, floor: 'ground' }, { x: -7.8, y: 0, z: 4.4, floor: 'ground' },
  { x: 8.0, y: 0, z: 4.6, floor: 'ground' }, { x: 6.2, y: 0, z: -6.9, floor: 'ground' },
  { x: 0.1, y: 0, z: -1.5, floor: 'ground' }, { x: -10.0, y: 0, z: -1.2, floor: 'ground' },
  { x: -7.6, y: 0, z: -5.8, floor: 'ground' },
  { x: 1.2, y: 3.2, z: 4.6, floor: 'upstairs' }, { x: -8.6, y: 3.2, z: 3.6, floor: 'upstairs' },
  { x: -6.0, y: 3.2, z: -2.2, floor: 'upstairs' }, { x: 7.2, y: 3.2, z: 5.2, floor: 'upstairs' },
  { x: 7.8, y: 3.2, z: -6.6, floor: 'upstairs' }, { x: 6.2, y: 3.2, z: -0.6, floor: 'upstairs' },
  { x: -1.2, y: 3.2, z: -3.2, floor: 'upstairs' },
  { x: 0.4, y: -3.0, z: -2.8, floor: 'basement' }, { x: -5.2, y: -3.0, z: -6.0, floor: 'basement' },
  { x: -6.4, y: -3.0, z: 0.6, floor: 'basement' }, { x: 8.6, y: -3.0, z: -4.0, floor: 'basement' },
  { x: -6.8, y: -3.0, z: 6.4, floor: 'basement' }, { x: 8.2, y: -3.0, z: 5.4, floor: 'basement' },
];

export const BULBS = [
  { room: 'foyer', x: 0.75, y: 2.7, z: 5.1, color: 0xffb26b, intensity: 34, dist: 13.5, flicker: 0 },
  { room: 'living', x: -8.2, y: 2.65, z: 5.2, color: 0xffad63, intensity: 28, dist: 13, flicker: 0.08 },
  { room: 'dining', x: 8.4, y: 2.65, z: 5.4, color: 0xffb26b, intensity: 27, dist: 13, flicker: 0 },
  { room: 'kitchen', x: 7.6, y: 2.7, z: -3.6, color: 0xffc27a, intensity: 34, dist: 14, flicker: 0.12 },
  { room: 'pantry', x: 0, y: 2.7, z: -3.2, color: 0xffa95c, intensity: 24, dist: 12, flicker: 0.15 },
  { room: 'laundry', x: -7.5, y: 2.65, z: -0.7, color: 0xffb26b, intensity: 18, dist: 10.5, flicker: 0.1 },
  { room: 'store', x: -7.5, y: 2.65, z: -6.0, color: 0xffa95c, intensity: 20, dist: 11, flicker: 0 },
  { room: 'yard', x: 4.6, y: 2.5, z: -16.4, color: 0xffb26b, intensity: 20, dist: 13, flicker: 0.15 },
  { room: 'landing', x: 1.0, y: 5.85, z: 4.6, color: 0xffb26b, intensity: 28, dist: 13, flicker: 0.12 },
  { room: 'master', x: -8.2, y: 5.65, z: 5.2, color: 0xffb26b, intensity: 22, dist: 11.5, flicker: 0 },
  { room: 'guest', x: -7.4, y: 5.65, z: -3.8, color: 0xffb26b, intensity: 22, dist: 12, flicker: 0.12 },
  { room: 'child', x: 8.0, y: 5.65, z: 5.2, color: 0xffc07a, intensity: 24, dist: 12, flicker: 0 },
  { room: 'backlanding', x: -1.0, y: 5.6, z: -4.0, color: 0xffa95c, intensity: 18, dist: 11, flicker: 0.15 },
  { room: 'study', x: 7.4, y: 5.65, z: -6.0, color: 0xffb26b, intensity: 22, dist: 12, flicker: 0 },
  { room: 'bath', x: 7.4, y: 5.65, z: -0.6, color: 0xd8e0ff, intensity: 16, dist: 9.5, flicker: 0.2 },
  { room: 'bhall', x: 0.6, y: -0.82, z: -3.2, color: 0xffa352, intensity: 20, dist: 10.5, flicker: 0.18 },
  { room: 'boiler', x: -7.2, y: -0.82, z: -6.0, color: 0xff7b3a, intensity: 22, dist: 11, flicker: 0.25 },
  { room: 'workshop', x: -7.2, y: -0.82, z: 0.0, color: 0xffa95c, intensity: 22, dist: 11.5, flicker: 0 },
  { room: 'drying', x: 7.4, y: -0.82, z: -3.0, color: 0xffa95c, intensity: 22, dist: 12, flicker: 0.15 },
  { room: 'cold', x: -6.0, y: -0.82, z: 6.0, color: 0xa9c4ff, intensity: 20, dist: 11.5, flicker: 0 },
  { room: 'root', x: 6.0, y: -0.82, z: 6.0, color: 0xffa352, intensity: 20, dist: 11.5, flicker: 0.15 },
];

export function levelY(level) { return LEVEL_Y[level] ?? 0; }

// Doors and arches lying on a wall, sorted along the wall axis. Windows come from wall.windows.
export function wallOpenings(wall) {
  const [ax, az] = wall.a, [bx, bz] = wall.b;
  const alongX = Math.abs(bx - ax) > Math.abs(bz - az);
  const openings = [];
  for (const d of DOORS) {
    if (d.level !== wall.level) continue;
    const onWall = alongX
      ? (d.axis === 'x' && Math.abs(d.z - az) < 0.35 && d.x > Math.min(ax, bx) - 0.01 && d.x < Math.max(ax, bx) + 0.01)
      : (d.axis === 'z' && Math.abs(d.x - ax) < 0.35 && d.z > Math.min(az, bz) - 0.01 && d.z < Math.max(az, bz) + 0.01);
    if (onWall) {
      const c = alongX ? d.x : d.z;
      openings.push({ a: c - d.w / 2, b: c + d.w / 2, bottom: 0, top: d.h, door: d });
    }
  }
  for (const w of wall.windows || []) {
    openings.push({ a: w.at - w.w / 2, b: w.at + w.w / 2, bottom: w.bottom, top: w.top, window: true });
  }
  return openings.sort((p, q) => p.a - q.a);
}

export function roomAt(x, z, level) {
  for (const [id, r] of Object.entries(ROOMS)) {
    const lv = r.floor === 'yard' ? 'ground' : r.floor;
    if (lv === level && x >= r.x1 && x <= r.x2 && z >= r.z1 && z <= r.z2) return id;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Random layout generation + solvability check (pure, deterministic by seed)
// ---------------------------------------------------------------------------
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffle(arr, rng) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function roomAdjacency() {
  // Door-based room adjacency. Yard is gated by the Rusty Key.
  const edges = [];
  // Interior doors: use side-point room lookup along the door normal.
  for (const d of DOORS) {
    if (d.kind === 'arch') {
      // arches connect rooms across the wall automatically below
    }
    if (d.id === 'main') continue;
    const nx = d.axis === 'z' ? 1 : 0, nz = d.axis === 'x' ? 1 : 0;
    const a = roomAt(d.x - nx * 0.55, d.z - nz * 0.55, d.level);
    const b = roomAt(d.x + nx * 0.55, d.z + nz * 0.55, d.level);
    if (a && b && a !== b) edges.push({ a, b, door: d.id, gate: d.key || null });
  }
  // Vertical links via stairs: bottom room and top room (using 0.6m beyond stair ends).
  edges.push({ a: 'foyer', b: 'landing', door: 'stairs_main', gate: null });
  edges.push({ a: 'pantry', b: 'backlanding', door: 'stairs_back', gate: null });
  edges.push({ a: 'pantry', b: 'bhall', door: 'stairs_cellar', gate: null });
  return edges;
}
const ADJ_CACHE = roomAdjacency();

// Item ids placed by the randomizer.
export const REQUIRED_IDS = ['padlock_key', 'hammer', 'pliers', 'master_key', 'rusty_key', 'clue:code_first', 'clue:code_second', 'clue:code_mirror'];
export const ALL_PLACED_IDS = [...REQUIRED_IDS, ...LORE_NOTES.map((l) => 'lore:' + l.id)];

export function validateLayout(layout, maxRounds = 80) {
  const containers = layout.containers || {};
  // 1. No duplicates and all required ids present.
  const where = new Map();
  for (const [cid, list] of Object.entries(containers)) {
    for (const e of list) {
      if (where.has(e.id)) return { ok: false, reason: `duplicate item ${e.id}` };
      where.set(e.id, cid);
    }
  }
  for (const id of REQUIRED_IDS) if (!where.has(id)) return { ok: false, reason: `missing ${id}` };
  // 2. BFS over rooms collecting reachable items and unlocking gated doors.
  const accessible = new Set(['foyer']);
  const collected = new Set();
  const openedGates = new Set();
  let changed = true;
  let rounds = 0;
  while (changed && rounds++ < maxRounds) {
    changed = false;
    // unlock edges
    for (const e of ADJ_CACHE) {
      if (accessible.has(e.a) && !accessible.has(e.b)) {
        if (!e.gate || collected.has(e.gate) || openedGates.has(e.gate)) {
          if (e.gate && !collected.has(e.gate)) continue;
          accessible.add(e.b); changed = true;
        }
      }
      if (accessible.has(e.b) && !accessible.has(e.a)) {
        if (!e.gate || collected.has(e.gate) || openedGates.has(e.gate)) {
          if (e.gate && !collected.has(e.gate)) continue;
          accessible.add(e.a); changed = true;
        }
      }
    }
    // collect from containers in accessible rooms
    for (const c of CONTAINERS) {
      if (!accessible.has(c.room)) continue;
      for (const e of containers[c.id] || []) {
        if (!collected.has(e.id)) { collected.add(e.id); changed = true; }
      }
    }
  }
  const unreachable = REQUIRED_IDS.filter((id) => !collected.has(id));
  if (unreachable.length) return { ok: false, reason: `unreachable: ${unreachable.join(', ')}`, accessible: [...accessible], collected: [...collected] };
  // 3. Spread check: required items must not all sit in one or two rooms.
  const reqRooms = new Set(REQUIRED_IDS.map((id) => CONTAINERS.find((c) => c.id === where.get(id)).room));
  if (reqRooms.size < 4) return { ok: false, reason: `too concentrated (${reqRooms.size} rooms)` };
  return { ok: true, accessible: [...accessible], collected: [...collected], reqRooms: [...reqRooms] };
}

export function generateLayout(seed, attempts = 60) {
  const code = String(Math.floor(mulberry32(seed ^ 0x9e3779b9)() * 10000)).padStart(4, '0');
  const ids = [...ALL_PLACED_IDS];
  let last = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const rng = mulberry32((seed + attempt * 7919) >>> 0);
    const shuffledIds = shuffle(ids, rng);
    const containerOrder = shuffle(CONTAINERS.map((c) => c.id), rng);
    const containers = {};
    for (const c of CONTAINERS) containers[c.id] = [];
    const chosen = containerOrder.slice(0, shuffledIds.length);
    shuffledIds.forEach((id, i) => {
      const cid = chosen[i];
      const def = id.startsWith('clue:') ? { id, kind: 'clue', clue: id.split(':')[1] }
        : id.startsWith('lore:') ? { id, kind: 'lore', lore: id.split(':')[1] }
        : { id, kind: 'item', item: id };
      containers[cid].push(def);
    });
    const layout = { seed, code, containers };
    const v = validateLayout(layout);
    if (v.ok) {
      layout.validation = v;
      layout.attempts = attempt + 1;
      return layout;
    }
    last = v;
  }
  // Guaranteed fallback layout.
  const fallbackOrder = ['store_shelf', 'living_bookshelf', 'kitchen_cabinet', 'pantry_shelf', 'dining_sideboard', 'study_shelf', 'workshop_bench', 'master_dresser', 'guest_desk', 'child_shelf', 'bhall_shelf', 'boiler_crate', 'yard_shed_crate'];
  const containers = {};
  for (const c of CONTAINERS) containers[c.id] = [];
  ids.forEach((id, i) => {
    const def = id.startsWith('clue:') ? { id, kind: 'clue', clue: id.split(':')[1] }
      : id.startsWith('lore:') ? { id, kind: 'lore', lore: id.split(':')[1] }
      : { id, kind: 'item', item: id };
    containers[fallbackOrder[i % fallbackOrder.length]].push(def);
  });
  const layout = { seed, code, containers, fallback: true };
  layout.validation = validateLayout(layout);
  layout.attempts = attempts;
  return layout;
}
