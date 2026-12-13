# dsh-system-monitor

DeepSeek Harness 的左侧栏系统监控：用一个页面回答「这台机器现在怎么样」。

三个仪表盘（CPU / 内存 / 存储）各带最近几分钟的面积图，下面是每逻辑核心占用条、主机信息、
所有块设备挂载卷、常驻内存最高的五个进程。Host 每 2 秒采样一次进 90 点环形缓冲
（约 3 分钟），历史只存在内存里，不落盘、不出站。

![preview](docs/preview.svg)

## 安装

需要 **DSH ≥ 0.2.2**、**Node ≥ 22.19**、**web profile**。

```bash
# 方式一：本仓目录（开发时最方便，改代码重启 Harness 即生效）
dsh plugin --profile web add link:$PWD

# 方式二：Release 里的 tgz
dsh plugin --profile web add ./dsh-system-monitor-1.0.0.tgz

# 方式三：界面 —— Plugins → Add plugin → 选这个目录
```

装完必须把包名登记进 profile 的启动栈，否则装进去了但不激活：

```bash
node -e '
  const { readFileSync, writeFileSync } = require("node:fs")
  const file = process.env.DSH_HOME + "/profiles/web/package.json"
  const doc = JSON.parse(readFileSync(file, "utf8"))
  doc.dsh ??= {}; doc.dsh.profile ??= {}
  const list = doc.dsh.profile.bundles ??= []
  if (!list.includes("dsh-system-monitor")) list.push("dsh-system-monitor")
  writeFileSync(file, JSON.stringify(doc, null, 2) + "\n")
'
```

然后**重启 Harness**（替换已安装的包不会加载新的模块代际），刷新页面。

装完之后侧栏出现「系统监控」图标。卸载：

```bash
dsh plugin --profile web remove dsh-system-monitor
```

## 版本与在线更新

装好之后，页面底部有一块「版本与更新」：

| 能力 | 说明 |
|---|---|
| 看当前版本 | 直接读 `package.json`，页面显示 `v1.1.0` 这样的标签 |
| 检查更新 | 点一次才请求 `https://api.github.com/repos/cocodux/cocodux-DSHPurge-system-monitor-plugin/releases/latest`，结果缓存 10 分钟 |
| 一键更新 | 有新版时出现按钮：下载该发行版的 tgz → `dsh plugin add <本地 tgz>` → 提示重启 |

**更新完必须重启 Harness**。替换已安装的包不会加载新的模块代际，页面刷新只是换前端。

装更新的约束（都在 Host 里硬校验，不是提示）：

- 只认 `cocodux/cocodux-DSHPurge-system-monitor-plugin` 这一个仓库的发行版；
- 资产名必须匹配 `dsh-system-monitor-<x.y.z>.tgz`；
- 资产地址必须是 `https://github.com/dsh-system-monitor/releases/download/…`，别的域名或别的仓库一律拒装；
- 安装只跑一条固定命令，不拼 shell，不碰 profile 文件。

**API 限额怎么办**：GitHub 匿名 API 只有 60 次/小时。用完时插件自动改用
`https://github.com/<repo>/releases/latest` 的 302 重定向（不占配额）确定版本，再按命名规则构造
资产地址探测。想走认证额度（5000 次/小时），把 `GH_TOKEN` 放进 Host 环境即可。

页面之外也能更新：

```bash
dsh plugin --profile web add https://github.com/cocodux/cocodux-DSHPurge-system-monitor-plugin/releases/latest/download/dsh-system-monitor-<version>.tgz
```

## 兼容性

| 项 | 值 |
|---|---|
| DSH | `>=0.2.2-rc.1 <0.3.0`（`package.json` 的 `dsh.compatibility`） |
| profile | `web`（`dsh.client.platform: "web"`） |
| Node | `>=22.19.0` |
| 第三方依赖 | 无 |

**在别的 DSH 上要注意的**：

- 侧栏入口挂在 `sidebar.panellist` + `main` 两个标准槽位上，TUI / desktop profile 里不会出现；
- Host 半 `inject: ['webServer']`，profile 里没有 web server 服务时插件不激活；
- 指标全部来自 `os`、`/proc`、`statfs`，非 Linux 平台答不上来的项返回 `null`，页面照常显示其余部分；
- 不读也不写任何会话数据，因此不依赖 `DSH_HOME`。

## 它怎么读这台机器

| 指标 | 来源 | 频率 |
|---|---|---|
| CPU | `os.cpus()` 累计 tick 差值，整体 + 每核 | 每 tick |
| 内存 | `/proc/meminfo`（`MemTotal`、`MemAvailable`、swap），非 Linux 退到 `os.totalmem()`/`os.freemem()` | 每 tick |
| 挂载卷 | `/proc/mounts` 里 `/dev/*` 且非伪文件系统，按设备去重，`statfs` 取用量 | 每 15 tick |
| 进程 | `/proc/<pid>/statm` + `comm`，按常驻页排序取前 5，`cmdline` 命名 | 每 5 tick |
| 系统名 | `/etc/os-release` 的 `PRETTY_NAME`，只读一次 | 启动时 |

第一次读 CPU 没有差值，采样器会在 120 ms 后补读一次，避免首个点为空。

存储仪表盘取**最满的那个卷**而不是字节加权合计——合计看起来宽松、某块分区却快满，是更常见的真实故障。

## 路由

`GET /api/system-monitor/snapshot` —— 当前值加三段历史窗口。它经过 composition 的
`connection.requestRejection`（Host/Origin + 浏览器认证 cookie），和官方路由同一道栅栏，
不是开放端点。

## 文件

| 文件 | 角色 |
|---|---|
| `index.js` | Host 半：采样器 + `/api/system-monitor/snapshot` |
| `client.js` | Client 半：侧栏图标与 `main` 面板 |
| `cordis.patch.yml` | 往启动栈里插 `system-monitor` 行 |
| `locale/{en,zh}.json` | 插件管理里的标题、描述、详情入口 |
| `docs/` | 详情文档与特性图 |
| `icon.svg` | 侧栏与插件管理图标 |

## 许可

MIT，见 [LICENSE](LICENSE)。
