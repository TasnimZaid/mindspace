# MindSpace

A second brain that runs in your browser. Write notes, link them like a mind map, move ideas from "idea" to "done", and find anything again by asking in plain words.

MindSpace combines three ideas:

- **MindSpace**: connect notes visually. Type `[[` to link a note, then explore everything on the knowledge graph.
- **IdeaFlow**: capture an idea in one line, shape it, turn it into tasks, and track it through Idea → Shaping → Doing → Done.
- **Recall**: search with questions like *"what was that idea I wrote last month?"*. Dates, stages and #tags in your question are understood.

## Features

| | |
|---|---|
| Rich-text editor | Headings, lists, checklists, quotes, code, highlights. Markdown shortcuts (`# `, `- `, `[] `, `> `). |
| Workspaces and collections | Keep separate spaces (for example "My mind" and "Study"), each with colored collections. |
| Smart connections | Suggests notes that talk about the same things, with the shared words shown. One click links them. |
| Knowledge graph | Force-directed map of notes, links and suggested links. Drag, zoom, filter by collection. |
| Flow board | Drag notes between stages. Each card shows task progress. |
| Tasks | Every checklist item from every note in one list. Ticking it here ticks it in the note. |
| Note timeline | Writing heatmap, growth of notes and links over time (with a table view), and notes by month. |
| Version history | Every note keeps its earlier versions. Preview and restore any of them. |
| Daily recall | Resurfaces an older note each day so good ideas don't get lost. |
| Voice to notes | Dictate into a note (Web Speech API, in browsers that support it). |
| Focus mode | Hides everything but the page. `Ctrl Shift F`, `Esc` to leave. |
| Smart reminders | Set a reminder on a note; it appears on Today and as a browser notification. |
| Private vault | Lock a note with a passphrase. It is encrypted in the browser (PBKDF2 + AES-GCM); the passphrase is never stored. |
| Assistant | Summarize, expand an idea, suggest tags and find tasks. Works offline; with your own Claude API key it writes richer results and answers questions across your notes. |
| Arabic and RTL | Notes, titles and search work in Arabic and other right-to-left languages. |

## Privacy

There is no server and no account. Notes are saved in your browser's local storage on this device only. Use **Settings → Export backup** to save a copy, and **Import** to restore it on another device or browser.

## Using Claude (optional)

The assistant works without a key using simple built-in methods. For better summaries, idea expansion and answers across your notes, add a Claude API key in **Settings**:

1. Create a key at [console.anthropic.com](https://console.anthropic.com/settings/keys). A separate workspace with a spending limit is a good idea.
2. Paste it in Settings and press **Test key**.

The key is kept in this browser only and sent only to `api.anthropic.com`. Anyone who uses this browser profile can read it, so remove it when you're done on a shared computer.

## Run it locally

It is a static site with no build step. Serve the folder with any static server, for example:

```bash
python -m http.server 8000
```

Then open <http://localhost:8000>. (Opening `index.html` straight from disk won't work, because browsers block ES modules on `file://`.)

## Keyboard

| Keys | Action |
|---|---|
| `Ctrl K` / `⌘ K` | Search or ask |
| `Alt N` | New note |
| `/` | Search |
| `[[` | Link a note |
| `Ctrl Shift F` | Focus mode |

## Built with

Plain HTML, CSS and JavaScript modules. Fonts: Instrument Sans and Newsreader (with IBM Plex Sans Arabic and Noto Naskh Arabic). The optional assistant uses the official Anthropic TypeScript SDK, loaded from esm.sh.

Made with the help of Claude.

## License

[MIT](LICENSE). You're free to use, change and share this code, as long as the license notice stays with it.
