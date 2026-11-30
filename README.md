<p align="center">
  <img src="src/icon.png" alt="DL Translate logo" width="128" height="128">
</p>

# DL Translate for Bob

[简体中文](README_CN.md)

Translate selected or typed text with DL directly in Bob. The plugin requires Bob 1.21.0 or later and works without an API key or a local server. It supports automatic source language detection, Simplified and Traditional Chinese, and multiline text.

## Install

1. Double-click the `dl-translate-*.bobplugin` package. If you built it locally, find it in `dist/`.
2. In Bob, open **Preferences → Translation → Services**. Under **Text Translation**, click `+`, select **DL Translate**, then enable and save the service.
3. Select or type text to translate it.

Set **每段最大长度** in the DL Translate service settings to choose a split length from 2 to 1,500 UTF-16 code units. The default is 1,500. Longer text is split at sentence boundaries when possible and joined while preserving line breaks at the split points.

Each plugin instance sends one request at a time. In the service settings, **请求间隔（秒）** sets the minimum time between request starts, from 0 to 10 seconds (default 1). At 0, the plugin sends requests in order with no extra wait. **默认冷却时间（秒）** sets the wait after a `429` or `529` when the server supplies no valid `Retry-After`, from 1 to 3,600 seconds (default 30).

The plugin uses DL's `oneshot-free` endpoint, which is outside the public developer API and may change. Errors show the HTTP status and DL error code when available. The plugin distinguishes rate limits from exhausted quotas.

## Build locally

On macOS, run `sh scripts/build.sh` from the repository root. The script writes the package to `dist/` and prints its full path. The plugin has no JavaScript dependencies.

For each release, set the version in `src/info.json` before building. Add the final download URL, package SHA-256, minimum Bob version, and release timestamp to [`appcast.json`](appcast.json), with the newest entry first.

## Contributing and acknowledgments

Issues and pull requests are welcome. When reporting a bug, include your Bob and plugin versions and the steps to reproduce it.

Thanks to akl7777777 for the [original plugin](https://github.com/akl7777777/bob-plugin-akl-deepl-free-translate) and to Dark15 for adapting it to the `oneshot-free` endpoint in [PR #26](https://github.com/akl7777777/bob-plugin-akl-deepl-free-translate/pull/26). This implementation follows the [Bob plugin development guide](https://bobtranslate.com/plugin/).

## License

Released under the [MIT License](LICENSE).
