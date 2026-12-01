(function () {
  'use strict';

  var MEASUREMENT_ID = 'G-RD4N5W9HP7';
  var STORAGE_KEY = 'ltm_analytics_consent_v1';
  var DISABLE_KEY = 'ga-disable-' + MEASUREMENT_ID;
  window[DISABLE_KEY] = true;

  var AFFILIATE_ASINS = ['B00F2GU4YE', 'B06XFLT6YN', 'B00F2GUAT8', 'B0DFM1JHJS', 'B0021BH3SS'];
  // Only published affiliate source pages: never derive telemetry from arbitrary paths/text.
  var AFFILIATE_RECIPES = ['quiche-lorraine-recette-authentique', 'cookies-moelleux-chocolat', 'banana-bread-quatre-epices'];

  // Only allow fixed event names and non-personal values. Never queue before consent.
  window.ltmTrack = function (name, values) {
    if (window[DISABLE_KEY] !== false) return;
    var allowed = {
      placard_search: ['ingredient_count', 'result_count'],
      placard_recipe_open: ['recipe_slug'],
      recipe_review_saved: ['recipe_slug'],
      affiliate_click: ['asin', 'source_page', 'source_slug', 'placement']
    };
    if (!Object.prototype.hasOwnProperty.call(allowed, name)) return;
    var clean = { transport_type: 'beacon' };
    if (name === 'affiliate_click') {
      values = values || {};
      if (AFFILIATE_ASINS.indexOf(values.asin) === -1) return;
      var validSource = (values.source_page === 'shop' && values.source_slug === 'materiel') ||
        (values.source_page === 'recipe' && AFFILIATE_RECIPES.indexOf(values.source_slug) !== -1) ||
        (values.source_page === 'other' && values.source_slug === 'other');
      if (!validSource) return;
      clean.asin = values.asin;
      clean.source_page = values.source_page;
      clean.source_slug = values.source_slug;
      if (['equipment_card', 'recipe_inline', 'other'].indexOf(values.placement) !== -1) clean.placement = values.placement;
      window.gtag('event', name, clean);
      return;
    }
    allowed[name].forEach(function (key) {
      var value = (values || {})[key];
      if (key === 'recipe_slug' && typeof value === 'string' && /^[a-z0-9-]{1,120}$/.test(value)) clean[key] = value;
      else if (key !== 'recipe_slug' && Number.isInteger(value) && value >= 0 && value <= 1000) clean[key] = value;
    });
    window.gtag('event', name, clean);
  };

  window.addEventListener('click', function (event) {
    var link = event.target && event.target.closest && event.target.closest('a.pantry-recipe-link');
    if (!link) return;
    var match = link.pathname.match(/^\/recettes\/([a-z0-9-]+)\.html$/);
    if (match) window.ltmTrack('placard_recipe_open', { recipe_slug: match[1] });
  });

  window.addEventListener('click', function (event) {
    if (window[DISABLE_KEY] !== false || event.defaultPrevented) return;
    var link = event.target && event.target.closest && event.target.closest('a[href]');
    if (!link) return;
    try {
      var url = new URL(link.href);
      if (url.protocol !== 'https:' || url.username || url.password || url.port ||
          (url.hostname !== 'www.amazon.fr' && url.hostname !== 'amazon.fr')) return;
      var match = url.pathname.match(/^\/dp\/([A-Z0-9]{10})(?:\/ref=nosim)?\/?$/);
      if (!match || AFFILIATE_ASINS.indexOf(match[1]) === -1 ||
          url.searchParams.getAll('tag').length !== 1 || url.searchParams.get('tag') !== 'latablemijote-21') return;
      var path = window.location.pathname;
      var recipe = path.match(/^\/recettes\/([a-z0-9-]+)\.html$/);
      var sourcePage = 'other';
      var sourceSlug = 'other';
      if (path === '/materiel.html') {
        sourcePage = 'shop';
        sourceSlug = 'materiel';
      } else if (recipe && AFFILIATE_RECIPES.indexOf(recipe[1]) !== -1) {
        sourcePage = 'recipe';
        sourceSlug = recipe[1];
      }
      window.ltmTrack('affiliate_click', {
        asin: match[1], source_page: sourcePage, source_slug: sourceSlug,
        placement: link.closest('.equipment-inline') ? 'recipe_inline' :
          link.closest('.equipment-card') ? 'equipment_card' : 'other'
      });
    } catch (error) {
      // Invalid links or unavailable analytics must never interrupt navigation.
    }
  });

  window.dataLayer = window.dataLayer || [];
  window.gtag = window.gtag || function () {
    window.dataLayer.push(arguments);
  };

  window.gtag('consent', 'default', {
    analytics_storage: 'denied',
    ad_storage: 'denied',
    ad_user_data: 'denied',
    ad_personalization: 'denied',
    wait_for_update: 500
  });

  function loadAnalytics() {
    window[DISABLE_KEY] = false;
    window.gtag('consent', 'update', {
      analytics_storage: 'granted',
      ad_storage: 'denied',
      ad_user_data: 'denied',
      ad_personalization: 'denied'
    });

    if (document.querySelector('script[data-ltm-analytics]')) return;

    var script = document.createElement('script');
    script.async = true;
    script.src = 'https://www.googletagmanager.com/gtag/js?id=' + MEASUREMENT_ID;
    script.dataset.ltmAnalytics = 'true';
    document.head.appendChild(script);
    window.gtag('js', new Date());
    window.gtag('config', MEASUREMENT_ID, {
      anonymize_ip: true,
      allow_google_signals: false,
      allow_ad_personalization_signals: false
    });
  }

  function removeBanner() {
    var banner = document.getElementById('ltm-cookie-banner');
    if (banner) banner.remove();
  }

  function saveChoice(choice) {
    try {
      localStorage.setItem(STORAGE_KEY, choice);
    } catch (error) {
      // Le choix reste valable pour la page courante si le stockage est bloqué.
    }
    removeBanner();
    if (choice === 'accepted') {
      loadAnalytics();
    } else {
      window[DISABLE_KEY] = true;
      window.gtag('consent', 'update', {
        analytics_storage: 'denied', ad_storage: 'denied',
        ad_user_data: 'denied', ad_personalization: 'denied'
      });
      // Retirer les cookies GA du domaine courant et du domaine parent.
      document.cookie.split(';').forEach(function (cookie) {
        var name = cookie.split('=')[0].trim();
        if (!/^_ga(?:_|$)/.test(name)) return;
        var expiry = name + '=; Max-Age=0; path=/; SameSite=Lax';
        document.cookie = expiry;
        var parts = window.location.hostname.split('.');
        while (parts.length > 1) {
          document.cookie = expiry + '; domain=' + parts.join('.');
          parts.shift();
        }
      });
      // Le rechargement retire aussi la bibliothèque déjà chargée.
      if (document.querySelector('script[data-ltm-analytics]')) window.location.reload();
    }
  }

  function showBanner() {
    if (document.getElementById('ltm-cookie-banner')) return;
    var banner = document.createElement('section');
    banner.id = 'ltm-cookie-banner';
    banner.className = 'ltm-cookie-banner';
    banner.setAttribute('role', 'dialog');
    banner.setAttribute('aria-modal', 'false');
    banner.setAttribute('aria-labelledby', 'ltm-cookie-title');
    banner.innerHTML =
      '<div class="ltm-cookie-copy">' +
        '<strong id="ltm-cookie-title">Votre choix concernant la mesure d’audience</strong>' +
        '<p>Avec votre accord, Google Analytics nous aide à comprendre quelles recettes sont consultées. Vous pouvez accepter ou refuser sans conséquence sur l’accès au site. <a href="/confidentialite.html">En savoir plus</a>.</p>' +
      '</div>' +
      '<div class="ltm-cookie-actions">' +
        '<button type="button" class="ltm-cookie-button ltm-cookie-refuse" data-ltm-consent="refused">Refuser</button>' +
        '<button type="button" class="ltm-cookie-button ltm-cookie-accept" data-ltm-consent="accepted">Accepter</button>' +
      '</div>';
    document.body.appendChild(banner);
    banner.querySelector('[data-ltm-consent="refused"]').addEventListener('click', function () {
      saveChoice('refused');
    });
    banner.querySelector('[data-ltm-consent="accepted"]').addEventListener('click', function () {
      saveChoice('accepted');
    });
  }

  function addSettingsButton() {
    if (document.getElementById('ltm-cookie-settings')) return;
    var button = document.createElement('button');
    button.id = 'ltm-cookie-settings';
    button.className = 'ltm-cookie-settings';
    button.type = 'button';
    button.textContent = 'Gérer mes cookies';
    button.addEventListener('click', showBanner);
    document.body.appendChild(button);
  }

  function init() {
    addSettingsButton();
    var choice = null;
    try {
      choice = localStorage.getItem(STORAGE_KEY);
    } catch (error) {
      choice = null;
    }
    if (choice === 'accepted') {
      loadAnalytics();
    } else if (choice !== 'refused') {
      showBanner();
    }
  }

  // Un refus doit également arrêter Analytics dans les autres onglets ouverts.
  window.addEventListener('storage', function (event) {
    if (event.key === STORAGE_KEY && event.newValue === 'refused') {
      saveChoice('refused');
    } else if (event.key === null || (event.key === STORAGE_KEY && event.newValue === null)) {
      window[DISABLE_KEY] = true;
      if (document.querySelector('script[data-ltm-analytics]')) window.location.reload();
      else showBanner();
    }
  });

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
