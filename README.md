# Fake Typing

A Valenced plugin for Discord mobile that adds a keyboard button to the chat bar.
Tapping it starts a repeating typing indicator for the current channel without
putting any text in the message box. Tap it again to stop.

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
https://maltsoup.github.io/valenced-fake-typing/pool/dev.maltsoup.fake-typing@1.1.0.zip
```

Then open **Settings > Valenced > Plugins**, tap the gear, open **Advanced**,
choose **Install from file**, and select the ZIP. Sideloaded plugins do not
receive repository updates.

## Usage

Open a channel and tap the keyboard icon in the chat bar, next to the emoji
button.

- The first tap starts the loop and sends a typing request right away.
- While the loop is active, the button shows a small green dot.
- Tap the button again to stop the loop and clear the indicator.
- The loop also stops if you switch channels.
- Disabling or stopping the plugin cancels the loop.

## Settings

Open **Settings > Valenced > Plugins > Fake Typing** to configure:

- **Repeat every** — how often to send a typing request, from 5 to 20 seconds
  (default 8). Discord typing indicators expire after about 10 seconds, so
  longer intervals can leave short gaps.
- **Status notifications** — show a toast when the loop starts or stops.
  Errors are always shown.

## How it works

- Patches Discord's `ChatInputRightActions` component to insert a
  `ChatInputActionButton`.
- On press, gets the active channel from `SelectedChannelStore`.
- Starts a timer that calls Discord's own `startTyping(channelId)` action at
  the configured interval.
- Calls `stopTyping(channelId)` when the loop is stopped.
- Stops automatically if the selected channel changes or a request fails.

No message content is created or sent.

## Development

The plugin source is in `plugins/fake-typing/js/index.tsx` and its settings page
is in `plugins/fake-typing/js/settings.tsx`.

```sh
bun install
bun run build
```

Packaging and publishing:

```sh
# Copy manifest.json + build/js/index.js into a ZIP named <id>@<version>.zip
# under docs/pool/, then regenerate the index:
bun run generate-index
```

The static repository is published from the `docs/` folder with GitHub Pages.
