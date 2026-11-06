/* eslint-disable @typescript-eslint/no-require-imports -- Test-only TypeScript loader. */
const fs = require("node:fs"),
  path = require("node:path"),
  assert = require("node:assert/strict"),
  Module = require("node:module"),
  ts = require("typescript");
const resolve = Module._resolveFilename;
Module._resolveFilename = function (name, ...args) {
  return resolve.call(
    this,
    name.startsWith("@/") ? path.resolve("src", name.slice(2)) : name,
    ...args,
  );
};
for (const ext of [".ts", ".tsx"])
  require.extensions[ext] = (module, file) =>
    module._compile(
      ts.transpileModule(fs.readFileSync(file, "utf8"), {
        compilerOptions: {
          module: ts.ModuleKind.CommonJS,
          target: ts.ScriptTarget.ES2022,
          jsx: ts.JsxEmit.ReactJSX,
          esModuleInterop: true,
        },
      }).outputText,
      file,
    );
const locale = require("../src/lib/locale.ts"),
  format = require("../src/lib/format.ts");
const source = require("./translation-source.json"),
  catalog = require("../src/lib/locales/en.json");
assert.deepEqual(
  source.filter((key) => !Object.hasOwn(catalog, key)),
  [],
  "Every extracted UI string needs an English catalog entry",
);
for (const key of source)
  assert.deepEqual(
    [...(key.match(/\{\d+\}/g) ?? [])].sort(),
    [...(catalog[key].match(/\{\d+\}/g) ?? [])].sort(),
    "Preserve template parameters: " + key,
  );
locale.setLanguage("en");
assert.equal(locale.t("Enregistrer"), "Save");
assert.equal(locale.t(" Alice {42} "), " Alice {42} ");
assert.match(format.formatMoney(12.345), /12\.345/);
assert.equal(locale.t("Client"), catalog.Client);
const React = require("react"),
  { renderToStaticMarkup } = require("react-dom/server"),
  { LandingView } = require("../src/features/landing.tsx");
const html = renderToStaticMarkup(React.createElement(LandingView));
assert.match(html, /Language \/ Langue/);
assert.match(html, />EN<\/button>/);
assert.doesNotMatch(html, /Chaque séjour, bien orchestré/);
assert.match(html, /landing-airplane/);
locale.setLanguage("fr");
assert.equal(locale.t("Enregistrer"), "Enregistrer");
console.log(
  "PASS: complete English catalog, template preservation, literal user text, TND millimes, English landing SSR and language switch",
);
const {FinanceCharts}=require('../src/features/finance/finance-charts.tsx');
const {createSeedDatabase}=require('../src/lib/seed.ts');
const chartDb=createSeedDatabase();
chartDb.payments=[{...chartDb.payments[0],id:'chart-receipt',method:'cash',amount:100.125,status:'paid',paidAt:'2026-11-02T12:00:00Z'}];
chartDb.expenses=[{id:'chart-expense',label:'Transport',amount:200,date:'2026-11-03',category:'transport',supplier:'',notes:'',createdAt:'2026-11-03T12:00:00Z'}];
locale.setLanguage('en');
const chartHtml=renderToStaticMarkup(React.createElement(FinanceCharts,{db:chartDb,from:'2026-11-01',to:'2026-11-30'}));
assert.match(chartHtml,/Cash flow chart in TND/);assert.match(chartHtml,/View chart data/);assert.match(chartHtml,/100\.125/);assert.match(chartHtml,/-200/);assert.match(chartHtml,/tabindex="0"/);assert.doesNotMatch(chartHtml,/NaN|Infinity/);
locale.setLanguage('fr');
console.log('PASS: Finance chart SSR includes translated labels, keyboard focus, precise amounts, negative flows and accessible data table');
