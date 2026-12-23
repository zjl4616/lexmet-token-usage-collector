# Security Policy

## Reporting

请将安全与隐私问题发送至 `zjl4616@qq.com`。请提供受影响版本、复现步骤、预期与实际行为，以及不包含真实凭据的最小证据。

不要在公开 issue 中提交：

- 一次性配对码或设备令牌
- API Key、Cookie、OAuth Token 或密码
- 真实 Codex/Claude 日志
- 完整用户名、本机路径或其他个人信息

## Review Targets

优先审查以下边界：

- `src/token-usage-collector.mjs` 的流式字段投影
- 固定配对与上传 URL
- 自动升级使用内置 Ed25519 公钥，签名绑定固定程序名、版本、字节数和 SHA-256。下载地址只在程序内指定。旧版、未知字段、签名错误、字节数或摘要不符的候选文件不会执行。通过语法及版本检查后在同目录替换文件，原程序保留为 token-usage-collector.mjs.previous。
- `redirect: "error"` 和安装器重定向拒绝
- 状态文件的路径哈希最小化
- 同会话物理分卷选择与子代理/fork replay 排除
- 三个平台的后台任务定义
- `release/` 与线上文件的 SHA-256 一致性

本地遥测可以被设备所有者修改，因此词元用量数据适合个人统计和交流，不用于工资、奖励、结算、工作证明或合同计费。
