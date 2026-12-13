/**
 * Client half of the system monitor bundle.
 *
 * Left-sidebar entry: `sidebar.panellist` id `system-monitor`, whose page is the
 * `main` panel keyed `system-monitor`. The page reads this bundle's
 * /api/system-monitor/snapshot every sampling interval and draws three gauges
 * (CPU, memory, storage), each with an area chart of the Host's own history
 * window, plus per-core bars, host facts, disk mounts and the largest processes.
 *
 * Every colour comes from a Host theme token and every string from the Client
 * locale service.
 */
window.__ModuleLoader__.load({
  id: 'dsh-system-monitor',
  factory(require) {
    const React = require('react')
    const h = React.createElement

    const NS = 'dsh-system-monitor'
    const API = '/api/system-monitor'
    const FALLBACK_INTERVAL_MS = 2000
    /** A reading at or above these percentages is called out on the card. */
    const THRESHOLD = { warn: 70, danger: 90 }

    const en = {
      'panel.label': 'System monitor',
      'page.title': 'System monitor',
      'page.subtitle': 'Live load of the machine running this Harness: processor, memory and disks, each with the last few minutes of history.',
      'page.live': 'Refreshing every {seconds}s',
      'page.paused': 'Paused',
      'page.updated': 'Updated {time}',
      'page.pause': 'Pause',
      'page.resume': 'Resume',
      'page.refresh': 'Refresh now',
      'page.loading': 'Reading the machine…',
      'page.retry': 'Try again',
      'tone.ok': 'Normal',
      'tone.warn': 'High',
      'tone.danger': 'Critical',
      'tone.unknown': 'No reading',
      'card.cpu': 'Processor',
      'card.memory': 'Memory',
      'card.storage': 'Storage',
      'card.cpuHint': 'Busy share across {count} logical cores',
      'card.memoryHint': 'Physical memory in use',
      'card.storageHint': '{count} volumes, summed',
      'card.storageHintWorst': 'Fullest of {count} volumes: {path}',
      'stat.used': 'Used',
      'stat.total': 'Total',
      'stat.available': 'Available',
      'stat.cores': 'Cores',
      'stat.load': 'Load 1 min',
      'stat.load15': 'Load 15 min',
      'stat.swap': 'Swap',
      'stat.volumes': 'Volumes',
      'stat.worst': 'Fullest',
      'chart.range': '0–{top}% · {count} samples · about {span}',
      'chart.threshold': 'dashed line {value}%',
      'chart.empty': 'Collecting the first samples…',
      'cores.title': 'Per-core load',
      'cores.core': 'Core {index}',
      'facts.title': 'Host',
      'facts.hostname': 'Hostname',
      'facts.system': 'System',
      'facts.kernel': 'Kernel',
      'facts.arch': 'Architecture',
      'facts.cpuModel': 'Processor model',
      'facts.uptime': 'Uptime',
      'facts.load': 'Load average',
      'facts.node': 'Node',
      'facts.processes': 'Processes',
      'disks.title': 'Volumes',
      'disks.hint': 'Every device-backed mount on this machine.',
      'disks.free': '{size} free',
      'procs.title': 'Largest processes',
      'procs.hint': 'Ranked by resident memory.',
      'procs.name': 'Process',
      'procs.pid': 'PID',
      'procs.memory': 'RSS',
      'procs.empty': 'This platform does not expose a process table.',
      'duration.days': '{count}d',
      'duration.hours': '{count}h',
      'duration.minutes': '{count}m',
      'duration.seconds': '{count}s',
      'duration.lessThanMinute': 'under a minute',
      'err.network': 'The Host did not answer.',
      'err.generic': 'The reading failed.',
      'err.stale': 'No new reading',
      'upd.title': 'Version and updates',
      'upd.current': 'Installed',
      'upd.check': 'Check for updates',
      'upd.checking': 'Checking…',
      'upd.upToDate': 'Up to date',
      'upd.available': 'v{latest} is available',
      'upd.apply': 'Update to v{latest}',
      'upd.applying': 'Downloading and installing…',
      'upd.restart': 'Restart the Harness to load the new version.',
      'upd.installed': 'Installed v{version}. Restart the Harness to load it.',
      'upd.failed': 'The update did not complete.',
      'upd.checkedAt': 'last checked {when}',
      'upd.source': 'Releases',
      'upd.hint': 'Downloads this bundle\'s release archive and installs it into the profile with dsh plugin add.',
    }

    const zh = {
      'panel.label': '系统监控',
      'page.title': '系统监控',
      'page.subtitle': '当前运行本 Harness 的这台机器的实时状况：处理器、内存与磁盘，各自带最近几分钟的历史曲线。',
      'page.live': '每 {seconds} 秒刷新一次',
      'page.paused': '已暂停',
      'page.updated': '更新于 {time}',
      'page.pause': '暂停',
      'page.resume': '继续',
      'page.refresh': '立即刷新',
      'page.loading': '正在读取本机状态…',
      'page.retry': '重试',
      'tone.ok': '正常',
      'tone.warn': '偏高',
      'tone.danger': '告警',
      'tone.unknown': '读不到',
      'card.cpu': '处理器',
      'card.memory': '内存',
      'card.storage': '存储',
      'card.cpuHint': '{count} 个逻辑核心的平均占用',
      'card.memoryHint': '物理内存使用情况',
      'card.storageHint': '{count} 个卷的合计占用',
      'card.storageHintWorst': '{count} 个卷中最满的一个：{path}',
      'stat.used': '已用',
      'stat.total': '总量',
      'stat.available': '可用',
      'stat.cores': '核心',
      'stat.load': '1 分钟负载',
      'stat.load15': '15 分钟负载',
      'stat.swap': '交换区',
      'stat.volumes': '卷数',
      'stat.worst': '最满分区',
      'chart.range': '0–{top}% · {count} 个采样点 · 约 {span}',
      'chart.threshold': '虚线为 {value}%',
      'chart.empty': '正在采集最初的几个采样点…',
      'cores.title': '每核占用',
      'cores.core': '核心 {index}',
      'facts.title': '主机信息',
      'facts.hostname': '主机名',
      'facts.system': '系统',
      'facts.kernel': '内核',
      'facts.arch': '架构',
      'facts.cpuModel': '处理器型号',
      'facts.uptime': '运行时长',
      'facts.load': '平均负载',
      'facts.node': 'Node',
      'facts.processes': '进程数',
      'disks.title': '磁盘分区',
      'disks.hint': '本机所有由块设备挂载的卷。',
      'disks.free': '可用 {size}',
      'procs.title': '占用最高的进程',
      'procs.hint': '按常驻内存排序。',
      'procs.name': '进程',
      'procs.pid': 'PID',
      'procs.memory': '常驻内存',
      'procs.empty': '当前平台没有暴露进程表。',
      'duration.days': '{count} 天',
      'duration.hours': '{count} 小时',
      'duration.minutes': '{count} 分',
      'duration.seconds': '{count} 秒',
      'duration.lessThanMinute': '不到 1 分钟',
      'err.network': 'Host 没有响应。',
      'err.generic': '本次读取失败。',
      'err.stale': '没有新采样',
      'upd.title': '版本与更新',
      'upd.current': '已安装',
      'upd.check': '检查更新',
      'upd.checking': '检查中…',
      'upd.upToDate': '已是最新',
      'upd.available': '有新版 v{latest}',
      'upd.apply': '更新到 v{latest}',
      'upd.applying': '正在下载并安装…',
      'upd.restart': '重启 Harness 后新版本才生效。',
      'upd.installed': '已安装 v{version}，重启 Harness 后生效。',
      'upd.failed': '更新没有完成。',
      'upd.checkedAt': '上次检查 {when}',
      'upd.source': '发行版',
      'upd.hint': '下载本插件的发行归档，用 dsh plugin add 装进当前 profile。',
    }

    const css = `
.sm-page{box-sizing:border-box;height:100%;overflow:auto;padding:28px clamp(24px,4vw,48px) 44px;color:var(--dsw-alias-label-primary);font-size:13px;line-height:1.55}
.sm-wrap{max-width:1080px;margin:0 auto;display:flex;flex-direction:column;gap:16px}
.sm-head{display:flex;gap:14px;align-items:flex-start;justify-content:space-between;border-bottom:.5px solid var(--dsw-alias-border-l2);padding-bottom:14px;flex-wrap:wrap}
.sm-headmain{display:flex;flex-direction:column;gap:6px;min-width:0}
.sm-head h1{margin:0;font-size:20px;font-weight:500;line-height:28px}
.sm-head p{margin:0;color:var(--dsw-alias-label-secondary);max-width:68ch}
.sm-actions{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.sm-btn{cursor:pointer;font:inherit;height:32px;padding:0 14px;border-radius:16px;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.sm-btn:hover{border-color:var(--dsw-alias-label-secondary)}
.sm-btn[aria-pressed="true"]{background:transparent;border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-brand-primary)}
.sm-live{display:inline-flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:12px;white-space:nowrap}
.sm-dot{width:6px;height:6px;border-radius:999px;background:var(--dsw-alias-state-success-primary)}
.sm-live[data-state="paused"] .sm-dot{background:var(--dsw-alias-state-idle-primary)}
.sm-live[data-state="error"] .sm-dot{background:var(--dsw-alias-state-error-primary)}
.sm-cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(300px,1fr));gap:12px}
.sm-cards[data-stale="true"]{opacity:.6}
.sm-card{display:flex;flex-direction:column;gap:10px;border:.5px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:14px 14px 12px;min-width:0}
.sm-cardhead{display:flex;align-items:center;justify-content:space-between;gap:8px}
.sm-cardtitle{margin:0;font-weight:500;font-size:13px}
.sm-pill{font-size:11px;line-height:16px;padding:0 7px;border-radius:999px;border:.5px solid currentColor;color:var(--dsw-alias-label-secondary);white-space:nowrap}
.sm-card[data-tone="warn"] .sm-pill{color:var(--dsw-alias-state-warn-label,var(--dsw-alias-state-warn-primary))}
.sm-card[data-tone="danger"] .sm-pill{color:var(--dsw-alias-state-error-primary)}
.sm-card[data-tone="unknown"] .sm-pill{color:var(--dsw-alias-state-idle-primary)}
.sm-cardmain{display:flex;align-items:center;gap:14px;min-width:0}
.sm-ring{flex:none;color:var(--dsw-alias-brand-primary)}
.sm-card[data-tone="warn"] .sm-ring{color:var(--dsw-alias-state-warn-primary)}
.sm-card[data-tone="danger"] .sm-ring{color:var(--dsw-alias-state-error-primary)}
.sm-card[data-tone="unknown"] .sm-ring{color:var(--dsw-alias-state-idle-primary)}
.sm-stats{margin:0;display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px 12px;min-width:0;flex:1}
.sm-stats div{min-width:0}
.sm-stats dt{color:var(--dsw-alias-label-secondary);font-size:11.5px;margin:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-stats dd{margin:0;font-size:13px;font-variant-numeric:tabular-nums;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-spark{position:relative;height:54px;border-radius:7px;border-left:.5px solid var(--dsw-alias-border-l1);border-bottom:.5px solid var(--dsw-alias-border-l1);overflow:hidden}
.sm-spark svg{display:block;width:100%;height:100%}
.sm-spark .sm-line{fill:none;stroke:currentColor;stroke-width:1.6;stroke-linejoin:round;stroke-linecap:round;vector-effect:non-scaling-stroke}
.sm-spark .sm-area{fill:currentColor;fill-opacity:.16;stroke:none}
.sm-spark .sm-paleline{stroke:var(--dsw-alias-label-secondary);stroke-opacity:.34;stroke-width:1;stroke-dasharray:3 3;vector-effect:non-scaling-stroke}
.sm-spark[data-tone="warn"]{color:var(--dsw-alias-state-warn-primary)}
.sm-spark[data-tone="danger"]{color:var(--dsw-alias-state-error-primary)}
.sm-spark[data-tone="ok"]{color:var(--dsw-alias-brand-primary)}
.sm-spark[data-tone="unknown"]{color:var(--dsw-alias-state-idle-primary)}
.sm-end{position:absolute;right:1px;width:4px;height:4px;border-radius:50%;background:currentColor;transform:translateY(-50%)}
.sm-palelabel{position:absolute;right:3px;transform:translateY(-50%);font-size:10px;line-height:12px;padding:0 2px;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1)}
.sm-foot{color:var(--dsw-alias-label-secondary);font-size:11.5px;display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;min-height:16px}
.sm-panel{border:.5px solid var(--dsw-alias-border-l2);border-radius:12px;background:var(--dsw-alias-bg-layer-1);padding:13px 14px;display:flex;flex-direction:column;gap:10px;min-width:0}
.sm-panelhead{display:flex;align-items:baseline;gap:8px;flex-wrap:wrap}
.sm-panelhead h3{margin:0;font-size:13px;font-weight:500}
.sm-panelhead span{color:var(--dsw-alias-label-secondary);font-size:11.5px}
.sm-cores{display:grid;grid-template-columns:repeat(auto-fit,minmax(104px,1fr));gap:8px}
.sm-core{display:flex;flex-direction:column;gap:4px;min-width:0}
.sm-row{display:flex;justify-content:space-between;gap:6px;color:var(--dsw-alias-label-secondary);font-size:11.5px;font-variant-numeric:tabular-nums}
.sm-track{height:5px;border-radius:999px;background:var(--dsw-alias-border-l2);overflow:hidden}
.sm-fill{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary);transition:width .25s ease}
.sm-core[data-tone="warn"] .sm-fill,.sm-disk[data-tone="warn"] .sm-fill{background:var(--dsw-alias-state-warn-primary)}
.sm-core[data-tone="danger"] .sm-fill,.sm-disk[data-tone="danger"] .sm-fill{background:var(--dsw-alias-state-error-primary)}
.sm-facts{margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:10px 16px}
.sm-facts div{min-width:0}
.sm-facts dt{margin:0;color:var(--dsw-alias-label-secondary);font-size:11.5px}
.sm-facts dd{margin:0;font-size:12.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-disks{display:flex;flex-direction:column;gap:9px}
.sm-disk{display:flex;flex-direction:column;gap:4px;min-width:0}
.sm-diskrow{display:flex;align-items:baseline;gap:8px;justify-content:space-between;min-width:0}
.sm-diskpath{display:flex;align-items:baseline;gap:7px;min-width:0}
.sm-diskpath code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-kind{font-size:10.5px;padding:0 5px;border-radius:4px;border:.5px solid var(--dsw-alias-border-l2);color:var(--dsw-alias-label-secondary);flex:none}
.sm-disknum{color:var(--dsw-alias-label-secondary);font-size:11.5px;font-variant-numeric:tabular-nums;white-space:nowrap;flex:none}
.sm-procs{width:100%;border-collapse:collapse;font-size:12.5px}
.sm-procs th{text-align:left;color:var(--dsw-alias-label-secondary);font-weight:400;font-size:11.5px;padding:0 8px 6px 0;border-bottom:.5px solid var(--dsw-alias-border-l2)}
.sm-procs td{padding:6px 8px 6px 0;border-bottom:.5px solid var(--dsw-alias-border-l1)}
.sm-procs tr:last-child td{border-bottom:none}
.sm-procs td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
.sm-procs td.name{max-width:340px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.sm-note{color:var(--dsw-alias-label-secondary);font-size:12px}
.sm-error{color:var(--dsw-alias-state-error-primary);font-size:12.5px}
.sm-update{padding:12px 14px}
.sm-updatebody{display:flex;flex-direction:column;gap:8px;font-size:12.5px;min-width:0}
.sm-updatebody p{margin:0;color:var(--dsw-alias-label-primary)}
.sm-updatedt{color:var(--dsw-alias-label-secondary)}
.sm-updateactions{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
.sm-updateactions button{font:inherit;font-size:12.5px;padding:4px 12px;border-radius:8px;cursor:pointer;border:.5px solid var(--dsw-alias-border-l2);background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}
.sm-updateactions button:disabled{opacity:.55;cursor:default}
.sm-updateactions a{font-size:12.5px;color:var(--dsw-alias-brand-primary)}
.sm-updateerr{color:var(--dsw-alias-state-error-primary)}
.sm-updateok{color:var(--dsw-alias-state-success-primary)}
.sm-updatehint{color:var(--dsw-alias-label-secondary);font-size:11.5px}
.sm-inline{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
`

    function formatBytes(bytes) {
      const value = Number(bytes)
      if (!Number.isFinite(value)) return '—'
      if (value <= 0) return '0 B'
      const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB']
      let scaled = value
      let unit = 0
      while (scaled >= 1024 && unit < units.length - 1) {
        scaled /= 1024
        unit += 1
      }
      return `${scaled >= 100 || unit === 0 ? Math.round(scaled) : scaled.toFixed(1)} ${units[unit]}`
    }

    function formatPercent(value) {
      const number = Number(value)
      if (value === null || value === undefined || !Number.isFinite(number)) return '—'
      return `${number.toFixed(number >= 99.95 ? 0 : 1)}%`
    }

    function formatClock(iso) {
      const date = iso ? new Date(iso) : null
      if (!date || Number.isNaN(date.getTime())) return '—'
      const pad = (value) => String(value).padStart(2, '0')
      return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`
    }

    /** Whether a metric arrived at all; a missing metric is not a zero. */
    function known(value) {
      return typeof value === 'number' && Number.isFinite(value)
    }

    function toneOf(value) {
      if (!known(value)) return 'unknown'
      if (value >= THRESHOLD.danger) return 'danger'
      if (value >= THRESHOLD.warn) return 'warn'
      return 'ok'
    }

    class RequestError extends Error {
      constructor(message, code, details) {
        super(message)
        this.code = code
        this.details = details ?? {}
      }
    }

    async function request(route, options) {
      let response
      try {
        response = await fetch(API + route, { cache: 'no-store', ...options })
      } catch {
        throw new RequestError('network', 'network')
      }
      const text = await response.text()
      let value
      try {
        value = text.length > 0 ? JSON.parse(text) : {}
      } catch {
        value = { error: text.slice(0, 300) }
      }
      if (!response.ok) {
        throw new RequestError(value?.error ?? `HTTP ${response.status}`, value?.code, value)
      }
      return value
    }

    /** Gauge glyph for the sidebar: a dial with a needle, drawn in currentColor. */
    function MonitorIcon({ size = 16 }) {
      return h('svg', {
        width: size,
        height: size,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.7,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
        style: { display: 'block' },
      }, [
        h('path', { key: 'arc', d: 'M3.4 16.6a9 9 0 1 1 17.2 0' }),
        h('path', { key: 'needle', d: 'M12 16.6 15.9 9' }),
        h('circle', { key: 'hub', cx: 12, cy: 16.6, r: 1.6 }),
        h('path', { key: 'base', d: 'M6.4 19.4h11.2' }),
      ])
    }

    /** Ring gauge: the arc length carries the percentage. */
    function Ring({ value, label }) {
      const shown = known(value) ? Math.min(100, Math.max(0, value)) : null
      const radius = 52
      const circumference = 2 * Math.PI * radius
      const filled = ((shown ?? 0) / 100) * circumference
      return h('svg', {
        className: 'sm-ring',
        width: 128,
        height: 128,
        viewBox: '0 0 128 128',
        role: 'img',
        'aria-label': `${label} ${formatPercent(value)}`,
      }, [
        h('circle', {
          key: 'track',
          cx: 64,
          cy: 64,
          r: radius,
          fill: 'none',
          stroke: 'var(--dsw-alias-border-l2)',
          strokeWidth: 10,
        }),
        shown === null ? null : h('circle', {
          key: 'arc',
          cx: 64,
          cy: 64,
          r: radius,
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 10,
          strokeLinecap: 'round',
          strokeDasharray: `${filled.toFixed(2)} ${(circumference - filled).toFixed(2)}`,
          transform: 'rotate(-90 64 64)',
        }),
        h('text', {
          key: 'value',
          x: 64,
          y: 72,
          textAnchor: 'middle',
          fill: 'var(--dsw-alias-label-primary)',
          fontSize: shown === null ? 20 : 25,
          fontWeight: 500,
          style: { fontVariantNumeric: 'tabular-nums' },
        }, formatPercent(value)),
      ])
    }

    /**
     * Area chart of one history window. The y axis follows the observed maximum
     * (rounded up to a decade, never below 10 %) so an idle machine still draws a
     * readable line; the 70 % guide only appears when it is inside that range.
     */
    function Spark({ samples, tone, top }) {
      const values = (samples ?? []).map((sample) => Number(sample?.v)).filter((value) => Number.isFinite(value))
      if (values.length < 2) {
        return h('div', { className: 'sm-spark', 'data-tone': tone }, null)
      }
      const width = 100
      const height = 54
      const ceiling = top > 0 ? top : 100
      const step = width / (values.length - 1)
      const y = (value) => height - (Math.min(ceiling, Math.max(0, value)) / ceiling) * height
      let line = ''
      values.forEach((value, index) => {
        line += `${index === 0 ? 'M' : 'L'}${(index * step).toFixed(2)} ${y(value).toFixed(2)}`
      })
      const last = values[values.length - 1]
      const guide = ceiling >= THRESHOLD.warn
      return h('div', { className: 'sm-spark', 'data-tone': tone }, [
        h('svg', {
          key: 'svg',
          viewBox: `0 0 ${width} ${height}`,
          preserveAspectRatio: 'none',
          'aria-hidden': true,
        }, [
          guide
            ? h('line', { key: 'guide', className: 'sm-paleline', x1: 0, y1: y(THRESHOLD.warn), x2: width, y2: y(THRESHOLD.warn) })
            : null,
          h('path', { key: 'area', className: 'sm-area', d: `${line} L${width} ${height} L0 ${height} Z` }),
          h('path', { key: 'line', className: 'sm-line', d: line }),
        ]),
        // A DOM dot keeps its shape: the SVG viewBox is stretched horizontally.
        h('i', { key: 'end', className: 'sm-end', style: { top: `${(y(last) / height) * 100}%` } }),
        guide
          ? h('span', { key: 'guide-label', className: 'sm-palelabel', style: { top: `${(y(THRESHOLD.warn) / height) * 100}%` } },
            `${THRESHOLD.warn}%`)
          : null,
      ])
    }

    function apply(ctx) {
      ctx.effect(() => {
        const disposers = []
        try {
          disposers.push(ctx.locale.register(NS, 'en', en))
          disposers.push(ctx.locale.register(NS, 'zh', zh))
        } catch (error) {
          console.warn('[system-monitor] locale dictionaries not registered:', error?.message ?? error)
        }
        return () => {
          for (const dispose of disposers) {
            try {
              dispose()
            } catch {
              // a disposed dictionary needs no second removal
            }
          }
        }
      }, 'system-monitor locale')

      const translate = ctx.locale.bind(NS)
      const t = (key) => {
        try {
          return translate(key)
        } catch {
          return en[key] ?? key
        }
      }

      const fill = (key, values = {}) => {
        let text = t(key)
        for (const [name, value] of Object.entries(values)) {
          text = text.replaceAll(`{${name}}`, () => String(value))
        }
        return text
      }

      ctx.effect(() => {
        const style = document.createElement('style')
        style.textContent = css
        document.head.append(style)
        return () => style.remove()
      }, 'system-monitor styles')

      function useLocaleTick() {
        const [, setRevision] = React.useState(0)
        React.useEffect(() => ctx.locale.subscribe(() => setRevision((value) => value + 1)), [])
      }

      function formatDuration(seconds) {
        const total = Math.max(0, Math.round(Number(seconds) || 0))
        if (total < 60) return total > 0 ? fill('duration.seconds', { count: total }) : t('duration.lessThanMinute')
        const days = Math.floor(total / 86400)
        const hours = Math.floor((total % 86400) / 3600)
        const minutes = Math.floor((total % 3600) / 60)
        const parts = []
        if (days > 0) parts.push(fill('duration.days', { count: days }))
        if (hours > 0 && parts.length < 2) parts.push(fill('duration.hours', { count: hours }))
        if (minutes > 0 && parts.length < 2) parts.push(fill('duration.minutes', { count: minutes }))
        if (parts.length === 0) parts.push(fill('duration.minutes', { count: 0 }))
        return parts.join(' ')
      }

      function formatSpan(samples) {
        if (!Array.isArray(samples) || samples.length < 2) return t('duration.lessThanMinute')
        const first = Number(samples[0]?.t)
        const last = Number(samples[samples.length - 1]?.t)
        return formatDuration(Math.max(0, Math.round((last - first) / 1000)))
      }

      /** Rounded-up chart ceiling so a quiet machine still shows a curve. */
      function chartTop(samples) {
        const values = (samples ?? []).map((sample) => Number(sample?.v)).filter((value) => Number.isFinite(value))
        if (values.length === 0) return 100
        const peak = Math.max(...values)
        return Math.min(100, Math.max(10, Math.ceil(peak / 10) * 10))
      }

      function Stat({ label, value, title }) {
        return h('div', null, [
          h('dt', { key: 'dt' }, label),
          h('dd', { key: 'dd', title: title ?? (typeof value === 'string' ? value : undefined) }, value),
        ])
      }

      function Card({ title, hint, value, stats, samples }) {
        const tone = toneOf(value)
        const top = chartTop(samples)
        return h('article', { className: 'sm-card', 'data-tone': tone }, [
          h('header', { key: 'head', className: 'sm-cardhead' }, [
            h('h2', { key: 'title', className: 'sm-cardtitle' }, title),
            h('span', { key: 'pill', className: 'sm-pill' }, t(`tone.${tone}`)),
          ]),
          h('div', { key: 'main', className: 'sm-cardmain' }, [
            h(Ring, { key: 'ring', value, label: title }),
            h('dl', { key: 'stats', className: 'sm-stats' }, stats.map((stat, index) => h(Stat, {
              key: index,
              label: stat.label,
              value: stat.value,
              title: stat.title,
            }))),
          ]),
          h(Spark, { key: 'spark', samples, tone, top }),
          h('footer', { key: 'foot', className: 'sm-foot' }, [
            h('span', { key: 'hint' }, hint),
            h('span', { key: 'range' }, (samples ?? []).length > 1
              ? fill('chart.range', { top, count: samples.length, span: formatSpan(samples) })
              : t('chart.empty')),
          ]),
        ])
      }

      function Cores({ perCore }) {
        const cores = Array.isArray(perCore) ? perCore : []
        if (cores.length === 0) return null
        return h('section', { className: 'sm-panel' }, [
          h('div', { key: 'head', className: 'sm-panelhead' }, [
            h('h3', { key: 'title' }, t('cores.title')),
            h('span', { key: 'hint' }, formatPercent(cores.reduce((sum, value) => sum + Number(value || 0), 0) / cores.length)),
          ]),
          h('div', { key: 'grid', className: 'sm-cores' }, cores.map((value, index) => {
            const tone = toneOf(value)
            return h('div', { key: index, className: 'sm-core', 'data-tone': tone }, [
              h('div', { key: 'row', className: 'sm-row' }, [
                h('span', { key: 'name' }, fill('cores.core', { index: index + 1 })),
                h('span', { key: 'value' }, formatPercent(value)),
              ]),
              h('div', { key: 'track', className: 'sm-track' },
                h('div', {
                  className: 'sm-fill',
                  style: { width: `${Math.min(100, Math.max(0, Number(value) || 0))}%` },
                })),
            ])
          })),
        ])
      }

      function Facts({ host, processes }) {
        const system = host.osName || `${host.platform ?? '—'} ${host.release ?? ''}`.trim()
        const facts = [
          ['facts.hostname', host.hostname ?? '—'],
          ['facts.system', system],
          ['facts.kernel', host.release ?? '—'],
          ['facts.arch', host.arch ?? '—'],
          ['facts.cpuModel', host.cpuModel ?? '—'],
          ['facts.uptime', known(host.uptimeSeconds) ? formatDuration(host.uptimeSeconds) : '—'],
          ['facts.load', (host.loadAverage ?? []).map((value) => Number(value).toFixed(2)).join(' / ') || '—'],
          ['facts.node', host.nodeVersion ?? '—'],
          ['facts.processes', processes?.count === null || processes?.count === undefined
            ? '—'
            : String(processes.count)],
        ]
        return h('section', { className: 'sm-panel' }, [
          h('div', { key: 'head', className: 'sm-panelhead' }, h('h3', null, t('facts.title'))),
          h('dl', { key: 'grid', className: 'sm-facts' }, facts.map(([key, value], index) => h('div', { key: index }, [
            h('dt', null, t(key)),
            h('dd', { title: String(value) }, String(value)),
          ]))),
        ])
      }

      function Disks({ storage }) {
        const mounts = storage?.mounts ?? []
        if (mounts.length === 0) return null
        return h('section', { className: 'sm-panel' }, [
          h('div', { key: 'head', className: 'sm-panelhead' }, [
            h('h3', { key: 'title' }, t('disks.title')),
            h('span', { key: 'hint' }, t('disks.hint')),
          ]),
          h('div', { key: 'list', className: 'sm-disks' }, mounts.map((mount, index) => {
            const tone = toneOf(mount.usedPercent)
            return h('div', { key: index, className: 'sm-disk', 'data-tone': tone }, [
              h('div', { key: 'row', className: 'sm-diskrow' }, [
                h('span', { key: 'path', className: 'sm-diskpath' }, [
                  h('code', { key: 'code' }, mount.path),
                  h('span', { key: 'kind', className: 'sm-kind' }, mount.type || 'disk'),
                ]),
                h('span', { key: 'num', className: 'sm-disknum' },
                  `${formatBytes(mount.usedBytes)} / ${formatBytes(mount.totalBytes)} · ${formatPercent(mount.usedPercent)}`),
              ]),
              h('div', { key: 'track', className: 'sm-track' }, h('div', {
                className: 'sm-fill',
                style: { width: `${Math.min(100, Math.max(0, Number(mount.usedPercent) || 0))}%` },
              })),
              h('span', { key: 'free', className: 'sm-note' }, fill('disks.free', { size: formatBytes(mount.availableBytes) })),
            ])
          })),
        ])
      }

      function Processes({ processes }) {
        const rows = processes?.top ?? []
        return h('section', { className: 'sm-panel' }, [
          h('div', { key: 'head', className: 'sm-panelhead' }, [
            h('h3', { key: 'title' }, t('procs.title')),
            h('span', { key: 'hint' }, t('procs.hint')),
          ]),
          rows.length === 0
            ? h('span', { key: 'empty', className: 'sm-note' }, t('procs.empty'))
            : h('table', { key: 'table', className: 'sm-procs' }, [
              h('thead', { key: 'thead' }, h('tr', null, [
                h('th', { key: 'name' }, t('procs.name')),
                h('th', { key: 'pid' }, t('procs.pid')),
                h('th', { key: 'mem' }, t('procs.memory')),
              ])),
              h('tbody', { key: 'tbody' }, rows.map((row) => h('tr', { key: row.pid }, [
                h('td', { key: 'name', className: 'name', title: row.command }, row.command),
                h('td', { key: 'pid', className: 'num' }, String(row.pid)),
                h('td', { key: 'mem', className: 'num' }, formatBytes(row.rssBytes)),
              ]))),
            ]),
        ])
      }

      function UpdateBar() {
        const [phase, setPhase] = React.useState('idle')
        const [info, setInfo] = React.useState(null)
        const [error, setError] = React.useState(null)
        const [result, setResult] = React.useState(null)

        async function load(force) {
          setPhase('checking')
          setError(null)
          try {
            const body = await request(`/update/check${force ? '?force=1' : ''}`)
            setInfo(body)
            if (body?.error) setError(body.error)
            setPhase('idle')
          } catch (failure) {
            setError(failure?.message || t('upd.failed'))
            setPhase('idle')
          }
        }

        React.useEffect(() => { void load(false) }, [])

        async function apply() {
          setPhase('applying')
          setError(null)
          setResult(null)
          try {
            const response = await fetch(`${API}/update/apply`, {
              method: 'POST',
              headers: { accept: 'application/json' },
              credentials: 'same-origin',
              body: '{}',
            })
            const body = await response.json().catch(() => null)
            if (!response.ok || !body?.ok) {
              setError(body?.error || `HTTP ${response.status}`)
              setResult(body ?? null)
            } else {
              setResult(body)
            }
          } catch (failure) {
            setError(failure?.message || t('upd.failed'))
          } finally {
            setPhase('idle')
          }
        }

        const current = info?.current ?? null
        const latest = info?.latest ?? null
        const hasUpdate = info?.hasUpdate === true
        const busy = phase === 'checking' || phase === 'applying'

        return h('section', { className: 'sm-panel sm-update' }, [
          h('div', { key: 'head', className: 'sm-panelhead' }, [
            h('h2', { key: 'title' }, t('upd.title')),
            h('span', { key: 'version', className: 'sm-pill', title: t('upd.current') },
              current ? `v${current}` : '…'),
          ]),
          h('div', { key: 'body', className: 'sm-updatebody' }, [
            h('p', { key: 'state' }, [
              hasUpdate && latest
                ? fill('upd.available', { latest })
                : (current && !error ? t('upd.upToDate') : (error ? t('upd.failed') : '…')),
              info?.checkedAt
                ? h('span', { key: 'at', className: 'sm-updatedt' },
                    ` · ${fill('upd.checkedAt', { when: formatClock(info.checkedAt).slice(0, 5) })}`)
                : null,
            ]),
            error ? h('p', { key: 'err', className: 'sm-updateerr' }, String(error)) : null,
            result?.ok
              ? h('p', { key: 'ok', className: 'sm-updateok' },
                  `${fill('upd.installed', { version: result.installed })} ${t('upd.restart')}`)
              : null,
            h('div', { key: 'actions', className: 'sm-updateactions' }, [
              h('button', {
                key: 'check',
                type: 'button',
                disabled: busy,
                onClick: () => { void load(true) },
              }, phase === 'checking' ? t('upd.checking') : t('upd.check')),
              hasUpdate
                ? h('button', {
                    key: 'apply',
                    type: 'button',
                    disabled: busy,
                    onClick: () => { void apply() },
                  }, phase === 'applying' ? t('upd.applying') : fill('upd.apply', { latest }))
                : null,
              h('a', {
                key: 'source',
                href: `https://github.com/cocodux/cocodux-DSHPurge-system-monitor-plugin/releases`,
                target: '_blank',
                rel: 'noreferrer noopener',
              }, t('upd.source')),
            ]),
            h('p', { key: 'hint', className: 'sm-updatehint' }, t('upd.hint')),
          ]),
        ])
      }

      function MonitorPage() {
        useLocaleTick()
        const [snapshot, setSnapshot] = React.useState(null)
        const [failure, setFailure] = React.useState('')
        const [paused, setPaused] = React.useState(false)
        const [loading, setLoading] = React.useState(true)
        const mounted = React.useRef(true)

        React.useEffect(() => {
          mounted.current = true
          return () => { mounted.current = false }
        }, [])

        const load = React.useCallback(async () => {
          try {
            const data = await request('/snapshot')
            if (!mounted.current) return
            setSnapshot(data)
            setFailure('')
          } catch (error) {
            if (!mounted.current) return
            setFailure(error?.code === 'network' ? t('err.network') : (error?.message || t('err.generic')))
          } finally {
            if (mounted.current) setLoading(false)
          }
        }, [])

        const interval = Number(snapshot?.intervalMs) > 0 ? Number(snapshot.intervalMs) : FALLBACK_INTERVAL_MS

        React.useEffect(() => {
          if (paused) return undefined
          void load()
          const timer = setInterval(() => {
            if (document.visibilityState === 'hidden') return
            void load()
          }, interval)
          return () => clearInterval(timer)
        }, [paused, interval, load])

        const cpu = snapshot?.cpu
        const memory = snapshot?.memory
        const storage = snapshot?.storage
        const host = snapshot?.host ?? {}

        // The storage dial follows the volume closest to full: a byte-weighted
        // sum can look comfortable while one partition is nearly out of space.
        const mounts = storage?.mounts ?? []
        const worstFromList = mounts.reduce(
          (pick, mount) => (pick === null || Number(mount.usedPercent) > Number(pick.usedPercent) ? mount : pick),
          null,
        )
        const worst = storage?.worst ?? worstFromList
        const storageValue = worst ? Number(worst.usedPercent) : (storage?.usedPercent ?? null)
        const storageSamples = (worst?.history?.length ?? 0) > 1
          ? worst.history
          : (storage?.history ?? [])
        const storageHint = worst
          ? fill('card.storageHintWorst', { path: worst.path, count: mounts.length })
          : fill('card.storageHint', { count: mounts.length })

        const liveState = failure ? 'error' : paused ? 'paused' : 'live'

        return h('div', { className: 'sm-page' }, h('div', { className: 'sm-wrap' }, [
          h('header', { key: 'head', className: 'sm-head' }, [
            h('div', { key: 'main', className: 'sm-headmain' }, [
              h('h1', { key: 'title' }, t('page.title')),
              h('p', { key: 'subtitle' }, t('page.subtitle')),
            ]),
            h('div', { key: 'actions', className: 'sm-actions' }, [
              h('span', { key: 'live', className: 'sm-live', 'data-state': liveState }, [
                h('span', { key: 'dot', className: 'sm-dot' }),
                failure ? t('err.stale') : paused ? t('page.paused') : fill('page.live', { seconds: Math.round(interval / 1000) }),
              ]),
              snapshot
                ? h('span', { key: 'updated', className: 'sm-note' }, fill('page.updated', { time: formatClock(snapshot.generatedAt) }))
                : null,
              h('button', {
                key: 'pause',
                type: 'button',
                className: 'sm-btn',
                'aria-pressed': paused ? 'true' : 'false',
                onClick: () => setPaused((value) => !value),
              }, paused ? t('page.resume') : t('page.pause')),
              h('button', {
                key: 'refresh',
                type: 'button',
                className: 'sm-btn',
                onClick: () => { void load() },
              }, t('page.refresh')),
            ]),
          ]),
          failure
            ? h('div', { key: 'error', className: 'sm-inline', role: 'alert' }, [
              h('span', { key: 'text', className: 'sm-error' }, failure),
              h('button', { key: 'retry', type: 'button', className: 'sm-btn', onClick: () => { void load() } }, t('page.retry')),
            ])
            : null,
          loading && !snapshot ? h('div', { key: 'loading', className: 'sm-note' }, t('page.loading')) : null,
          snapshot
            ? h('div', { key: 'cards', className: 'sm-cards', 'data-stale': failure ? 'true' : 'false' }, [
              h(Card, {
                key: 'cpu',
                title: t('card.cpu'),
                hint: fill('card.cpuHint', { count: cpu?.count ?? host.cpuCount ?? '—' }),
                value: cpu?.usagePercent,
                samples: cpu?.history ?? [],
                stats: [
                  { label: t('stat.used'), value: formatPercent(cpu?.usagePercent) },
                  { label: t('stat.cores'), value: String(cpu?.count ?? host.cpuCount ?? '—') },
                  { label: t('stat.load'), value: Number(host.loadAverage?.[0] ?? 0).toFixed(2) },
                  { label: t('stat.load15'), value: Number(host.loadAverage?.[2] ?? 0).toFixed(2) },
                ],
              }),
              h(Card, {
                key: 'memory',
                title: t('card.memory'),
                hint: t('card.memoryHint'),
                value: memory?.usedPercent,
                samples: memory?.history ?? [],
                stats: [
                  { label: t('stat.used'), value: formatBytes(memory?.usedBytes) },
                  { label: t('stat.total'), value: formatBytes(memory?.totalBytes) },
                  { label: t('stat.available'), value: formatBytes(memory?.availableBytes) },
                  {
                    label: t('stat.swap'),
                    value: Number(memory?.swapTotalBytes) > 0 ? formatPercent(memory?.swapPercent) : '—',
                  },
                ],
              }),
              h(Card, {
                key: 'storage',
                title: t('card.storage'),
                hint: storageHint,
                value: storageValue,
                samples: storageSamples,
                stats: [
                  { label: t('stat.worst'), value: worst ? formatPercent(worst.usedPercent) : '—', title: worst?.path },
                  { label: t('stat.used'), value: formatBytes(storage?.usedBytes) },
                  { label: t('stat.total'), value: formatBytes(storage?.totalBytes) },
                  { label: t('stat.volumes'), value: String(mounts.length) },
                ],
              }),
            ])
            : null,
          snapshot && cpu ? h(Cores, { key: 'cores', perCore: cpu.perCore }) : null,
          snapshot ? h(Facts, { key: 'facts', host, processes: snapshot.processes }) : null,
          snapshot ? h(Disks, { key: 'disks', storage }) : null,
          snapshot ? h(Processes, { key: 'procs', processes: snapshot.processes }) : null,
          h(UpdateBar, { key: 'update' }),
        ]))
      }

      ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
        name: 'sidebar.panellist',
        id: 'system-monitor',
        order: 20,
        label: () => t('panel.label'),
      }, MonitorIcon))

      ctx.slots.inject('main', () => ctx.slots.register({
        name: 'main',
        key: 'system-monitor',
        inject: () => ({}),
      }, MonitorPage))
    }

    return { inject: ['slots', 'locale'], apply }
  },
})
