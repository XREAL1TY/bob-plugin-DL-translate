# AGENTS.md

## Plugin behavior

- Use documented Bob APIs and keep the plugin dependency-free in Bob's JavaScriptCore runtime. Set `minBobVersion` to match the newest API used.
- Keep the plugin `identifier` stable across releases unless a change is requested.
- Use `DL` in user-facing text. Keep `README.md` and `README_CN.md` in sync when behavior or installation changes.
- Keep `maxChunkLength` between 2 and 1,500 UTF-16 code units, defaulting to 1,500. Prefer sentence boundaries, keep surrogate pairs intact, and preserve whitespace at split points.
- Send one request at a time per plugin instance. `requestIntervalSeconds` spaces request starts and defaults to 1. For `429` and `529`, honor `Retry-After` or use `fallbackCooldownSeconds`, which defaults to 30. Stop pending chunks on cancellation.

## Build and release

- After runtime or packaging changes, run `sh scripts/build.sh` on macOS. Check that `info.json`, `main.js`, `icon.png`, and `LICENSE` are at the archive root. Keep `dist/` out of Git.
- Set the version in `src/info.json` before building. Tag the matching source commit as `v<version>` and upload the verified `.bobplugin` to GitHub Releases.
- Once the package is publicly downloadable, update `appcast.json` with its URL, SHA-256, version, minimum Bob version, release notes, and release time in Unix milliseconds. Keep the newest entry first and include only packages that match the feed's identifier. Verify the public feed and package after pushing.
- Make atomic commits with English Conventional Commit subjects, such as `fix(translate): handle invalid responses`.

## References

- [Bob plugin development guide](https://bobtranslate.com/plugin/)
- [Bob publishing and update feed guide](https://bobtranslate.com/plugin/quickstart/publish.html)
- [Original plugin repository](https://github.com/akl7777777/bob-plugin-akl-deepl-free-translate)
- [`oneshot-free` endpoint migration (PR #26)](https://github.com/akl7777777/bob-plugin-akl-deepl-free-translate/pull/26)
