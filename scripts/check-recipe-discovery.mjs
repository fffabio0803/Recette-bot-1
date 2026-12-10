import fs from 'node:fs';
import assert from 'node:assert/strict';
for (const slug of ['boeuf-bourguignon-recette-traditionnelle', 'banana-bread-quatre-epices', 'quiche-lorraine-recette-authentique']) {
  const html = fs.readFileSync(`recettes/${slug}.html`, 'utf8');
  assert.ok(html.includes('/assets/recipe-discovery.css?v=20261210'));
  const sections = [...html.matchAll(/<section class="recipe-discovery"[\s\S]*?<\/section>/g)];
  assert.equal(sections.length, 1, `${slug}: une seule sélection`);
  const links = [...sections[0][0].matchAll(/href="([^"]+)"/g)].map(m => m[1]);
  assert.equal(links.filter(l => l.startsWith('/recettes/')).length, 2);
  assert.equal(new Set(links).size, links.length);
  assert.ok(links.includes('/outils.html#placard'));
  for (const link of links) assert.ok(fs.existsSync(link.slice(1).split('#')[0]), link);
}
const beef = fs.readFileSync('recettes/boeuf-bourguignon-recette-traditionnelle.html', 'utf8');
assert.ok(beef.includes('id="reperes-cuisson"'));
assert.ok(beef.includes('Ce temps n’inclut ni la marinade ni la coloration'));
for (const id of ['ingredients', 'preparation', 'reperes-cuisson', 'dossier-pratique', 'organisation-bourguignon', 'etape-6']) {
  assert.ok(new RegExp(`id=['"]${id}['"]`).test(beef), id);
}
assert.ok(!beef.includes('href="/outils/convertisseur-portions-moules.html"'));
console.log('Repères de cuisson, suggestions ciblées et accès Mon placard vérifiés.');
