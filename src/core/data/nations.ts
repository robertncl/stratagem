import type { StartEra } from '../era';
import type { ReligionId } from './religions';

export interface NationTraits {
  prodPct?: number;
  goldPct?: number;
  sciPct?: number;
  culturePct?: number;
  foodPct?: number;
  combatPct?: number;
}

/** The historic figure who leads a great power, whatever the year in the game. */
export interface LeaderDef {
  name: string;
  /** what they were, e.g. "Queen of England" */
  title: string;
  /** reign, or lifetime for leaders who never reigned */
  years: string;
  /** one or two sentences shown on the realm selection screen */
  bio: string;
}

export interface NationDef {
  id: string;
  name: string;
  adjective: string;
  leader: LeaderDef;
  color: string;
  capital: { name: string; lon: number; lat: number };
  startTechs: string[];
  traits: NationTraits;
  traitText: string;
  /** AI temperament 0..1 */
  aggression: number;
  /** fallback city names if no gazetteer town is nearby */
  cityNames: string[];
  /** faith at the start (default Catholic) */
  religion?: ReligionId;
  /** units this realm starts with besides everyone's */
  extraUnits?: string[];
}

export const MAJOR_NATIONS: NationDef[] = [
  {
    id: 'england', name: 'Kingdom of England', adjective: 'English', color: '#c62828',
    leader: { name: 'Elizabeth I', title: 'Queen of England', years: 'reigned 1558–1603', bio: 'The Virgin Queen saw off the Spanish Armada, and her sea dogs carried English trade and privateers across the oceans.' },
    capital: { name: 'London', lon: -0.13, lat: 51.5 }, startTechs: ['sailing'], traits: { goldPct: 0.15 },
    traitText: 'Island trade: +15% gold, starts with Sailing.', aggression: 0.55,
    cityNames: ['Winchester', 'Salisbury', 'Bath', 'Hereford', 'Ipswich', 'Kendal'],
  },
  {
    id: 'france', name: 'Kingdom of France', adjective: 'French', color: '#2456c9',
    leader: { name: 'Louis XIV', title: 'King of France', years: 'reigned 1643–1715', bio: "The Sun King ruled for 72 years from Versailles. His court set the fashion of Europe, and his armies redrew France's frontiers." },
    capital: { name: 'Paris', lon: 2.35, lat: 48.86 }, startTechs: ['masonry'], traits: { prodPct: 0.1, culturePct: 0.25 },
    traitText: 'Grandeur: +10% production, +25% culture, starts with Masonry.', aggression: 0.6,
    cityNames: ['Beauvais', 'Laon', 'Soissons', 'Blois', 'Vézelay', 'Arras'],
  },
  {
    id: 'castile', name: 'Crown of Castile', adjective: 'Castilian', color: '#e9be00',
    leader: { name: 'Isabella I', title: 'Queen of Castile', years: 'reigned 1474–1504', bio: 'She completed the Reconquista with the fall of Granada, united Spain with Aragon by marriage, and sent Columbus west.' },
    capital: { name: 'Toledo', lon: -4.02, lat: 39.86 }, startTechs: ['horsebackRiding'], traits: { combatPct: 0.1 },
    traitText: 'Reconquista: +10% combat strength, starts with Horseback Riding.', aggression: 0.7,
    cityNames: ['Ávila', 'Plasencia', 'Medina', 'Trujillo', 'Talavera', 'Úbeda'],
  },
  {
    id: 'portugal', name: 'Kingdom of Portugal', adjective: 'Portuguese', color: '#2e8b3e',
    leader: { name: 'Henry the Navigator', title: 'Infante of Portugal, Duke of Viseu', years: 'lived 1394–1460', bio: "The prince who sent caravels ever further down the African coast, opening Portugal's age of discovery." },
    capital: { name: 'Lisbon', lon: -9.14, lat: 38.72 }, startTechs: ['sailing'], traits: { goldPct: 0.2, sciPct: 0.1 },
    traitText: 'Age of Discovery: +20% gold, +10% science, starts with Sailing.', aggression: 0.35,
    cityNames: ['Tomar', 'Lagos', 'Setúbal', 'Silves', 'Elvas', 'Aveiro'],
  },
  {
    id: 'hre', name: 'Holy Roman Empire', adjective: 'Imperial', color: '#e07a10',
    leader: { name: 'Charles V', title: 'Holy Roman Emperor', years: 'reigned 1519–1556', bio: 'Heir to the Habsburg, Burgundian and Spanish crowns, he ruled an empire on which the sun never set, and fought the Reformation for a generation.' },
    capital: { name: 'Prague', lon: 14.42, lat: 50.08 }, startTechs: ['bronzeWorking'], traits: { prodPct: 0.15 },
    traitText: 'Imperial estates: +15% production, starts with Bronze Working.', aggression: 0.55,
    cityNames: ['Eger', 'Tábor', 'Znaim', 'Iglau', 'Kolin', 'Leitmeritz'],
  },
  {
    id: 'burgundy', name: 'Duchy of Burgundy', adjective: 'Burgundian', color: '#7b1fa2',
    leader: { name: 'Philip the Good', title: 'Duke of Burgundy', years: 'reigned 1419–1467', bio: 'Founder of the Order of the Golden Fleece, he made Burgundy the richest and most splendid court of the age, a rival to kings.' },
    capital: { name: 'Dijon', lon: 5.04, lat: 47.32 }, startTechs: ['pottery'], traits: { goldPct: 0.1, culturePct: 0.25 },
    traitText: 'Court splendour: +10% gold, +25% culture, starts with Pottery.', aggression: 0.5,
    cityNames: ['Beaune', 'Autun', 'Mâcon', 'Chalon', 'Dole', 'Semur'],
  },
  {
    id: 'venice', name: 'Republic of Venice', adjective: 'Venetian', color: '#00a3a3',
    leader: { name: 'Francesco Foscari', title: 'Doge of Venice', years: 'reigned 1423–1457', bio: 'The longest-serving doge, he turned the Serenissima from the sea toward the mainland and won Venice an empire across northern Italy.' },
    capital: { name: 'Venice', lon: 12.33, lat: 45.44 }, startTechs: ['sailing'], traits: { goldPct: 0.25 },
    traitText: 'Serenissima: +25% gold, starts with Sailing.', aggression: 0.4,
    cityNames: ['Chioggia', 'Treviso', 'Vicenza', 'Rovigo', 'Belluno', 'Feltre'],
  },
  {
    id: 'denmark', name: 'Kalmar Union', adjective: 'Danish', color: '#e05a8a',
    leader: { name: 'Margaret I', title: 'Queen of Denmark, Norway and Sweden', years: 'reigned 1375–1412', bio: 'She united the three Nordic crowns in the Kalmar Union and ruled them as one of the ablest monarchs of her age.' },
    capital: { name: 'Copenhagen', lon: 12.57, lat: 55.68 }, startTechs: ['sailing'], traits: { combatPct: 0.1, foodPct: 0.1 },
    traitText: 'Northern union: +10% combat, +10% food, starts with Sailing.', aggression: 0.6,
    cityNames: ['Helsingør', 'Køge', 'Nyborg', 'Randers', 'Horsens', 'Svendborg'],
  },
];

export interface MinorDef {
  id: string;
  name: string;
  color: string;
  city: { name: string; lon: number; lat: number };
  size: number;
  walls?: boolean;
  /** faith at the start (default Catholic) */
  religion?: ReligionId;
  /** for messages, if not the name with its title stripped */
  adjective?: string;
}

export const MINOR_NATIONS: MinorDef[] = [
  { id: 'scotland', name: 'Kingdom of Scotland', color: '#5a7fa8', city: { name: 'Edinburgh', lon: -3.19, lat: 55.95 }, size: 3, walls: true },
  { id: 'ireland', name: 'Lordship of Ireland', color: '#4f9a6b', city: { name: 'Dublin', lon: -6.26, lat: 53.35 }, size: 2 },
  { id: 'brittany', name: 'Duchy of Brittany', color: '#8a8a6a', city: { name: 'Nantes', lon: -1.55, lat: 47.22 }, size: 2 },
  { id: 'aragon', name: 'Crown of Aragon', color: '#b8860b', city: { name: 'Barcelona', lon: 2.17, lat: 41.39 }, size: 3, walls: true },
  { id: 'granada', name: 'Emirate of Granada', color: '#6f8f3f', city: { name: 'Granada', lon: -3.6, lat: 37.18 }, size: 3, walls: true, religion: 'islam' },
  { id: 'navarre', name: 'Kingdom of Navarre', color: '#9c6b6b', city: { name: 'Pamplona', lon: -1.64, lat: 42.81 }, size: 2 },
  { id: 'milan', name: 'Duchy of Milan', color: '#6a8fb0', city: { name: 'Milan', lon: 9.19, lat: 45.46 }, size: 3, walls: true },
  { id: 'florence', name: 'Republic of Florence', color: '#b05a5a', city: { name: 'Florence', lon: 11.25, lat: 43.77 }, size: 3 },
  { id: 'papal', name: 'Papal States', color: '#d8c890', city: { name: 'Rome', lon: 12.5, lat: 41.9 }, size: 3, walls: true },
  { id: 'naples', name: 'Kingdom of Naples', color: '#7a6aa8', city: { name: 'Naples', lon: 14.27, lat: 40.85 }, size: 3 },
  { id: 'sicily', name: 'Kingdom of Sicily', color: '#a8865a', city: { name: 'Palermo', lon: 13.36, lat: 38.12 }, size: 2 },
  { id: 'genoa', name: 'Republic of Genoa', color: '#a84a6a', city: { name: 'Genoa', lon: 8.93, lat: 44.41 }, size: 2 },
  { id: 'hafsid', name: 'Hafsid Sultanate', color: '#5a9a8a', city: { name: 'Tunis', lon: 10.18, lat: 36.8 }, size: 3, walls: true, religion: 'islam' },
  { id: 'zayyanid', name: 'Zayyanid Sultanate', color: '#8aa05a', city: { name: 'Algiers', lon: 3.06, lat: 36.75 }, size: 2, religion: 'islam' },
  { id: 'marinid', name: 'Marinid Sultanate', color: '#a0785a', city: { name: 'Tangier', lon: -5.8, lat: 35.77 }, size: 2, religion: 'islam' },
  { id: 'swiss', name: 'Swiss Confederacy', color: '#c05050', city: { name: 'Bern', lon: 7.45, lat: 46.95 }, size: 2, walls: true },
  { id: 'austria', name: 'Duchy of Austria', color: '#c0a0a0', city: { name: 'Vienna', lon: 16.37, lat: 48.21 }, size: 3, walls: true },
  { id: 'bavaria', name: 'Duchy of Bavaria', color: '#6a9ad0', city: { name: 'Munich', lon: 11.58, lat: 48.14 }, size: 2 },
  { id: 'hansa', name: 'Hanseatic League', color: '#a05050', city: { name: 'Lübeck', lon: 10.69, lat: 53.87 }, size: 3 },
  { id: 'holland', name: 'County of Holland', color: '#d08a4a', city: { name: 'Amsterdam', lon: 4.9, lat: 52.37 }, size: 2 },
  { id: 'flanders', name: 'County of Flanders', color: '#9a9a50', city: { name: 'Bruges', lon: 3.22, lat: 51.21 }, size: 2 },
  { id: 'brandenburg', name: 'Margraviate of Brandenburg', color: '#7a7a9a', city: { name: 'Berlin', lon: 13.4, lat: 52.52 }, size: 2 },
  { id: 'teutonic', name: 'Teutonic Order', color: '#9aa0a8', city: { name: 'Marienburg', lon: 19.03, lat: 54.04 }, size: 3, walls: true },
  { id: 'poland', name: 'Kingdom of Poland', color: '#c06a7a', city: { name: 'Kraków', lon: 19.94, lat: 50.06 }, size: 3 },
  { id: 'hungary', name: 'Kingdom of Hungary', color: '#6a8a5a', city: { name: 'Buda', lon: 19.04, lat: 47.5 }, size: 3, walls: true },
  { id: 'ragusa', name: 'Republic of Ragusa', color: '#5a8ab0', city: { name: 'Ragusa', lon: 18.09, lat: 42.65 }, size: 2 },
  { id: 'bosnia', name: 'Kingdom of Bosnia', color: '#8a6a4a', city: { name: 'Jajce', lon: 17.27, lat: 44.34 }, size: 2 },
  { id: 'sweden', name: 'Swedish Riksråd', color: '#4a7ac0', city: { name: 'Stockholm', lon: 18.07, lat: 59.33 }, size: 2 },
  { id: 'norway', name: 'Norwegian Realm', color: '#7a9ab0', city: { name: 'Oslo', lon: 10.75, lat: 59.91 }, size: 2 },
];

// ------------------------------------------------------------- antiquity

/** The great powers of a classical game, which starts in 500 BC. */
export const CLASSICAL_NATIONS: NationDef[] = [
  {
    id: 'rome', name: 'Roman Republic', adjective: 'Roman', color: '#c62828', religion: 'hellenic',
    leader: { name: 'Julius Caesar', title: 'Dictator of Rome', years: 'lived 100–44 BC', bio: 'He conquered Gaul, crossed the Rubicon to make himself master of Rome, and was struck down in the Senate on the Ides of March.' },
    capital: { name: 'Roma', lon: 12.5, lat: 41.9 }, startTechs: ['masonry'], traits: { combatPct: 0.1, prodPct: 0.1 },
    traitText: 'Legions and roads: +10% combat strength, +10% production, starts with Masonry.', aggression: 0.7,
    cityNames: ['Ostia', 'Antium', 'Tibur', 'Praeneste', 'Veii', 'Alba Longa'],
  },
  {
    id: 'carthage', name: 'Carthage', adjective: 'Carthaginian', color: '#7b1fa2', religion: 'punic',
    leader: { name: 'Hannibal Barca', title: 'General of Carthage', years: 'lived 247–183 BC', bio: 'He marched an army and its elephants over the Alps, destroyed the Roman legions at Cannae, and fought on in Italy for fifteen years.' },
    capital: { name: 'Carthago', lon: 10.32, lat: 36.85 }, startTechs: ['sailing'], traits: { goldPct: 0.25, prodPct: 0.15 }, extraUnits: ['settler'],
    traitText: 'Phoenician colonies: +25% gold, +15% production, an extra Settler, starts with Sailing.', aggression: 0.6,
    cityNames: ['Utica', 'Hadrumetum', 'Kerkouane', 'Hippo Diarrhytus', 'Thapsus', 'Neapolis'],
  },
  {
    id: 'syracuse', name: 'Syracuse', adjective: 'Syracusan', color: '#2456c9', religion: 'hellenic',
    leader: { name: 'Hieron II', title: 'King of Syracuse', years: 'reigned 270–215 BC', bio: 'For half a century he kept Syracuse rich and at peace between Rome and Carthage, and set his kinsman Archimedes to building engines of war.' },
    capital: { name: 'Syracusae', lon: 15.29, lat: 37.08 }, startTechs: ['pottery'], traits: { sciPct: 0.2, goldPct: 0.1, prodPct: 0.1 },
    traitText: "Archimedes' city: +20% science, +10% gold, +10% production, starts with Pottery.", aggression: 0.4,
    cityNames: ['Leontini', 'Megara Hyblaea', 'Helorus', 'Akrai', 'Kamarina', 'Tauromenion'],
  },
  {
    id: 'arverni', name: 'Gallic Confederacy', adjective: 'Gallic', color: '#2e8b3e', religion: 'druidic',
    leader: { name: 'Vercingetorix', title: 'King of the Arverni', years: 'lived c. 82–46 BC', bio: 'He united the tribes of Gaul against Caesar, beat him at Gergovia, and surrendered at Alesia to spare his starving army.' },
    capital: { name: 'Gergovia', lon: 3.12, lat: 45.71 }, startTechs: ['bronzeWorking'], traits: { combatPct: 0.05, foodPct: 0.1 },
    traitText: 'Warrior tribes: +5% combat strength, +10% food, starts with Bronze Working.', aggression: 0.65,
    cityNames: ['Nemossos', 'Corent', 'Uxellodunum', 'Gondole', 'Ricomagus', 'Icidmagus'],
  },
  {
    id: 'iceni', name: 'Kingdom of the Iceni', adjective: 'Iceni', color: '#e05a8a', religion: 'druidic',
    leader: { name: 'Boudica', title: 'Queen of the Iceni', years: 'died AD 60 or 61', bio: 'When Rome flogged her and seized her kingdom, she raised the tribes of Britain and burned Camulodunum, Londinium and Verulamium.' },
    capital: { name: 'Venta Icenorum', lon: 1.29, lat: 52.58 }, startTechs: ['theWheel'], traits: { combatPct: 0.1 },
    traitText: 'Chariot warriors: +10% combat strength, starts with The Wheel.', aggression: 0.6,
    cityNames: ['Saham Toney', 'Brancaster', 'Sitomagus', 'Combretovium', 'Durolipons', 'Thetford'],
  },
  {
    id: 'marcomanni', name: 'Marcomannic Kingdom', adjective: 'Marcomannic', color: '#e07a10', religion: 'germanic',
    leader: { name: 'Maroboduus', title: 'King of the Marcomanni', years: 'reigned c. 9 BC–AD 19', bio: 'He led his people into Bohemia, drilled an army of seventy thousand on the Roman model, and ruled the strongest kingdom of the Germans.' },
    capital: { name: 'Marobudum', lon: 14.42, lat: 50.08 }, startTechs: ['bronzeWorking'], traits: { prodPct: 0.15 },
    traitText: 'Forest kingdom: +15% production, starts with Bronze Working.', aggression: 0.55,
    cityNames: ['Casurgis', 'Strevinta', 'Hegetmatia', 'Budorgis', 'Eburodunum', 'Coridorgis'],
  },
  {
    id: 'numidia', name: 'Kingdom of Numidia', adjective: 'Numidian', color: '#e9be00', religion: 'punic',
    leader: { name: 'Masinissa', title: 'King of Numidia', years: 'reigned 202–148 BC', bio: 'His horsemen turned the battle of Zama against Hannibal, and he made the Numidian tribes a kingdom grown rich on grain.' },
    capital: { name: 'Cirta', lon: 6.61, lat: 36.37 }, startTechs: ['horsebackRiding'], traits: { foodPct: 0.15 },
    traitText: 'Horse and grain: +15% food, starts with Horseback Riding.', aggression: 0.6,
    cityNames: ['Thugga', 'Sicca', 'Zama Regia', 'Hippo Regius', 'Thubursicum', 'Tipasa'],
  },
  {
    id: 'illyria', name: 'Illyrian Kingdom', adjective: 'Illyrian', color: '#00a3a3', religion: 'hellenic',
    leader: { name: 'Teuta', title: 'Queen of the Ardiaei', years: 'reigned c. 231–227 BC', bio: 'Her galleys raided the Adriatic and Ionian coasts, and when Roman envoys protested she had one of them killed, bringing on the First Illyrian War.' },
    capital: { name: 'Scodra', lon: 19.51, lat: 42.07 }, startTechs: ['sailing'], traits: { goldPct: 0.15, combatPct: 0.05 },
    traitText: 'Corsairs of the Adriatic: +15% gold, +5% combat strength, starts with Sailing.', aggression: 0.6,
    cityNames: ['Rhizon', 'Lissus', 'Olcinium', 'Pharos', 'Issa', 'Narona'],
  },
];

/** Independent peoples of a classical game. */
export const CLASSICAL_MINORS: MinorDef[] = [
  { id: 'etruscans', name: 'Etruscan League', adjective: 'Etruscan', color: '#b05a5a', city: { name: 'Clusium', lon: 11.95, lat: 43.02 }, size: 3, walls: true, religion: 'hellenic' },
  { id: 'samnites', name: 'Samnites', adjective: 'Samnite', color: '#7a6aa8', city: { name: 'Bovianum', lon: 14.47, lat: 41.49 }, size: 2, religion: 'hellenic' },
  { id: 'cumae', name: 'Cumae', adjective: 'Cumaean', color: '#d8c890', city: { name: 'Cumae', lon: 14.05, lat: 40.85 }, size: 2, walls: true, religion: 'hellenic' },
  { id: 'tarentum', name: 'Tarentum', adjective: 'Tarentine', color: '#6a8fb0', city: { name: 'Tarentum', lon: 17.24, lat: 40.47 }, size: 3, walls: true, religion: 'hellenic' },
  { id: 'sardinians', name: 'Sardinians', adjective: 'Sardinian', color: '#a8865a', city: { name: 'Caralis', lon: 9.11, lat: 39.22 }, size: 2, religion: 'punic' },
  { id: 'ligurians', name: 'Ligurians', adjective: 'Ligurian', color: '#a84a6a', city: { name: 'Genua', lon: 8.93, lat: 44.41 }, size: 2, religion: 'druidic' },
  { id: 'insubres', name: 'Insubres', adjective: 'Insubrian', color: '#6a9ad0', city: { name: 'Mediolanum', lon: 9.19, lat: 45.46 }, size: 3, religion: 'druidic' },
  { id: 'massalia', name: 'Massalia', adjective: 'Massaliot', color: '#5a9a8a', city: { name: 'Massalia', lon: 5.37, lat: 43.3 }, size: 3, walls: true, religion: 'hellenic' },
  { id: 'carnutes', name: 'Carnutes', adjective: 'Carnutian', color: '#8a8a6a', city: { name: 'Cenabum', lon: 1.9, lat: 47.9 }, size: 2, religion: 'druidic' },
  { id: 'aedui', name: 'Aedui', adjective: 'Aeduan', color: '#9a9a50', city: { name: 'Bibracte', lon: 4.03, lat: 46.92 }, size: 3, walls: true, religion: 'druidic' },
  { id: 'belgae', name: 'Belgae', adjective: 'Belgic', color: '#d08a4a', city: { name: 'Durocortorum', lon: 4.03, lat: 49.26 }, size: 2, religion: 'druidic' },
  { id: 'helvetii', name: 'Helvetii', adjective: 'Helvetian', color: '#c05050', city: { name: 'Aventicum', lon: 7.04, lat: 46.88 }, size: 2, religion: 'druidic' },
  { id: 'armoricans', name: 'Armoricans', adjective: 'Armorican', color: '#7a9ab0', city: { name: 'Darioritum', lon: -2.76, lat: 47.66 }, size: 2, religion: 'druidic' },
  { id: 'celtiberians', name: 'Celtiberians', adjective: 'Celtiberian', color: '#b8860b', city: { name: 'Numantia', lon: -2.44, lat: 41.81 }, size: 3, walls: true, religion: 'druidic' },
  { id: 'lusitanians', name: 'Lusitanians', adjective: 'Lusitanian', color: '#4f9a6b', city: { name: 'Olisipo', lon: -9.14, lat: 38.72 }, size: 2, religion: 'druidic' },
  { id: 'gadir', name: 'Gadir', adjective: 'Gaditan', color: '#6f8f3f', city: { name: 'Gadir', lon: -6.29, lat: 36.53 }, size: 3, walls: true, religion: 'punic' },
  { id: 'iberians', name: 'Iberians', adjective: 'Iberian', color: '#9c6b6b', city: { name: 'Saguntum', lon: -0.27, lat: 39.68 }, size: 2, walls: true, religion: 'punic' },
  { id: 'mauretania', name: 'Mauretania', adjective: 'Mauretanian', color: '#a0785a', city: { name: 'Tingis', lon: -5.8, lat: 35.77 }, size: 2, religion: 'punic' },
  { id: 'catuvellauni', name: 'Catuvellauni', adjective: 'Catuvellaunian', color: '#5a7fa8', city: { name: 'Verlamion', lon: -0.34, lat: 51.75 }, size: 2, religion: 'druidic' },
  { id: 'silures', name: 'Silures', adjective: 'Silurian', color: '#9aa0a8', city: { name: 'Venta Silurum', lon: -2.77, lat: 51.61 }, size: 2, religion: 'druidic' },
  { id: 'votadini', name: 'Votadini', adjective: 'Votadinian', color: '#7a7a9a', city: { name: 'Traprain Law', lon: -2.67, lat: 55.96 }, size: 2, walls: true, religion: 'druidic' },
  { id: 'hibernians', name: 'Hibernians', adjective: 'Hibernian', color: '#6a8a5a', city: { name: 'Tara', lon: -6.61, lat: 53.58 }, size: 2, religion: 'druidic' },
  { id: 'suiones', name: 'Suiones', adjective: 'Suionic', color: '#4a7ac0', city: { name: 'Uppsala', lon: 17.64, lat: 59.86 }, size: 2, religion: 'germanic' },
  { id: 'dani', name: 'Dani', adjective: 'Danish', color: '#c06a7a', city: { name: 'Lejre', lon: 11.97, lat: 55.6 }, size: 2, religion: 'germanic' },
  { id: 'chatti', name: 'Chatti', adjective: 'Chattan', color: '#a05050', city: { name: 'Mattium', lon: 9.28, lat: 51.13 }, size: 2, religion: 'germanic' },
  { id: 'lugii', name: 'Lugii', adjective: 'Lugian', color: '#c0a0a0', city: { name: 'Calisia', lon: 18.09, lat: 51.76 }, size: 2, religion: 'germanic' },
  { id: 'vindelici', name: 'Vindelici', adjective: 'Vindelician', color: '#8a6a4a', city: { name: 'Manching', lon: 11.5, lat: 48.72 }, size: 3, walls: true, religion: 'druidic' },
  { id: 'noricum', name: 'Noricum', adjective: 'Norican', color: '#9a6a8a', city: { name: 'Noreia', lon: 14.43, lat: 46.73 }, size: 2, walls: true, religion: 'druidic' },
  { id: 'pannonians', name: 'Pannonians', adjective: 'Pannonian', color: '#7a6a8a', city: { name: 'Siscia', lon: 16.37, lat: 45.48 }, size: 2, religion: 'hellenic' },
];

/** The great powers of a game that starts in `era`. */
export function majorsOf(era: StartEra): NationDef[] {
  return era === 'classical' ? CLASSICAL_NATIONS : MAJOR_NATIONS;
}

/** The independent states of a game that starts in `era`. */
export function minorsOf(era: StartEra): MinorDef[] {
  return era === 'classical' ? CLASSICAL_MINORS : MINOR_NATIONS;
}

/** Every great power, of either era. */
export const ALL_MAJORS: NationDef[] = [...MAJOR_NATIONS, ...CLASSICAL_NATIONS];
const ALL_MINORS: MinorDef[] = [...MINOR_NATIONS, ...CLASSICAL_MINORS];

/** The great power with this id, of either era. */
export function majorDef(id: string): NationDef | undefined {
  return ALL_MAJORS.find((n) => n.id === id);
}

/** Faith a nation follows at the start of the game. */
export function homeReligion(nation: string): ReligionId {
  return majorDef(nation)?.religion ?? ALL_MINORS.find((m) => m.id === nation)?.religion ?? 'catholic';
}
