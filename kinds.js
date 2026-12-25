// The shapes and materials a drawing can be made of: names, limits and the words Claude is told. No geometry here, see shapes.js.

/**
 * SHAPES[name] = { doc, more: { option: rule } }
 * A shape fills the box size:[x,y,z] centred on its own origin. Round things stand along y.
 * Rules: [min, max] number, ['a','b'] choice of words, 'points2' / 'points3' / 'holes' / 'sections' lists, 'text'.
 * Lengths in `more` are in the same millimetres as size.
 */
export const SHAPES = {
  box:      { doc: 'block with rounded edges. round: corner radius seen from above. edge: radius of the top and bottom edges. wall: makes it a hollow case. open: the missing side of a hollow case', more: { round: [0, 1e4], edge: [0, 1e4], wall: [0, 1e4], open: ['none', 'top', 'bottom', 'front', 'back', 'left', 'right'] } },
  cylinder: { doc: 'disc, rod, knob or can. top: top width as a share of the bottom width. sides: 3 to 12 makes it faceted. grip: number of ridges round a knob. wall + open make a hollow can', more: { top: [0, 4], sides: [0, 12], grip: [0, 160], round: [0, 1e4], wall: [0, 1e4], open: ['none', 'top', 'bottom', 'both'] } },
  tube:     { doc: 'pipe, open at both ends. wall: thickness', more: { wall: [0, 1e4], top: [0, 4], sides: [0, 12], grip: [0, 160], round: [0, 1e4] } },
  cone:     { doc: 'cone or funnel. top: top width as a share of the bottom. wall: hollow funnel', more: { top: [0, 4], wall: [0, 1e4], sides: [0, 12] } },
  form:     { doc: 'free rounded body for whatever is neither turned nor flat: a shoe, a grip, a computer mouse, a kettle, a car body. sections: [y, width in x, depth in z, shift in x, shift in z, square] each, from bottom to top, joined by a smooth skin. square: 0 oval to 1 rectangle. wall: hollow. open: the missing end of a hollow one. straight: 1 joins the sections with straight sides. size is worked out from the sections', more: { sections: 'sections', wall: [0, 1e4], open: ['none', 'top', 'bottom', 'both'], straight: [0, 1] } },
  shell:    { doc: 'open tray of any outline, floor below, open on top: one half of a housing that is made of two halves, such as a drill, a hair dryer or a remote control. points: the outline as [x, z] pairs, y is the depth. wall: thickness. smooth: 1 rounds the outline', more: { points: 'points2', wall: [0, 1e4], smooth: [0, 1] } },
  sphere:   { doc: 'ball', more: {} },
  dome:     { doc: 'half ball, flat side down. wall: hollow bowl', more: { wall: [0, 1e4] } },
  plate:    { doc: 'flat sheet lying in x and z, y is its thickness. holes: [x, z, diameter] each. disc: 1 for a round sheet. points: any outline as [x, z] pairs. smooth: 1 rounds that outline', more: { holes: 'holes', disc: [0, 1], round: [0, 1e4], points: 'points2', smooth: [0, 1] } },
  ring:     { doc: 'ring lying flat. thick: width of the material. flat: 1 for a square section. Leave corner out for a round or oval ring; corner 0.1 to 1 makes it a rectangle with ever tighter corners', more: { thick: [0, 1e4], flat: [0, 1], corner: [0, 1] } },
  arch:     { doc: 'half loop standing on two feet, like a headband or a handle. x is the span, y the rise, z the width of the strip. thick: strip thickness', more: { thick: [0, 1e4], swell: [0, 6], leg: [0, 1], flat: [0, 1] } },
  gear:     { doc: 'toothed wheel. teeth, bore: hole width, spokes: 0 for solid', more: { teeth: [6, 160], bore: [0, 1e4], spokes: [0, 8] } },
  spring:   { doc: 'coil spring along y. turns, wire: wire thickness', more: { turns: [1, 40], wire: [0, 1e4] } },
  spiral:   { doc: 'flat clock spring. turns, wire: strip thickness', more: { turns: [1, 14], wire: [0, 1e4] } },
  screw:    { doc: 'screw, head up. head: head width as a share of the size', more: { drive: ['slot', 'cross', 'hex'], head: [0.02, 1], shank: [0.05, 1] } },
  bolt:     { doc: 'bolt with a six-sided head on top and a nut near the bottom. nut: 0 leaves the nut out', more: { nut: [0, 1] } },
  nut:      { doc: 'six-sided nut', more: { bore: [0, 1e4] } },
  lens:     { doc: 'glass lens lying flat. front, back: -1 hollow to 1 bulging', more: { front: [-1, 1], back: [-1, 1] } },
  board:    { doc: 'circuit board lying flat with chips on it. chips: how many', more: { chips: [0, 14], disc: [0, 1] } },
  battery:  { doc: 'battery cell. Tall and round gives a round cell, otherwise a flat pack', more: {} },
  motor:    { doc: 'small electric motor, shaft up. shaft: shaft length as a share of the height', more: { shaft: [0, 0.8] } },
  wire:     { doc: 'cable or bent rod through points. points: [x, y, z] each, thick: thickness. width: makes it a flat strip, like a strap, with its width upright, or along x where the path starts upright. taper: end width as a share of the start. It is a smooth line through the points; straight: 1 keeps its corners. size is worked out from the points', more: { points: 'points3', thick: [0.01, 1e4], width: [0, 1e4], taper: [0.2, 1], straight: [0, 1] } },
  bottle:   { doc: 'any turned shape. points: [radius, height] pairs from bottom to top, in millimetres. wall: hollow vessel, open at the top', more: { points: 'points2', wall: [0, 1e4], sides: [0, 12], smooth: [0, 1] } },
  text:     { doc: 'raised letters or numbers on a face, lying flat, read from above with their foot towards +z: turn [90,0,0] to face the viewer. text: up to 60 letters, Latin or Cyrillic. round: 1 sets the words, parted by spaces, evenly round an oval as on a clock or a dial, the first one on top and then clockwise. thick: width of a stroke. Give it a material that stands out from the face', more: { text: 'text', round: [0, 1], thick: [0, 1e4] } },
  speaker:  { doc: 'loudspeaker driver facing up, magnet below', more: {} },
  keys:     { doc: 'field of keys lying flat. cols, rows', more: { cols: [1, 24], rows: [1, 10] } },
  hinge:    { doc: 'flat hinge, pin along x', more: {} },
};

// No side may vanish: at least this share of the longest side, and for shapes that go round, of the other side of their circle.
const THIN = 0.002, ROUND = 0.06, GOES_ROUND = new Set(['cylinder', 'tube', 'cone', 'sphere', 'dome', 'ring', 'gear', 'spring', 'spiral', 'screw', 'bolt', 'nut', 'lens', 'bottle', 'speaker', 'motor', 'arch', 'board', 'keys', 'hinge', 'battery']);
/** The size a shape can really be built at. */
export function buildable(shape, [x, y, z]) {
  const least = Math.max(x, y, z, 0.1) * THIN, side = (v, other) => Math.max(v, least, GOES_ROUND.has(shape) ? other * ROUND : 0);
  return [side(x, z), Math.max(y, least, shape === 'sphere' || shape === 'dome' || shape === 'arch' ? Math.max(x, z) * ROUND : 0), side(z, x)];
}

/** Surface kinds the drawing can tell apart. Order is the number stored with each vertex. words: matched against the start of words in English and Bulgarian. */
export const FINISHES = [
  { id: 'light',   words: 'plastic|polymer|abs|paper|card|ceramic|porcelain|enamel|bone|пластмас|хартия|картон|керами|порцелан|емайл' },
  { id: 'dark',    words: 'black|bakelite|graphite|ferrite|magnet|bakel|dark|черен|черна|черно|черни|бакелит|ферит|магнит|графит' },
  { id: 'leather', words: 'leather|rubber|silicone|leatherette|vinyl|gasket|кожа|кожен|гума|гумен|силикон|каучук' },
  { id: 'steel',   words: 'steel|metal|iron|alumin|chrome|nickel|tin|zinc|titan|silver|alloy|magnesium|стомана|метал|желязо|алумин|хром|никел|цинк|титан|сребро|сплав' },
  { id: 'brass',   words: 'brass|copper|gold|bronze|месинг|мед|медна|злато|бронз|позлат' },
  { id: 'glass',   words: 'glass|lens|quartz|ruby|water|liquid|стъкл|леща|кварц|рубин|вода|течност' },
  { id: 'board',   words: 'circuit|pcb|fr4|fr-4|fibreglass|fiberglass|платка|текстолит|стъклотекстолит' },
  { id: 'wood',    words: 'wood|cork|bamboo|oak|walnut|beech|дърво|дървес|корк|бамбук|дъб|орех|бук' },
  { id: 'cloth',   words: 'foam|coffee|powder|sand|grain|fabric|cloth|felt|textile|cotton|mesh|wool|sponge|пяна|кафе|прах|пясък|плат|текстил|филц|памук|мрежа|вълна|дунапрен' },
  { id: 'clear',   words: 'clear|transparent|window|crystal|sapphire|acrylic|plexiglass|polycarbonate|прозрач|кристал|сапфир|плексиглас|поликарбонат' },
];
const TESTS = FINISHES.map((f) => new RegExp(`(^|[^\\p{L}\\d])(${f.words})`, 'iu'));
// What names the surface wins over what it is mixed with: black plastic is dark, stainless steel mesh is steel.
const ORDER = ['board', 'clear', 'glass', 'leather', 'cloth', 'wood', 'brass', 'dark', 'steel', 'light'].map((id) => FINISHES.findIndex((f) => f.id === id));

/** Finish number for a material text; plain light plastic when nothing is known. */
export function finishOf(material) {
  const m = String(material || ''); if (/(^|[^\p{L}])(white|cream|ivory|бял|бяла|бяло|бели|кремав)/iu.test(m) && ![5, 6, 7, 8, 9].some((i) => TESTS[i].test(m))) return 0;   // white leather and white metal are light first of all
  for (const i of ORDER) if (TESTS[i].test(m)) return i;
  return 0;
}

const CLEAR = FINISHES.findIndex((f) => f.id === 'clear');
/** True for a part you can look through: every piece of it is clear. */
export const isClear = (part) => part.pieces.every((p) => finishOf(p.material ?? part.material) === CLEAR);
