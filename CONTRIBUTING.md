# Contributing translations

Thank you for helping translate Auto Threads! You can edit files directly on GitHub or work locally
with Node.js 20 or later. No other installation is needed.

## Fix an existing translation

1. Edit `bot/<locale>.json`, `web/<locale>/*.json` or a page under `docs/<locale>/`.
2. Run `node scripts/validate.mjs`, then `node scripts/progress.mjs`.
3. Open a pull request.

To report a problem without fixing it, open a
[translation issue](../../issues/new?template=translation-error.yml).

## Add a new language

Partial translations are welcome: you do not need to translate everything at once.

1. Open a [new language issue](../../issues/new?template=new-language.yml) so that other translators
   can join and nobody works twice on the same language.
2. Add an entry for your language to `languages.json` with `"status": "in-progress"`, for example:

   ```json
   {
     "de": {
       "englishName": "German",
       "nativeName": "Deutsch",
       "status": "in-progress",
       "discordLocales": ["de"]
     }
   }
   ```

   The key is a [BCP 47](https://www.rfc-editor.org/info/bcp47) code (`de`, `pt-BR`, `zh-Hant`).
   `discordLocales` lists the matching [Discord locales](https://discord.com/developers/docs/reference#locales),
   or stays empty when Discord has none.
3. Copy the English files you want to translate: `bot/en.json` to `bot/<code>.json`, files of `web/en/`
   to `web/<code>/` and pages of `docs/en/` to `docs/<code>/`. A file may contain only the keys you have
   translated so far: remove the others rather than leaving English text.
4. Validate, update the progress table and open a pull request.

A language becomes **available** when maintainers enable it in the bot and on the website, usually once
most of the bot and website texts are translated. No language needs to be complete, before or after:
every missing text or documentation page is shown in English. Legal documents (terms and privacy policy) are maintained by the publisher
and are not part of this repository.

## Translation rules

- Keep placeholders unchanged: `{{value}}`, `{{- channel}}` (bot) and `{count}` (website). You may move
  them inside the sentence.
- Keep Discord Markdown, mentions and code spans: `**bold**`, `` `code` ``, `<#{{channel}}>`, `\n`.
- Keep product names untranslated: Auto Threads, AutoReact, Sticky Messages, Discord.
- Use the terms of the Discord interface in your language (server, channel, thread, role…).
- Bot plurals follow i18next suffixes (`_one`, `_other`, and `_zero`/`_two`/`_few`/`_many` where your
  language needs them).
- Arrays keep the same number of items as English.
- Never add keys that are absent from English: new texts come with the features that use them.
- Documentation links point to the same locale (`/de/docs/...`) and keep the English page structure.
- Documentation pages use Markdown and `<Callout title="..." type="warn">` only. Write placeholders such as
  `{displayName}` inside backticks: bare braces, `import`/`export`, other components and HTML are rejected.
- Never include secrets, personal data or real server identifiers in examples.

## Pull requests

1. Run `node scripts/validate.mjs` and fix every error.
2. Run `node scripts/progress.mjs` and commit the updated `README.md` (recommended; CI only warns).
3. Keep one language or one topic per pull request.
4. Explain any wording choice that changes meaning or tone.

Maintainers import merged pull requests into the application, keeping your authorship, so a merged
translation reaches the bot and the website with the next release.

## License

By contributing, you agree that your contribution is published under the [MIT license](LICENSE).
