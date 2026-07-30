# 数据与隐私边界

## 本地读取

采集器扫描 Codex 活跃/归档会话与 Claude Code 的 JSONL 日志。流式解析器只保留允许的 Token、模型、时间、会话关系和任务边界字段；未知正文不会写入状态文件或上传。

采集器为查找并打开日志，可以在进程内短暂持有完整文件路径。状态文件只保存来源标识和相对路径的 SHA-256，不保存或上传完整路径。

## 配对请求

配对时发送：

- 一次性 `pairCode`
- 随机 `deviceId`
- `deviceName`，默认为本机主机名
- `platform`，包含系统和架构
- `collectorVersion`

服务端返回的 `deviceToken` 只保存在采集器配置目录，用作固定上传接口的 Bearer 凭据。

## 设备心跳

每次后台检查发送一次设备心跳。Bearer 凭据仍仅为本服务的 `deviceToken`，请求体只包含 `collectorVersion`；不包含 Token 数量、模型、项目、路径或日志内容。

## 用量事件

每条事件仅包含：

- SHA-256 派生的 `eventId`
- `provider`、`source`、`model`
- `startedAt`、`endedAt`
- `inputTokens`、`outputTokens`
- `cacheReadTokens`、`cacheWriteTokens`
- `cacheWrite5mTokens`、`cacheWrite1hTokens`
- `reasoningTokens`、`totalTokens`
- `estimatedCostMicros`、`currency`、`pricingVersion`
- `confidence`、`collectorVersion`
- 完整清单的事件数量与 SHA-256

## 明确不上传

- 提示词、模型回复和代码正文
- 文件正文、项目名和完整本机路径
- Codex、Claude 或其他服务的 API Key
- Cookie、OAuth Token、密码和账号额度凭据
- 本服务设备令牌之外的任何凭据

## 本地写入

macOS/Linux 默认写入 `~/.token-usage/`，Windows 默认写入 `%LOCALAPPDATA%\TokenUsage\`。后台任务仅创建或更新采集器自己的 LaunchAgent、systemd user timer 或 Windows 计划任务。
