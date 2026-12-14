#!/usr/bin/env node
// Checks community documentation pages. MDX is code: ESM and `{expressions}` run when the website
// builds, so contributed pages may only use Markdown, an allowlist of components with literal string
// attributes, and links to web, mail or relative targets.
import { readdir, readFile } from "node:fs/promises";
import { join, relative, resolve } from "node:path";
import process from "node:process";
import { compile, createProcessor } from "@mdx-js/mdx";

/** Components the website provides to documentation pages, with the attributes each accepts. */
const ALLOWED_COMPONENTS = new Map([
  ["Callout", new Set(["title", "type"])],
]);
const SAFE_URL_SCHEMES = new Set(["http:", "https:", "mailto:"]);
const URL_SCHEME = /^([a-z][a-z\d+.-]*:)/i;
const FRONTMATTER = /^---\r?\n[\s\S]*?\r?\n---(?=\r?\n|$)/;

const parser = createProcessor();

/** Blanks the YAML frontmatter, which the website parses separately, while keeping line numbers. */
const withoutFrontmatter = source => source.replace(FRONTMATTER, block => block.replace(/[^\r\n]/g, ""));

/**
 * @param {string} source MDX page content.
 * @returns {Promise<string[]>} Problems prefixed with `line:column`; empty when the page is safe.
 */
export async function checkMdx(source) {
  const content = withoutFrontmatter(source);
  let tree;
  try {
    tree = parser.parse(content);
    await compile(content);
  }
  catch (error) {
    const place = error.place?.start ?? error.place;
    return [`${place?.line ? `${place.line}:${place.column}: ` : ""}${error.reason ?? error.message}`];
  }

  const problems = [];
  const report = (node, message) => {
    const start = node.position?.start;
    problems.push(`${start ? `${start.line}:${start.column}: ` : ""}${message}`);
  };
  const visit = (node) => {
    switch (node.type) {
      case "mdxjsEsm":
        report(node, "import/export statements are not allowed");
        break;
      case "mdxFlowExpression":
      case "mdxTextExpression":
        report(node, "JavaScript expressions are not allowed; wrap literal braces in `code`");
        break;
      case "mdxJsxFlowElement":
      case "mdxJsxTextElement": {
        const attributes = ALLOWED_COMPONENTS.get(node.name ?? "");
        if (!attributes) {
          report(node, `component <${node.name ?? ""}> is not allowed (allowed: ${[...ALLOWED_COMPONENTS.keys()].join(", ")})`);
          break;
        }
        for (const attribute of node.attributes) {
          if (attribute.type !== "mdxJsxAttribute")
            report(node, `<${node.name}> does not accept spread attributes`);
          else if (!attributes.has(attribute.name))
            report(node, `<${node.name}> does not accept the "${attribute.name}" attribute`);
          else if (typeof attribute.value !== "string")
            report(node, `<${node.name} ${attribute.name}> must be a quoted string`);
        }
        break;
      }
      case "link":
      case "image":
      case "definition": {
        const scheme = URL_SCHEME.exec(node.url)?.[1]?.toLowerCase();
        if (scheme && !SAFE_URL_SCHEMES.has(scheme))
          report(node, `"${scheme}" links are not allowed`);
        break;
      }
    }
    for (const child of node.children ?? [])
      visit(child);
  };
  visit(tree);
  return problems;
}

async function* pages(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory())
      yield* pages(path);
    else if (entry.name.endsWith(".mdx"))
      yield path;
  }
}

/**
 * @param {string} root Documentation directory.
 * @returns {Promise<string[]>} Problems prefixed with the page path relative to `root`.
 */
export async function checkMdxDirectory(root) {
  const problems = [];
  for await (const path of pages(root)) {
    for (const problem of await checkMdx(await readFile(path, "utf8")))
      problems.push(`${relative(root, path)}:${problem}`);
  }
  return problems;
}

const invokedDirectly = process.argv[1] && resolve(process.argv[1]) === resolve(new URL(import.meta.url).pathname);
if (invokedDirectly) {
  const root = resolve(process.argv[2] ?? new URL("../docs", import.meta.url).pathname);
  const problems = await checkMdxDirectory(root);
  for (const problem of problems)
    console.error(problem);
  console.log(problems.length ? `✗ ${problems.length} MDX problem(s)` : "✓ Documentation MDX: OK");
  process.exitCode = problems.length ? 1 : 0;
}
