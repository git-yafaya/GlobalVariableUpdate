[中文](README.md)

# GlobalVarUpdate

GlobalVarUpdate (GVU for short) is a Tavern Helper script that lets global (non-character) worldbooks keep their own variables without conflicting with a character card's MVU.

This is the 0.1.0 development version. Only the core loop is implemented: it scans worldbooks for structure entries, injects the structure and current data every turn, settles the `<GlobalUpdateVariable_ID>` update blocks the model outputs. It also supports GVU packages (a worldbook and its paired regexes packed into one JSON file that users import in one step) and clearing the data that unbound worldbooks left in a chat. The panel's Data page and the script buttons also offer MVU-style maintenance actions: reprocess variables, replay floors, reload initial variables, and clear old floors' variables. The Data page also lets you choose which script buttons are shown and whether each ID's data is shown under each reply (off by default). Each reply also gets a status-bar placeholder per worldbook, which authors can replace with their own status bar via a regex.

## Requirements

- SillyTavern with Tavern Helper (JS-Slash-Runner)
- Node.js for development

## Quick start

```bash
npm install
npm test
npm run build
```

The build output is `dist/gvu.js`. Paste its entire content into a new Tavern Helper script and enable it. Then open the panel from "GVU 面板" (GVU panel) in the magic wand menu (with the script's button switch on, a "GVU 面板" button also appears above the input box). The panel is for packing, importing, viewing import records, and clearing the data of unbound worldbooks from the current chat.

## Writing worldbooks

See the [author protocol](docs/作者协议.md) (Chinese). Design and runtime details are in the [design draft](docs/设计草稿.md) (Chinese).

## License

MIT
