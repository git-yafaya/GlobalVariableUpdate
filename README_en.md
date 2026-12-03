[中文](README.md)

# GlobalVarUpdate

GlobalVarUpdate (GVU for short) is a Tavern Helper script that lets global (non-character) worldbooks keep their own variables without conflicting with a character card's MVU.

This is the 0.1.0 development version, currently including:

- **Core loop**: Scans worldbooks for structure and initial-variable entries, writes the initial data as soon as a worldbook is active, and settles the `<GlobalUpdateVariable_ID>` update blocks output by the model, validating them against the structure. Like MVU, the base adds nothing to the prompt: the update-block format and the current data are written by the author in the worldbook's rule entry (the current data is read with Tavern Helper's `{{format_message_variable::ID}}` macro).
- **GVU packages**: Packs worldbooks and their paired regexes into one JSON file so users can import them in one step.
- **Panel & maintenance**: Supports packing, importing, viewing import records, clearing data left by unbound worldbooks, and MVU-style maintenance actions (reprocess variables, replay floors, reload initial variables, and clear old floors' variables). You can also choose which script buttons are shown and whether each ID's data is displayed under replies (off by default).
- **Status-bar placeholders**: Each AI reply gets a status-bar placeholder at the end for each GVU worldbook that has data on that floor, which authors can replace with their own status bar via a regex.

## Requirements

- SillyTavern with Tavern Helper (JS-Slash-Runner)
- Node.js for development

## Quick start

```bash
npm install
npm test
npm run build
```

The build output is `dist/gvu.js`. Paste its entire content into a new Tavern Helper script and enable it. Then click "GVU 面板" in the magic wand menu to open the panel (when enabled in script settings or the panel, "GVU 面板" and maintenance buttons also appear above the input box) for packing, importing, viewing records, clearing data, running maintenance, and toggling display options.

## Writing worldbooks

See the [author protocol](docs/作者协议.md) (Chinese) and ready-to-use templates (Chinese): [worldbook template](docs/通用世界书模板.md), [update-block hiding regex template](docs/通用更新块隐藏正则模板.md), and [status-bar regex template](docs/状态栏正则模板.md). Design and runtime details are in the [design draft](docs/设计草稿.md) (Chinese).

## Acknowledgements

The update block format and several maintenance workflows were inspired by [MVU (MagVarUpdate)](https://github.com/MagicalAstrogy/MagVarUpdate). This is an independent Tavern Helper script and is not officially affiliated with SillyTavern, Tavern Helper, or MVU.

## License

MIT
