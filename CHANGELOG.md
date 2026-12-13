# 变更记录

## [1.1.0] — 2026-12-14

### 新增

- **版本与在线更新**：页面底部新增一块「版本与更新」，显示当前版本，点「检查更新」比对
  GitHub 最新发行版（10 分钟缓存，不点不发请求），有新版时出现「更新到 v…」按钮。
- Host 三条新路由：`GET /api/{ns}/version`、`GET /api/{ns}/update/check`、
  `POST /api/{ns}/update/apply`。全部经过 composition 的 `connection.requestRejection`，
  `apply` 还要求 `accept: application/json`，普通浏览器导航无法触发安装。
- 更新只走一条窄路：白名单仓库 + 资产名模式 + 固定命令 `dsh plugin add <本地 tgz>`；
  资产地址必须落在本仓库的 `releases/download/` 下，其他主机或别的仓库一律拒装。
  下载到 `$DSH_HOME/{ns}/updates/`，算 SHA-256，安装后返回「需要重启」。
- `tests/update-test.mjs`：20 项离线断言（SemVer 优先级、发行版解析、外来资产拒绝、
  网络失败降级、下载失败不残留）。

### 说明

- 更新不自动替换 `node_modules`：交给 `dsh plugin add`，装完需要重启 Harness 才生效。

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
