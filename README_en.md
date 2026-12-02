[中文](README.md)

# GVU

Global-worldbook Variable Update: a Tavern Helper script that lets global (non-character) worldbooks keep their own variables without conflicting with a character card's MVU.

This is the 0.1.0 development version. Only the core loop is implemented: it scans worldbooks for structure entries, injects the structure and current data every turn, settles the `<gvu:ID>` update blocks the model outputs, and shows the data under each reply. Packing and importing GVU packages and clearing an ID are not implemented yet.

## Requirements

- SillyTavern with Tavern Helper (JS-Slash-Runner)
- Node.js for development

## Quick start

```bash
npm install
npm test
npm run build
```

The build output is `dist/gvu.js`. Paste its entire content into a new Tavern Helper script and enable it.

## Writing worldbooks

See the [author protocol](作者协议.md) (Chinese). Design and runtime details are in the [design draft](设计草稿.md) (Chinese).

## License

MIT
