// Builds the lowercase /colddip/ redirect pages for the user site.
// Facebook lowercases shared links. GitHub Pages serves the project only at
// /ColdDip/, so any other casing of that first segment falls through to here.
//
// Write the pages with: node scripts/colddip-redirects.mjs --write

import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const ORIGIN = "https://lukaszpszenny.github.io";

// Top-level language folders in lukaszpszenny/ColdDip. English is also served
// at /ColdDip/; /ColdDip/en/ forwards there. /colddip/en/ keeps the same path.
export const LANGS = [
  "cs", "da", "de", "en", "es", "fi", "fr", "hu", "it",
  "lt", "nb", "nl", "pl", "ru", "sk", "sv", "uk",
];

const REWRITE = `var path = location.pathname || "/";
    var rewritten = path.replace(/^\\/colddip(?=\\/|$)/i, "/ColdDip");
    if (rewritten === path) return;
    var target = "${ORIGIN}" + rewritten + location.search + location.hash;`;

// Index pages put the meta refresh in noscript. A live refresh tag would
// also fire when JavaScript runs and would drop the query string and hash.
export const INDEX_SCRIPT = `(function () {
    ${REWRITE}
    location.replace(target);
  })();`;

// The user site has a single 404.html. Tags are added only after the path
// matches, so an unrelated missing page is not sent to Cold Dip.
export const FALLBACK_SCRIPT = `(function () {
    ${REWRITE}
    var canon = document.createElement("link");
    canon.rel = "canonical";
    canon.href = "${ORIGIN}" + rewritten;
    document.head.appendChild(canon);
    var meta = document.createElement("meta");
    meta.httpEquiv = "refresh";
    meta.content = "0; url=" + target;
    document.head.appendChild(meta);
    location.replace(target);
  })();`;

function page({ lang, canonical, script }) {
  return `<!DOCTYPE html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <title>Cold Dip</title>
  <link rel="canonical" href="${canonical}">
  <script>
  ${script}
  </script>
  <noscript><meta http-equiv="refresh" content="0; url=${canonical}"></noscript>
</head>
<body>
  <p><a href="${canonical}">Cold Dip</a></p>
</body>
</html>
`;
}

export function canonicalFor(suffix) {
  return ORIGIN + "/ColdDip" + suffix;
}

export function renderLang(lang) {
  return page({
    lang,
    canonical: canonicalFor("/" + lang + "/"),
    script: INDEX_SCRIPT,
  });
}

export function renderRoot() {
  return page({
    lang: "en",
    canonical: canonicalFor("/"),
    script: INDEX_SCRIPT,
  });
}

export function render404() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <title>Page not found</title>
  <meta name="robots" content="noindex">
  <!--
    No static refresh and no static canonical: this file is the only 404
    page on the user site. A fixed Cold Dip URL would send unrelated
    missing pages there. The script adds both, then redirects, only when
    the first path segment is colddip in any casing.
  -->
  <script>
  ${FALLBACK_SCRIPT}
  </script>
</head>
<body>
  <p>Page not found. <a href="${canonicalFor("/")}">Cold Dip</a></p>
</body>
</html>
`;
}

function writePages() {
  const root = join(dirname(fileURLToPath(import.meta.url)), "..");
  mkdirSync(join(root, "colddip"), { recursive: true });
  writeFileSync(join(root, "colddip/index.html"), renderRoot());
  for (const lang of LANGS) {
    const dir = join(root, "colddip", lang);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, "index.html"), renderLang(lang));
  }
  writeFileSync(join(root, "404.html"), render404());
}

if (process.argv.includes("--write")) writePages();
