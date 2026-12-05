# Fake Typing

A Valenced plugin for Discord mobile that adds a keyboard button to the chat bar.
Tapping it sends a real typing indicator request for the current channel without
putting any text in the message box.

## Install from the repository (recommended)

1. Open **Settings > Valenced > Plugins** and tap the gear near the header.
2. Tap **Add repository** and enter:

   ```
   https://maltsoup.github.io/valenced-fake-typing/index.json
   ```

3. Open **Browse Plugins**, install **Fake Typing**, then enable it in the
   plugin list.

Valenced will check this repository for future updates.

## Install a ZIP directly

Download:

```
https://maltsoup.github.io/valenced-fake-typing/pool/dev.maltsoup.fake-typing@1.0.0.zip
```

Then open **Settings > Valenced > Plugins**, tap the gear, open **Advanced**,
choose **Install from file**, and select the ZIP. Sideloaded plugins do not
receive repository updates.

## Usage

Open a channel and tap the keyboard icon in the chat bar, next to the emoji
button.

The typing indicator expires after about 10 seconds. Tap the button again to
send another one. A 3-second guard prevents accidental double taps.

## How it works

- Patches Discord's `ChatInputRightActions` component to insert a
  `ChatInputActionButton`.
- On press, gets the active channel from `SelectedChannelStore`.
- Calls Discord's own `startTyping(channelId)` action, which performs the same
  request the client sends when you begin typing.
- Shows a toast for success, cooldown, or failure.

No message content is created or sent.

## Development

The plugin source is in `plugins/fake-typing/js/index.tsx`.

```sh
bun install
bun run build
```

Packaging and publishing:

```sh
# Copy manifest.json + build/js/index.js into a ZIP named <id>@<version>.zip
# under docs/pool/, then regenerate the index:
bunx valenced-plugin generate-index \
  --dist docs/pool \
  --base-url https://maltsoup.github.io/valenced-fake-typing/pool \
  --out docs/index.json
```

The static repository is published from the `docs/` folder with GitHub Pages.
