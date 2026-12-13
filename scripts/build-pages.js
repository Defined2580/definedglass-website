/*
  Builds real, crawlable URLs from site-template.html (the single source of truth).
  GitHub Pages serves /services/ -> services/index.html etc., each with its
  own <title>, meta description, canonical URL and only its own page section.
  Also compiles site.css (Tailwind) so the browser doesn't run Tailwind itself.
  Run after editing site-template.html:  node scripts/build-pages.js
*/
const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

const BASE = 'https://definedglass.com';
const PAGES = {
  home: {
    dir: '',
    title: 'Defined Glass Creations | Custom Glass & Mirror | NJ, PA, NY',
    desc: 'Custom glass in Howell, NJ: frameless showers, mirrors, railings and storefronts across NJ, PA and NY. Free estimates: (732) 708-2580.',
  },
  services: {
    dir: 'services',
    title: 'Glass Services: Showers, Mirrors, Railings | Defined Glass',
    desc: 'Residential and commercial glass services: frameless shower enclosures, custom mirrors, glass railings, office partitions, storefronts and curtain wall systems. Serving NJ, PA & NY.',
  },
  gallery: {
    dir: 'gallery',
    title: 'Project Gallery | Defined Glass Creations',
    desc: 'Browse completed glass projects: frameless showers, custom mirrors, glass railings, office partitions and storefront installations across New Jersey, Pennsylvania and New York.',
  },
  about: {
    dir: 'about',
    title: 'About Us | Defined Glass Creations - Howell, NJ',
    desc: 'Defined Glass Creations is a licensed and insured glass company based in Howell, NJ since 2017, serving homeowners, general contractors and developers across NJ, PA and NY.',
  },
  contact: {
    dir: 'contact',
    title: 'Contact Defined Glass Creations | Howell, NJ Showroom',
    desc: 'Contact Defined Glass Creations for a free estimate. Showroom at 1179 Lakewood Farmingdale Rd, Howell, NJ. Call (732) 708-2580 or email info@definedglass.com.',
  },
  faq: {
    dir: 'faq',
    title: 'FAQ: Shower Doors, Storefronts, Railings | Defined Glass',
    desc: 'Frameless shower doors near Lakewood, storefront glass in NJ, railings, mirrors, showroom hours and free quotes: answers from Defined Glass in Howell, NJ.',
  },
  quote: {
    dir: 'quote',
    title: 'Get A Free Quote | Defined Glass Creations',
    desc: 'Get a free, no-obligation quote for your glass project - showers, mirrors, railings, partitions, storefronts. Serving NJ, PA & NY. Usually within 24 hours.',
  },
};

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
let master = fs.readFileSync('site-template.html', 'utf8')
  .replace(/\r?\n<!-- Master template[^>]*-->/, '');

// Keep only one page section; the other pages live at their own URLs
const SECTION_RE = /<div id="page-([a-z]+)" [^>]*class="page-section[^"]*">[\s\S]*?\r?\n<\/div>\r?\n/g;
function onlySection(html, slug) {
  let kept = 0;
  const out = html.replace(SECTION_RE, (block, name) => {
    if (name !== slug) return '';
    kept++;
    return block.replace(/class="page-section[^"]*"/, 'class="page-section active"');
  });
  if (kept !== 1) throw new Error(`page-${slug} section not found`);
  return out;
}

// FAQ page: FAQPage structured data built from the visible questions, so the two never drift
function faqSchema(html) {
  const strip = (t) => t.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  const qa = [...html.matchAll(/<details class="faq-item"><summary>([\s\S]*?)<\/summary><div class="faq-a">([\s\S]*?)<\/div><\/details>/g)]
    .map(([, q, a]) => ({ '@type': 'Question', name: strip(q), acceptedAnswer: { '@type': 'Answer', text: strip(a) } }));
  if (!qa.length) throw new Error('no FAQ items found');
  const data = { '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: qa };
  return `  <script type="application/ld+json">\n${JSON.stringify(data, null, 2).replace(/</g, '\\u003c')}\n  </script>\n`;
}

for (const [slug, p] of Object.entries(PAGES)) {
  let html = master;
  const url = p.dir ? `${BASE}/${p.dir}/` : `${BASE}/`;
  html = html.replace(/<title>[^<]*<\/title>/, `<title>${esc(p.title)}</title>`);
  html = html.replace(/<meta name="description" content="[^"]*" \/>/, `<meta name="description" content="${esc(p.desc)}" />`);
  html = html.replace(/<link rel="canonical" href="[^"]*" \/>/, `<link rel="canonical" href="${url}" />`);
  html = html.replace(/<meta property="og:title" content="[^"]*" \/>/, `<meta property="og:title" content="${esc(p.title)}" />`);
  html = html.replace(/<meta property="og:description" content="[^"]*" \/>/, `<meta property="og:description" content="${esc(p.desc)}" />`);
  html = html.replace(/<meta property="og:url" content="[^"]*" \/>/, `<meta property="og:url" content="${url}" />`);
  html = html.replace(/window\.INITIAL_PAGE = '[a-z]+';/, `window.INITIAL_PAGE = '${slug}';`);
  html = onlySection(html, slug);
  if (slug === 'faq') html = html.replace('</head>', faqSchema(html) + '</head>');
  const file = p.dir ? path.join(p.dir, 'index.html') : 'index.html';
  if (p.dir) fs.mkdirSync(p.dir, { recursive: true });
  fs.writeFileSync(file, html);
  console.log(`wrote ${file}`);
  // Unknown paths show the home page
  if (slug === 'home') { fs.writeFileSync('404.html', html); console.log('wrote 404.html'); }
}

// Sitemap: lastmod = build date, so it stays current on every change
const PRIORITY = { home: '1.0', services: '0.9', gallery: '0.9', about: '0.7', contact: '0.8', faq: '0.7', quote: '0.9' };
const today = new Date().toISOString().slice(0, 10);
const urls = Object.entries(PAGES).map(([slug, p]) =>
  `  <url><loc>${p.dir ? `${BASE}/${p.dir}/` : `${BASE}/`}</loc><lastmod>${today}</lastmod><priority>${PRIORITY[slug] || '0.5'}</priority></url>`);
fs.writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`);
console.log('wrote sitemap.xml');

execSync('npx --yes tailwindcss@3.4.17 -c scripts/tailwind.site.config.js -i scripts/site.tailwind.css -o site.css --minify', { stdio: 'inherit' });
console.log('wrote site.css');
