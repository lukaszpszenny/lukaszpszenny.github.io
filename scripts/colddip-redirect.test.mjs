import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { createContext, runInContext } from "node:vm";
import { fileURLToPath } from "node:url";
import {
  LANGS,
  ORIGIN,
  canonicalFor,
  render404,
  renderLang,
  renderRoot,
} from "./colddip-redirects.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function read(path) {
  return readFileSync(join(ROOT, path), "utf8");
}

function runPage(html, loc) {
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const created = [];
  const calls = [];
  const sandbox = {
    location: {
      pathname: loc.pathname,
      search: loc.search ?? "",
      hash: loc.hash ?? "",
      replace(url) {
        calls.push(url);
      },
    },
    document: {
      head: {
        appendChild(el) {
          created.push(el);
        },
      },
      createElement() {
        return {};
      },
    },
  };
  runInContext(scripts[0], createContext(sandbox));
  return { calls, created };
}

function expectRedirect(html, loc, pathname, { injectTags = false } = {}) {
  const { calls, created } = runPage(html, loc);
  const target = ORIGIN + pathname + (loc.search ?? "") + (loc.hash ?? "");
  assert.deepEqual(calls, [target]);
  if (!injectTags) {
    assert.deepEqual(created, []);
    return;
  }
  const canon = created.find((el) => el.rel === "canonical");
  const meta = created.find((el) => el.httpEquiv === "refresh");
  assert.equal(canon.href, ORIGIN + pathname);
  assert.equal(meta.content, "0; url=" + target);
}

test("language pages match the ColdDip language folders", () => {
  assert.deepEqual(LANGS, [
    "cs", "da", "de", "en", "es", "fi", "fr", "hu", "it",
    "lt", "nb", "nl", "pl", "ru", "sk", "sv", "uk",
  ]);
  assert.equal(read("colddip/index.html"), renderRoot());
  for (const lang of LANGS) {
    assert.equal(read(`colddip/${lang}/index.html`), renderLang(lang));
  }
  assert.equal(read("404.html"), render404());
});

test("each language page has a static canonical and meta refresh", () => {
  const root = canonicalFor("/");
  const rootHtml = read("colddip/index.html");
  assert.match(rootHtml, new RegExp(`<link rel="canonical" href="${root}">`));
  assert.match(rootHtml, new RegExp(`<noscript><meta http-equiv="refresh" content="0; url=${root}"></noscript>`));
  assert.match(rootHtml, new RegExp(`<a href="${root}">Cold Dip</a>`));
  assert.match(rootHtml, /<html lang="en">/);
  assert.doesNotMatch(rootHtml.replace(/<noscript>[\s\S]*?<\/noscript>/g, ""), /http-equiv="refresh"/);

  for (const lang of LANGS) {
    const canonical = canonicalFor(`/${lang}/`);
    const html = read(`colddip/${lang}/index.html`);
    assert.match(html, new RegExp(`<html lang="${lang}">`));
    assert.match(html, new RegExp(`<link rel="canonical" href="${canonical}">`));
    assert.match(html, new RegExp(`<noscript><meta http-equiv="refresh" content="0; url=${canonical}"></noscript>`));
    assert.match(html, new RegExp(`<a href="${canonical}">Cold Dip</a>`));
    assert.doesNotMatch(html.replace(/<noscript>[\s\S]*?<\/noscript>/g, ""), /http-equiv="refresh"/);
  }
});

test("404 does not statically redirect unrelated pages", () => {
  const html = read("404.html");
  assert.doesNotMatch(html, /http-equiv="refresh"/);
  assert.doesNotMatch(html, /rel="canonical"/);
  assert.match(html, /name="robots" content="noindex"/);
  const { calls, created } = runPage(html, {
    pathname: "/robots.txt.bak",
    search: "?fbclid=nope",
    hash: "#x",
  });
  assert.deepEqual(calls, []);
  assert.deepEqual(created, []);
});

test("javascript redirect keeps path, fbclid, utm and hash", () => {
  const search = "?fbclid=IwAR0example&utm_source=facebook&utm_medium=social&utm_campaign=winter&utm_content=a%2Fb";
  const hash = "#poradnik";
  const cases = [
    ["colddip/index.html", "/colddip/", "/ColdDip/"],
    ["colddip/index.html", "/colddip", "/ColdDip"],
    ["colddip/index.html", "/COLDDIP/", "/ColdDip/"],
    ["colddip/pl/index.html", "/colddip/pl", "/ColdDip/pl"],
    ["colddip/pl/index.html", "/colddip/pl/", "/ColdDip/pl/"],
    ["colddip/pl/index.html", "/colddip/pl/index.html", "/ColdDip/pl/index.html"],
    ["colddip/en/index.html", "/colddip/en/", "/ColdDip/en/", false],
    ["404.html", "/colddip/pl/poradnik/jak-zaczac-morsowanie.html", "/ColdDip/pl/poradnik/jak-zaczac-morsowanie.html", true],
    ["404.html", "/colddip/guides/how-long-in-cold-water.html", "/ColdDip/guides/how-long-in-cold-water.html", true],
    ["404.html", "/colddip/amazfit.html", "/ColdDip/amazfit.html", true],
    ["404.html", "/Colddip/uk/gidai/afterdrop.html", "/ColdDip/uk/gidai/afterdrop.html", true],
    ["404.html", "/COLDDIP/ice-bath-app-garmin/", "/ColdDip/ice-bath-app-garmin/", true],
  ];
  for (const [file, pathname, expected, injectTags] of cases) {
    expectRedirect(read(file), { pathname, search, hash }, expected, { injectTags });
  }
});

test("already-correct /ColdDip and unrelated paths are left alone", () => {
  const html = read("404.html");
  for (const pathname of ["/ColdDip", "/ColdDip/", "/ColdDip/pl/", "/colddip-other", "/colddip.html", "/foo/colddip/pl"]) {
    const { calls } = runPage(html, { pathname, search: "?fbclid=1", hash: "#a" });
    assert.deepEqual(calls, [], pathname);
  }
});

test("hash-only and query-only redirects keep whichever is present", () => {
  const html = read("colddip/sv/index.html");
  expectRedirect(html, { pathname: "/colddip/sv/", search: "", hash: "#start" }, "/ColdDip/sv/");
  expectRedirect(html, { pathname: "/colddip/sv/", search: "?utm_source=ig", hash: "" }, "/ColdDip/sv/");
});
