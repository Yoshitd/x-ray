// Closed-back studio headphones, about 200 mm tall. Drawn by hand. The side at -x comes apart, the other stays whole.
const OUT = [0, 0, -90], IN = [0, 0, 90];   // lays a round thing on its side, top away from the head or towards it
const Y = -52;                               // middle of the ear cups
/** The pieces of one cup, by part. side: 1 right, -1 left. Places are millimetres outward from the head. */
const cup = {
  cushion: [{ x: 0, shape: 'ring', size: [102, 25, 90], material: 'Black leather', more: { thick: 29 } }],
  baffle: [{ x: 0, shape: 'plate', size: [92, 2.4, 80], material: 'Black plastic', more: { disc: 1, holes: [[0, 0, 44], ...Array.from({ length: 10 }, (_, i) => [Math.cos(i * Math.PI / 5) * 32, Math.sin(i * Math.PI / 5) * 28, 5])] } }],
  driver: [{ x: 0, face: 'in', shape: 'speaker', size: [50, 17, 50] }],
  foam: [{ x: 0, shape: 'cylinder', size: [72, 7, 60], material: 'Foam', more: { round: 2.4 } }],
  shell: [{ x: 0, face: 'in', shape: 'cylinder', size: [97, 20, 85], material: 'Black plastic', more: { top: 1, wall: 2.6, round: 5, open: 'top' } }, { x: 2, shape: 'tube', size: [99, 5, 87], material: 'Steel', more: { wall: 2.4 } }],
  cap: [{ x: 0, shape: 'cylinder', size: [76, 5, 66], material: 'Steel', more: { round: 1.6 } }, { x: 2.4, shape: 'ring', size: [62, 3, 54], material: 'Black plastic', more: { thick: 4 } }, { x: 2.6, shape: 'cylinder', size: [34, 2.4, 30], material: 'Brass', more: { round: 0.8 } }],
};
const side = (s, list, dx = 0) => list.map(({ x, face, ...p }) => ({ ...p, at: [s * (x + dx), 0, 0], turn: (face === 'in') === (s > 0) ? IN : OUT }));
const yoke = [{ shape: 'arch', size: [106, 58, 12], at: [0, 29, 0], turn: [0, 90, 0], material: 'Steel', more: { thick: 4, leg: 0.06 } }, { shape: 'cylinder', size: [12, 6, 12], at: [0, 2, 50], turn: [90, 0, 0], material: 'Steel' }, { shape: 'cylinder', size: [12, 6, 12], at: [0, 2, -50], turn: [90, 0, 0], material: 'Steel' }, { shape: 'cylinder', size: [6, 3, 6], at: [0, 2, 53], turn: [90, 0, 0], material: 'Black steel' }];
const slider = [{ shape: 'box', size: [2.6, 48, 5], at: [0, -4, 6], material: 'Steel' }, { shape: 'box', size: [2.6, 48, 5], at: [0, -4, -6], material: 'Steel' }, { shape: 'box', size: [11, 21, 25], at: [0, -12, 0], material: 'Steel', more: { round: 2.4 } }, { shape: 'cylinder', size: [9, 3, 9], at: [6, -12, 0], turn: OUT, material: 'Black steel' }];
const shift = (list, [x, y, z]) => list.map((p) => ({ ...p, at: [p.at[0] + x, p.at[1] + y, p.at[2] + z] }));
const flip = (list) => list.map((p) => ({ ...p, at: [-p.at[0], p.at[1], p.at[2]], turn: p.turn === OUT ? IN : p.turn }));

export const headphones = {
  name: 'Headphones', lang: 'en', sure: 1,
  summary: 'Closed studio headphones. A small loudspeaker sits in front of each ear, sealed off from the room.',
  how: 'The cable carries the sound as a changing current. In each driver that current runs through a coil hanging in the field of a magnet, so the coil moves back and forth and takes a thin cone with it. The cone pushes the air between it and your ear. The cushion seals that air in, which is why the bass disappears when the headphones sit loosely.',
  safety: [], look: { yaw: -33, pitch: 13, cut: 'z' },
  parts: [
    { id: 'cover', name: 'Headband Cover', does: 'Holds the band together and carries the weight across your head.', material: 'Black leather', sure: 'seen', layer: 0, at: [0, 66, 0], out: [0, 62, 0], pieces: [{ shape: 'arch', size: [170, 84, 40], more: { thick: 6, swell: 1.1, leg: 0.12 } }] },
    { id: 'spring', name: 'Spring Band', does: 'A strip of springy steel that presses the cups against your ears.', material: 'Steel', sure: 'likely', layer: 1, at: [0, 64, 0], out: [0, 32, 0], pieces: [{ shape: 'arch', size: [161, 78, 22], more: { thick: 2, leg: 0.12 } }] },
    { id: 'pad', name: 'Head Pad', does: 'Spreads the weight so the band does not dig in.', material: 'Soft leather', sure: 'seen', layer: 2, at: [0, 58, 0], out: [0, 0, 0], pieces: [{ shape: 'arch', size: [156, 78, 44], more: { thick: 10, swell: 1.7, leg: 0.05, flat: 0 } }] },
    { id: 'slider', name: 'Slider', does: 'Moves in small steps so the headphones fit your head.', material: 'Steel', sure: 'seen', layer: 1, at: [-81, 26, 0], out: [-52, 22, 0], pieces: flip(slider) },
    { id: 'yoke', name: 'Yoke', does: 'A fork that lets the cup tilt until it lies flat against your head.', material: 'Steel', sure: 'seen', layer: 1, at: [-84, Y, 0], out: [-96, 14, 0], pieces: flip(yoke) },
    { id: 'cap', name: 'Cup Cap', does: 'Closes the cup and stiffens it, so the case does not hum along.', material: 'Aluminium', sure: 'seen', layer: 0, at: [-99, Y, 0], out: [-172, 0, 0], pieces: side(-1, cup.cap) },
    { id: 'shell', name: 'Cup Shell', does: 'Keeps the sound in and the noise of the room out.', material: 'Black plastic', sure: 'seen', layer: 2, at: [-87, Y, 0], out: [-118, 0, 0], pieces: side(-1, cup.shell) },
    { id: 'foam', name: 'Damping Foam', does: 'Soaks up the sound from the back of the cone so it does not bounce around the cup.', material: 'Foam', sure: 'likely', layer: 3, at: [-90, Y, 0], out: [-78, 0, 0], pieces: side(-1, cup.foam) },
    { id: 'driver', name: 'Driver', does: 'The loudspeaker itself: a cone, a coil and a magnet.', material: 'Steel and plastic', sure: 'likely', layer: 4, at: [-85, Y, 0], out: [-52, 0, 0], pieces: side(-1, cup.driver) },
    { id: 'baffle', name: 'Baffle', does: 'Holds the driver. Its small holes let through just enough air to tune the bass.', material: 'Black plastic', sure: 'likely', layer: 5, at: [-75, Y, 0], out: [-16, 0, 0], pieces: side(-1, cup.baffle) },
    { id: 'cushion', name: 'Ear Cushion', does: 'Seals the air round your ear. It wears out first and can be pulled off and replaced.', material: 'Leather over foam', sure: 'seen', layer: 6, at: [-62, Y, 0], out: [18, 0, 0], pieces: side(-1, cup.cushion) },
    { id: 'other', name: 'Right Side', does: 'The same parts as on the left, shown together.', material: 'Plastic, steel and leather', sure: 'seen', layer: 6, at: [84, Y, 0], out: [34, 0, 0],
      pieces: [...side(1, cup.cushion, -22), ...side(1, cup.baffle, -9), ...side(1, cup.driver, 1), ...side(1, cup.foam, 6), ...side(1, cup.shell, 3), ...side(1, cup.cap, 15), ...yoke, ...shift(slider, [-2, 26 - Y, 0])] },
    { id: 'cable', name: 'Cable', does: 'Brings left and right sound on separate wires.', material: 'Black rubber', sure: 'seen', layer: 0, at: [14, -124, 20], out: [30, -22, 14], pieces: [{ shape: 'wire', size: 1, more: { thick: 4.4, points: [[78, 24, -18], [80, 8, -16], [66, -12, -4], [28, -14, 14], [-8, -2, 18], [-40, -4, 14], [-62, -8, 10]] } }, { shape: 'cylinder', size: [8, 14, 8], at: [78, 22, -18], more: { grip: 10 } }] },
    { id: 'plug', name: 'Plug', does: 'Three gold-plated contacts: left, right and a shared return.', material: 'Gold-plated brass', sure: 'seen', layer: 0, at: [-66, -133.5, 31], out: [2, -22, 14],
      pieces: [{ shape: 'cylinder', size: [9, 20, 9], at: [6, 0, 0], turn: IN, material: 'Black plastic', more: { grip: 16 } }, { shape: 'bottle', size: 1, at: [-4, 0, 0], turn: IN, more: { points: [[4, 0], [4, 3], [1.9, 3.4], [1.9, 9], [1.5, 9.4], [1.9, 9.8], [1.9, 14], [1.5, 14.4], [1.9, 14.8], [1.9, 18], [1.2, 19], [1.8, 20.4], [0.6, 22]] } }] },
  ],
};
