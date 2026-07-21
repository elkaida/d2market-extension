# D2Market — readable descriptions

Chrome extension for **market.dota2.net**. It splits the merged item
description into a tidy column: rune/gem icon on the left, value on the right.

On the site, socket contents are printed as a single paragraph with no
separators —

> Wins: 12RuneTrail of Burning DoomEthereal GemWhen nature attacks…

The extension restores the structure and shows each socket on its own line,
with a type icon and a color tag for the gem family.

<img width="1033" height="496" alt="image" src="https://github.com/user-attachments/assets/549b5201-7937-4af5-ad27-2e858940eb88" />

## How it works

- Works **only on market.dota2.net pages**, with no requests to Steam or
  anywhere else. It parses the text already present in the DOM (`#descr`).
- The original description is a sequence of `[value][socket type]` pairs. Parsing
  relies on a finite dictionary of socket type names (RU and EN) in
  `src/content.js` → `DICT`. Everything between known types is a value.
- If no socket type is found in a description, it is left untouched.
- The icons in `runes/` are socket icons from Dota 2 files
  (`panorama/images/econ/sockets/*`), saved as PNG.

## Localization

The UI language follows the browser via `chrome.i18n`: Russian for Russian
browsers, English for every other language. Strings live in
`_locales/{en,ru}/messages.json`.

## Install (without the store)

1. `chrome://extensions` → enable **Developer mode**.
2. **Load unpacked** → select this folder.
3. Open any item page, e.g.
   `https://market.dota2.net/item/533313737-7782140553-Inscribed%20Staff%20of%20the%20Lunar%20Tree/`

The extension icon opens a popup with an on/off toggle (toggling applies to the
open page immediately, without a reload).

## Adding a new socket type

If you hit a type that isn't in the dictionary (the string stays inside the
value), add it in `src/content.js`:

- exact name → to `DICT.ru.exact` / `DICT.en.exact`, with the type as the value;
- a type with a variable tail (like a tournament autograph) → handled by the
  `autograph` entry and `autographTail`;
- if needed, add a new type to `TYPES` (icon + accent color) and, if necessary,
  put an icon in `runes/`.

## Files

| File | Purpose |
|------|---------|
| `manifest.json` | MV3 manifest, `storage` permission only |
| `_locales/*` | UI strings for English and Russian |
| `src/content.js` | dictionary, description parsing, column rendering |
| `src/content.css` | styles for the injected block |
| `src/popup.*` | popup with the on/off toggle |
| `runes/*.png` | socket type icons from Dota 2 |
