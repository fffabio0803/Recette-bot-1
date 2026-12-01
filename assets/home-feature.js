(function (root) {
  'use strict';
  const rotationSlugs = Object.freeze([
    'riz-cremeux-champignons',
    'sables-orange-chocolat-noir',
    'poulet-epices-douces-legumes-automne',
    'cookies-moelleux-chocolat',
    'boeuf-bourguignon-recette-traditionnelle',
    'quiche-lorraine-recette-authentique',
    'banana-bread-quatre-epices',
    'veloute-potimarron-chataignes'
  ]);
  const anchorDay = Date.UTC(2026, 11, 1) / 86400000;

  // Convert the Paris calendar date to a day number, independent of DST or device timezone.
  function parisDayNumber(now) {
    const date = now === undefined ? new Date() : new Date(now);
    if (!Number.isFinite(date.getTime())) return anchorDay;
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/Paris', year: 'numeric', month: 'numeric', day: 'numeric'
    }).formatToParts(date);
    const value = type => Number(parts.find(part => part.type === type).value);
    return Date.UTC(value('year'), value('month') - 1, value('day')) / 86400000;
  }

  function selectHero(recipes, now) {
    const active = (Array.isArray(recipes) ? recipes : []).filter(recipe =>
      recipe && recipe.slug && recipe.title && recipe.url);
    if (!active.length) return null;
    const period = Math.max(0, Math.floor((parisDayNumber(now) - anchorDay) / 14));
    // Missing entries do not shift the calendar: try the next available scheduled dish.
    for (let offset = 0; offset < rotationSlugs.length; offset++) {
      const slug = rotationSlugs[(period + offset) % rotationSlugs.length];
      const recipe = active.find(item => item.slug === slug);
      if (recipe) return recipe;
    }
    return active.slice().sort((a, b) => a.slug.localeCompare(b.slug))[0];
  }

  function latestCatalogueDate(recipes) {
    const dates = (Array.isArray(recipes) ? recipes : []).flatMap(recipe =>
      recipe ? [recipe.date_iso, recipe.date_reviewed] : []).filter(value => {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
      const date = new Date(value + 'T12:00:00Z');
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
    }).sort();
    if (!dates.length) return '';
    return new Intl.DateTimeFormat('fr-FR', {
      timeZone: 'Europe/Paris', day: 'numeric', month: 'long', year: 'numeric'
    }).format(new Date(dates[dates.length - 1] + 'T12:00:00Z'));
  }

  const api = Object.freeze({selectHero, parisDayNumber, rotationSlugs, latestCatalogueDate});
  root.LTMHomeFeature = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(globalThis);
