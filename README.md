# Kigaketto Tsudoi

[English](README.md) | [日本語](README.ja.md)

Thoughtful tools, in your pocket.

An offline toolbox that gathers ten small tools for Discord community
management, streaming, and creative work into one tabbed screen. It uses
no external CDN and makes no external requests: just open `index.html`.

## Quick start

1. Keep this folder together as-is (`index.html` loads `logic.js`, so use
   it as a folder).
2. Open `index.html` in your browser.
3. Switch tools with the tabs at the top.

## Included tools

| Tool | What it does |
| --- | --- |
| 🔐 Discord permission simulator | Computes view / send / manage and similar permissions from role permissions (checkboxes / bitfield) and channel overwrites (allow / deny). Administrators and the server owner bypass overwrites. |
| 🕐 Discord timestamp tag generator | Generates every `<t:...>` format (short time through relative time) from a date and time, ready to copy. |
| 🧩 Embed preview | Renders a Discord-style preview from form input or JSON input (including the webhook form `{ "embeds": [...] }`) and warns about character-limit overruns and similar issues. |
| 🎨 Role color contrast checker | Computes WCAG contrast ratios against light / dark / sidebar backgrounds and suggests alternative colors that meet AA. |
| 😀 Emoji and sticker inventory | Imports name / usage-count JSON or CSV and lists unused and rarely used items. Bot tokens are not handled. |
| 📣 Webhook canned messages | Saves templates in localStorage, previews them, and sends them to a webhook URL. The variables `{date}`, `{time}`, `{datetime}`, and `{server}` are available. All templates can be exported to a JSON file and imported back (with a count / name-conflict check and overwrite or save-under-a-new-name choice) for backup and migration. |
| 🎙️ Stream mute warning | A large status display with a manual indicator toggled by the `M` key. |
| 🖥️ Stream overlay generator | Generates and downloads standalone HTML for a clock, break timer, or countdown. Point an OBS browser source at it. |
| ✍️ Notation inconsistency checker | Detects candidates such as kanji that are usually written in kana, okurigana variants, ellipsis style, and unit notation. |
| 🔤 Font comparison | Previews sample text in multiple font names side by side. |

## Limitations

- The permission simulator covers 16 representative permissions only. It
  does not reproduce the merge order of overwrites across multiple roles
  (@everyone → roles → member).
- Emoji and sticker usage counts are not fetched automatically. Paste
  JSON / CSV exported from a bot or a counting tool.
- The stream mute warning is a manual indicator. It does not detect OBS
  or microphone state automatically.
- Font comparison only actually renders fonts installed on that device.
- The notation checker reports candidates. Some may be correct in
  context, so the final call is the writer's.
- The embed preview approximates Discord's appearance; Markdown is not
  reproduced completely.

## Privacy

- Input data is processed only inside the browser. The only external
  send is when you explicitly press the send button in the webhook
  canned-message tool.
- Webhook templates are saved in the browser's localStorage (key:
  `kigaketto-tsudoi:webhook-templates`). The webhook URL itself is not
  saved, and it is also excluded from exported template files and
  ignored on import. Export / import files are processed only inside
  the browser. The backup / migration idea was inspired by Discohook
  (https://github.com/discohook/discohook); no text, code, or assets
  were copied.
- A webhook URL is a secret: anyone who knows it can post to that
  channel. Do not use it on a shared PC.

## Development

The pure logic lives in `logic.js` and can be loaded from both the
browser and Node.

```sh
npm test
# or
node --test "test/*.test.js"
```

## License

MIT License (Copyright (c) 2026 Kigaketto). See `LICENSE` for details.
