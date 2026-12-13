/**
 * Host half of the system monitor bundle.
 *
 * One background sampler reads the machine every `intervalMs` and keeps a short
 * ring buffer per metric, so the page gets a continuous chart even when it is
 * opened long after the process started. Every read is best-effort: a metric the
 * platform cannot answer is reported as `null` and the page shows the rest.
 *
 *   GET /api/system-monitor/snapshot   current values plus the history windows
 *
 * Trust is decided by the composition's `connection` service
 * (`requestRejection`), the same Host/Origin + browser-authentication fence the
 * shipped routes use.
 */
import fsp from 'node:fs/promises'
import os from 'node:os'
import { applyUpdate, checkUpdate, localVersion, REPOSITORY } from './update.js'

export const name = 'system-monitor'
export const inject = ['webServer']

const API = '/api/system-monitor'
const PACKAGE_NAME = 'dsh-system-monitor'
const DEFAULT_INTERVAL_MS = 2000
const DEFAULT_POINTS = 90
const MAX_PIDS = 400
/** The mount table changes rarely; reading it on every tick is wasted work. */
const MOUNT_REFRESH_TICKS = 15
/** Scanning /proc/<pid> is the most expensive read here, so it runs less often. */
const PROCESS_REFRESH_TICKS = 5
const TOP_PROCESSES = 5

const FILESYSTEMS_TO_SKIP = new Set([
  'proc', 'sysfs', 'devtmpfs', 'devpts', 'tmpfs', 'ramfs', 'rootfs', 'overlay',
  'squashfs', 'cgroup', 'cgroup2', 'securityfs', 'pstore', 'bpf', 'debugfs',
  'tracefs', 'fusectl', 'mqueue', 'hugetlbfs', 'configfs', 'autofs',
  'binfmt_misc', 'rpc_pipefs', 'nsfs', 'efivarfs', 'fuse.gvfsd-fuse',
  'fuse.portal', 'fuse.lxcfs', 'lxcfs', 'selinuxfs',
])

const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms).unref?.() })

function clampInt(value, min, max, fallback) {
  const number = Math.round(Number(value))
  if (!Number.isFinite(number)) return fallback
  return Math.min(max, Math.max(min, number))
}

function percent(used, total) {
  if (!(total > 0)) return 0
  const value = (used / total) * 100
  if (!Number.isFinite(value)) return 0
  return Math.min(100, Math.max(0, Math.round(value * 10) / 10))
}

/** Cumulative CPU tick counters, matching the shape /proc/stat and os.cpus() both expose. */
function readCpuTimes() {
  const cpus = os.cpus()
  const cores = cpus.map((cpu) => {
    const times = cpu.times ?? {}
    const idle = Number(times.idle) || 0
    const total = idle + (Number(times.user) || 0) + (Number(times.nice) || 0) +
      (Number(times.sys) || 0) + (Number(times.irq) || 0)
    return { total, idle }
  })
  const total = cores.reduce((sum, core) => sum + core.total, 0)
  const idle = cores.reduce((sum, core) => sum + core.idle, 0)
  return {
    total,
    idle,
    cores,
    model: String(cpus[0]?.model ?? '').trim() || 'unknown',
    count: cores.length || 1,
  }
}

/** Busy share between two counter readings; a missing or frozen counter reports 0. */
function usageBetween(previous, current) {
  const totalDelta = current.total - previous.total
  if (!(totalDelta > 0)) return 0
  const idleDelta = current.idle - previous.idle
  return percent(totalDelta - idleDelta, totalDelta)
}

/** The distribution name, when the platform reports one. */
async function readOsName() {
  try {
    const text = await fsp.readFile('/etc/os-release', 'utf8')
    const match = /^PRETTY_NAME="?([^"\n]+)"?$/m.exec(text)
    if (match) return match[1].trim()
  } catch {
    // not Linux, or no os-release
  }
  return null
}

async function readMemory() {
  let total = os.totalmem()
  let available = os.freemem()
  let swapTotal = 0
  let swapFree = 0
  let source = 'os'
  try {
    const text = await fsp.readFile('/proc/meminfo', 'utf8')
    const fields = {}
    for (const line of text.split('\n')) {
      const match = /^([A-Za-z_()0-9]+):\s+(\d+)/.exec(line)
      if (match) fields[match[1]] = Number(match[2]) * 1024
    }
    if (fields.MemTotal > 0) {
      total = fields.MemTotal
      // MemAvailable is the kernel's own estimate; MemFree alone overstates usage.
      available = fields.MemAvailable ?? fields.MemFree ?? available
      swapTotal = fields.SwapTotal ?? 0
      swapFree = fields.SwapFree ?? 0
      source = 'proc'
    }
  } catch {
    // Not Linux, or /proc is not mounted: the os figures still answer the question.
  }
  const used = Math.max(0, total - available)
  return {
    source,
    totalBytes: total,
    availableBytes: available,
    usedBytes: used,
    usedPercent: percent(used, total),
    swapTotalBytes: swapTotal,
    swapUsedBytes: Math.max(0, swapTotal - swapFree),
    swapPercent: percent(Math.max(0, swapTotal - swapFree), swapTotal),
  }
}

function unescapeMountPath(value) {
  return value.replace(/\\([0-7]{3})/g, (_, octal) => String.fromCharCode(Number.parseInt(octal, 8)))
}

/** Device-backed mounts, deduplicated by device; falls back to the home volume. */
async function readMountTable() {
  const mounts = []
  const seen = new Set()
  if (os.platform() === 'linux') {
    try {
      const text = await fsp.readFile('/proc/mounts', 'utf8')
      for (const line of text.split('\n')) {
        if (line.trim().length === 0) continue
        const [device, mountPoint, type] = line.split(' ')
        if (!device?.startsWith('/dev/')) continue
        if (!mountPoint || FILESYSTEMS_TO_SKIP.has(type)) continue
        if (seen.has(device)) continue
        seen.add(device)
        mounts.push({ device, path: unescapeMountPath(mountPoint), type: type ?? '' })
      }
    } catch {
      // fall through to the portable guess below
    }
  }
  if (mounts.length === 0) {
    const candidates = new Set([os.homedir()])
    const root = os.platform() === 'win32' ? `${os.homedir().slice(0, 2)}\\` : '/'
    candidates.add(root)
    for (const candidate of candidates) {
      if (seen.has(candidate)) continue
      seen.add(candidate)
      mounts.push({ device: candidate, path: candidate, type: os.platform() })
    }
  }
  return mounts
}

async function readMountUsage(table) {
  const usage = []
  for (const mount of table) {
    try {
      const stat = await fsp.statfs(mount.path)
      const blockSize = Number(stat.bsize) || 0
      const totalBytes = Number(stat.blocks) * blockSize
      if (!(totalBytes > 0)) continue
      const availableBytes = Number(stat.bavail) * blockSize
      const freeBytes = Number(stat.bfree) * blockSize
      const usedBytes = Math.max(0, totalBytes - freeBytes)
      usage.push({
        ...mount,
        totalBytes,
        availableBytes,
        usedBytes,
        usedPercent: percent(usedBytes, totalBytes),
      })
    } catch {
      // A mount that disappeared between listing and stat is simply skipped.
    }
  }
  return usage
}

function summarizeStorage(mounts) {
  let totalBytes = 0
  let usedBytes = 0
  let availableBytes = 0
  for (const mount of mounts) {
    totalBytes += mount.totalBytes
    usedBytes += mount.usedBytes
    availableBytes += mount.availableBytes
  }
  return {
    totalBytes,
    usedBytes,
    availableBytes,
    usedPercent: percent(usedBytes, totalBytes),
    mounts,
  }
}

/** Resident-set ranking from /proc; other platforms report the process count only. */
async function readProcesses() {
  if (os.platform() !== 'linux') return { count: null, top: [] }
  let entries
  try {
    entries = await fsp.readdir('/proc')
  } catch {
    return { count: null, top: [] }
  }
  const pids = entries.filter((entry) => /^\d+$/.test(entry)).slice(0, MAX_PIDS)
  const ranked = []
  for (const pid of pids) {
    try {
      const statm = await fsp.readFile(`/proc/${pid}/statm`, 'utf8')
      const rss = Number(String(statm).split(' ')[1]) * 4096
      if (!(rss > 0)) continue
      let command = pid
      try {
        command = (await fsp.readFile(`/proc/${pid}/comm`, 'utf8')).trim() || pid
      } catch {
        // The process exited between the two reads; the pid still names it.
      }
      ranked.push({ pid: Number(pid), command, rssBytes: rss })
    } catch {
      // Permission or a race: skip this pid.
    }
  }
  ranked.sort((left, right) => right.rssBytes - left.rssBytes)
  // `comm` is the thread name for several runtimes, so the winners are re-read
  // from cmdline once the ranking is known — a few reads, not one per pid.
  const top = ranked.slice(0, TOP_PROCESSES)
  for (const entry of top) {
    try {
      const cmdline = await fsp.readFile(`/proc/${entry.pid}/cmdline`, 'utf8')
      const first = cmdline.split('\0')[0]
      if (first) entry.command = first.split('/').pop() || first
    } catch {
      // keep the comm name
    }
  }
  const count = entries.filter((entry) => /^\d+$/.test(entry)).length
  return { count, top }
}

function pushSample(list, points, value) {
  list.push({ t: Date.now(), v: value })
  while (list.length > points) list.shift()
}

export function apply(ctx, config) {
  const intervalMs = clampInt(config?.intervalMs, 500, 60_000, DEFAULT_INTERVAL_MS)
  const points = clampInt(config?.points, 20, 600, DEFAULT_POINTS)

  const history = { cpu: [], memory: [], storage: [], worst: [] }
  let previousCpu = null
  let mountTable = []
  let storage = null
  let processes = { count: null, top: [] }
  let tickCount = 0
  let snapshot = null
  let running = false
  let resolveReady
  const ready = new Promise((resolve) => { resolveReady = resolve })

  const hostFacts = {
    hostname: os.hostname(),
    platform: os.platform(),
    arch: os.arch(),
    release: os.release(),
    cpuModel: readCpuTimes().model,
    cpuCount: Math.max(1, os.cpus().length),
    nodeVersion: process.version,
    osName: null,
  }

  void readOsName().then((name) => { hostFacts.osName = name })

  async function tick() {
    if (running) return
    running = true
    try {
      let current = readCpuTimes()
      if (!previousCpu) {
        // A first reading has no delta to compare against; take a short second one.
        await sleep(120)
        const second = readCpuTimes()
        previousCpu = current
        current = second
      }
      const perCore = current.cores.map((core, index) => {
        const before = previousCpu.cores[index]
        return before ? usageBetween(before, core) : 0
      })
      const cpuUsage = usageBetween(previousCpu, current)
      previousCpu = current

      const memory = await readMemory()

      if (tickCount % MOUNT_REFRESH_TICKS === 0 || mountTable.length === 0) {
        mountTable = await readMountTable()
      }
      const mounts = await readMountUsage(mountTable)
      storage = summarizeStorage(mounts)
      const worst = mounts.reduce(
        (pick, mount) => (pick === null || mount.usedPercent > pick.usedPercent ? mount : pick),
        null,
      )

      if (tickCount % PROCESS_REFRESH_TICKS === 0 || processes.count === null) {
        processes = await readProcesses()
      }

      pushSample(history.cpu, points, cpuUsage)
      pushSample(history.memory, points, memory.usedPercent)
      if (storage) pushSample(history.storage, points, storage.usedPercent)
      if (worst) pushSample(history.worst, points, worst.usedPercent)

      snapshot = {
        generatedAt: new Date().toISOString(),
        intervalMs,
        points,
        host: {
          ...hostFacts,
          uptimeSeconds: os.uptime(),
          totalMemoryBytes: memory.totalBytes,
          loadAverage: os.loadavg(),
        },
        cpu: {
          usagePercent: cpuUsage,
          perCore,
          count: current.count,
          model: current.model,
          history: history.cpu,
        },
        memory: { ...memory, history: history.memory },
        storage: storage
          ? {
            ...storage,
            history: history.storage,
            // The ring shows the volume closest to full: a sum can stay low
            // while one partition is nearly out of space.
            worst: worst
              ? { path: worst.path, type: worst.type, usedPercent: worst.usedPercent, history: history.worst }
              : null,
          }
          : null,
        processes,
      }
      tickCount += 1
    } catch (error) {
      ctx.logger?.warn?.(`system-monitor: sample failed: ${error?.message ?? error}`)
    } finally {
      running = false
      resolveReady?.()
      resolveReady = null
    }
  }

  ctx.effect(() => {
    const timer = setInterval(() => { void tick() }, intervalMs)
    timer.unref?.()
    void tick()
    return () => clearInterval(timer)
  }, 'system-monitor: sampler')

  const reject = (req, res) => {
    const connection = ctx.get('connection')
    if (typeof connection?.requestRejection !== 'function') return false
    const rejection = connection.requestRejection(req)
    if (rejection === undefined) return false
    res.statusCode = rejection
    res.end()
    return true
  }

  const sendJson = (res, status, payload) => {
    const text = JSON.stringify(payload)
    res.statusCode = status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.setHeader('content-length', String(Buffer.byteLength(text)))
    res.end(text)
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${API}/snapshot`,
    handler: async (req, res) => {
      if (reject(req, res)) return
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'use GET' })
        return
      }
      try {
        // The very first request may arrive before the first sample lands.
        await Promise.race([ready, sleep(1500)])
        if (!snapshot) {
          sendJson(res, 503, { error: 'the sampler has not produced a reading yet' })
          return
        }
        sendJson(res, 200, snapshot)
      } catch (error) {
        sendJson(res, 500, { error: error?.message ?? String(error) })
      }
    },
  }), 'system-monitor: snapshot route')

  // ---- version and online update ------------------------------------------
  // Nothing here runs unless the page asks: no timer, no background request.
  let updateBusy = false
  let installedVersion = null
  void localVersion().then((value) => { installedVersion = value }).catch(() => {})

  const wantsJson = (req) => String(req.headers?.accept ?? '').includes('application/json')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${API}/version`,
    handler: (req, res) => {
      if (reject(req, res)) return
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'use GET' })
        return
      }
      sendJson(res, 200, {
        name: PACKAGE_NAME,
        version: installedVersion,
        repository: REPOSITORY,
        releasePage: `https://github.com/${REPOSITORY}/releases`,
        profile: process.env.DSH_PROFILE || null,
        node: process.version,
        busy: updateBusy,
      })
    },
  }), 'system-monitor: version route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${API}/update/check`,
    handler: async (req, res) => {
      if (reject(req, res)) return
      if (req.method !== 'GET') {
        sendJson(res, 405, { error: 'use GET' })
        return
      }
      const force = /(?:^|[?&])force=1(?:&|$)/.test(req.url ?? '')
      try {
        sendJson(res, 200, await checkUpdate({ force }))
      } catch (error) {
        sendJson(res, 500, { error: error?.message ?? String(error) })
      }
    },
  }), 'system-monitor: update check route')

  ctx.effect(() => ctx.webServer.register({
    kind: 'exact',
    path: `${API}/update/apply`,
    handler: async (req, res) => {
      if (reject(req, res)) return
      if (req.method !== 'POST') {
        sendJson(res, 405, { error: 'use POST' })
        return
      }
      if (!wantsJson(req)) {
        // A plain browser navigation must not be able to start an install.
        sendJson(res, 400, { error: 'send accept: application/json' })
        return
      }
      if (updateBusy) {
        sendJson(res, 409, { error: 'an update is already running' })
        return
      }
      updateBusy = true
      try {
        const result = await applyUpdate({})
        sendJson(res, result.ok ? 200 : 500, result)
        if (result.ok) {
          ctx.logger?.info?.(`system-monitor: installed v${result.installed}; restart to load it`)
        }
      } catch (error) {
        sendJson(res, 500, { error: error?.message ?? String(error) })
      } finally {
        updateBusy = false
      }
    },
  }), 'system-monitor: update apply route')
}
