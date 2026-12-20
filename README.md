# Auto Threads translations

Community translations of [Auto Threads](https://autothreads.arcoz.dev), a Discord bot that turns
messages into organized threads, adds automatic reactions and keeps sticky messages in sight. This
repository contains every translatable text of the bot, the website, the dashboard and the public
documentation.

Anyone can fix a translation or start a new language: see [CONTRIBUTING.md](CONTRIBUTING.md).

## Languages

<!-- progress:start -->
| Language | Code | Status | Bot | Website | Documentation |
|---|---|---|---:|---:|---:|
| English | `en` | Reference | 100% | 100% | 100% |
| Français (French) | `fr` | ✅ Available | 100% | 100% | 100% |
| Nederlands (Dutch) | `nl` | ✅ Available | 100% | 100% | 100% |
<!-- progress:end -->

- **Available**: enabled in the bot and on the website.
- **In progress**: accepted here, not enabled yet.
- No language has to be complete. Every text or documentation page that is not translated yet, for
  instance after a new feature, is shown in English.
- Detailed release notes are published in English and excluded from documentation translation progress.

Your language is missing? [Propose it](CONTRIBUTING.md#add-a-new-language): partial translations are
welcome.

## Layout

| Path | Content | Format |
|---|---|---|
| `languages.json` | Languages accepted in this repository and their status | JSON |
| `bot/<locale>.json` | Discord messages, buttons, modals and command descriptions | i18next JSON |
| `web/<locale>/*.json` | Website and dashboard interface | JSON |
| `docs/<locale>/**` | Administrator documentation | MDX pages and `meta.json` navigation |

English (`en`) is the reference. New texts and new keys always come from English, together with the
features that use them.

## Validate

Node.js 20 or later, no installation needed:

```bash
node scripts/validate.mjs
node scripts/progress.mjs
```

The validator reports invalid JSON, undeclared languages, changed placeholders, reshaped keys, array
size changes, missing documentation titles or descriptions and unbalanced `<Callout>` tags. Missing
keys and pages are never errors. `scripts/progress.mjs` updates the table above: commit its result with
your changes. An outdated table only produces a warning, and maintainers refresh it at each import.

Pull requests also check every documentation page with the MDX parser used by the website
(`scripts/check-mdx.mjs`, which needs `@mdx-js/mdx`; GitHub Actions installs it). MDX runs as code when
the website builds, so pages may only contain Markdown, `<Callout>` with literal `title` and `type`
attributes, and `http(s)`, `mailto` or relative links. `import`/`export`, `{expressions}`, other
components and HTML tags are rejected: put literal braces such as `{displayName}` in `code`.

## How contributions reach the bot

This repository mirrors the translations folder of the private Auto Threads application. Maintainers
import merged pull requests into the application, keeping their authorship, and they ship with the next
release. The mirror is then updated from the application.

## License

[MIT](LICENSE). By contributing, you agree that your contribution is published under this license.
