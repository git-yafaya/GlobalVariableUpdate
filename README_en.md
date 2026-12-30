<div align="center">

# GlobalVarUpdate

**Floor variables for global worldbooks**

Lets global worldbooks keep their own floor variables, without interfering with a character card's MVU.

[中文](README.md) · [Release notes](NOTICE.md) (Chinese) · [FAQ](docs/常见问题.md) (Chinese) · [Author protocol](docs/作者协议.md) (Chinese) · [Design draft](docs/设计草稿.md) (Chinese)

![version](https://img.shields.io/badge/version-0.8.4_dev-4c6ef5)
![license](https://img.shields.io/badge/license-MIT-2f9e44)
![runs on](https://img.shields.io/badge/runs_on-SillyTavern_%2B_Tavern_Helper-868e96)

</div>

https://github.com/user-attachments/assets/eee39070-c933-4e8f-88f7-92303612ea1f

---

## What it does

A character card's variables are managed by the MVU inside the card, but global worldbooks (worldbooks that don't belong to any character card) have nowhere to keep their own state. GlobalVarUpdate (GVU for short) is a Tavern Helper script that gives each GVU worldbook its own root in the floor variables, next to MVU's `stat_data`:

```text
floor variables
├─ stat_data    the card's MVU data, never read or written by GVU
├─ demo_rel     data of worldbook A
├─ physio       data of worldbook B
└─ gvu          registry: which roots belong to GVU
```

Following the worldbook's rules, the model writes one update block for each worldbook at the end of every reply. GVU validates it against the structure and writes only to that worldbook's own root:

```xml
<GlobalUpdateVariable_demo_rel>
<GVUJSONPatch>
[
  {"op": "replace", "path": "/当前阶段", "value": "熟络"},
  {"op": "add", "path": "/角色/林晚/印象标签/-", "value": "守约"}
]
</GVUJSONPatch>
</GlobalUpdateVariable_demo_rel>
```

## Features

- **No interference with MVU**: Update blocks use their own tags, which MVU never reads. GVU never touches the card's `stat_data`, `<UpdateVariable>`, or its schema.
- **Same authoring model as MVU**: Structure, initial-variable, and rule entries correspond to MVU's zod schema, `[InitVar]`, and `[mvu_update]`. Data follows the floors: switching or deleting a reply recomputes it from the text; after editing a reply, recompute it from the panel.
- **Each worldbook owns its root**: A worldbook can only write to its own root. Out-of-bounds operations are reverted by GVU instead of relying on authors.
- **One-file distribution**: Worldbooks and their paired regexes can be packed into one GVU package that players import from the panel in one step.
- **Toggle entries by category**: Sort worldbook entries into categories in the panel and turn a whole category on or off in one tap; the categories are stored in the worldbook and travel with GVU packages.
- **Maintenance tools**: Reprocess variables, replay floors, reload initial variables, and clear old floors' variables, matching MVU's repair buttons.
- **Separate model for updates**: Use a different API URL, key, and model to update variables while the main model only writes the story, like MVU's extra model parsing. Off by default; turn it on in the panel's 模型解析 (Model parsing) page. The worldbook's update-rule entry must have `[gvu_update]` in its title.
- **Reply tidying**: Before settling variables, GVU turns literal `\n` into line breaks and puts HTML comments and custom tags on their own lines. All three are on by default and can be turned off one by one in the panel's Settings page.
- **Status-bar placeholders**: Each AI reply ends with a placeholder for every GVU worldbook that has data, which authors can turn into their own status bar with a regex.

## Installation

Requires SillyTavern 1.18.0 or later and [Tavern Helper](https://github.com/N0VI028/JS-Slash-Runner). Create a global script in Tavern Helper with the following content and enable it:

```js
try {
  await import('https://cdn.jsdelivr.net/gh/git-yafaya/GlobalVariableUpdate@latest/dist/gvu.js');
} catch {
  await import('https://testingcf.jsdelivr.net/gh/git-yafaya/GlobalVariableUpdate@latest/dist/gvu.js');
}
```

If the first address is unreachable, the script falls back to the second. If neither works, paste the entire content of [`dist/gvu.js`](dist/gvu.js) into the script instead. The script always loads the latest release, possibly a few days late. To stay on one minor version, replace latest in the addresses with that version (such as 0.4); you will then only receive its fixes automatically.

## Usage

Click "GVU 面板" in the magic wand menu to open the panel (the interface is in Chinese):

| Page | Purpose |
| --- | --- |
| 变量 (Variables) | View the GVU data in the current chat, edit the data of the latest reply, run maintenance, and clear data left by unmounted worldbooks |
| GVU 包 (GVU packages) | Review imported GVU packages, or delete one together with its worldbooks and regexes; import a GVU package, with regexes placed globally, in the current preset, or in the current character; create a package: pick worldbooks and regexes, set their pairing, and generate a GVU package (a JSON file) |
| 世界书 (Worldbooks) | Lists the enabled global worldbooks; sort entries into categories and turn them on or off by category or one by one. Toggles change the worldbook itself, so they apply to every chat that uses it |
| 模型解析 (Model parsing) | Turn on the separate model for updates and set its API URL, key, and model; left blank, it uses SillyTavern's main model |
| 结构 (Structure) | For worldbook authors, shown after turning it on in 设置 (Settings): edit each ID's structure and initial variables visually or as source, and save them back to the worldbook; you can also save them to another worldbook, or import, copy, and export them as JSON |
| 调试 (Debug) | Shown after turning it on in 设置 (Settings): checks the SillyTavern version, settings, worldbooks and GVU structures; lists warnings and errors (the previous ones stay available after a refresh), how each update block in the latest reply was applied, and mounted IDs; can be copied as a report |
| 设置 (Settings) | Choose a theme, reduce motion, configure the data display under replies and the script buttons above the input box, turn on the structure and debug pages, and check for updates next to the version number and install them from there |

By default, a "GVU 面板" button appears above the input box. Each maintenance operation also has a button, hidden by default; turn them on in the panel's 设置 (Settings) page.

## Writing worldbooks

All documents are in Chinese.

| Document | Content |
| --- | --- |
| [Author protocol](docs/作者协议.md) | Which entries to write and how, with a complete minimal example and a checklist |
| [Worldbook template](docs/通用世界书模板.md) | Ready-to-use worldbook entries |
| [Update-block hiding regex template](docs/通用更新块隐藏正则模板.md) | Regex that hides update blocks from the display and the prompt |
| [Status-bar regex template](docs/状态栏正则模板.md) | Regex that turns placeholders into a status bar |
| [Authoring skill](.claude/skills/gvu-worldbook/SKILL.md) | Lets agents such as Claude Code write GVU worldbooks by the protocol; copy the folder to `~/.claude/skills/` to use it |
| [Design draft](docs/设计草稿.md) | Runtime mechanics and verified host interfaces, for developers |

## Development

```bash
npm install             # install dependencies
npm test                # run tests
npm run build           # build dist/gvu.js
node dev-server.mjs     # serve dist/ at 127.0.0.1:8765 for SillyTavern
```

For debugging, create a global Tavern Helper script containing:

```js
await import(`http://127.0.0.1:8765/gvu.js?t=${Date.now()}`);
```

After changing the code, build again, then disable and re-enable the script to load the new version. The install addresses read `dist/gvu.js` from the repository, so rebuild and commit it together with source changes.

[`video/`](video/) is the Remotion project for the promo, the beginner tutorial and the full feature tour (all in Chinese). Run in that folder:

```bash
npm install
npm run capture -- <SillyTavern folder>  # walk through both how-to videos in a temporary SillyTavern and take the screenshots; your data is untouched
npm run music            # generate the soundtrack
npm run render:tutorial  # render the tutorial to video/out/; use render:features for the feature tour, render:promo for the promo
```

## Acknowledgements

The update block format and several maintenance workflows were inspired by [MVU (MagVarUpdate)](https://github.com/MagicalAstrogy/MagVarUpdate). This is an independent Tavern Helper script and is not officially affiliated with SillyTavern, Tavern Helper, or MVU.

## License

[MIT](LICENSE)
