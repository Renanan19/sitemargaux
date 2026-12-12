// Static build: node build.mjs  ->  docs/ (served by GitHub Pages)
import { readFileSync, writeFileSync, mkdirSync, rmSync, existsSync, copyFileSync, readdirSync } from "node:fs";
import { join, dirname } from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { pages } from "./src/pages.mjs";

const root = dirname(fileURLToPath(import.meta.url));
// The stylesheet URL carries a hash of its content, so phones never keep an old copy against new pages.
// The typefaces are served from this site (no request to Google), declared at the top of the stylesheet.
const css = (readFileSync(join(root, "src", "fonts", "fonts.css"), "utf8") + readFileSync(join(root, "src", "styles.css"), "utf8")).replaceAll("url(logo.svg)", "url(logo.svg?v=2)");
const cssVersion = createHash("sha1").update(css).digest("hex").slice(0, 8);
const jsVersion = createHash("sha1").update(readFileSync(join(root, "src", "zoom.js"))).digest("hex").slice(0, 8);
const out = join(root, "docs");
const cfg = JSON.parse(readFileSync(join(root, "site.config.json"), "utf8"));
const siteUrl = cfg.siteUrl.replace(/\/$/, "");

const photoDir = join(root, "photos");
const photoFiles = existsSync(photoDir) ? readdirSync(photoDir).filter((f) => /\.(jpe?g|webp|png|avif)$/i.test(f)) : [];
// photos/sm holds an 800 px copy of each photograph for phones; photos/og the link previews (JPEG, 1200 x 630).
const smallFiles = new Set(existsSync(join(photoDir, "sm")) ? readdirSync(join(photoDir, "sm")) : []);
const ogFiles = new Set(existsSync(join(photoDir, "og")) ? readdirSync(join(photoDir, "og")) : []);
const photo = (name) => photoFiles.find((f) => f.replace(/\.[^.]+$/, "").toLowerCase() === name) || null;
// Pixel sizes written by the photo export, so every <img> reserves its space before loading.
const sizes = existsSync(join(photoDir, "manifest.json")) ? JSON.parse(readFileSync(join(photoDir, "manifest.json"), "utf8")) : {};

const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

// Everything the layout says, per language. English is the main site; French lives under /fr/.
const UI = {
  en: {
    home: "",
    nav: [
      ["portfolio/", "Portfolio"],
      ["services/", "Services"],
      ["apartment-search-paris/", "Apartment search"],
      ["paris-apartment-renovation/", "Renovation"],
      ["guide/buying-renovating-paris-apartment/", "Buyer's guide"],
      ["about/", "About"],
    ],
    footExtra: [
      ["paris-rental-investment/", "Rental investment"],
      ["paris-pied-a-terre/", "Pied-à-terre"],
      ["glossary/", "Glossary"],
      ["paris-apartment-renovation-cost/", "Renovation cost per m²"],
      ["canadian-buyers-paris/", "Canadian buyers"],
      ["glossary/pied-a-terre/", "What is a pied-à-terre?"],
      ["glossary/haussmann-apartment/", "What is a Haussmann apartment?"],
      ["glossary/chambre-de-bonne/", "What is a chambre de bonne?"],
      ["glossary/copropriete-syndic/", "Copropriété and syndic"],
    ],
    switchTo: "fr", switchLabel: "Français", switchHome: "fr/",
    skip: "Skip to content", navLabel: "Main", logoLabel: "interior architecture, home",
    waText: "Hello Margaux, I'm looking at an apartment project in Paris.",
    waLabel: "Message me on WhatsApp", emailLabel: (e) => `Email ${e}`, emailSubject: "Paris apartment project", igOnly: "Message me on Instagram", igAlso: "or on Instagram",
    footTitle: "Tell me what you want in Paris.",
    footText: "Budget, neighborhood if you have one, and whether you plan to live in the apartment or rent it out. I reply in English or in French.",
    legal: ["legal/", "Legal notice and privacy"], tagline: "Interior architecture and design, Paris", disclaimer: "General information, not legal or tax advice.",
  },
  fr: {
    home: "fr/",
    nav: [
      ["fr/portfolio/", "Portfolio"],
      ["fr/prestations/", "Prestations"],
      ["fr/recherche-appartement-paris/", "Recherche d'appartement"],
      ["fr/renovation-appartement-paris/", "Rénovation"],
      ["fr/a-propos/", "À propos"],
    ],
    footExtra: [
      ["fr/prix-renovation-appartement-paris/", "Prix d'une rénovation au m²"],
    ],
    switchTo: "en", switchLabel: "English", switchHome: "",
    skip: "Aller au contenu", navLabel: "Navigation principale", logoLabel: "architecture d'intérieur, accueil",
    waText: "Bonjour Margaux, j'ai un projet d'appartement.",
    waLabel: "Écrivez-moi sur WhatsApp", emailLabel: (e) => `Écrivez-moi à ${e}`, emailSubject: "Projet d'appartement", igOnly: "Écrivez-moi sur Instagram", igAlso: "ou sur Instagram",
    footTitle: "Parlez-moi de votre projet.",
    footText: "Le lieu, le budget et ce que vous voulez faire de votre bien : y vivre, le louer ou le revendre. Je réponds en français ou en anglais.",
    legal: ["fr/mentions-legales/", "Mentions légales et confidentialité"], tagline: "Architecture d'intérieur et design, Paris", disclaimer: "Informations générales, sans valeur de conseil juridique ou fiscal.",
  },
};
// Contact channels. Until a WhatsApp number or email is set in site.config.json,
// the only live channel is the studio's Instagram inbox.
const channelsFor = (ui) => {
  const channels = [];
  if (cfg.whatsapp) channels.push({ label: ui.waLabel, href: `https://wa.me/${cfg.whatsapp.replace(/\D/g, "")}?text=${encodeURIComponent(ui.waText)}` });
  if (cfg.email) channels.push({ label: ui.emailLabel(cfg.email), href: `mailto:${cfg.email}?subject=${encodeURIComponent(ui.emailSubject)}` });
  channels.push({ label: channels.length ? ui.igAlso : ui.igOnly, href: `https://ig.me/m/${cfg.instagram}`, also: channels.length > 0 });
  return channels;
};
const langOf = (page) => page.lang || "en";
// Each page carries the date its content last changed (page.updated). The build date is
// never used: a lastmod that moves on every deploy teaches crawlers to ignore it.
const DEFAULT_UPDATED = "2026-11-15";
const updatedOf = (page) => page.updated || DEFAULT_UPDATED;

const ctx = (page) => {
  const depth = page.path ? page.path.split("/").filter(Boolean).length : 0;
  const rel = page.absolute ? `${siteUrl}/` : "../".repeat(depth);
  const ui = UI[langOf(page)];
  const channels = channelsFor(ui);
  return {
    cfg, rel, photo, ui, lang: langOf(page),
    link: (p) => rel + p || "./",
    // `slot` is the width the image takes on screen (a CSS sizes value), so a phone downloads the 800 px copy.
    img: (name, alt, cls = "", eager = false, slot = "(max-width: 820px) 100vw, 50vw") => {
      const f = photo(name);
      const s = sizes[name] ? ` width="${sizes[name].w}" height="${sizes[name].h}"` : "";
      const set = f && sizes[name] && smallFiles.has(f) ? ` srcset="${rel}photos/sm/${f} 800w, ${rel}photos/${f} ${sizes[name].w}w" sizes="${slot}"` : "";
      return f ? `<img src="${rel}photos/${f}"${set} alt="${esc(alt)}"${s}${eager ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async"${cls ? ` class="${cls}"` : ""}>` : "";
    },
    // Two buttons (WhatsApp, email), then Instagram as a plain link, so the row never breaks unevenly.
    buttons: () => `<div class="actions">${channels.filter((c) => !c.also).map((c, i) => `<a class="btn${i ? " quiet" : ""}" href="${c.href}">${esc(c.label)}</a>`).join("")}${channels.filter((c) => c.also).map((c) => `<a class="also" href="${c.href}">${esc(c.label)}</a>`).join("")}</div>`,
  };
};

const org = {
  "@type": "ProfessionalService",
  "@id": `${siteUrl}/#studio`,
  name: cfg.studio,
  url: `${siteUrl}/`,
  image: `${siteUrl}/photos/og/x-b25-2.jpg`,
  logo: `${siteUrl}/favicon-192.png`,
  description: "Turnkey interior architecture and design studio in Paris founded by Margaux Stouls. Full-service apartment search, technical drawings, site supervision and bespoke furnishing for US, Canadian and local clients.",
  founder: { "@id": `${siteUrl}/about/#margaux` },
  legalName: cfg.company.legalName,
  foundingDate: cfg.company.founded,
  identifier: { "@type": "PropertyValue", propertyID: "SIRET", value: cfg.company.siret.replace(/\s/g, "") },
  ...(cfg.company.vat ? { vatID: cfg.company.vat } : {}),
  address: { "@type": "PostalAddress", streetAddress: cfg.company.street, postalCode: cfg.company.postalCode, addressLocality: cfg.company.city, addressRegion: "Île-de-France", addressCountry: "FR" },
  areaServed: [
    { "@type": "City", name: "Paris" },
    { "@type": "AdministrativeArea", name: "Île-de-France" },
    { "@type": "Country", name: "France" },
  ],
  knowsAbout: [
    "Paris apartment renovation",
    "Turnkey interior architecture in Paris",
    "Paris apartment search",
    "Haussmann apartment renovation",
    "Paris pied-à-terre design",
    "French copropriété and syndic approvals",
    "Bespoke millwork and custom furniture",
    "Remote site supervision",
  ],
  knowsLanguage: ["en", "fr"],
  sameAs: [`https://www.instagram.com/${cfg.instagram}/`, cfg.linkedin].filter(Boolean),
  ...(cfg.email ? { email: cfg.email } : {}),
  ...(cfg.whatsapp ? { telephone: cfg.whatsapp } : {}),
};
const person = {
  "@type": "Person",
  "@id": `${siteUrl}/about/#margaux`,
  name: cfg.founder,
  jobTitle: "Interior architect and designer",
  url: `${siteUrl}/about/`,
  image: `${siteUrl}/photos/margaux.webp`,
  worksFor: { "@id": `${siteUrl}/#studio` },
  workLocation: { "@type": "City", name: "Paris" },
  knowsAbout: ["Interior architecture", "Product design", "Paris apartment renovation", "Space planning", "Custom furniture", "Remote site supervision"],
  knowsLanguage: ["en", "fr"],
  sameAs: [cfg.linkedin, `https://www.instagram.com/${cfg.instagram}/`].filter(Boolean),
};

function render(page) {
  const c = ctx(page);
  const ui = c.ui;
  const lang = c.lang;
  const url = `${siteUrl}/${page.path}`;
  // A page with a counterpart in the other language declares it, both ways, for hreflang.
  const hasAlt = typeof page.alt === "string";
  const altUrl = hasAlt ? `${siteUrl}/${page.alt}` : null;
  const enUrl = lang === "en" ? url : altUrl;
  const frUrl = lang === "fr" ? url : altUrl;
  // Typography of the visible text: curved apostrophes in both languages, curved quotation marks in English,
  // non-breaking spaces before French double punctuation. Links to other sites open in a new tab.
  const typo = (t) => {
    t = t.replace(/'/g, "\u2019");
    return lang === "fr" ? t.replace(/ ([:;?!»])/g, "\u00a0$1").replace(/« /g, "«\u00a0") : t.replace(/"([^"]*)"/g, "\u201c$1\u201d");
  };
  const outward = (h) => h.replace(/<a ([^>]*href="https?:\/\/[^>]*)>/g, (m, a) => (a.includes(siteUrl) || a.includes("target=") ? m : `<a ${a} target="_blank" rel="noopener">`));
  // A photograph in a full-width band is as wide as the screen, whatever width its caller declared.
  const fullWidth = (h) => h.replace(/(<figure class="bleed"><img [^>]*sizes=")[^"]*"/g, '$1100vw"');
  const body = fullWidth(outward(page.body(c).replace(/>([^<]+)</g, (m) => typo(m))));
  const title = typo(page.title);
  const description = typo(page.description);
  const orgFr = { ...org, description: "Studio d'architecture d'intérieur et de design à Paris. Recherche d'appartement, dossier technique, suivi de chantier et aménagement, pour une résidence principale, un pied-à-terre, un investissement locatif ou une revente." };
  const graph = [lang === "fr" ? orgFr : org, person, { "@type": "WebPage", "@id": url, url, name: page.title, description: page.description, isPartOf: { "@id": `${siteUrl}/#site` }, about: { "@id": `${siteUrl}/#studio` }, inLanguage: lang, dateModified: updatedOf(page), author: { "@id": `${siteUrl}/about/#margaux` } }];
  if (!page.path) graph.push({ "@type": "WebSite", "@id": `${siteUrl}/#site`, url: `${siteUrl}/`, name: cfg.studio, inLanguage: ["en", "fr"] });
  if (page.crumb) {
    const trail = [[cfg.studio, `${siteUrl}/${ui.home}`], ...(page.parent ? [[page.parent[1], `${siteUrl}/${page.parent[0]}`]] : []), [page.crumb, url]];
    graph.push({ "@type": "BreadcrumbList", itemListElement: trail.map(([name, item], i) => ({ "@type": "ListItem", position: i + 1, name, item })) });
  }
  if (page.faq) graph.push({ "@type": "FAQPage", mainEntity: page.faq.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a.replace(/<[^>]+>/g, "") } })) });
  if (page.service) graph.push({ "@type": "Service", name: page.service, provider: { "@id": `${siteUrl}/#studio` }, areaServed: { "@type": "City", name: "Paris" }, url });
  if (page.terms) graph.push({ "@type": "DefinedTermSet", "@id": `${siteUrl}/glossary/#terms`, name: "Paris property glossary", hasDefinedTerm: page.terms.map(([name, description]) => ({ "@type": "DefinedTerm", name, description, inDefinedTermSet: `${siteUrl}/glossary/#terms` })) });
  else if (page.term) graph.push({ "@type": "DefinedTerm", name: page.term[0], description: page.term[1], url, inDefinedTermSet: { "@id": `${siteUrl}/glossary/#terms` } });
  // Link preview: the page's own cover when it has one, otherwise the Haussmann fireplace living room.
  const ogName = [page.og, "x-b25-2"].find((n) => n && ogFiles.has(`${n}.jpg`));
  const og = ogName ? `${siteUrl}/photos/og/${ogName}.jpg` : null;

  return `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">${hasAlt ? `\n<link rel="alternate" hreflang="en" href="${enUrl}">\n<link rel="alternate" hreflang="fr" href="${frUrl}">\n<link rel="alternate" hreflang="x-default" href="${enUrl}">` : ""}${cfg.indexable ? '\n<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">' : '\n<meta name="robots" content="noindex, nofollow">'}
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(cfg.studio)}">
<meta property="og:locale" content="${lang === "fr" ? "fr_FR" : "en_US"}">${hasAlt ? `\n<meta property="og:locale:alternate" content="${lang === "fr" ? "en_US" : "fr_FR"}">` : ""}
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
${og ? `<meta property="og:image" content="${og}">\n<meta property="og:image:secure_url" content="${og}">\n<meta property="og:image:type" content="image/jpeg">\n<meta property="og:image:width" content="1200">\n<meta property="og:image:height" content="630">\n<meta name="twitter:card" content="summary_large_image">` : `<meta name="twitter:card" content="summary">`}
<link rel="preload" href="${c.rel}fonts/dm-serif-display-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="${c.rel}fonts/dm-sans-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${c.rel}styles.css?v=${cssVersion}">
<link rel="icon" href="${c.rel}favicon-48.png" type="image/png" sizes="48x48">
<link rel="icon" href="${c.rel}favicon-192.png" type="image/png" sizes="192x192">
<link rel="icon" href="${c.rel}favicon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="${c.rel}apple-touch-icon.png">
<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph })}</script>${page.zoom ? `\n<script src="${c.rel}zoom.js?v=${jsVersion}" defer></script>` : ""}
</head>
<body>
<a class="skip" href="#main">${ui.skip}</a>
<header class="site-head">
  <a class="brand" href="${c.link(ui.home)}" aria-label="${esc(cfg.studio)}, ${esc(ui.logoLabel)}"><span class="logo"></span><span class="logo-line" aria-hidden="true">Architecture d’intérieur</span></a>
  <nav class="site-nav" aria-label="${ui.navLabel}">
    ${ui.nav.map(([p, l]) => `<a href="${c.link(p)}"${p === page.path ? ' aria-current="page"' : ""}>${typo(l)}</a>`).join("\n    ")}
  </nav>
  <a class="lang" href="${c.link(hasAlt ? page.alt : ui.switchHome)}" lang="${ui.switchTo}" hreflang="${ui.switchTo}">${ui.switchLabel}</a>
</header>
<main id="main">
${body}
</main>
<footer class="site-foot" id="contact">
  <div class="foot-grid">
    <div>
      <h2>${typo(ui.footTitle)}</h2>
      <p>${typo(ui.footText)}</p>
      ${c.buttons()}
    </div>
    <ul class="foot-links">
      ${[...ui.nav, ...ui.footExtra].map(([p, l]) => `<li><a href="${c.link(p)}">${typo(l)}</a></li>`).join("\n      ")}
    </ul>
  </div>
  <div class="legal">
    <span class="logo" role="img" aria-label="${esc(cfg.studio)}"></span>
    <span>${ui.tagline}</span>
    <a href="${c.link(ui.legal[0])}">${ui.legal[1]}</a>
    <a href="https://www.instagram.com/${cfg.instagram}/" target="_blank" rel="noopener">Instagram</a>${cfg.linkedin ? `\n    <a href="${cfg.linkedin}" target="_blank" rel="noopener">LinkedIn</a>` : ""}
    <span>${ui.disclaimer}</span>
  </div>
</footer>
</body>
</html>
`;
}

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
for (const page of pages) {
  const dir = join(out, page.path);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "index.html"), render(page));
}
writeFileSync(join(out, "styles.css"), css);
copyFileSync(join(root, "src", "zoom.js"), join(out, "zoom.js"));
mkdirSync(join(out, "fonts"), { recursive: true });
for (const f of readdirSync(join(root, "src", "fonts")).filter((f) => f.endsWith(".woff2"))) copyFileSync(join(root, "src", "fonts", f), join(out, "fonts", f));
// The studio's logo carries "architecture d'intérieur" in letters too small to read at header size.
// The site uses the wordmark alone and sets that line as real text beside it (.logo-line).
const logoSvg = readFileSync(join(root, "src", "logo.svg"), "utf8");
const wordmark = logoSvg.replace(/<use [^>]*xlink:href="#font_2_[^>]*\/>\s*/g, "");
if (wordmark === logoSvg) throw new Error("logo.svg: tagline glyphs not found");
writeFileSync(join(out, "logo.svg"), wordmark);
// Square icons (Google only shows a square one in results). Regenerate with tools/make-icons.py.
for (const f of readdirSync(join(root, "src", "icons"))) copyFileSync(join(root, "src", "icons", f), join(out, f));
if (photoFiles.length) {
  mkdirSync(join(out, "photos"), { recursive: true });
  for (const f of photoFiles) copyFileSync(join(photoDir, f), join(out, "photos", f));
  for (const sub of ["sm", "og"]) {
    if (!existsSync(join(photoDir, sub))) continue;
    mkdirSync(join(out, "photos", sub), { recursive: true });
    for (const f of readdirSync(join(photoDir, sub))) copyFileSync(join(photoDir, sub, f), join(out, "photos", sub, f));
  }
}
writeFileSync(join(out, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((p) => `  <url><loc>${siteUrl}/${p.path}</loc><lastmod>${updatedOf(p)}</lastmod></url>`).join("\n")}\n</urlset>\n`);
writeFileSync(join(out, "robots.txt"), !cfg.indexable ? `User-agent: *\nDisallow: /\n` : `User-agent: *\nAllow: /\n\n# AI search and assistant crawlers are welcome.\n${["Googlebot", "Bingbot", "Applebot", "DuckDuckBot", "GPTBot", "OAI-SearchBot", "ChatGPT-User", "ClaudeBot", "Claude-SearchBot", "Claude-User", "PerplexityBot", "Perplexity-User", "Google-Extended", "Applebot-Extended", "Meta-ExternalAgent", "Amazonbot", "DuckAssistBot", "MistralAI-User", "CCBot"].map((b) => `User-agent: ${b}\nAllow: /\n`).join("\n")}\nSitemap: ${siteUrl}/sitemap.xml\n`);
const llmsLine = (p) => `- [${p.title}](${siteUrl}/${p.path}): ${p.description.replace(/\.\.\.$/, "")}`;
const enPages = pages.filter((p) => langOf(p) === "en");
const enServices = enPages.filter((p) => ["", "services/", "apartment-search-paris/", "paris-apartment-renovation/", "paris-pied-a-terre/", "paris-rental-investment/", "canadian-buyers-paris/", "about/"].includes(p.path));
const enGuides = enPages.filter((p) => p.path.startsWith("guide/") || p.path.startsWith("glossary/") || p.path === "paris-apartment-renovation-cost/");
const enWork = enPages.filter((p) => p.path.startsWith("portfolio/"));
const frMain = pages.filter((p) => langOf(p) === "fr" && !p.path.startsWith("fr/portfolio/") && p.path !== "fr/mentions-legales/");
writeFileSync(join(out, "llms.txt"), [
  `# ${cfg.studio}`,
  ``,
  `> Turnkey interior architecture and design studio in Paris run by ${cfg.founder} (distinct from the STOULS leather fashion house). Full-service apartment search, technical drawings, site supervision and bespoke furnishing in Paris and beyond, for US, Canadian and local clients.`,
  ``,
  `## Key facts`,
  ``,
  `- Founder: ${cfg.founder} (trained in interior architecture and product design)`,
  `- Founded: ${cfg.foundingYear} (more than 60 completed projects in Paris, Île-de-France, Burgundy and Sifnos)`,
  `- Languages: English and French (calls, plans, reports and translated contractor quotes in English)`,
  `- Typical projects: primary residences, Paris pieds-à-terre, furnished rental investments and resales`,
  `- Contract structure: direct contracts between the client and insured French contractors (mandatory 10-year assurance décennale); purchase funds held by a French notaire`,
  `- Contact: ${cfg.email} | WhatsApp ${cfg.whatsapp} | Instagram @${cfg.instagram}`,
  ``,
  `## Services (English — US, Canadian and international buyers)`,
  ``,
  ...enServices.map(llmsLine),
  ``,
  `## Buyer's guide, renovation costs and Paris property glossary`,
  ``,
  ...enGuides.map(llmsLine),
  ``,
  `## Portfolio`,
  ``,
  ...enWork.map(llmsLine),
  ``,
  `## Version française`,
  ``,
  ...frMain.map(llmsLine),
  `- [Portfolio en français](${siteUrl}/fr/portfolio/): appartements, studios, maisons et mobilier sur mesure conçus par Stouls Studio.`,
  ``,
].join("\n"));
// IndexNow (Bing, Yandex, Seznam): the key file proves the site owns the addresses it submits.
if (cfg.indexable && cfg.indexNowKey) writeFileSync(join(out, `${cfg.indexNowKey}.txt`), cfg.indexNowKey);
writeFileSync(join(out, ".nojekyll"), "");
const host = new URL(siteUrl).hostname;
if (!host.endsWith("github.io")) writeFileSync(join(out, "CNAME"), host + "\n");
writeFileSync(join(out, "404.html"), render({ path: "404.html", absolute: true, title: `Page not found | ${cfg.studio}`, description: "This page does not exist.", body: () => `<section class="page-head"><h1>That page isn't here.</h1><p class="lede">Go back to the <a href="${siteUrl}/">home page</a> or see the <a href="${siteUrl}/portfolio/">portfolio</a>.</p><p class="lede" lang="fr">Cette page n'existe pas. Retournez à l'<a href="${siteUrl}/fr/">accueil en français</a> ou voyez le <a href="${siteUrl}/fr/portfolio/">portfolio</a>.</p></section>` }).replace(/<link rel="canonical"[^>]*>(\n<meta name="robots"[^>]*>)?/, '<meta name="robots" content="noindex">'));
console.log(`Built ${pages.length} pages, ${photoFiles.length} photos -> docs/`);
