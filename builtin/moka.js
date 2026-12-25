// A three-cup stovetop moka pot, about 165 mm tall. Drawn by hand. x points to the handle, z to the viewer.
const deg = (a) => a * Math.PI / 180;
const ringOfHoles = (n, r, d, off = 0) => Array.from({ length: n }, (_, i) => [Math.cos(deg(off + 360 * i / n)) * r, Math.sin(deg(off + 360 * i / n)) * r, d]);

export const moka = {
  name: 'Moka Pot', lang: 'en', sure: 1,
  summary: 'A stovetop coffee maker. Steam pressure in the bottom pushes hot water up through the coffee into the top.',
  how: 'Water heats in the boiler. Air and steam above it expand and press on the water, which can only leave through the tube of the funnel. It rises through the ground coffee, passes the filter plate, climbs the hollow column in the middle and spills into the upper chamber. When the water is gone, steam follows and the pot gurgles.',
  safety: ['The boiler is under steam pressure while it is hot. Let it cool completely before you unscrew it.', 'The brass valve stops the boiler from bursting. Never block it, and never fill water above it.'],
  look: { yaw: 28, pitch: 16, cut: 'z' },
  parts: [
    { id: 'knob', name: 'Knob', does: 'Stays cool enough to lift the hot lid.', material: 'Black bakelite', sure: 'seen', layer: 0, at: [0, 153, 0], out: [0, 116, 0],
      pieces: [{ shape: 'bottle', size: 1, more: { points: [[5.2, 0], [4.6, 4], [7.6, 8], [9.6, 12], [9.8, 15], [8, 18], [4, 19.6]], smooth: 1 } }] },
    { id: 'lid', name: 'Lid', does: 'Keeps the coffee from splashing out while it brews.', material: 'Cast aluminium', sure: 'seen', layer: 0, at: [0, 154.5, 0], out: [0, 88, 0],
      pieces: [{ shape: 'bottle', size: 1, turn: [180, 0, 0], more: { points: [[6, 0], [12, 1.2], [44, 11], [47.5, 13], [48, 17]], wall: 1.8, sides: 8 } }, { shape: 'box', size: [9, 5, 13], at: [50, -15, 0], more: { round: 1.2 } }] },
    { id: 'hinge', name: 'Hinge Pin', does: 'Holds the lid to the pot and lets it swing.', material: 'Steel', sure: 'likely', layer: 1, at: [54, 139, 0], out: [0, 66, 0], pieces: [{ shape: 'cylinder', size: [3.6, 24, 3.6], turn: [90, 0, 0] }, { shape: 'cylinder', size: [6, 2, 6], at: [0, 0, 12], turn: [90, 0, 0] }] },
    { id: 'top', name: 'Upper Chamber', does: 'Collects the finished coffee. The hollow column in the middle is cast in one piece with it.', material: 'Cast aluminium', sure: 'seen', layer: 2, at: [0, 99.5, 0], out: [0, 44, 0],
      pieces: [
        { shape: 'bottle', size: 1, at: [0, -38, 0], more: { points: [[36.5, 0], [37.5, 1.5], [37.5, 9], [35, 12], [34.5, 16], [37, 24], [47, 73], [48, 74.5], [48, 77]], wall: 2.4, sides: 8 } },
        { shape: 'cylinder', size: [23, 36, 24], at: [-45, 20.8, 0], more: { sides: 3, top: 3.4, wall: 1.6, open: 'top' } },
        { shape: 'bottle', size: 1, at: [0, -36, 0], more: { points: [[8, 0], [5.4, 7], [4.6, 44], [5.2, 50], [6.6, 51], [6.6, 54]], wall: 1.5 } },
        { shape: 'box', size: [11, 11, 14], at: [47, 28, 0], more: { round: 1.5 } }] },
    { id: 'handle', name: 'Handle', does: 'Carries heat poorly, so you can hold a pot that is close to boiling.', material: 'Black bakelite', sure: 'seen', layer: 2, at: [74, 99.5, 0], out: [40, 44, 0],
      pieces: [{ shape: 'plate', size: [48, 13, 78], turn: [90, 0, 0], more: { points: [[-24, -34], [-20, -39], [12, -39], [22, -34], [24, -24], [19, 34], [15, 39], [7, 39], [3, 34], [6, -14], [2, -20], [-20, -20], [-24, -24]] } }] },
    { id: 'plate', name: 'Filter Plate', does: 'Holds back the grounds and lets the coffee through.', material: 'Aluminium', sure: 'likely', layer: 3, at: [0, 59.6, 0], out: [0, 28, 0],
      pieces: [{ shape: 'plate', size: [57, 1.8, 57], more: { disc: 1, holes: [[0, 0, 3.6], ...ringOfHoles(8, 9.5, 3.6), ...ringOfHoles(16, 19, 3.6, 11)] } }, { shape: 'ring', size: [59, 3, 59], more: { thick: 2.4 } }] },
    { id: 'gasket', name: 'Gasket', does: 'Seals the two halves. When it turns hard and cracks, steam leaks out here.', material: 'Rubber', sure: 'likely', layer: 4, at: [0, 58.4, 0], out: [0, 12, 0], pieces: [{ shape: 'ring', size: [68, 4.6, 68], more: { thick: 8.5, flat: 1 } }] },
    { id: 'coffee', name: 'Ground Coffee', does: 'The water picks up flavour here. Fill it level and do not press it down.', material: 'Coffee', sure: 'likely', layer: 4, at: [0, 45.5, 0], out: [0, -12, 0],
      pieces: [{ shape: 'bottle', size: 1, at: [0, -8, 0], more: { points: [[23.5, 0], [25, 1], [25.4, 13], [24, 15], [14, 17.4], [4, 18.4]] } }] },
    { id: 'funnel', name: 'Funnel', does: 'Holds the coffee. Its tube reaches almost to the bottom, so water is pushed up and steam is not.', material: 'Aluminium', sure: 'likely', layer: 3, at: [0, 29.5, 0], out: [0, -34, 0],
      pieces: [
        { shape: 'bottle', size: 1, at: [0, 7, 0], more: { points: [[5, 0], [7, 0.6], [25, 1.2], [27.2, 3], [28, 18], [30.5, 18.6], [30.5, 20]], wall: 1.3 } }, { shape: 'tube', size: [10, 35, 10], at: [0, -9.5, 0], more: { wall: 1.3 } }] },
    { id: 'water', name: 'Water', does: 'Filled to just below the valve. The space above it is where pressure builds.', material: 'Water', sure: 'likely', layer: 2, at: [0, 18.5, 0], out: [0, -80, 0],
      pieces: [{ shape: 'cylinder', size: [76, 30, 76], more: { sides: 8, top: 0.93, round: 1.4 } }] },
    { id: 'valve', name: 'Safety Valve', does: 'A spring holds it shut. If the filter clogs and pressure climbs too high, it opens and lets steam out.', material: 'Brass', sure: 'seen', layer: 1, at: [0, 41, 39.5], out: [0, -136, 42],
      pieces: [{ shape: 'nut', size: [13, 4.5, 13], turn: [90, 0, 0], at: [0, 0, -2], more: { bore: 5 } }, { shape: 'cylinder', size: [8.4, 9, 8.4], turn: [90, 0, 0], at: [0, 0, 2] }, { shape: 'cylinder', size: [4, 13, 4], turn: [90, 0, 0], at: [0, 0, 3.4] }] },
    { id: 'boiler', name: 'Boiler', does: 'Sits on the flame and heats the water. The upper chamber screws onto its thread.', material: 'Cast aluminium', sure: 'seen', layer: 1, at: [0, 32, 0], out: [0, -136, 0],
      pieces: [{ shape: 'bottle', size: 1, at: [0, -32, 0], more: { points: [[41, 0], [44.5, 1.5], [45.5, 5], [44.5, 9], [38, 52], [35, 55]], wall: 2.6, sides: 8 } },
        { shape: 'bottle', size: 1, at: [0, 20, 0], more: { points: [[32.4, 0], [32.4, 3], [33.6, 4], [32.4, 5], [33.6, 6.2], [32.4, 7.4], [33.6, 8.6], [32.4, 9.8], [32.4, 12]], wall: 2.4 } }] },
  ],
};
