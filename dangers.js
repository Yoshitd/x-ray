// Things that hurt when opened. Runs over every text of every object, whatever Claude said itself. One warning too many is better than one missing.

const B = '(?<![\\p{L}\\d])', E = '(?![\\p{L}])', rx = (...words) => new RegExp(words.join('|'), 'iu');
/** Words from their beginning, with any ending: Bulgarian and English inflect at the end. */
const start = (words) => `${B}(?:${words})`;

/** @type {{id:string, test:RegExp, en:string, bg:string}[]} */
export const DANGERS = [
  { id: 'mains', test: rx(start('mains(?!pring)|power (?:supply|cord|cable|outlet|socket|plug)|wall (?:socket|outlet|plug)|transformer|мрежов|електрическ\\p{L}* мреж|ел\\. ?мреж|захранващ|контакта|контакт от стената|трансформатор'), `(?<![\\d.,])(?:1[0-3]\\d|2[0-7]\\d|3[468]\\d|4[0-4]\\d)(?: ?[–-] ?\\d{3})? ?(?:v|volts?|в|волта?)${E}`),
    en: 'It may carry mains voltage, which can kill. Never open it while it is plugged in.', bg: 'Може да е под мрежово напрежение, което може да убие. Никога не го отваряй, докато е включен в контакта.' },
  { id: 'charge', test: rx(start('capacitor|high[- ]voltage|cathode[- ]ray|picture tube|crt(?!\\p{L})|flash tube|xenon|inverter|кондензатор|високо(?:то)? напрежение|високоволт|кинескоп|ксенон|инвертор'), `\\d ?(?:kv|кв)${E}`),
    en: 'It can store a high voltage that stays long after it is unplugged and can kill.', bg: 'Може да пази високо напрежение дълго след като е изключен от контакта и то може да убие.' },
  { id: 'magnetron', test: rx(start('magnetron|beryllium|магнетрон|берили')), en: 'A magnetron works at deadly voltage, and its ceramic can contain beryllium, which is poisonous as dust.', bg: 'Магнетронът работи със смъртоносно напрежение, а керамиката му може да съдържа берилий, отровен на прах.' },
  { id: 'battery', test: rx(`(?<!${B}(?:no|without|without a|without any) )${start('batter|accumulator')}`, `(?<!без )${start('батери')}`, start('lithium|li[- ]?(?:ion|po|poly)(?!\\p{L})|lipo(?!\\p{L})|18650|литий|литиев|акумулатор')), en: 'It holds a battery. Pierced, bent or shorted, a lithium cell can catch fire.', bg: 'Вътре има батерия. Пробита, огъната или дадена на късо, литиевата клетка може да се запали.' },
  { id: 'spring', test: rx(start('mainspring|spring[- ]loaded|torsion spring|главн\\p{L}* пружин|ходов\\p{L}* пружин'), `${start('springs?')}${E}[^.]{0,40}${start('under|tension|compress|loaded|wound|tight|preload')}`, `${start('loaded|compressed|tension|wound|strong|powerful|heavy|stiff')}[^.]{0,24}${start('springs?')}${E}`, `${start('пружин')}[^.]{0,40}${start('под |натег|опън|обтег|навит|сгъст|напрег|свит|притис')}`, `${start('натег|опън|обтег|навит|сгъст|напрег|свит|силн|мощн')}[^.]{0,24}${start('пружин')}`),
    en: 'A spring in it is under tension. Set free, it can shoot out and hit your eyes.', bg: 'Вътре има напрегната пружина. Освободена, тя може да изхвръкне и да те удари в очите.' },
  { id: 'pressure', test: rx(start('pressur(?!e[- ](?:plate|pad|point))|compressed (?:gas|air)|gas (?:cylinder|strut|spring|cartridge|canister|bottle)|refrigerant|aerosol|налягане|сгъстен\\p{L}* (?:газ|въздух)|газов\\p{L}* (?:бутилк|пълнител|амортисьор|пружин)|хладилн\\p{L}* (?:агент|газ)|фреон|аерозол')),
    en: 'It can hold pressure and burst or spray when opened.', bg: 'Вътре може да има налягане и да се пръсне при отваряне.' },
  { id: 'heat', test: rx(start('heating (?:element|coil|plate)|heater|filament|нагревател|реотан|нажежаем')), en: 'Parts of it get very hot and stay hot for a while.', bg: 'Части от него се нагряват силно и дълго остават горещи.' },
  { id: 'mercury', test: rx(start('mercury|fluorescent|живак|живач|луминесцент')), en: 'It may contain mercury, which is poisonous. Do not break the glass.', bg: 'Може да съдържа живак, който е отровен. Не чупи стъклото.' },
  { id: 'laser', test: rx(start('laser|лазер')), en: 'It has a laser that can damage your eyes, even when you do not see the beam.', bg: 'Има лазер, който може да увреди очите ти, дори когато не виждаш лъча.' },
  { id: 'asbestos', test: rx(start('asbestos|азбест')), en: 'It may contain asbestos. Its dust causes cancer, so do not cut, drill or brush it.', bg: 'Може да съдържа азбест. Прахът му причинява рак, затова не го режи, не го пробивай и не го чисти с четка.' },
  { id: 'radiation', test: rx(start('radioactiv|radium|americium|tritium|uranium|thorium|ioni[sz]ation smoke|радиоактив|ради(?:й|ев)|америци|трити|уран(?!\\p{L}*с)|тори(?:й|ев)')), en: 'It may contain a radioactive material. Leave it closed.', bg: 'Може да съдържа радиоактивен материал. Остави го затворен.' },
  { id: 'poison', test: rx(start('lead[- ]acid|sul(?:ph|f)uric|battery acid|cadmium|ammonia|оловно[- ]кисел|сярна киселин|кадми|амоняк')), en: 'It may contain acid or poison. Keep it off your skin and out of the air you breathe.', bg: 'Може да съдържа киселина или отрова. Пази кожата си и не я вдишвай.' },
  { id: 'fire', test: rx(start('petrol|gasoline|butane|propane|fuel tank|lighter fluid|airbag|pyrotechnic|бензин|пропан|бутан|резервоар за гориво|въздушн\\p{L}* възглавниц|пиротехн')), en: 'It may hold fuel or a charge that can catch fire or go off.', bg: 'Може да съдържа гориво или заряд, който да се запали или взриви.' },
];
const WAVED_AWAY = /(?<!\p{L})(no|not|none|without|free of|няма|не|без)(?!\p{L})/iu;

/** notes: warnings that came with the object. texts: everything else said about it. Returns the notes first, then what they left out. */
export function warnings(notes, texts, lang) {
  const all = texts.join('. '), told = (d) => notes.some((n) => d.test.test(n) && !WAVED_AWAY.test(n));
  return [...notes, ...DANGERS.filter((d) => d.test.test(all) && !told(d) && !notes.includes(d[lang])).map((d) => d[lang])];
}
