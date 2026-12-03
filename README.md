# PersonalLanguageTutor

How I use an AI as my Spanish teacher, and the vocabulary page that grows from our lessons. The method works for any language; Spanish is the one with ready-made data.

**Vocabulary page:** [ade-ross.github.io/PersonalLanguageTutor](https://ade-ross.github.io/PersonalLanguageTutor/)

![The Spanish vocabulary page](docs/screenshot.png)

## What's in it

- **[`TEACHER.md`](TEACHER.md):** the instructions that turn an AI into a teacher: a placement test, sessions that mix grammar and role-plays, every mistake corrected, past mistakes brought back, vocabulary kept in Markdown pages.
- **[`PROMPT.md`](PROMPT.md):** a single prompt to try the method in any AI chat, with no setup.
- **The vocabulary page:** about 700 words and phrases of Spain Spanish, grouped by situation (the basics, small talk, common expressions and idioms, family, food, clothes and shopping, free time and weather, transport, home, paperwork and health, work…), with English and Italian translations, false friends for Italian speakers, audio from the browser's Spanish voice, and full conjugation tables for 100 verbs with an example per tense.
- **[`languages/spanish/pages/`](languages/spanish/pages/):** the Markdown pages the vocabulary page is built from.
- **[`web/build.js`](web/build.js):** turns those pages into one HTML file (plain Node.js, no dependencies).

## How I use it

I have a session most weekdays, 15 to 40 minutes, with Claude Code running in a folder whose `CLAUDE.md` is my filled-in version of [`TEACHER.md`](TEACHER.md). It started with a placement test; now every session is a grammar block, some practice in situations I actually meet, and a review of my recurring mistakes.

My notes live in a personal LLM wiki, an idea from [Andrej Karpathy](https://gist.github.com/karpathy/442a6bf555914893e9891c11519de94f): a folder of Markdown pages that the AI keeps up to date for me. At the end of a session it saves a note of what we did, updates my level and recurring mistakes, adds the new words to the vocabulary pages and rebuilds the vocabulary page. My notes stay private; this repository has the method, the code and the vocabulary.

The most interesting part of the code is the verb engine: the verbs page lists only what the rules can't predict (`stem e>ie`, `yo tengo`, `preterite tuv-`…), and [`conjugate.js`](languages/spanish/conjugate.js) generates every tense from that, highlighting the irregular parts.

## Use it yourself

- **Just study:** open the [vocabulary page](https://ade-ross.github.io/PersonalLanguageTutor/), or download [`docs/index.html`](docs/index.html) and open it offline.
- **Try the method:** paste [`PROMPT.md`](PROMPT.md) into an AI chat.
- **Your own classroom:** copy [`TEACHER.md`](TEACHER.md) into a folder, fill in the parts about you and use it with an AI agent that reads files (Claude Code, Codex, Gemini CLI…).
- **Your own vocabulary page:** keep your words in pages like the ones in [`languages/spanish/pages/`](languages/spanish/pages/) and build:

  ```bash
  node web/build.js spanish                       # writes docs/index.html
  PAGES=~/my-notes node web/build.js spanish      # same, from your own pages
  ```

## Adding a language

Create `languages/<language>/` with a `config.json` (title, speech voice such as `it-IT`, the categories and their colours; copy the Spanish one) and a `pages/` folder. Conjugation tables are optional: they appear only if the folder has a `conjugate.js`. The page's labels are still in Spanish, so they would need translating too.

## Pages format

One page per situation, named `<prefix>vocab-<situation>.md`, with `###` groups and a table: target language | English | Italian | notes. `⚠️` marks a false friend, `🆕 YYYY-MM-DD` a word added during a lesson (the page can then filter "this week"). Links between pages use `[[wiki links]]`, as in Obsidian.

## License

[MIT](LICENSE).
