#!/usr/bin/env node
// Validates translation catalogs against the English reference without any dependency,
// so it runs identically in the Auto Threads monorepo and in the public locales repository.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import process from "node:process";

const REFERENCE = "en";
const STATUSES = new Set(["available", "in-progress"]);
const LOCALE_CODE = /^[a-z]{2,3}(?:-[A-Z][a-z]{3})?(?:-(?:[A-Z]{2}|\d{3}))?$/;
const PLURAL_SUFFIX = /_(?:zero|one|two|few|many|other)$/;
const PLACEHOLDER = /\{\{-?\s*([\w.]+)\s*(?:,[^}]*)?\}\}|\{(\w+)\}/g;

/**
 * Reads `languages.json`, the list of languages accepted in this repository.
 * `available` languages are enabled in the application; `in-progress` ones are not yet. Any translation
 * may be partial: the application shows English for every missing key or page.
 * @param {string} root Directory containing `languages.json`.
 * @returns {{ languages: Record<string, { englishName: string, nativeName: string, status: string, discordLocales: string[] }>, errors: string[] }} Parsed manifest and its problems.
 */
export function readLanguages(root) {
  const errors = [];
  let languages;
  try {
    languages = JSON.parse(readFileSync(join(root, "languages.json"), "utf8"));
  }
  catch (error) {
    return { languages: {}, errors: [`languages.json: ${error.code === "ENOENT" ? "missing manifest" : `invalid JSON (${error.message})`}`] };
  }
  if (languages === null || typeof languages !== "object" || Array.isArray(languages))
    return { languages: {}, errors: ["languages.json: must be an object keyed by locale code"] };
  for (const [code, language] of Object.entries(languages)) {
    const problem = message => errors.push(`languages.json: "${code}" ${message}`);
    if (!LOCALE_CODE.test(code))
      problem("is not a BCP 47 code such as \"de\", \"pt-BR\" or \"zh-Hant\"");
    if (language === null || typeof language !== "object") {
      problem("must be an object");
      continue;
    }
    for (const field of ["englishName", "nativeName"]) {
      if (typeof language[field] !== "string" || !language[field].trim())
        problem(`needs a non-empty "${field}"`);
    }
    if (!STATUSES.has(language.status))
      problem(`has an unknown status (use ${[...STATUSES].map(status => `"${status}"`).join(" or ")})`);
    if (!Array.isArray(language.discordLocales) || language.discordLocales.some(locale => typeof locale !== "string" || !locale))
      problem("needs a \"discordLocales\" list (Discord locale codes, possibly empty)");
  }
  if (languages[REFERENCE]?.status !== "available")
    errors.push(`languages.json: the reference "${REFERENCE}" must be available`);
  return { languages, errors };
}

/**
 * @param {string} root Directory containing `languages.json`, `bot/`, `web/` and `docs/`.
 * @returns {{ errors: string[], warnings: string[] }} Findings; only errors fail validation.
 */
export function validateLocales(root) {
  const { languages, errors } = readLanguages(root);
  const warnings = [];
  const display = path => relative(root, path) || ".";
  const declare = (locale, path) => {
    if (!(locale in languages))
      errors.push(`${path}: "${locale}" is not declared in languages.json (add it with "status": "in-progress")`);
  };

  const readJson = (path) => {
    try {
      return JSON.parse(readFileSync(path, "utf8"));
    }
    catch (error) {
      errors.push(`${display(path)}: invalid JSON (${error.message})`);
      return undefined;
    }
  };

  /** Flattens nested objects to dotted keys; array items keep their index so tuple sizes are checked. */
  const flatten = (value, prefix = "", entries = new Map()) => {
    if (value !== null && typeof value === "object") {
      for (const [key, child] of Object.entries(value))
        flatten(child, prefix ? `${prefix}.${key}` : key, entries);
    }
    else {
      entries.set(prefix, value);
    }
    return entries;
  };

  /** Records the length of every array, since consumers may require an exact number of items. */
  const arrayLengths = (value, prefix = "", lengths = new Map()) => {
    if (Array.isArray(value))
      lengths.set(prefix, value.length);
    if (value !== null && typeof value === "object") {
      for (const [key, child] of Object.entries(value))
        arrayLengths(child, prefix ? `${prefix}.${key}` : key, lengths);
    }
    return lengths;
  };

  /** Groups plural variants under their base key, since languages need different plural forms. */
  const byBaseKey = (entries) => {
    const grouped = new Map();
    for (const [key, value] of entries) {
      const base = key.replace(PLURAL_SUFFIX, "");
      if (!grouped.has(base))
        grouped.set(base, new Map());
      grouped.get(base).set(key, value);
    }
    return grouped;
  };

  const placeholders = value => new Set(typeof value === "string"
    ? [...value.matchAll(PLACEHOLDER)].map(match => match[1] ?? match[2])
    : []);

  /**
   * Translations may omit keys and arrays, for instance when a new feature is not translated yet:
   * the application falls back to English for them. What is translated must match English.
   */
  const compareCatalogs = (referencePath, localePath) => {
    const reference = readJson(referencePath);
    const translated = readJson(localePath);
    if (reference === undefined || translated === undefined)
      return;
    const expected = byBaseKey(flatten(reference));
    const actual = byBaseKey(flatten(translated));
    const file = display(localePath);
    for (const [base, referenceValues] of expected) {
      const values = actual.get(base);
      if (!values)
        continue;
      for (const [key, value] of values) {
        // Locale-specific categories (e.g. Polish _few) use the English _other contract.
        const referenceKey = [key, `${base}_other`, base].find(key => referenceValues.has(key));
        if (referenceKey === undefined) {
          errors.push(`${file}: "${key}" has no matching plural variant or fallback in ${REFERENCE}`);
          continue;
        }
        const expectedValue = referenceValues.get(referenceKey);
        if (typeof value !== typeof expectedValue) {
          errors.push(`${file}: "${key}" must be a ${typeof expectedValue}`);
          continue;
        }
        if (value === "")
          warnings.push(`${file}: "${key}" is empty`);
        const wanted = placeholders(expectedValue);
        const found = placeholders(value);
        const missing = [...wanted].filter(name => !found.has(name));
        const unknown = [...found].filter(name => !wanted.has(name));
        if (missing.length || unknown.length) {
          errors.push(`${file}: "${key}" placeholders differ from ${REFERENCE}`
            + `${missing.length ? ` (missing: ${missing.join(", ")})` : ""}`
            + `${unknown.length ? ` (unknown: ${unknown.join(", ")})` : ""}`);
        }
      }
    }
    const translatedLengths = arrayLengths(translated);
    const translatedKeys = [...flatten(translated).keys()];
    for (const [key, length] of arrayLengths(reference)) {
      const found = translatedLengths.get(key);
      if (found === undefined) {
        // A translation may omit the array, but must not replace it with another shape.
        if (translatedKeys.some(entry => entry === key || entry.startsWith(`${key}.`)))
          errors.push(`${file}: "${key}" must be an array`);
      }
      else if (found !== length) {
        errors.push(`${file}: "${key}" must contain exactly ${length} item(s), found ${found}`);
      }
    }
    for (const key of actual.keys()) {
      if (expected.has(key))
        continue;
      // A nested object where English has a text is a shape change, not an extra key.
      const parts = key.split(".");
      const replaced = parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join(".")).find(prefix => expected.has(prefix));
      if (replaced !== undefined)
        errors.push(`${file}: "${replaced}" must be a ${typeof expected.get(replaced).values().next().value}`);
      else
        warnings.push(`${file}: unused key "${key}" (absent from ${REFERENCE})`);
    }
  };

  const listFiles = directory => readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    return statSync(path).isDirectory() ? listFiles(path).map(child => join(name, child)) : [name];
  }).sort();

  // Discord bot: bot/<locale>.json
  const botDirectory = join(root, "bot");
  const botFiles = existsSync(botDirectory) ? readdirSync(botDirectory).filter(name => name.endsWith(".json")) : [];
  if (!botFiles.includes(`${REFERENCE}.json`))
    errors.push(`bot/${REFERENCE}.json: missing reference catalog`);
  for (const name of botFiles)
    declare(name.slice(0, -".json".length), `bot/${name}`);
  const botReference = `${REFERENCE}.json`;
  if (botFiles.includes(botReference)) {
    readJson(join(botDirectory, botReference));
    for (const name of botFiles.filter(name => name !== botReference))
      compareCatalogs(join(botDirectory, botReference), join(botDirectory, name));
  }

  // Website: web/<locale>/<catalog>.json
  const webDirectory = join(root, "web");
  const webLocales = existsSync(webDirectory)
    ? readdirSync(webDirectory).filter(name => statSync(join(webDirectory, name)).isDirectory())
    : [];
  if (!webLocales.includes(REFERENCE))
    errors.push(`web/${REFERENCE}/: missing reference catalogs`);
  for (const locale of webLocales)
    declare(locale, `web/${locale}/`);
  if (webLocales.includes(REFERENCE)) {
    const referenceFiles = listFiles(join(webDirectory, REFERENCE)).filter(name => name.endsWith(".json"));
    if (!referenceFiles.length)
      errors.push(`web/${REFERENCE}/: missing reference catalogs`);
    for (const locale of webLocales) {
      for (const name of referenceFiles) {
        const path = join(webDirectory, locale, name);
        if (locale === REFERENCE)
          readJson(path);
        else if (existsSync(path))
          compareCatalogs(join(webDirectory, REFERENCE, name), path);
      }
    }
  }

  // Documentation: docs/<locale>/**/*.mdx and meta.json. Missing pages fall back to English;
  // scripts/progress.mjs reports how much of each language is translated.
  const docsDirectory = join(root, "docs");
  if (existsSync(docsDirectory)) {
    const referenceDirectory = join(docsDirectory, REFERENCE);
    const hasReference = existsSync(referenceDirectory);
    if (!hasReference)
      errors.push(`docs/${REFERENCE}/: missing reference documentation`);
    const referenceFiles = hasReference ? listFiles(referenceDirectory) : [];
    for (const locale of readdirSync(docsDirectory).filter(name => statSync(join(docsDirectory, name)).isDirectory())) {
      declare(locale, `docs/${locale}/`);
      const files = listFiles(join(docsDirectory, locale));
      for (const name of files.filter(file => file.endsWith(".json")))
        readJson(join(docsDirectory, locale, name));
      for (const name of files.filter(file => file.endsWith(".mdx"))) {
        const source = readFileSync(join(docsDirectory, locale, name), "utf8");
        const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? "";
        for (const field of ["title", "description"]) {
          if (!new RegExp(`^${field}:[ \\t]*\\S`, "m").test(frontmatter))
            errors.push(`docs/${locale}/${name}: missing frontmatter ${field}`);
        }
        const opened = source.match(/<Callout\b/g)?.length ?? 0;
        const closed = source.match(/<\/Callout>/g)?.length ?? 0;
        if (opened !== closed)
          errors.push(`docs/${locale}/${name}: unbalanced <Callout> tags`);
        if (locale !== REFERENCE && !referenceFiles.includes(name))
          warnings.push(`docs/${locale}/${name}: page absent from ${REFERENCE}`);
      }
    }
  }

  return { errors, warnings };
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);
if (invokedDirectly) {
  const root = resolve(process.argv.slice(2).find(argument => !argument.startsWith("--")) ?? new URL("..", import.meta.url).pathname);
  const strict = process.argv.includes("--strict");
  const { errors, warnings } = validateLocales(root);
  for (const warning of warnings)
    console.warn(`warning: ${warning}`);
  for (const error of errors)
    console.error(`error: ${error}`);
  const failed = errors.length > 0 || (strict && warnings.length > 0);
  console.log(`${failed ? "✗" : "✓"} ${errors.length} error(s), ${warnings.length} warning(s)`);
  process.exitCode = failed ? 1 : 0;
}
