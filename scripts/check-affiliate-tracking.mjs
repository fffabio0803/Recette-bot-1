import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const source = fs.readFileSync(new URL('../assets/analytics-consent.js', import.meta.url), 'utf8');
const key = 'ltm_analytics_consent_v1';
const asins = ['B00F2GU4YE', 'B06XFLT6YN', 'B00F2GUAT8', 'B0DFM1JHJS', 'B0021BH3SS'];
const recipes = ['quiche-lorraine-recette-authentique', 'cookies-moelleux-chocolat', 'banana-bread-quatre-epices'];
const href = (asin = asins[0]) => `https://www.amazon.fr/dp/${asin}/ref=nosim?tag=latablemijote-21`;

function setup(choice = null, path = '/materiel.html', blockedStorage = false) {
  const nodes = [], handlers = {}, storage = new Map(choice ? [[key, choice]] : []);
  let reloads = 0;
  function element(tag) {
    return {tag, dataset: {}, handlers: {}, controls: {},
      appendChild(child) { nodes.push(child); },
      setAttribute() {},
      addEventListener(type, fn) { this.handlers[type] = fn; },
      querySelector(selector) { return this.controls[selector] ||= element('button'); },
      remove() { nodes.splice(nodes.indexOf(this), 1); }
    };
  }
  const document = {
    readyState: 'complete', cookie: '', head: element('head'), body: element('body'),
    createElement: element,
    getElementById: id => nodes.find(node => node.id === id),
    querySelector: () => nodes.find(node => node.dataset.ltmAnalytics)
  };
  const window = {
    location: {pathname: path, hostname: 'latablemijote.fr',
      href: `https://latablemijote.fr${path}?email=SECRET#PRIVATE`,
      search: '?email=SECRET', hash: '#PRIVATE', reload() { reloads++; }},
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); }
  };
  const localStorage = {
    getItem(k) { if (blockedStorage) throw Error('blocked'); return storage.get(k) ?? null; },
    setItem(k, v) { if (blockedStorage) throw Error('blocked'); storage.set(k, v); }
  };
  vm.runInNewContext(source, {window, document, localStorage, URL});
  const emit = (type, event) => (handlers[type] || []).forEach(fn => fn(event));
  const choose = value => {
    document.getElementById('ltm-cookie-settings').handlers.click();
    document.getElementById('ltm-cookie-banner').querySelector(`[data-ltm-consent="${value}"]`).handlers.click();
  };
  const click = (url = href(), placement = '.equipment-card', extras = {}) => {
    const link = {href: url, textContent: 'SECRET', dataset: {placement: 'SECRET'},
      closest: selector => selector === placement ? {} : null};
    const target = {closest: selector => selector === 'a[href]' ? link : null};
    emit('click', {target, preventDefault() { assert.fail('Navigation must not be blocked'); },
      stopPropagation() { assert.fail('Click must propagate'); }, ...extras});
  };
  return {window, nodes, choose, click, emit, storage,
    events: () => window.dataLayer.filter(args => args[0] === 'event'),
    scripts: () => nodes.filter(node => node.tag === 'script'), reloads: () => reloads};
}

for (const choice of [null, 'refused']) {
  const app = setup(choice);
  const initial = app.window.dataLayer.length;
  app.click();
  app.window.ltmTrack('affiliate_click', {asin: asins[0], source_page: 'shop', source_slug: 'materiel'});
  assert.equal(app.events().length, 0);
  assert.equal(app.window.dataLayer.length, initial, 'No pre-consent queue');
  assert.equal(app.scripts().length, 0, 'No Analytics library before consent');
  app.choose('accepted');
  assert.equal(app.events().length, 0, 'Earlier clicks must not be replayed');
  assert.equal(app.scripts().length, 1);
  app.click();
  assert.equal(app.events().length, 1);
  app.choose('refused');
  app.click();
  assert.equal(app.events().length, 1, 'Revocation takes effect before reload');
  assert.equal(app.reloads(), 1);
}

const app = setup('accepted');
for (const asin of asins) app.click(href(asin));
assert.equal(app.events().length, 5);
for (const [i, event] of app.events().entries()) {
  assert.equal(event[1], 'affiliate_click');
  assert.deepEqual({...event[2]}, {transport_type: 'beacon', asin: asins[i],
    source_page: 'shop', source_slug: 'materiel', placement: 'equipment_card'});
}
// Approved bare hostname and plain /dp/ form; queries/fragments are never copied.
app.click(`https://amazon.fr/dp/${asins[0]}/?tag=latablemijote-21&email=SECRET#PRIVATE`);
assert.equal(app.events().length, 6);
for (const url of [
  href().replace('www.amazon.fr', 'example.com'),
  href().replace('www.amazon.fr', 'www.amazon.fr.evil.invalid'),
  href().replace('www.amazon.fr', 'evilamazon.fr'),
  href().replace('www.amazon.fr', 'amazon.fr@evil.invalid'),
  href().replace('www.amazon.fr', 'evil.invalid@amazon.fr'),
  href().replace('www.amazon.fr', 'www.amazon.fr:444'),
  href().replace('https:', 'http:'), 'javascript:alert(1)', '/dp/B00F2GU4YE', 'not a URL',
  href().replace(asins[0], 'B000000000'), href().replace(asins[0], asins[0] + 'X'),
  href().replace('/dp/', '/gp/product/'), href().replace('/ref=nosim', '/redirect'),
  href().replace('latablemijote-21', 'other-21'), href().split('?')[0],
  href() + '&tag=other-21', href() + '&tag=latablemijote-21'
]) app.click(url);
assert.equal(app.events().length, 6, 'Reject unapproved destinations, paths, products and tags');
app.click(href(), '.equipment-card', {defaultPrevented: true});
app.emit('click', {target: null});
app.emit('click', {target: {}});
assert.equal(app.events().length, 6);
assert.ok(!JSON.stringify(app.events()).match(/SECRET|PRIVATE|https:|email|tag=|\?/));

for (const slug of recipes) {
  const recipe = setup('accepted', `/recettes/${slug}.html`);
  recipe.click(href(), '.equipment-inline');
  assert.equal(recipe.events()[0][2].source_page, 'recipe');
  assert.equal(recipe.events()[0][2].source_slug, slug);
  assert.equal(recipe.events()[0][2].placement, 'recipe_inline');
}
for (const path of ['/contact.html', '/recettes/SECRET.html', '/recettes/private-name.html']) {
  const unknown = setup('accepted', path);
  unknown.click(href(), null);
  assert.deepEqual({...unknown.events()[0][2]}, {transport_type: 'beacon', asin: asins[0],
    source_page: 'other', source_slug: 'other', placement: 'other'});
}

const valid = {asin: asins[0], source_page: 'shop', source_slug: 'materiel'};
app.window.ltmTrack('affiliate_click', {...valid, placement: 'SECRET', email: 'SECRET', url: href(), query: 'SECRET'});
assert.deepEqual({...app.events().at(-1)[2]}, {transport_type: 'beacon', ...valid});
const count = app.events().length;
for (const values of [null, {}, {...valid, asin: 'SECRET'}, {...valid, source_page: 'SECRET'},
  {...valid, source_slug: 'private-name'}, {...valid, source_slug: 123}, {...valid, asin: 123}]) {
  app.window.ltmTrack('affiliate_click', values);
}
app.window.ltmTrack('unknown_event', valid);
assert.equal(app.events().length, count);
assert.ok(!JSON.stringify(app.events()).includes('SECRET'));

for (const event of [{key, newValue: 'refused'}, {key, newValue: null}, {key: null}]) {
  const revoked = setup('accepted');
  revoked.click();
  revoked.emit('storage', event);
  revoked.click();
  assert.equal(revoked.events().length, 1, 'Cross-tab revocation/clear stops tracking');
  assert.equal(revoked.reloads(), 1);
}
const blocked = setup(null, '/materiel.html', true);
blocked.click();
assert.equal(blocked.events().length, 0);
blocked.choose('accepted');
blocked.click();
assert.equal(blocked.events().length, 1);
blocked.choose('refused');
blocked.click();
assert.equal(blocked.events().length, 1);
app.window.gtag = () => { throw Error('Analytics unavailable'); };
assert.doesNotThrow(() => app.click(), 'Analytics failure leaves the link working');

// Check the actual published links too, without making network requests.
for (const file of ['materiel.html', ...recipes.map(slug => `recettes/${slug}.html`)]) {
  const html = fs.readFileSync(new URL('../' + file, import.meta.url), 'utf8');
  const links = [...html.matchAll(/href="(https:\/\/www\.amazon\.fr\/[^\"]+)"/g)];
  assert.equal(links.length, file === 'materiel.html' ? 5 : 1);
  const fixture = setup('accepted', '/' + file);
  for (const [, url] of links) fixture.click(url);
  assert.equal(fixture.events().length, links.length, file);
}
console.log('Affiliate tracking: consent, five ASINs, source/placement allowlists, hostile URLs, revocation, no secrets and unobstructed navigation OK.');
