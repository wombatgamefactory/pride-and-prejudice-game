# Pride and Prejudice

A solo trick-taking card game, played in the browser.

You are Elizabeth Bennet. Your mother, Mrs Bennet, plays the other side of every trick by a fixed rule, so you always know which number she will play. Her cards lie face down, though: you see the numbers and have to work out the suits. Win the Devoted men, avoid the Cruel ones. When one of your columns empties, a letter arrives and the trump suit changes from Handsome to Honest.

**Play it online: <https://www.wombatgamefactory.com/pride-and-prejudice-game/>**

There are two ways to play:

- **The plain game.** One deal of 16 tricks. Choose a target score of 3 (easier), 4 (standard) or 5 (harder). With *End cards only*, the advanced game, the covered cards in your columns are dealt face down too.
- **The story.** Sixteen missions, each with its own aim, some with changes to the table or new people from the book. Pass one to open the next. Fail, and on your next try you may turn up some of her cards first. The first few use a smaller deck, with 12 tricks.

## What is in the game

- A preview of each card as you hover over it or tap it, and a reason whenever something can't be done.
- A card you have proved (you have seen the other three of its number) turns up when you click it, or by itself if you ask for that on the setup page.
- How far you are in the story is saved in your browser. So is a local stats screen, with CSV and JSON export. Those records stay in your browser. The live site sends Google Analytics an anonymous summary of each game (which mode or mission, whether it was finished and won, the score, which try it was and how long it took), only if you accept the cookie banner, and never a name, a card or a deal. None of this loads on localhost.
- A "Watch the bot" button, if you would like to see a game played.
- The printed rule book, as a PDF, in [`rules/`](rules/pride-and-prejudice-rule-book-v8.pdf), and a short How to play on the page.
- A built-in "report a problem" button (also Ctrl+Shift+B) that saves a JSON snapshot of what you can see, for bug reports.

## Run it locally

There is no build step and nothing to install. The game is plain JavaScript modules, HTML and CSS.

```sh
npm run dev
```

This serves the folder on <http://localhost:8080> (it uses `npx http-server`, so it needs Node.js and an internet connection the first time). Any other static file server works too: serve the repository root and open `index.html` through it. Opening the file directly from disk will not work in most browsers, because modules need a server.

Two URL options are handy while testing: `?seed=7` makes the deal repeatable, and `?botdelay=50` sets the pause (in milliseconds) before each bot move.

## Tests

The page shell, the local stats, the analytics, the bug report and the shared test suites are one shared browser game kit (the files in `src/kit/`, `tests/kit/` and `kit.css`, listed in `kit-lock.json`). They are the same in every game that uses the kit and are never edited here. The game keeps its engine, its bots and its screens, and the file that joins them to the kit, `src/game/port.js`.

```sh
npm test
```

Runs every Node test suite: the kit's, then the game's own (the rules, the sixteen missions, games replayed against recorded results, the bots, the stats, the page's pieces, and a check that two games which differ only in hidden suits look exactly alike). `npm run test:engine` runs only the engine and the bots.

```sh
npm run test:browser
```

Drives the real page in headless Chromium: the kit's checks of the page and the stats screen, then the game's own (whole games by mouse, touch and keyboard, the story, several screen widths, and a search of the page for any sign of a face-down card's suit or name). `npm run test:ui` runs only the first of the two. This needs [Playwright](https://playwright.dev) (`npm install -g playwright`, then `npx playwright install chromium`); the tests look for it in the global npm folder, or in the folder named by the `PLAYWRIGHT_PATH` environment variable.

Three more scripts are for people preparing a release:

```sh
npm run qa           # longer browser runs from a sub-path, with screenshots in your temp folder
npm run sweep        # checks that nothing private or oversized is in the files that would be published
npm run sweep:plant  # proves the sweep catches a planted leak
```

`npm run sim -- --games=1000 --mode=mission` plays bot games without a browser and prints the average score and the passes for each mission; the header of `tests/sim.mjs` lists the options.

## Project layout

```text
index.html, style.css      the page (its entry is src/kit/app.js) and the game's own styles
kit.css                    the shared page shell's styles (shared, never edited here)
src/engine/                the rules and the sixteen missions: pure functions on a plain-JSON game state
src/bots/                  Easy (random) and Medium (looks one trick ahead) bots
src/game/                  port.js (the one file the kit reads), the story's saved progress, the stats
src/ui/                    the game's own screens: the table, the mission cards, the setup fields, How to play
src/kit/                   the shared page shell, stats, analytics, bug report and bot driver (shared, never edited here)
src/game-config.js         the game's name, address and rule book file
assets/                    runtime art, and manifest.json listing it
rules/                     the printed rule book (PDF)
tests/                     the game's Node and Playwright suites, the simulator, tests/qa,
                           tests/game-support.mjs (what the kit's tests need to know about the game)
tests/kit/                 the shared test suites (never edited here)
```

The engine never touches the page, so the same code runs in the browser and in the Node tests. No bot, hint or message can see a face-down suit: they work from the same view of the table as you do.

## Credits

Game design: Dean Morris, Wombat Game Factory. Prototype art.

Based on Jane Austen's *Pride and Prejudice* (1813).

## Copyright

© 2026 Dean Morris. All rights reserved. See [LICENSE](LICENSE.md).
