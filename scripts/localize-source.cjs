/* eslint-disable @typescript-eslint/no-require-imports -- Build-time TypeScript source tooling. */
/* Explicit development command; does not run in the app or send data anywhere. */
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const apply = process.argv.includes("--apply");
const catalog = new Set();
const attributes = new Set([
  "title",
  "label",
  "subtitle",
  "description",
  "placeholder",
  "aria-label",
  "alt",
  "hint",
  "eyebrow",
  "emptyLabel",
]);
const preserve = new Set([
  "name",
  "firstName",
  "lastName",
  "email",
  "phone",
  "address",
  "notes",
  "note",
  "reference",
  "number",
  "packageName",
  "makkahHotel",
  "madinahHotel",
  "supplier",
]);
function human(value) {
  return (
    /[a-zÀ-ÿ]{2}/i.test(value) &&
    !/^(?:[./#]|https?:|bg-|text-|size-|h-|w-)/.test(value) &&
    !/\b(?:px-|py-|rounded-|className|grid-cols-|items-|justify-|ring-|font-|\w+:bg-)\b/.test(
      value,
    )
  );
}
function collect(value) {
  value = value.replace(/\s+/g, " ").trim();
  if (human(value)) catalog.add(value);
}
function template(node, source) {
  const expressions = [];
  let key = node.head.text;
  node.templateSpans.forEach((span, i) => {
    expressions.push(span.expression.getText(source));
    key += `{${i}}${span.literal.text}`;
  });
  return { key, expressions };
}
function files(dir) {
  return fs
    .readdirSync(dir, { withFileTypes: true })
    .flatMap((entry) =>
      entry.isDirectory()
        ? files(path.join(dir, entry.name))
        : [path.join(dir, entry.name)],
    );
}
const inputs = [...files("src/features"), ...files("src/components")].filter(
  (file) => file.endsWith(".tsx") && !file.endsWith("language.tsx"),
);
for (const file of [
  ...inputs,
  ...[
    "domain",
    "ai",
    "umrah",
    "umrah-guide",
    "briefing",
    "format",
    "config",
    "auth",
    "store",
    "api",
    "finance",
  ].map((name) => `src/lib/${name}.ts`),
]) {
  let sourceText = fs.readFileSync(file, "utf8");
  const source = ts.createSourceFile(
    file,
    sourceText,
    ts.ScriptTarget.Latest,
    true,
    file.endsWith("tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const edits = [];
  let translated = false;
  const replace = (node, text) => {
    edits.push({ start: node.getStart(source), end: node.end, text });
    translated = true;
  };
  function visit(node) {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      const parent = node.parent;
      if (
        !ts.isImportDeclaration(parent) &&
        !ts.isLiteralTypeNode(parent) &&
        !(
          ts.isJsxAttribute(parent) &&
          !attributes.has(parent.name.getText(source))
        ) &&
        !(
          ts.isPropertyAssignment(parent) &&
          [
            "id",
            "href",
            "value",
            "icon",
            "tone",
            "className",
            "status",
            "method",
            "category",
          ].includes(parent.name.getText(source))
        )
      )
        collect(node.text);
    }
    if (ts.isTemplateExpression(node)) collect(template(node, source).key);
    if (inputs.includes(file)) {
      if (ts.isJsxText(node)) {
        const raw = node.getFullText(source),
          value = raw.replace(/\s+/g, " ").trim();
        if (human(value)) {
          catalog.add(value);
          const leading = !raw.includes("\n") && /^\s/.test(raw) ? " " : "";
          const trailing = !raw.includes("\n") && /\s$/.test(raw) ? " " : "";
          edits.push({
            start: node.pos,
            end: node.end,
            text: `{t(${JSON.stringify(leading + value + trailing)})}`,
          });
          translated = true;
        }
      }
      if (
        ts.isJsxAttribute(node) &&
        attributes.has(node.name.getText(source)) &&
        node.initializer &&
        ts.isStringLiteral(node.initializer) &&
        human(node.initializer.text)
      )
        replace(
          node.initializer,
          `{t(${JSON.stringify(node.initializer.text)})}`,
        );
      if (
        ts.isJsxExpression(node) &&
        node.expression &&
        !ts.isJsxAttribute(node.parent) &&
        !ts.isJsxSpreadAttribute(node.parent)
      ) {
        const expression = node.expression;
        if (
          ts.isConditionalExpression(expression) ||
          ts.isBinaryExpression(expression)
        ) {
          // Insert boundaries instead of replacing the expression: nested JSX edits must survive.
          edits.push(
            {
              start: expression.getStart(source),
              end: expression.getStart(source),
              text: "t(",
            },
            { start: expression.end, end: expression.end, text: ")" },
          );
          translated = true;
        }
        if (ts.isTemplateExpression(expression)) {
          const data = template(expression, source);
          replace(
            expression,
            `t(${JSON.stringify(data.key)}, [${data.expressions.join(", ")}])`,
          );
          return;
        }
        if (
          ts.isStringLiteral(expression) ||
          ts.isNoSubstitutionTemplateLiteral(expression)
        ) {
          if (human(expression.text))
            replace(expression, `t(${expression.getText(source)})`);
          return;
        }
        if (
          ts.isPropertyAccessExpression(expression) &&
          preserve.has(expression.name.text)
        )
          return;
        if (
          ts.isIdentifier(expression) &&
          [
            "id",
            "value",
            "children",
            "action",
            "icon",
            "className",
            "client",
            "booking",
            "name",
            "notes",
            "count",
            "amount",
            "date",
            "time",
            "year",
            "month",
          ].includes(expression.text)
        )
          return;
        // Keep JSX and mapping nodes intact; their own text children are visited.
        if (
          ts.isIdentifier(expression) ||
          ts.isPropertyAccessExpression(expression) ||
          ts.isElementAccessExpression(expression)
        )
          replace(expression, `t(${expression.getText(source)})`);
      }
      if (
        !sourceText.includes("useLanguage();") &&
        (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node)) &&
        node.name &&
        /^[A-Z]/.test(node.name.text) &&
        node.body &&
        node.body.getText(source).includes("return")
      ) {
        edits.push({
          start: node.body.getStart(source) + 1,
          end: node.body.getStart(source) + 1,
          text: "\n  useLanguage();",
        });
      }
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  if (apply && translated) {
    for (const edit of edits.sort((a, b) => b.start - a.start))
      sourceText =
        sourceText.slice(0, edit.start) +
        edit.text +
        sourceText.slice(edit.end);
    const imports =
      (sourceText.includes("import { t }")
        ? ""
        : 'import { t } from "@/lib/locale";\n') +
      (sourceText.includes("import { useLanguage }")
        ? ""
        : 'import { useLanguage } from "@/components/language";\n');
    if (sourceText.startsWith('"use client";'))
      sourceText = sourceText.replace(
        '"use client";',
        '"use client";\n' + imports,
      );
    else sourceText = '"use client";\n' + imports + sourceText;
    fs.writeFileSync(file, sourceText);
  }
}
fs.writeFileSync(
  "scripts/translation-source.json",
  JSON.stringify([...catalog].sort(), null, 2) + "\n",
);
console.log(
  `${catalog.size} static strings collected. JSX ${apply ? "localized" : "unchanged (pass --apply)"}.`,
);
