# LexMet Token Usage Collector

词元用量（LexMet）本地采集器的公开审计源码。当前版本为 `0.3.8`，支持 Windows、macOS 和 Linux，读取 Codex 与 Claude Code 的本地结构化 Token 计数，并每 30 分钟向词元用量服务同步一次。

正式网站：<https://www.lexmet.com/>

设备连接：<https://lexmet.com/connect>

## 仓库范围

本仓库包含：

- `src/`：可读的采集器源码。
- `install/`：macOS/Linux 与 Windows 安装器模板。
- `release/`：当前网站实际提供的安装器、打包后采集器和 SHA-256 文件。
- `test/`：解析、去重、跨日统计、隐私投影、固定网络目标和安装器测试。
- `scripts/verify-release.mjs`：将本地构建、仓库发布文件与线上文件逐字节核对。

本仓库不包含网站前端、CloudBase 后端、数据库、微信配置、用户数据、生产凭据或任何真实设备令牌。

## 数据边界

采集器读取：

- `~/.codex/sessions/**/*.jsonl`
- `~/.codex/archived_sessions/**/*.jsonl`
- `~/.claude/projects/**/*.jsonl`
- 采集器自己的 `~/.token-usage/**`；Windows 对应 `%LOCALAPPDATA%\TokenUsage\**`

采集器只投影结构化 Token 计数、模型和时间字段。它不会上传提示词、模型回复、代码正文、文件正文、项目名、完整本机路径、API Key、Cookie、OAuth Token 或密码。

完整字段、写入位置和网络边界见 [PRIVACY.md](PRIVACY.md)。

## 固定网络目标

安装器只从以下地址下载发布文件：

- `https://www.lexmet.com/collector/install.sh`
- `https://www.lexmet.com/collector/install.ps1`
- `https://www.lexmet.com/collector/token-usage-collector.mjs`
- `https://www.lexmet.com/collector/token-usage-collector.mjs.sha256`

采集器运行时只访问：

- `https://api.lexmet.com/api/token/v1/devices/pair`
- `https://api.lexmet.com/api/token/v1/devices/heartbeat`
- `https://api.lexmet.com/api/token/v1/usage-events/batch`
- `https://api.lexmet.com/api/token/v1/usage-events/reconcile`

下载和业务请求都拒绝网络重定向，API 地址不能通过命令行参数或本地配置覆盖。价格目录在发布时打包进采集器，运行时不会访问 GitHub、sub2 或 LiteLLM。

`0.3.8` 延续 `0.3.7` 的准确性规则，并新增独立设备心跳。心跳请求只包含 `collectorVersion`，不包含 Token 事件或日志内容。采集器只采用第一条 Codex 会话元数据，同一 `sessionId` 只选择最完整物理分卷，并通过 Token 载荷指纹和任务边界排除子代理与 fork 复制的父会话历史。累计计数为正且未增长时，不会重复累计 `last_token_usage`。

## 本地审计

要求 Node.js 18 或更新版本。

```bash
npm ci
npm run check
npm test
npm run verify:release
```

`verify:release` 会重新打包 `src/`，只规范化 esbuild 自动生成的依赖安装路径注释后与 `release/` 比较；`release/` 再与线上文件逐字节比较，同时核对安装器和 SHA-256。审计不需要配对码，也不会调用配对或上传 API。

## 安装

请从 <https://lexmet.com/connect> 登录并生成 10 分钟有效的一次性配对码。网站提供经过 SHA-256 校验的完整命令。不要从 issue、聊天记录或第三方页面复制固定安装命令。

## 安全报告

安全问题请先按 [SECURITY.md](SECURITY.md) 私下报告，不要在公开 issue 中粘贴配对码、设备令牌、本机路径、日志或账号凭据。

## 许可证

本仓库用于公开安全和隐私审计，不代表开放商用授权。详见 [LICENSE](LICENSE) 和 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。
