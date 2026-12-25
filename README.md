# LexMet Token Usage Collector

词元用量（LexMet）本地采集器的公开审计源码。当前版本为 `0.5.2`，支持 Windows、macOS 和 Linux，读取 Codex、Claude Code、Hermes 及（启用时）Antigravity 的本地结构化 Token 计数，并每 1 小时向词元用量服务同步一次。

正式网站：<https://www.lexmet.com/>

设备连接：<https://lexmet.com/connect>

## 仓库范围

本仓库包含：

- `src/`：可读的采集器源码（主采集器、Antigravity 只读解析器与价格目录快照）。
- `install/`：macOS/Linux、Windows 安装器及 Windows 修复脚本模板。
- `release/`：当前网站实际提供的安装器、修复脚本、打包后采集器和 SHA-256 文件。
- `test/`：解析、去重、跨日统计、隐私投影、Antigravity 覆盖率/来源隔离、固定网络目标和安装器测试。
- `scripts/verify-release.mjs`：将本地构建、仓库发布文件与线上文件逐字节核对。

本仓库不包含网站前端、CloudBase 后端、数据库、微信配置、用户数据、生产凭据或任何真实设备令牌。

## 数据边界

采集器读取：

- `~/.codex/sessions/**/*.jsonl`
- `~/.codex/archived_sessions/**/*.jsonl`
- `~/.claude/projects/**/*.jsonl`
- `~/.hermes/logs/agent.log*` 及 `~/.hermes/state.db`（可选只读补充）
- 启用 Antigravity 时：以只读方式读取 `~/.gemini/{antigravity,antigravity-ide,antigravity-cli,antigravity-acp}/conversations`、`~/.config/antigravity/conversations` 或所选 T3 实例下 `antigravity-acp/conversations` 中的 SQLite 用量元数据（仅允许存储根目录外置迁移软链接且与其他实例隔离，不跟随 `conversations` 目录内部或跨实例符号链接），并可调用本机 `agy usage --json` 获取公开额度余量与重置时间
- 采集器自己的 `~/.token-usage/**`；Windows 对应 `%LOCALAPPDATA%\TokenUsage\**`

采集器只投影结构化 Token 计数、模型、不可逆哈希标识和时间字段。它不会上传提示词、模型回复、代码正文、文件正文、项目名、完整本机路径、API Key、Cookie、OAuth Token 或密码。

完整字段、写入位置和网络边界见 [PRIVACY.md](PRIVACY.md)。

## 固定网络目标

安装、修复及自动更新只使用以下发布地址

- `https://www.lexmet.com/collector/update.json`
- `https://www.lexmet.com/collector/install.sh`
- `https://www.lexmet.com/collector/install.ps1`
- `https://www.lexmet.com/collector/repair-antigravity.cmd`
- `https://www.lexmet.com/collector/token-usage-collector.mjs`
- `https://www.lexmet.com/collector/token-usage-collector.mjs.sha256`

配对、心跳与用量同步仅访问以下 API

- `https://api.lexmet.com/api/token/v1/devices/pair`
- `https://api.lexmet.com/api/token/v1/devices/heartbeat`
- `https://api.lexmet.com/api/token/v1/usage-events/batch`
- `https://api.lexmet.com/api/token/v1/usage-events/reconcile`
- `https://api.lexmet.com/api/token/v1/antigravity/events`

下载和业务请求都拒绝网络重定向，API 地址不能通过命令行参数或本地配置覆盖。价格目录在发布时打包进采集器，运行时不会访问 GitHub、sub2 或 LiteLLM。

家庭组主可以把 Google 家庭名单中的邮箱直接关联到已经加入的成员。只有组主可查看未关联名单与备注，已关联邮箱对本组成员可见。绑定不代表设备已通过登录核验，旧记录也不会因此变成已核验记录。组主可改绑、解绑，成员也可解除本人的关联。

0.4.8 为已配置 Google 成员名单的家庭组提供可选的自动匹配。成员在家庭页点击「同意共享并自动匹配」，无需输入邮箱。下次同步时，采集器仅在本机比对所选来源的登录邮箱。命中后发送本次授权与设备专属的匹配摘要，确认关联的完整邮箱会在组内显示。切换邮箱不会自动改绑。无法识别、名单外、重复关联或登录不符时暂停该设备的 Gemini 同步。成员可随时取消共享。

0.4.6 增加家庭用量对账。当时的版本按已选来源复查最近 7 天内可读的 Gemini 记录，补传缺失记录并标记计数冲突。家庭页关联 Google 邮箱后，设备可核对当前登录，发现不一致时暂停该来源。核对时的登录无法证明每次历史调用的账号。

0.4.6 及更早版本需要在原电脑上从官网修复升级一次，沿用原配对。0.4.7 起默认在已安装采集器的每次 `run --once` 结束时检查更新。验证官方 Ed25519 签名、版本、大小和 SHA-256 后，用本机 Node 检查语法和版本。仅替换验证通过的新版程序与校验文件，保留上一版，下次同步生效。不会重新配对、重设采集范围或改写定时任务。

macOS / Linux 可用 `~/.local/bin/token-usage auto-update off` 关闭。Windows 在 PowerShell 运行 `& "$env:LOCALAPPDATA\TokenUsage\app\token-usage.cmd" auto-update off`。将 `off` 换为 `on` 可开启，换为 `status` 可查看开关。

`0.4.5` 在 `0.4.4` 基础上允许将顶层 Antigravity 存储目录（如 `antigravity-acp` 或 `~/.gemini/antigravity`）通过软链接迁移至外置盘，同时保持跨账号与跨实例隔离、继续拒绝 `conversations` 内部或跨实例符号链接，并在外置盘未挂载时安全降级为 `partial`。

## 本地审计

要求 Node.js 18 或更新版本。

```bash
npm ci
npm run check
npm test
npm run verify:release
```

`verify:release` 会重新打包 `src/`，只规范化 esbuild 自动生成的依赖安装路径注释后与 `release/` 比较；`release/` 再与线上文件逐字节比较，同时核对安装器、修复脚本和 SHA-256。审计不需要配对码，也不会调用配对或上传 API。

## 安装

请从 <https://lexmet.com/connect> 登录并生成 10 分钟有效的一次性配对码。网站提供经过 SHA-256 校验的完整命令。不要从 issue、聊天记录或第三方页面复制固定安装命令。

## 安全报告

安全问题请先按 [SECURITY.md](SECURITY.md) 私下报告，不要在公开 issue 中粘贴配对码、设备令牌、本机路径、日志或账号凭据。

## 许可证

本仓库用于公开安全和隐私审计，不代表开放商用授权。详见 [LICENSE](LICENSE) 和 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

### 0.5.1 旧会话补采

- 个人多工具采集读取 Antigravity 会话数据库和同目录下的 SQLite 备份（`.bak`、`.backup`、`.old`）。按调用去重，读取 WAL 中已提交的计量。
- 对同名库两张计量表均为空、文件和库都超过 31 天、无待处理日志且还有其他可用 CLI 计量的旧档，单独保留历史缺口提示。每次同步重查，出现可验证计量后补采。不会用文件大小或时间估算用量。
- 运行 `status` 或 `preview --personal` 可见旧档提示。本机 `status.json` 中 `ok` 表示本次同步状态，`personal.historyComplete` 为 false 表示仍有已知缺口。异常分类和数量仅保存在本机。孤立旧文件、损坏数据库和缺失调用时间仍报告失败。

### 0.5.0 个人多工具采集

在官网连接页展开「安装选项」，勾选「开启个人多工具统计」。已有配对从 `token-usage personal on` 开启，`personal off` 关闭，`personal status` 查询。自动升级保留旧设置。可先用 `token-usage preview --personal` 离线预览。建议安装 Node.js 24 或更新版本，以读取 SQLite 和 Zstandard。

除原有三项外，个人统计支持本机各配置的 Antigravity、Gemini CLI、OpenCode、OpenClaw、WorkBuddy、CodeBuddy、DeepSeek Harness、Devin、pi 和 Cola。直接读取当前系统用户下可用的原始用量文件。相同日期、设备和工具的旧归档与直采汇总不会相加。已轮转且无归档的文件、未记录计数的调用及设备以外的使用无法凭空还原。家庭额度仍由单独启用的 Antigravity 路径和账号范围决定。

### 0.4.9 个人统计校正

支持 Codex 活跃及归档目录的 .jsonl.zst。读取压缩日志需支持 Zstandard 的 Node.js（建议 Node 24 或更新版本）。解压异常、目录未成功读取或清单校验失败时保留上一次同步进度。普通同步按需使用 gzip 传输，检查服务端返回的清单摘要、条数与 Token 总量。历史文件轮转后仍保留已经入库的记录。

家庭额度继续按用户授权的 Antigravity 来源独立核算。公开采集器不读取 Vibe 账号、配置或凭据。

### 0.5.2 家庭历史自动补采

- 升级后的首次同步及后续同步都会核验授权范围内的本机可读记录。用成员统计起点、指定设备起点、本机配置与切号保护时间中最晚的一项作为下限。没有家庭统计起点时仍按最近 31 天处理。
- 每批核验最多 500 条调用摘要，仅上传缺失记录，每批最多 100 条，写入后再次核验。中断后下次同步会重查，已有冲突会保留云端记录并提示。
- 每条调用按原始时间归入对应期间。重置前的记录不计入当前额度。缺少正式响应标识、可信调用时间或本机原始计量的部分无法恢复。
