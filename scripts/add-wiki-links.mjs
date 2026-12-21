/* Backfill WARFRAME Wiki links into the local JSON datasets.
 * Run after refreshing data: node scripts/add-wiki-links.mjs
 * Every weapon row, mod, arcane, set and faction keeps its own link so the app never
 * has to guess a page title on the fly. */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const dataDir = path.join(root, 'src', 'data');
const read = (name) => JSON.parse(fs.readFileSync(path.join(dataDir, name), 'utf8'));
const write = (name, data) => fs.writeFileSync(path.join(dataDir, name), JSON.stringify(data));

function title(name) {
  return name.replace(/’/g, "'").replace(/\s+/g, '_');
}
function page(name) {
  return 'https://wiki.warframe.com/w/' + encodeURIComponent(title(name));
}
function weaponPage(name) {
  if (name === 'Vinquibus (Primary)' || name === 'Vinquibus (Melee)') return 'Vinquibus';
  if (name.startsWith('Dark Split-Sword (')) return 'Dark Split-Sword';
  return name;
}
const SET_PAGES = {
  Augur: 'Augur_Set',
  Carnis: 'Carnis_Set',
  Hunter: 'Hunter_Set',
  Jugulus: 'Jugulus_Set',
  Kinbound: 'Kinbound_Set',
  Saxum: 'Saxum_Set',
  Vigilante: 'Vigilante_Set',
};
const FACTION_PAGES = {
  Grineer: { wiki: 'https://wiki.warframe.com/w/Grineer', wikiDamage: 'https://wiki.warframe.com/w/Damage/Grineer' },
  'Kuva Grineer': { wiki: 'https://wiki.warframe.com/w/Damage/Kuva_Grineer', wikiDamage: 'https://wiki.warframe.com/w/Damage/Kuva_Grineer' },
  Scaldra: { wiki: 'https://wiki.warframe.com/w/Scaldra', wikiDamage: 'https://wiki.warframe.com/w/Damage/Scaldra' },
  Corpus: { wiki: 'https://wiki.warframe.com/w/Corpus', wikiDamage: 'https://wiki.warframe.com/w/Damage/Corpus' },
  'Corpus Amalgam': { wiki: 'https://wiki.warframe.com/w/Damage/Corpus_Amalgam', wikiDamage: 'https://wiki.warframe.com/w/Damage/Corpus_Amalgam' },
  Infested: { wiki: 'https://wiki.warframe.com/w/Infested', wikiDamage: 'https://wiki.warframe.com/w/Damage/Infested' },
  'Infested Deimos': { wiki: 'https://wiki.warframe.com/w/Damage/Infested_Deimos', wikiDamage: 'https://wiki.warframe.com/w/Damage/Infested_Deimos' },
  'Orokin (Corrupted)': { wiki: 'https://wiki.warframe.com/w/Corrupted', wikiDamage: 'https://wiki.warframe.com/w/Damage/Orokin' },
  Sentient: { wiki: 'https://wiki.warframe.com/w/Sentient', wikiDamage: 'https://wiki.warframe.com/w/Damage/Sentient' },
  'Fornax Drowners': { wiki: 'https://wiki.warframe.com/w/Fornax_Drowners', wikiDamage: 'https://wiki.warframe.com/w/Damage/Fornax_Drowners' },
  'The Murmur': { wiki: 'https://wiki.warframe.com/w/The_Murmur', wikiDamage: 'https://wiki.warframe.com/w/Damage/The_Murmur' },
  Techrot: { wiki: 'https://wiki.warframe.com/w/Techrot', wikiDamage: 'https://wiki.warframe.com/w/Damage/Techrot' },
  Neutralyst: { wiki: 'https://wiki.warframe.com/w/Factions', wikiDamage: 'https://wiki.warframe.com/w/Damage' },
  'Sump Dazannah': { wiki: 'https://wiki.warframe.com/w/Sump_Dazannah', wikiDamage: 'https://wiki.warframe.com/w/Damage/Sump_Dazannah' },
};

for (const file of ['primary_weapons.json', 'secondary_weapons.json', 'melee_weapons.json']) {
  const data = read(file);
  data.weapons.forEach((row) => { row.Wiki = page(weaponPage(row.Name)); });
  write(file, data);
}

const mods = read('mods.json');
for (const family of Object.values(mods.families)) {
  family.mods.forEach((mod) => { mod.wiki = page(mod.name); });
}
for (const [name, set] of Object.entries(mods.sets)) {
  if (SET_PAGES[name]) set.wiki = page(SET_PAGES[name]);
}
write('mods.json', mods);

const arcanes = read('arcanes.json');
arcanes.arcanes.forEach((arcane) => { arcane.wiki = page(arcane.name); });
write('arcanes.json', arcanes);

const enemies = read('enemies.json');
for (const [name, faction] of Object.entries(enemies.factions)) {
  const links = FACTION_PAGES[name];
  if (!links) throw new Error('Missing wiki links for faction ' + name);
  Object.assign(faction, links);
}
write('enemies.json', enemies);

console.log('Wiki links stored for weapons, mods, sets, arcanes and factions.');
