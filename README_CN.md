<p align="center">
  <img src="src/icon.png" alt="DL Translate logo" width="128" height="128">
</p>

# Bob 的 DL 翻译插件

[English](README.md)

在 Bob 中划词或输入文本，译文直接显示在翻译结果里。无需 API 密钥或本地服务，支持自动识别源语言、简繁中文和多行文本。需要 Bob 1.21.0 或更新版本。

## 安装

1. 双击 `dl-translate-*.bobplugin` 安装包。本地打包后可在 `dist/` 找到安装包。
2. 打开 Bob 的「偏好设置 → 翻译 → 服务」，在「文本翻译」里点 `+`，选择 **DL Translate**，启用并保存。
3. 划词或输入文本即可使用。

在 DL Translate 服务设置中，可以将「每段最大长度」设为 2 到 1,500 个 UTF-16 代码单元，默认 1,500。部分 emoji 占两个。长文本会优先按句末切分，拼接时保留切分处原有的换行。

同一个插件实例一次只发一个请求。「请求间隔（秒）」可设为 0 到 10，默认 1 秒。设为 0 时，请求仍逐个发送，但不额外等待。收到 `429` 或 `529` 后，优先遵守服务端的 `Retry-After`；没有有效值时使用「默认冷却时间（秒）」，可设为 1 到 3600，默认 30 秒。

插件使用 DL 的 `oneshot-free` 接口。该接口未列入公开开发者 API，可用性由 DL 决定。失败时会显示可用的 HTTP 状态和 DL 错误码，并区分限流与配额用尽。

## 本地打包

在 macOS 上运行 `sh scripts/build.sh`，脚本会在 `dist/` 生成安装包，并输出完整路径。插件没有 JavaScript 依赖。

发布新版时，先更新 `src/info.json` 中的版本号再打包。将最终下载地址、安装包的 SHA-256、最低 Bob 版本和发布时间戳写入 [`appcast.json`](appcast.json)，最新版本放在最前面。

## 贡献与致谢

欢迎提交 Issue 和 Pull Request。反馈问题时，请附上 Bob 和插件版本，以及复现步骤。

感谢 [akl7777777 的原版插件](https://github.com/akl7777777/bob-plugin-akl-deepl-free-translate) 提供实现参考，也感谢 Dark15 在 [PR #26](https://github.com/akl7777777/bob-plugin-akl-deepl-free-translate/pull/26) 中提供 `oneshot-free` 接口适配。插件实现参考了 [Bob 插件开发文档](https://bobtranslate.com/plugin/)。

## 开源许可

本项目采用 [MIT 许可证](LICENSE)。
