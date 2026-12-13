# 变更记录

## [1.0.0] — 2026-12-14

首次作为独立项目发布（从 cocodux-DSHPurge 主体拆出）。

- Host 半：每 2 秒采样进 90 点环形缓冲——CPU 整体与每核、`/proc/meminfo` 内存、
  `/proc/mounts` 挂载卷（`statfs` 用量）、Top 5 常驻进程、`/etc/os-release` 系统名。
  非 Linux 平台自动降级为 `null`，不落盘、不出站。
- Client 半：左侧栏 `sidebar.panellist` 入口 + `main` 面板；三个仪表盘各带历史面积图、
  每核占用条、主机信息、挂载卷列表、Top 5 进程；标签页隐藏时停止轮询。
- `GET /api/system-monitor/snapshot`，经过 composition 的 `connection.requestRejection`。
- `package.json` 增加 `dsh.compatibility`（DSH 范围与 `profiles: ["web"]`）与 `repository`，
  去掉 `private`，可单独 `npm pack` / 单独发布。
- 自带 en/zh locale、图标、图文详情。
