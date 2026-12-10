import fs from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { selectHero, parisDayNumber, rotationSlugs, latestCatalogueDate } = require('../assets/home-feature.js');
const recipes = JSON.parse(fs.readFileSync('recettes.json', 'utf8')).recettes;
assert.equal(latestCatalogueDate(recipes), '10 décembre 2026');
assert.equal(latestCatalogueDate([...recipes].reverse()), '10 décembre 2026');
assert.equal(latestCatalogueDate([{date_iso: '2026-11-19', date_reviewed: '2026-12-01'}]), '1 décembre 2026');
assert.equal(latestCatalogueDate([{date_iso: '2027-01-02', date_reviewed: '2026-12-01'}]), '2 janvier 2027');
for (const input of [[], null, {}, [null, {}, {date_iso: '2026-02-30'}, {date_reviewed: 'bad'}]]) {
  assert.equal(latestCatalogueDate(input), '', 'Date absente ou invalide : repli sans date inventée');
}
const rice = 'riz-cremeux-champignons';
const biscuits = 'sables-orange-chocolat-noir';
assert.deepEqual(rotationSlugs.slice(0, 2), [rice, biscuits]);
assert.equal(new Set(rotationSlugs).size, rotationSlugs.length);
for (const slug of rotationSlugs) assert.ok(recipes.some(r => r.slug === slug), 'Rotation : recette active ' + slug);
const selected = date => selectHero(recipes, date)?.slug;
assert.equal(selected('2026-11-30T23:00:00Z'), rice, 'Début au 1 décembre, minuit Paris');
assert.equal(selected('2026-12-14T22:59:59.999Z'), rice, 'Fin exacte des 14 jours');
assert.equal(selected('2026-12-14T23:00:00Z'), biscuits, '15 décembre, minuit Paris et non UTC');
assert.equal(selected('2026-12-28T22:59:59.999Z'), biscuits);
assert.equal(selected('2026-12-28T23:00:00Z'), rotationSlugs[2]);
assert.equal(selected('2026-11-01T12:00:00Z'), rice, 'Date antérieure : premier plat');
assert.equal(selected('invalid'), rice, 'Date invalide : repli stable');
const anchor = Date.UTC(2026, 11, 1);
for (let period = 0; period <= rotationSlugs.length * 2; period++) {
  const date = new Date(anchor + period * 14 * 86400000 + 12 * 3600000);
  assert.equal(selected(date), rotationSlugs[period % rotationSlugs.length], 'Période ' + period);
  assert.equal(selectHero([...recipes].reverse(), date).slug, selected(date), 'Indépendant de l’ordre catalogue');
  assert.equal(selected(date), selected(date), 'Même date, même résultat');
}
// Paris calendar days remain consecutive through both daylight-saving transitions.
assert.equal(parisDayNumber('2027-03-28T22:00:00Z') - parisDayNumber('2027-03-27T23:00:00Z'), 1);
assert.equal(parisDayNumber('2027-10-31T23:00:00Z') - parisDayNumber('2027-10-30T22:00:00Z'), 1);
const withoutRice = recipes.filter(r => r.slug !== rice);
assert.equal(selectHero(withoutRice, '2026-12-01T12:00:00Z').slug, biscuits, 'Plat absent : prochain disponible');
assert.equal(selectHero(withoutRice, '2026-12-29T12:00:00Z').slug, rotationSlugs[2], 'Absence sans décaler le calendrier');
const unscheduled = recipes.filter(r => !rotationSlugs.includes(r.slug));
const fallback = [...unscheduled].sort((a, b) => a.slug.localeCompare(b.slug))[0];
assert.equal(selectHero(unscheduled, anchor).slug, fallback.slug);
assert.equal(selectHero([...unscheduled].reverse(), anchor).slug, fallback.slug, 'Repli sans plat programmé stable');
for (const input of [[], null, undefined, {}, [null, {}, {slug: rice}]]) assert.equal(selectHero(input, anchor), null);
assert.equal(selectHero([{slug: rice}, ...withoutRice], anchor).slug, biscuits, 'Entrée incomplète ignorée');
const snapshot = JSON.stringify(recipes);
selectHero(recipes, anchor);
assert.equal(JSON.stringify(recipes), snapshot, 'Ne pas muter le catalogue');
const browser = {};
vm.runInNewContext(fs.readFileSync('assets/home-feature.js', 'utf8'), browser);
assert.equal(browser.LTMHomeFeature.selectHero(recipes, '2026-12-15T12:00:00Z').slug, biscuits, 'API navigateur identique');
const home = fs.readFileSync('index.html', 'utf8');
const staticHome = home.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '');
for (const id of ['nouvelles-novembre-title', 'recettes-automne', 'retours-cuisine', 'guides-populaires-title']) {
  assert.ok(!staticHome.includes('id="' + id + '"'), 'Ancien bloc retiré : ' + id);
}
assert.ok(!staticHome.includes('Explorer par univers'));
assert.ok(home.includes('src="/assets/home-feature.js'));
assert.ok(home.includes('window.LTMHomeFeature.selectHero(allRecipes)'));
assert.ok(home.includes('renderHero(selectedHero)'));
assert.ok(home.includes('window.LTMHomeFeature.latestCatalogueDate(allRecipes)'));
assert.ok(!home.includes('data.last_updated'), 'Ne pas réintroduire l’ancien champ global périmé');
assert.ok(staticHome.includes('Dernière mise à jour du catalogue : ' + latestCatalogueDate(recipes)));
const categoryLabelStyle = home.match(/\.category-name\s*\{([^}]+)\}/)[1];
assert.ok(/white-space:\s*normal/.test(categoryLabelStyle));
assert.ok(/height:\s*2\.8em/.test(categoryLabelStyle) && /line-height:\s*1\.4/.test(categoryLabelStyle), 'Deux lignes de hauteur fixe');
const staticHero = staticHome.match(/<section class="hero"[\s\S]*?<\/section>/)[0];
assert.ok(staticHero.includes('/recettes/' + rice + '.html'), 'Repli sans JavaScript : riz');
assert.ok(staticHero.includes('/assets/images/recipes/' + rice + '.jpg'));
const functionSource = name => {
  const found = home.match(new RegExp('function ' + name + '\\([^)]*\\) \\{[\\s\\S]*?\\n    \\}'));
  assert.ok(found, 'Fonction accueil présente : ' + name);
  return found[0];
};
const ui = {
  getRecipeImage: recipe => recipe.image || 'assets/images/recipes/' + recipe.slug + '.jpg',
  getCategoryConfig: () => ({emoji: '', colors: ['white', 'white']}),
  escapeHtml: value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;'),
  safeUrl: value => value,
  RecipeYield: {label: recipe => recipe.yield_label},
  heroPhoto: {removeAttribute(key) { delete this[key]; }},
  heroVisual: {classList: {toggle() {}}, style: {}}, heroEmoji: {}, heroContent: {}
};
ui.window = ui;
vm.createContext(ui);
vm.runInContext(fs.readFileSync('assets/responsive-images.js', 'utf8'), ui);
vm.runInContext(functionSource('renderHero') + '\n' + functionSource('categoryThumbnail'), ui);
for (const slug of [rice, biscuits]) {
  ui.renderHero(recipes.find(r => r.slug === slug));
  assert.ok(ui.heroPhoto.src.endsWith(slug + '.jpg'));
  assert.ok(ui.heroPhoto.srcset.includes(slug + '-320.webp'));
  assert.ok(!ui.heroPhoto.srcset.includes((slug === rice ? biscuits : rice) + '-'));
  assert.ok(ui.heroContent.innerHTML.includes(slug + '.html'));
  const thumbnail = ui.categoryThumbnail(recipes.find(r => r.slug === slug));
  assert.ok(thumbnail.includes(slug + '-320.webp'));
  assert.ok(thumbnail.includes('alt=""') && thumbnail.includes('width="72"'), 'Vignette décorative dimensionnée');
}
ui.renderHero({...recipes[0], image: 'assets/images/unknown.jpg'});
assert.equal(ui.heroPhoto.srcset, undefined, 'Image absente du manifeste : ancien srcset retiré');
assert.ok(ui.categoryThumbnail({slug: 'unknown'}).includes('<svg'), 'Vignette absente : icône de repli');
delete ui.LTMImages;
assert.ok(ui.categoryThumbnail(recipes[0]).includes('<svg'), 'Manifeste indisponible : repli');
console.log('Accueil : rotation 14 jours Paris, replis, anciens blocs retirés et images adaptatives contrôlés.');
