# 数据与隐私边界

## 本地读取

采集器扫描 Codex 活跃/归档会话、Claude Code 的 JSONL 日志与 Hermes 结构化调用日志（`state.db` 仅作轮转补充）。流式解析器只保留允许的 Token、模型、时间、会话关系和任务边界字段；未知正文不会写入状态文件或上传。

开启个人多工具统计后，额外读取当前系统用户下所有本机 Antigravity 配置的使用记录，以及 Gemini CLI、OpenCode、OpenClaw、WorkBuddy、CodeBuddy、DeepSeek Harness、Devin、pi 和 Cola 本地用量日志和数据库。程序在本地解析并去重，仅向个人用量接口发送工具、模型、日期和计价档位对应的用量统计。缺少文件或权限时结果可能不完整。此选项不授权上传家庭额度或变更家庭设备范围。

启用家庭 Antigravity 后，采集器通过 Node.js `node:sqlite` 或本机 `sqlite3`（只读模式、`query_only=ON`、`trusted_schema=OFF`）读取选定桌面端/CLI 或单个 T3 实例对话库中的模型、起止时间与 Token 计数，不读取对话正文，仅允许已隔离的顶层存储目录迁移软链接，不跟随 `conversations` 内部或跨实例符号链接。本机已登录支持 `agy usage --json` 的 CLI 时，随心跳上报官方返回的额度分组、窗口、剩余比例与重置时间，不向 LexMet 上传 Google 登录凭据。

家庭页支持组主从 Google 家庭名单直接绑定已加入的成员，也支持成员本人登记或一键同意自动匹配。已关联邮箱对本家庭成员显示，未关联的候选名单与组主备注仅组主可查看。组主可改绑或解绑，成员也可解除本人关联。邮箱关联本身不能证明设备或历史请求使用了该账号。自动匹配需本人在网页开启，采集器通过固定心跳地址发送 accountMatchVersion，获得与本次授权及设备有关的名单摘要。仅在命中时回传 accountMatch（授权标识和匹配摘要），不发送本机读到的完整邮箱或未命中邮箱的摘要。自动匹配无法识别、名单外、账号冲突或换号时，该设备暂停 Gemini 同步。可随时在家庭页关闭并解除关联。取消后旧请求失效。

启用家庭邮箱核对后，采集器在本地将所选来源的 id_token_email 与服务端下发的绑定摘要比对，仅上报随机绑定标识和核对结果。无法识别的来源显示待确认。检测到账号不符会暂停同步，在 antigravity-account-guard.json 记录设备标识和暂停状态或恢复时间，避免换号区间混入回补。

选定 T3 实例查询额度时，采集器会将所选实例的登录文件复制至隔离的临时目录供官方 CLI 查询，结束后清理。显式配置的 Linux 双来源模式还会通过本机密钥环核对 CLI 的统一登录。不会将这些文件、Google 凭据或从中读取的邮箱发给 LexMet。

采集器为查找并打开日志，可以在进程内短暂持有完整文件路径。状态文件保存用量汇总、来源标识、相对路径和配对凭据的散列以及 Antigravity 同步响应哈希指纹，不保存或上传完整路径。

## 配对请求

配对时发送：

- 一次性 `pairCode`
- 随机 `deviceId`
- `deviceName`，默认为本机主机名
- `platform`，包含系统和架构
- `collectorVersion`

服务端返回的 `deviceToken` 只保存在采集器配置目录，用作固定上传接口的 Bearer 凭据。

## 设备心跳

启用 Antigravity 时，通过心跳接口预检账号绑定与对账范围，完成后发送设备心跳。家庭组对账通过原有用量接口发送响应标识与时间、模型、计数的 SHA-256 摘要，每批最多 500 条。家庭补采会回传服务器给出的成员统计起点 `historySince`，使用已选来源并遵守设备与账号保护时间，只补传这个范围内缺失的调用。心跳包含对账结果、来源类别和可选的账号核对结果。Bearer 凭据仍仅为本服务的 `deviceToken`，请求体包含 `collectorVersion` 及（启用 Antigravity 时）`antigravityStatus`（扫描覆盖计数、最近状态与当日汇总数）、`antigravityScannedAt` 与公开 `antigravityQuota` 窗口；不包含提示词、项目、路径或日志内容。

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

## 自动升级

0.4.7 起，已安装的采集器默认在每次同步任务结束时向 https://www.lexmet.com/collector/update.json 发起无凭据的 GET 请求。仅在签名有效且版本更高时从 https://www.lexmet.com/collector/token-usage-collector.mjs 下载。两次请求都禁止重定向，不发送设备标识、登录信息或用量。官网可见常规网络连接信息。仅在采集器 app 目录内暂存、备份和替换程序与校验文件。用 auto-update off 可关闭，设置保存在专用数据目录的 auto-update.disabled 中。
