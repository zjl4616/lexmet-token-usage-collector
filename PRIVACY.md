# 数据与隐私边界

## 本地读取

采集器扫描 Codex 活跃/归档会话、Claude Code 的 JSONL 日志与 Hermes 结构化调用日志（`state.db` 仅作轮转补充）。流式解析器只保留允许的 Token、模型、时间、会话关系和任务边界字段；未知正文不会写入状态文件或上传。

启用 Antigravity 后，采集器通过 Node.js `node:sqlite` 或本机 `sqlite3`（只读模式、`query_only=ON`、`trusted_schema=OFF`）读取选定桌面端/CLI 或单个 T3 实例对话库中的模型、起止时间与 Token 计数，不读取对话正文，仅允许已隔离的顶层存储目录迁移软链接，不跟随 `conversations` 内部或跨实例符号链接。本机已登录支持 `agy usage --json` 的 CLI 时，随心跳上报官方返回的额度分组、窗口、剩余比例与重置时间，不读取或上传 Google 登录凭据。

采集器为查找并打开日志，可以在进程内短暂持有完整文件路径。状态文件只保存来源标识和相对路径的 SHA-256（以及 Antigravity 同步响应哈希指纹），不保存或上传完整路径。

## 配对请求

配对时发送：

- 一次性 `pairCode`
- 随机 `deviceId`
- `deviceName`，默认为本机主机名
- `platform`，包含系统和架构
- `collectorVersion`

服务端返回的 `deviceToken` 只保存在采集器配置目录，用作固定上传接口的 Bearer 凭据。

## 设备心跳

每次后台检查发送一次设备心跳。Bearer 凭据仍仅为本服务的 `deviceToken`，请求体包含 `collectorVersion` 及（启用 Antigravity 时）`antigravityStatus`（扫描覆盖计数、最近状态与当日汇总数）、`antigravityScannedAt` 与公开 `antigravityQuota` 窗口；不包含提示词、项目、路径或日志内容。

## 用量事件

每条事件仅包含：

- SHA-256 派生的 `eventId`
- `provider`、`source`、`model`
- `pricingTier`、`startedAt`、`endedAt`
- `inputTokens`、`outputTokens`
- `cacheReadTokens`、`cacheWriteTokens`
- `cacheWrite5mTokens`、`cacheWrite1hTokens`
- `reasoningTokens`、`totalTokens`
- `estimatedCostMicros`、`currency`、`pricingVersion`
- `confidence`、`collectorVersion`
- 完整清单的事件数量与 SHA-256（`reconcile`）

## 明确不上传

- 提示词、模型回复和代码正文
- 文件正文、项目名和完整本机路径
- Codex、Claude、Antigravity 或其他服务的 API Key
- Cookie、OAuth Token、密码和账号额度凭据
- 本服务设备令牌之外的任何凭据

## 本地写入

macOS/Linux 默认写入 `~/.token-usage/`，Windows 默认写入 `%LOCALAPPDATA%\TokenUsage\`（含后台任务脚本 `run.cmd` 与 ASCII JScript 静默启动包装 `run-hidden.js`）。后台任务每 1 小时运行一次，仅创建或更新采集器自己的 LaunchAgent、systemd user timer 或 Windows 计划任务（Windows 通过 `wscript.exe //B //NoLogo //E:JScript` 静默调用 `run-hidden.js` 启动 `run.cmd`，不弹出控制台黑框）。
