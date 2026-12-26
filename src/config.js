// Gameplay constants, item definitions and mode tuning for THE HOLLOW HOUSE.
export const MODES = {
  tutorial: {
    id: 'tutorial', label: 'Tutorial', days: Infinity,
    enemy: { patrol: 1.25, investigate: 1.45, chase: 1.6, search: 1.3, followStop: 2.0 },
    deviceUses: Infinity, neverCatch: true,
  },
  easy: {
    id: 'easy', label: 'Easy', days: 5,
    enemy: { patrol: 1.15, investigate: 1.5, chase: 2.2, search: 1.35 },
    deviceUses: 3, neverCatch: false,
  },
  // Daylight: the same five-day hunt, but the house is lit by a grey morning sun.
  // Every room is readable without a torch, so the torch is switched off for the whole run.
  day: {
    id: 'day', label: 'Daylight', days: 5,
    enemy: { patrol: 1.15, investigate: 1.5, chase: 2.2, search: 1.35 },
    deviceUses: 3, neverCatch: false, daylight: true,
  },
};

export const PLAYER = {
  radius: 0.27, walk: 2.55, run: 4.05, crouch: 1.3, hideCrouch: 1.0,
  eyeStand: 1.62, eyeCrouch: 1.04, stepMax: 0.46, interactRange: 2.35,
};

export const DEVICE = { range: 10, danceTime: 8.0, safetyTime: 2.0, cooldown: 0.7 };

export const ITEMS = {
  padlock_key: { name: 'Padlock Key', desc: 'A small brass key on a red string. It might open the padlock on the front door.', icon: 'key' },
  hammer: { name: 'Hammer', desc: 'A heavy claw hammer. Good for prying nailed boards off the front door.', icon: 'hammer' },
  pliers: { name: 'Cutting Pliers', desc: 'Rusty cutting pliers with insulated handles. They would cut a wire.', icon: 'pliers' },
  master_key: { name: 'Master Key', desc: 'An old iron key stamped HOLLOW. This opens the last lock on the front door.', icon: 'key' },
  rusty_key: { name: 'Rusty Key', desc: 'A long rusty key. It looks like it belongs to a garden door.', icon: 'key' },
};

export const CLUE_KINDS = ['code_first', 'code_second', 'code_mirror'];
export const LORE_NOTES = [
  { id: 'lore_1', title: 'Torn Journal Page', text: 'He was not always like this. Before the fever, my brother would hum while he worked. Now he only hums when he is hunting.' },
  { id: 'lore_2', title: 'Scratched Warning', text: 'Do not run past the stairs. He hears the boards. He hears everything in this house.' },
  { id: 'lore_3', title: 'Delivery Slip', text: 'One music box, brass crank, winding key. Delivered to the Hollow house. The note says the tune makes him dance until the music stops.' },
  { id: 'lore_4', title: 'Torn Journal Page', text: 'The yard key went missing again. If I cannot find it, the shed stays shut. I think I left a spare tool or two out there.' },
  { id: 'lore_5', title: 'Undertaker\'s Card', text: 'No body was ever found in the house. Only the sound of someone walking the same floor, night after night.' },
];

export const MAIN_STEPS = [
  { id: 'padlock', label: 'Cut the padlock', hint: 'Find the padlock key.' },
  { id: 'keypad', label: 'Enter the keypad code', hint: 'Find both halves of the code.' },
  { id: 'planks', label: 'Pry off 3 planks', hint: 'Find a hammer.' },
  { id: 'alarm', label: 'Disable the alarm', hint: 'Find cutting pliers.' },
  { id: 'master', label: 'Unlock with the master key', hint: 'Find the master key.' },
];

export const TUTORIAL_STEPS = [
  { id: 'move', text: 'Move with W A S D and look with the mouse.' },
  { id: 'run', text: 'Hold Shift to run. Press C to crouch and stay quiet.' },
  { id: 'torch', text: 'Press F to turn your torch on and off.' },
  { id: 'search', text: 'Search a drawer, crate or cupboard with E.' },
  { id: 'pickup', text: 'Pick up an item when your hand is empty.' },
  { id: 'notebook', text: 'Open your notebook with Tab to read clues.' },
  { id: 'hide', text: 'Find a bed or cupboard and press E to hide.' },
  { id: 'dance', text: 'Let him get close, then press Q to use the music box.' },
  { id: 'escape', text: 'Open the front door and escape the house.' },
];

export const SPAWN = {
  player: { x: 0.75, y: 0, z: 7.3, yaw: Math.PI },
  enemy: { x: -8.4, y: 0, z: -6.2, yaw: Math.PI / 2 },
  // Every spot is open floor in the expanded 24 x 18 m house: clear of walls/furniture and walkable on day 1.
  // Forward is (-sin yaw, -cos yaw); each yaw faces the spot's nearest door.
  respawns: [
    { x: 0.75, y: 0, z: 7.3, yaw: Math.PI },          // foyer, facing the front door
    { x: -6.6, y: 3.2, z: 2.9, yaw: -1.249 },         // master bedroom, facing its door
    { x: 0.75, y: 0, z: 7.3, yaw: Math.PI },          // foyer
    { x: 6.1, y: 0, z: 7.6, yaw: 0.583 },             // dining room, facing the foyer door
    { x: -6.2, y: 3.2, z: -0.4, yaw: -1.24 },         // guest room, facing its door
  ],
};

export const SAVE_KEY = 'hollow-house-settings-v1';
// Main-menu enemy choice (1 = the original Boy, 2 = the Man with the kick). Read on boot.
export const CHAR_KEY = 'hollow-house-character-v1';
