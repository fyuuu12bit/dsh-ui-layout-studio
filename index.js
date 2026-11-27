/**
 * UI Layout Studio — host half.
 *
 * Stores percent-based, nested UI/HUD layouts as JSON under
 * `<workspace>/design/ui-layouts/<id>.json`, exposes them to the browser
 * half through JSON routes, and gives the agent three tools plus a system
 * prompt section so UI work starts from the layout table instead of guesses.
 */
import { promises as fsp } from 'node:fs'
import path from 'node:path'

const API = '/ui-layout-studio/api'
const DIR_SEGMENTS = ['design', 'ui-layouts']
const LAYOUT_ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/
const TARGETS = new Set(['game-hud', 'web-app'])
const MODES = new Set(['free', 'row', 'column', 'grid'])
const MAX_REGIONS = 240
const MAX_BODY = 3 * 1024 * 1024

const TARGET_LABEL = { 'game-hud': '游戏 HUD', 'web-app': 'Web 前端' }
const MODE_LABEL = { free: '自由定位', row: '横排容器', column: '竖排容器', grid: '网格容器' }

/* ------------------------------------------------------------------ *
 * Small utilities
 * ------------------------------------------------------------------ */

class HttpError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

const num = (value, fallback = 0) => {
  const n = Number(value)
  return Number.isFinite(n) ? n : fallback
}
const clamp = (value, lo, hi, fallback = 0) => Math.min(hi, Math.max(lo, num(value, fallback)))
const round = (value, digits = 2) => {
  const factor = 10 ** digits
  return Math.round(value * factor) / factor
}
const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '')
const bool = (value, fallback = false) => (typeof value === 'boolean' ? value : fallback)

function slugify(value, fallback = 'region') {
  const base = String(value || '')
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
  return base || fallback
}

function pascal(value, fallback = 'Region') {
  const parts = String(value || '')
    .replace(/[^A-Za-z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return fallback
  const joined = parts.map(part => part[0].toUpperCase() + part.slice(1)).join('')
  return /^[A-Za-z]/.test(joined) ? joined : `R${joined}`
}

function safeWorkspaceList(ctx) {
  try {
    const registry = ctx.get('workspaceRegistry')
    if (registry === undefined || registry === null) return []
    return registry.list()
  } catch {
    return []
  }
}

function findByWorkspaceId(ctx, workspaceId) {
  const list = safeWorkspaceList(ctx)
  if (list.length === 0) return null
  if (!workspaceId) return list[0]
  return list.find(item => item.id === workspaceId || item.workspaceId === workspaceId) ?? null
}

function layoutDirOf(workspacePath) {
  return path.join(workspacePath, ...DIR_SEGMENTS)
}

function isInside(parent, child) {
  const parentResolved = path.resolve(parent)
  const childResolved = path.resolve(child)
  return childResolved === parentResolved || childResolved.startsWith(parentResolved + path.sep)
}

function layoutFile(dir, id) {
  if (!LAYOUT_ID_RE.test(id)) throw new HttpError(400, `布局 id 非法：${id}`)
  const file = path.resolve(dir, `${id}.json`)
  if (!isInside(dir, file)) throw new HttpError(400, '布局路径越界')
  return file
}

/** Turn a foreign layout id (imported file, other app) into a legal slug. */
function sanitizeLayoutId(value) {
  const base = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64)
  return LAYOUT_ID_RE.test(base) ? base : 'layout'
}

/** Pick an id that does not collide with a JSON file already in `dir`. */
async function uniqueLayoutId(dir, base) {
  const taken = new Set((await listLayouts(dir)).map(item => item.id))
  const free = async candidate => {
    if (taken.has(candidate)) return false
    try {
      await fsp.access(layoutFile(dir, candidate))
      return false
    } catch {
      return true
    }
  }
  if (await free(base)) return base
  for (let index = 1; index < 1000; index += 1) {
    const suffix = index === 1 ? '-copy' : `-copy-${index}`
    const candidate = `${base.slice(0, 64 - suffix.length)}${suffix}`
    if (await free(candidate)) return candidate
  }
  throw new HttpError(409, '无法生成不重复的布局 id')
}

async function readBody(req) {
  let size = 0
  const chunks = []
  for await (const chunk of req) {
    size += chunk.length
    if (size > MAX_BODY) throw new HttpError(413, '请求体过大')
    chunks.push(chunk)
  }
  if (size === 0) return {}
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  } catch {
    throw new HttpError(400, '请求体不是合法 JSON')
  }
}

function sendJson(res, status, payload) {
  const body = JSON.stringify(payload)
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(body)
}

/* ------------------------------------------------------------------ *
 * Layout model
 * ------------------------------------------------------------------ */

function normalizeRegion(raw, index, seen) {
  if (raw === null || typeof raw !== 'object') throw new HttpError(400, `第 ${index + 1} 个区域不是对象`)
  let id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase() : ''
  if (!id) id = `region-${index + 1}`
  if (!LAYOUT_ID_RE.test(id)) throw new HttpError(400, `区域 id 非法：${id}（只允许小写字母、数字、- 和 _）`)
  if (seen.has(id)) throw new HttpError(400, `区域 id 重复：${id}`)
  seen.add(id)
  const mode = MODES.has(raw.layout) ? raw.layout : 'free'
  return {
    id,
    name: text(raw.name, 80) || id,
    parent: typeof raw.parent === 'string' && raw.parent.trim() ? raw.parent.trim() : null,
    x: clamp(raw.x, -100, 200, 0),
    y: clamp(raw.y, -100, 200, 0),
    w: clamp(raw.w, 0.5, 200, 30),
    h: clamp(raw.h, 0.5, 200, 30),
    z: Math.round(clamp(raw.z, -100, 100, 0)),
    bg: bool(raw.bg, false),
    visible: bool(raw.visible, true),
    clip: bool(raw.clip, false),
    layout: mode,
    gap: clamp(raw.gap, 0, 30, 0),
    pad: clamp(raw.pad, 0, 30, 0),
    flex: clamp(raw.flex, 0.1, 50, 1),
    cols: Math.round(clamp(raw.cols, 1, 24, 4)),
    cell: raw.cell === null || raw.cell === undefined || raw.cell === '' ? null : Math.round(clamp(raw.cell, 0, 575, 0)),
    minW: Math.round(clamp(raw.minW, 0, 4000, 0)),
    minH: Math.round(clamp(raw.minH, 0, 4000, 0)),
    notes: text(raw.notes, 500),
  }
}

function normalizeLayout(raw, { touch = true } = {}) {
  if (raw === null || typeof raw !== 'object') throw new HttpError(400, '布局不是对象')
  const id = typeof raw.id === 'string' ? raw.id.trim().toLowerCase() : ''
  if (!LAYOUT_ID_RE.test(id)) throw new HttpError(400, '布局 id 非法（只允许小写字母、数字、- 和 _）')
  const canvasRaw = raw.canvas !== null && typeof raw.canvas === 'object' ? raw.canvas : {}
  const aspectRaw = typeof canvasRaw.aspect === 'string' ? canvasRaw.aspect.trim() : ''
  const aspectMatch = /^(\d{1,3}(?:\.\d+)?):(\d{1,3}(?:\.\d+)?)$/.exec(aspectRaw)
  let width = Math.round(clamp(canvasRaw.baseWidth, 240, 7680, 1920))
  let height = Math.round(clamp(canvasRaw.baseHeight, 240, 7680, 1080))
  if (aspectMatch) {
    const aw = Number(aspectMatch[1])
    const ah = Number(aspectMatch[2])
    if (aw > 0 && ah > 0 && Math.abs(width / height - aw / ah) / (aw / ah) > 0.002) {
      if (aw >= ah) height = Math.round((width * ah) / aw)
      else width = Math.round((height * aw) / ah)
      width = Math.round(clamp(width, 240, 7680, 1920))
      height = Math.round(clamp(height, 240, 7680, 1080))
    }
  }
  const safeRaw = canvasRaw.safe !== null && typeof canvasRaw.safe === 'object' ? canvasRaw.safe : {}
  const canvas = {
    baseWidth: width,
    baseHeight: height,
    aspect: aspectMatch ? aspectRaw : `${round(width / height, 4)}:1`,
    safe: {
      top: clamp(safeRaw.top, 0, 40, 0),
      right: clamp(safeRaw.right, 0, 40, 0),
      bottom: clamp(safeRaw.bottom, 0, 40, 0),
      left: clamp(safeRaw.left, 0, 40, 0),
    },
  }
  const regionsRaw = Array.isArray(raw.regions) ? raw.regions : []
  if (regionsRaw.length > MAX_REGIONS) throw new HttpError(400, `区域数超过上限 ${MAX_REGIONS}`)
  const seen = new Set()
  const regions = regionsRaw.map((item, index) => normalizeRegion(item, index, seen))

  const byId = new Map(regions.map(region => [region.id, region]))
  for (const region of regions) {
    if (region.parent !== null && !byId.has(region.parent)) region.parent = null
    if (region.parent === region.id) region.parent = null
  }
  // Break parent cycles: a region whose ancestor chain revisits itself loses the link.
  for (const region of regions) {
    let cursor = region.parent
    const walked = new Set([region.id])
    while (cursor !== null) {
      if (walked.has(cursor)) {
        region.parent = null
        break
      }
      walked.add(cursor)
      cursor = byId.get(cursor)?.parent ?? null
    }
  }
  return {
    version: 1,
    id,
    name: text(raw.name, 120) || id,
    target: TARGETS.has(raw.target) ? raw.target : 'game-hud',
    canvas,
    regions,
    updatedAt: touch || typeof raw.updatedAt !== 'string' ? new Date().toISOString() : raw.updatedAt,
  }
}

/**
 * Resolve every region to a rectangle in canvas percent coordinates, plus the
 * content box (inside `pad`) that its children are placed in. Handles the four
 * container modes so the canvas, the table and the code exports agree.
 */
function computeGeometry(layout) {
  const regions = layout.regions
  const byId = new Map(regions.map(region => [region.id, region]))
  const childMap = new Map()
  for (const region of regions) {
    const key = region.parent
    if (!childMap.has(key)) childMap.set(key, [])
    childMap.get(key).push(region)
  }

  const nodes = []
  const rootZone = { x: 0, y: 0, w: 100, h: 100 }

  const inset = (zone, region) => {
    const padX = zone.w * (region.pad / 100)
    const padY = zone.h * (region.pad / 100)
    return { x: zone.x + padX, y: zone.y + padY, w: Math.max(0.01, zone.w - padX * 2), h: Math.max(0.01, zone.h - padY * 2) }
  }

  const place = (zone, parent, siblings, index) => {
    const kid = siblings[index]
    if (parent === null || parent.layout === 'free') {
      return {
        x: zone.x + (zone.w * kid.x) / 100,
        y: zone.y + (zone.h * kid.y) / 100,
        w: (zone.w * kid.w) / 100,
        h: (zone.h * kid.h) / 100,
      }
    }
    if (parent.layout === 'row' || parent.layout === 'column') {
      const total = siblings.reduce((sum, item) => sum + item.flex, 0) || 1
      const gapMain = (parent.gap / 100) * (parent.layout === 'row' ? zone.w : zone.h)
      const available = (parent.layout === 'row' ? zone.w : zone.h) - gapMain * (siblings.length - 1)
      let cursor = parent.layout === 'row' ? zone.x : zone.y
      for (let i = 0; i < index; i += 1) {
        cursor += (available * siblings[i].flex) / total + gapMain
      }
      const main = Math.max(0.01, (available * kid.flex) / total)
      return parent.layout === 'row'
        ? { x: cursor, y: zone.y, w: main, h: zone.h }
        : { x: zone.x, y: cursor, w: zone.w, h: main }
    }
    // grid
    const cols = Math.max(1, parent.cols)
    const rows = Math.max(1, Math.ceil(siblings.length / cols))
    const gapX = (parent.gap / 100) * zone.w
    const gapY = (parent.gap / 100) * zone.h
    const cellW = Math.max(0.01, (zone.w - gapX * (cols - 1)) / cols)
    const cellH = Math.max(0.01, (zone.h - gapY * (rows - 1)) / rows)
    const order = kid.cell === null ? index : Math.min(kid.cell, cols * rows - 1)
    const col = order % cols
    const row = Math.floor(order / cols)
    return {
      x: zone.x + col * (cellW + gapX),
      y: zone.y + row * (cellH + gapY),
      w: cellW,
      h: cellH,
    }
  }

  const walk = (parent, parentZone, depth) => {
    const kids = childMap.get(parent === null ? null : parent.region.id) ?? []
    kids.forEach((region, index) => {
      const abs = place(parentZone, parent === null ? null : parent.region, kids, index)
      const content = inset(abs, region)
      const node = {
        region,
        abs,
        content,
        depth,
        index,
        parentId: parent === null ? null : parent.region.id,
        parentMode: parent === null ? 'free' : parent.region.layout,
        parentContent: parentZone,
        children: [],
      }
      node.rel = parentZone.w > 0 && parentZone.h > 0
        ? {
            x: ((abs.x - parentZone.x) / parentZone.w) * 100,
            y: ((abs.y - parentZone.y) / parentZone.h) * 100,
            w: (abs.w / parentZone.w) * 100,
            h: (abs.h / parentZone.h) * 100,
          }
        : { x: region.x, y: region.y, w: region.w, h: region.h }
      nodes.push(node)
      if (parent) parent.children.push(node)
      walk(node, content, depth + 1)
    })
  }
  walk(null, rootZone, 0)

  nodes.forEach((node, index) => {
    node.order = index + 1
    node.anchor = anchorOf(node.rel)
  })

  const warnings = collectWarnings(layout, nodes)
  return { nodes, byId, warnings, rootZone }
}

function anchorOf(rect) {
  const horizontal = rect.x <= 0.5 ? 'left' : Math.abs(rect.x + rect.w / 2 - 50) <= 1.5 ? 'center' : rect.x + rect.w >= 99.5 ? 'right' : 'custom'
  const vertical = rect.y <= 0.5 ? 'top' : Math.abs(rect.y + rect.h / 2 - 50) <= 1.5 ? 'middle' : rect.y + rect.h >= 99.5 ? 'bottom' : 'custom'
  return `${horizontal}-${vertical}`
}

function intersectionArea(a, b) {
  const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
  const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  return x * y
}

function collectWarnings(layout, nodes) {
  const { baseWidth, baseHeight } = layout.canvas
  const warnings = []
  const byParent = new Map()
  for (const node of nodes) {
    if (!byParent.has(node.parentId)) byParent.set(node.parentId, [])
    byParent.get(node.parentId).push(node)
  }
  for (const node of nodes) {
    const rect = node.rel
    if (rect.x < -0.01 || rect.y < -0.01 || rect.x + rect.w > 100.01 || rect.y + rect.h > 100.01) {
      warnings.push(`${node.region.name}（${node.region.id}）超出父容器边界`)
    }
    if (node.region.minW > 0 && (node.abs.w * baseWidth) / 100 + 0.5 < node.region.minW) {
      warnings.push(`${node.region.name}（${node.region.id}）实际宽度小于最小宽度 ${node.region.minW}px`)
    }
    if (node.region.minH > 0 && (node.abs.h * baseHeight) / 100 + 0.5 < node.region.minH) {
      warnings.push(`${node.region.name}（${node.region.id}）实际高度小于最小高度 ${node.region.minH}px`)
    }
    if (node.abs.w < 1 || node.abs.h < 1) {
      warnings.push(`${node.region.name}（${node.region.id}）尺寸小于画布 1%`)
    }
  }
  for (const [parentId, siblings] of byParent) {
    for (let i = 0; i < siblings.length; i += 1) {
      for (let j = i + 1; j < siblings.length; j += 1) {
        const a = siblings[i]
        const b = siblings[j]
        if (!a.region.bg && !b.region.bg) continue
        if (intersectionArea(a.abs, b.abs) > 0.5) {
          warnings.push(`同级区域重叠：${a.region.name} 与 ${b.region.name}${parentId === null ? '（根级）' : ''}`)
        }
      }
    }
  }
  return warnings
}

/* ------------------------------------------------------------------ *
 * Exports
 * ------------------------------------------------------------------ */

const fmt = value => String(round(value, 2))
const fmt4 = value => String(round(value, 4))

function mdCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ')
}

function renderMarkdown(layout, geometry) {
  const { nodes, warnings } = geometry
  const { baseWidth, baseHeight, safe } = layout.canvas
  const lines = []
  lines.push(`# UI 布局：${layout.name}（${layout.id}）`)
  lines.push('')
  lines.push(`- 目标平台：${TARGET_LABEL[layout.target]}（\`${layout.target}\`）`)
  if (typeof layout.canvas.aspect === 'string' && layout.canvas.aspect.includes(':')) {
    lines.push(`- 屏幕比例：${layout.canvas.aspect}`)
  }
  lines.push(`- 参考分辨率：${baseWidth} × ${baseHeight} px（仅用于 px 换算，布局本身是百分比）`)
  lines.push(`- 安全区（占画布百分比）：上 ${fmt(safe.top)} / 右 ${fmt(safe.right)} / 下 ${fmt(safe.bottom)} / 左 ${fmt(safe.left)}`)
  lines.push(`- 区域数量：${nodes.length}`)
  lines.push(`- 更新时间：${layout.updatedAt}`)
  lines.push('')
  lines.push('> 读法：`x/y/w/h` 是相对**父容器内容盒**的百分比；`abs` 是相对**整个画布**的百分比；`px` 按参考分辨率换算；`anchor` 可直接映射为 Godot `Control.anchor_left/top/right/bottom`（= x/100、(x+w)/100、y/100、(y+h)/100，offset 全 0）。')

  lines.push('')
  lines.push('## 层级结构')
  if (nodes.length === 0) {
    lines.push('- （空布局）')
  } else {
    for (const node of nodes) {
      const indent = '  '.repeat(node.depth)
      const parent = node.parentId === null ? '根级' : `父级 ${node.parentId}`
      const flags = [MODE_LABEL[node.region.layout], node.region.bg ? '有背景' : '无背景', node.region.visible ? '可见' : '隐藏']
      lines.push(`${indent}- ${node.region.name} (${node.region.id}) — ${parent} · ${fmt(node.rel.w)}% × ${fmt(node.rel.h)}% · ${Math.round((node.abs.w * baseWidth) / 100)}×${Math.round((node.abs.h * baseHeight) / 100)}px · ${flags.join(' · ')}${node.region.notes ? ` · ${mdCell(node.region.notes)}` : ''}`)
    }
  }

  lines.push('')
  lines.push('## 区域表')
  lines.push('')
  lines.push('| # | 区域 | id | 父级 | x% | y% | w% | h% | abs x% | abs y% | abs w% | abs h% | px x | px y | px w | px h | anchor | layout | bg | z | 备注 |')
  lines.push('|---:|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|---|:---:|---:|---|')
  for (const node of nodes) {
    const region = node.region
    const absPx = {
      x: (node.abs.x * baseWidth) / 100,
      y: (node.abs.y * baseHeight) / 100,
      w: (node.abs.w * baseWidth) / 100,
      h: (node.abs.h * baseHeight) / 100,
    }
    lines.push([
      node.order,
      mdCell(region.name),
      region.id,
      region.parent === null ? '—' : region.parent,
      fmt(node.rel.x),
      fmt(node.rel.y),
      fmt(node.rel.w),
      fmt(node.rel.h),
      fmt(node.abs.x),
      fmt(node.abs.y),
      fmt(node.abs.w),
      fmt(node.abs.h),
      Math.round(absPx.x),
      Math.round(absPx.y),
      Math.round(absPx.w),
      Math.round(absPx.h),
      node.anchor,
      `${region.layout}${region.layout === 'grid' ? `(${region.cols})` : ''}`,
      region.bg ? '是' : '—',
      region.z,
      mdCell(region.notes),
    ].join(' | ').replace(/^/, '| ').replace(/$/, ' |'))
  }

  lines.push('')
  lines.push('## 设计提示')
  lines.push('')
  lines.push('- 摆放只用百分比；像素只用于最小尺寸、字号和间距下限。')
  lines.push('- 有背景的区域通常是点击/命中区；无背景区域是立绘、特效或文字的安全摆放位。')
  lines.push('- 横排/竖排容器的子区域按 `flex` 分配主轴空间；网格容器的子区域按创建顺序（或 `cell` 序号）填格子。')
  if (warnings.length > 0) {
    lines.push('')
    lines.push('### 需要留意')
    for (const warning of warnings.slice(0, 20)) lines.push(`- ${warning}`)
    if (warnings.length > 20) lines.push(`- …另有 ${warnings.length - 20} 条`)
  } else {
    lines.push('- 当前没有越界、过小或同级重叠提醒。')
  }
  return lines.join('\n')
}

function godotVarNames(nodes) {
  const used = new Set(['root', 'content'])
  const map = new Map()
  for (const node of nodes) {
    let base = pascal(node.region.id)
    let candidate = base
    let suffix = 2
    while (used.has(candidate)) {
      candidate = `${base}${suffix}`
      suffix += 1
    }
    used.add(candidate)
    map.set(node.region.id, candidate)
  }
  return map
}

function renderGodot(layout, geometry) {
  const { nodes } = geometry
  const vars = godotVarNames(nodes)
  const lines = []
  lines.push(`# Generated by UI Layout Studio — ${layout.name} (${layout.id})`)
  lines.push(`# Target: ${TARGET_LABEL[layout.target]} · Godot 4.x Control tree · base ${layout.canvas.baseWidth}×${layout.canvas.baseHeight}`)
  lines.push(`# Updated: ${layout.updatedAt}`)
  lines.push('#')
  lines.push('# 用法：把这个文件放到项目里，然后：')
  lines.push('#   const Layout = preload("res://design/ui_layout_' + layout.id.replace(/-/g, '_') + '.gd")')
  lines.push('#   Layout.build($Hud)   # $Hud 是一个铺满屏幕的 Control')
  lines.push('#')
  lines.push('# 说明：每个区域都写成「父容器内的百分比锚点」，所以窗口缩放时保持比例；')
  lines.push('# 有 pad 的容器会多生成一个 Content Control；行/列/网格的排版意图见注释。')
  lines.push('extends RefCounted')
  lines.push('')
  lines.push('')
  lines.push('static func build(root: Control) -> void:')
  lines.push('\troot.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)')
  if (nodes.length === 0) {
    lines.push('\tpass')
  }

  const emit = (node, parentVar, indent) => {
    const varName = vars.get(node.region.id)
    const rel = node.rel
    const name = node.region.name.replace(/["\\]/g, '')
    lines.push(`${indent}# ${name} · ${MODE_LABEL[node.region.layout]} · ${fmt(rel.w)}% × ${fmt(rel.h)}%${node.region.bg ? ' · 有背景' : ''}${node.region.visible ? '' : ' · 隐藏'}`)
    lines.push(`${indent}var ${varName} := _region(${parentVar}, "${pascal(node.region.id)}", ${fmt4(rel.x / 100)}, ${fmt4(rel.y / 100)}, ${fmt4(rel.w / 100)}, ${fmt4(rel.h / 100)}, ${node.region.minW}, ${node.region.minH})`)
    if (node.region.z !== 0) lines.push(`${indent}${varName}.z_index = ${node.region.z}`)
    if (node.region.layout !== 'free') {
      lines.push(`${indent}# 排版意图：${MODE_LABEL[node.region.layout]}${node.region.layout === 'grid' ? `（${node.region.cols} 列）` : ''}，gap ${fmt(node.region.gap)}%；需要运行时增删子项时改用 HBoxContainer/VBoxContainer/GridContainer。`)
    }
    if (node.region.bg) lines.push(`${indent}# 有背景：给 ${varName} 加 ColorRect / Panel / TextureRect 作为底。`)
    if (node.region.notes) lines.push(`${indent}# 备注：${node.region.notes.replace(/\r?\n/g, ' ')}`)
    if (node.region.visible === false) lines.push(`${indent}${varName}.visible = false`)
    let hostVar = varName
    if (node.children.length > 0) {
      if (node.region.pad > 0) {
        lines.push(`${indent}var ${varName}Content := _content(${varName}, ${fmt4(node.region.pad / 100)}, ${fmt4(node.region.pad / 100)})`)
        hostVar = `${varName}Content`
      }
      for (const child of node.children) emit(child, hostVar, `\t${indent}`)
    }
  }
  for (const node of nodes) {
    if (node.parentId === null) emit(node, 'root', '\t')
  }

  lines.push('')
  lines.push('')
  lines.push('static func _region(parent: Control, node_name: String, ax: float, ay: float, aw: float, ah: float, min_w: float, min_h: float) -> Control:')
  lines.push('\tvar control := Control.new()')
  lines.push('\tcontrol.name = node_name')
  lines.push('\tcontrol.anchor_left = ax')
  lines.push('\tcontrol.anchor_top = ay')
  lines.push('\tcontrol.anchor_right = ax + aw')
  lines.push('\tcontrol.anchor_bottom = ay + ah')
  lines.push('\tcontrol.offset_left = 0.0')
  lines.push('\tcontrol.offset_top = 0.0')
  lines.push('\tcontrol.offset_right = 0.0')
  lines.push('\tcontrol.offset_bottom = 0.0')
  lines.push('\tcontrol.custom_minimum_size = Vector2(min_w, min_h)')
  lines.push('\tcontrol.mouse_filter = Control.MOUSE_FILTER_IGNORE')
  lines.push('\tparent.add_child(control)')
  lines.push('\treturn control')
  lines.push('')
  lines.push('')
  lines.push('static func _content(parent: Control, pad_x: float, pad_y: float) -> Control:')
  lines.push('\tvar control := Control.new()')
  lines.push('\tcontrol.name = "Content"')
  lines.push('\tcontrol.anchor_left = pad_x')
  lines.push('\tcontrol.anchor_top = pad_y')
  lines.push('\tcontrol.anchor_right = 1.0 - pad_x')
  lines.push('\tcontrol.anchor_bottom = 1.0 - pad_y')
  lines.push('\tcontrol.offset_left = 0.0')
  lines.push('\tcontrol.offset_top = 0.0')
  lines.push('\tcontrol.offset_right = 0.0')
  lines.push('\tcontrol.offset_bottom = 0.0')
  lines.push('\tcontrol.mouse_filter = Control.MOUSE_FILTER_IGNORE')
  lines.push('\tparent.add_child(control)')
  lines.push('\treturn control')
  return lines.join('\n')
}

function cssIdent(value) {
  return String(value).replace(/[^a-z0-9_-]/gi, '-')
}

function renderWeb(layout, geometry) {
  const { nodes } = geometry
  const layoutClass = `ui-layout-${cssIdent(layout.id)}`
  const css = []
  const html = []
  css.push(`/* Generated by UI Layout Studio — ${layout.name} (${layout.id}) */`)
  css.push(`/* ${TARGET_LABEL[layout.target]} · base ${layout.canvas.baseWidth}×${layout.canvas.baseHeight} · ${layout.updatedAt} */`)
  css.push(`.${layoutClass} {`)
  css.push('  position: relative;')
  css.push('  width: 100%;')
  css.push(`  aspect-ratio: ${layout.canvas.baseWidth} / ${layout.canvas.baseHeight};`)
  css.push('  overflow: hidden;')
  css.push('}')
  css.push('')
  css.push(`.${layoutClass} .ui-region { position: absolute; box-sizing: border-box; }`)
  css.push(`.${layoutClass} .ui-region.is-bg { background: color-mix(in oklab, currentColor 8%, transparent); }`)

  const emitNode = (node, indent) => {
    const region = node.region
    const cls = `ui-r-${cssIdent(region.id)}`
    const scoped = `.${layoutClass} .${cls}`
    const parentMode = node.parentMode
    const isFlexChild = parentMode !== 'free'
    if (!isFlexChild) {
      css.push(`${scoped} { left: ${fmt(node.rel.x)}%; top: ${fmt(node.rel.y)}%; width: ${fmt(node.rel.w)}%; height: ${fmt(node.rel.h)}%;${region.z !== 0 ? ` z-index: ${region.z};` : ''} }`)
    } else {
      css.push(`${scoped} { position: relative; left: auto; top: auto; width: auto; height: auto; flex: ${fmt(region.flex)} 1 0; min-width: 0; min-height: 0;${region.z !== 0 ? ` z-index: ${region.z};` : ''} }`)
    }
    if (region.minW > 0 || region.minH > 0) {
      css.push(`${scoped} { ${region.minW > 0 ? `min-width: ${region.minW}px; ` : ''}${region.minH > 0 ? `min-height: ${region.minH}px; ` : ''}}`)
    }
    if (!region.visible) css.push(`${scoped} { display: none; }`)

    const attrs = [`class="ui-region ${cls}${region.bg ? ' is-bg' : ''}"`, `data-name="${region.name.replace(/"/g, '&quot;')}"`]
    html.push(`${indent}<div ${attrs.join(' ')}>`)
    const hasWrapper = node.children.length > 0 && (region.pad > 0 || region.layout !== 'free')
    let childIndent = `  ${indent}`
    if (hasWrapper) {
      const contentCls = `ui-content-${cssIdent(region.id)}`
      const gapX = region.gap
      const gapY = region.gap
      css.push(`.${layoutClass} .${contentCls} { position: absolute; inset: ${fmt(region.pad)}% ${fmt(region.pad)}% ${fmt(region.pad)}% ${fmt(region.pad)}%;`)
      if (region.layout === 'row' || region.layout === 'column') {
        css.push(`  display: flex; flex-direction: ${region.layout === 'row' ? 'row' : 'column'}; gap: ${fmt(gapX)}%; align-items: stretch; }`)
      } else if (region.layout === 'grid') {
        const rows = Math.max(1, Math.ceil(node.children.length / Math.max(1, region.cols)))
        css.push(`  display: grid; grid-template-columns: repeat(${region.cols}, 1fr); grid-template-rows: repeat(${rows}, 1fr); gap: ${fmt(gapX)}% ${fmt(gapY)}%; }`)
      } else {
        css.push('}')
      }
      html.push(`${childIndent}<div class="${contentCls}">`)
      childIndent = `  ${childIndent}`
    }
    const children = region.layout === 'grid'
      ? node.children
        .map((child, treeIndex) => ({ child, treeIndex }))
        .sort((left, right) => (left.child.region.cell ?? left.treeIndex) - (right.child.region.cell ?? right.treeIndex))
        .map(item => item.child)
      : node.children
    for (const child of children) emitNode(child, childIndent)
    if (hasWrapper) html.push(`  ${indent}</div>`)
    html.push(`${indent}</div>`)
  }
  for (const node of nodes) {
    if (node.parentId === null) emitNode(node, '    ')
  }

  const document = [
    '<!-- Generated by UI Layout Studio — paste into your page, then replace the empty regions with real content. -->',
    `<div class="${layoutClass}">`,
    ...html,
    '</div>',
    '',
    '<style>',
    ...css,
    '</style>',
  ].join('\n')
  return document
}

/* ------------------------------------------------------------------ *
 * Disk IO
 * ------------------------------------------------------------------ */

async function listLayouts(dir) {
  let entries
  try {
    entries = await fsp.readdir(dir, { withFileTypes: true })
  } catch (error) {
    if (error.code === 'ENOENT') return []
    throw error
  }
  const layouts = []
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue
    const id = entry.name.slice(0, -5)
    if (!LAYOUT_ID_RE.test(id)) continue
    try {
      const raw = JSON.parse(await fsp.readFile(path.join(dir, entry.name), 'utf8'))
      const layout = normalizeLayout(raw, { touch: false })
      layouts.push({
        id: layout.id,
        name: layout.name,
        target: layout.target,
        baseWidth: layout.canvas.baseWidth,
        baseHeight: layout.canvas.baseHeight,
        regionCount: layout.regions.length,
        updatedAt: layout.updatedAt,
        file: entry.name,
      })
    } catch {
      // A broken file must not hide the rest of the folder.
    }
  }
  layouts.sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
  return layouts
}

async function readLayout(dir, id) {
  const file = layoutFile(dir, id)
  let raw
  try {
    raw = JSON.parse(await fsp.readFile(file, 'utf8'))
  } catch (error) {
    if (error.code === 'ENOENT') throw new HttpError(404, `布局不存在：${id}`)
    throw new HttpError(400, `布局文件解析失败：${error.message}`)
  }
  return { layout: normalizeLayout(raw, { touch: false }), file }
}

async function writeLayout(dir, layout) {
  await fsp.mkdir(dir, { recursive: true })
  const file = layoutFile(dir, layout.id)
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`
  await fsp.writeFile(temp, `${JSON.stringify(layout, null, 2)}\n`, 'utf8')
  await fsp.rename(temp, file)
  return file
}

/* ------------------------------------------------------------------ *
 * Plugin
 * ------------------------------------------------------------------ */

export const name = 'ui-layout-studio'

export const inject = ['webServer', 'tools', 'systemPrompt', 'workingDirectory']

export function apply(ctx) {
  /* --------------------------- web routes --------------------------- */

  const workspacePayload = workspace => ({
    id: workspace.id ?? workspace.workspaceId ?? '',
    title: workspace.title ?? path.basename(workspace.path ?? ''),
    path: workspace.path ?? '',
  })

  const state = async workspaceId => {
    const workspace = findByWorkspaceId(ctx, workspaceId)
    if (workspace === null || !workspace.path) return { workspace: null, dir: '', layouts: [] }
    const dir = layoutDirOf(workspace.path)
    return { workspace: workspacePayload(workspace), dir, layouts: await listLayouts(dir) }
  }

  const handle = async (suffix, req, res) => {
    const url = new URL(req.url ?? '/', 'http://localhost')
    if (suffix === '/state' && req.method === 'GET') {
      return sendJson(res, 200, await state(url.searchParams.get('workspaceId') ?? ''))
    }
    if (suffix === '/layout' && req.method === 'GET') {
      const workspace = findByWorkspaceId(ctx, url.searchParams.get('workspaceId') ?? '')
      if (workspace === null || !workspace.path) throw new HttpError(404, '工作区不存在')
      const dir = layoutDirOf(workspace.path)
      const id = url.searchParams.get('id') ?? ''
      const { layout } = await readLayout(dir, id)
      const geometry = computeGeometry(layout)
      return sendJson(res, 200, { layout, workspace: workspacePayload(workspace), dir, warnings: geometry.warnings })
    }
    if (suffix === '/layout' && req.method === 'POST') {
      const workspace = findByWorkspaceId(ctx, url.searchParams.get('workspaceId') ?? '')
      if (workspace === null || !workspace.path) throw new HttpError(404, '工作区不存在')
      const body = await readBody(req)
      const layout = normalizeLayout(body.layout)
      const dir = layoutDirOf(workspace.path)
      const file = await writeLayout(dir, layout)
      return sendJson(res, 200, { ok: true, layout, file, dir })
    }
    if (suffix === '/copy' && req.method === 'POST') {
      const body = await readBody(req)
      const workspace = findByWorkspaceId(ctx, String(body.workspaceId ?? ''))
      if (workspace === null || !workspace.path) throw new HttpError(404, '目标工作区不存在')
      if (body.layout === null || typeof body.layout !== 'object') throw new HttpError(400, '缺少布局数据')
      const dir = layoutDirOf(workspace.path)
      const requested = sanitizeLayoutId(body.layout.id)
      const id = await uniqueLayoutId(dir, requested)
      const layout = normalizeLayout({ ...body.layout, id })
      const file = await writeLayout(dir, layout)
      return sendJson(res, 200, {
        ok: true,
        layout,
        id,
        renamed: id !== requested,
        workspace: workspacePayload(workspace),
        dir,
        file,
      })
    }
    if (suffix === '/delete' && req.method === 'POST') {
      const workspace = findByWorkspaceId(ctx, url.searchParams.get('workspaceId') ?? '')
      if (workspace === null || !workspace.path) throw new HttpError(404, '工作区不存在')
      const body = await readBody(req)
      const dir = layoutDirOf(workspace.path)
      const file = layoutFile(dir, String(body.id ?? ''))
      try {
        await fsp.unlink(file)
      } catch (error) {
        if (error.code !== 'ENOENT') throw error
      }
      return sendJson(res, 200, { ok: true })
    }
    if (suffix === '/render' && req.method === 'POST') {
      const body = await readBody(req)
      const layout = normalizeLayout(body.layout, { touch: false })
      const geometry = computeGeometry(layout)
      return sendJson(res, 200, {
        markdown: renderMarkdown(layout, geometry),
        godot: renderGodot(layout, geometry),
        web: renderWeb(layout, geometry),
        warnings: geometry.warnings,
      })
    }
    if (suffix === '/export' && req.method === 'GET') {
      const workspace = findByWorkspaceId(ctx, url.searchParams.get('workspaceId') ?? '')
      if (workspace === null || !workspace.path) throw new HttpError(404, '工作区不存在')
      const dir = layoutDirOf(workspace.path)
      const { layout } = await readLayout(dir, url.searchParams.get('id') ?? '')
      const geometry = computeGeometry(layout)
      const format = url.searchParams.get('format') ?? 'markdown'
      const value = format === 'godot' ? renderGodot(layout, geometry) : format === 'web' ? renderWeb(layout, geometry) : renderMarkdown(layout, geometry)
      return sendJson(res, 200, { format, text: value })
    }
    throw new HttpError(404, '未知接口')
  }

  ctx.effect(() => ctx.webServer.register({
    kind: 'prefix',
    path: API,
    handler: async (req, res) => {
      const url = new URL(req.url ?? '/', 'http://localhost')
      const suffix = url.pathname.slice(API.length) || '/'
      try {
        await handle(suffix, req, res)
      } catch (error) {
        const status = error instanceof HttpError ? error.status : 500
        if (status >= 500) ctx.logger?.error?.(error)
        if (!res.headersSent) sendJson(res, status, { error: error instanceof Error ? error.message : String(error) })
        else res.end()
      }
    },
  }), 'ui-layout-studio: web routes')

  /* ----------------------------- agent ----------------------------- */

  const agentLayoutDir = async exec => {
    let cwd = null
    if (exec?.agent !== undefined) {
      try {
        cwd = await ctx.workingDirectory.ensure(exec.agent, exec.signal)
      } catch {
        cwd = null
      }
    }
    if (!cwd) cwd = ctx.workingDirectory.defaultDirectory
    // Prefer the workspace root that contains the Session directory, so the
    // page (keyed by workspace) and the agent look at the same folder.
    const workspaces = safeWorkspaceList(ctx)
    let best = null
    for (const workspace of workspaces) {
      if (!workspace.path) continue
      if (isInside(workspace.path, cwd)) {
        const resolved = path.resolve(workspace.path)
        if (best === null || resolved.length > best.length) best = resolved
      }
    }
    return layoutDirOf(best ?? cwd)
  }

  const toolOutput = description => ({
    schema: { type: 'string', description },
    render: (_args, value) => [{ type: 'text', text: String(value) }],
  })

  ctx.effect(() => ctx.tools.register({
    name: 'ui_layout_list',
    description: 'List the UI/HUD layout files stored under <workspace>/design/ui-layouts. Call this BEFORE writing or changing any game HUD, in-game UI, or front-end UI in this workspace. If a layout matches the screen you are building, read it with ui_layout_read and follow its region table instead of inventing positions.',
    parameters: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    output: toolOutput('Markdown list of layout files: id, name, target, base resolution, region count, updated time.'),
    async execute(_args, exec) {
      const dir = await agentLayoutDir(exec)
      const layouts = await listLayouts(dir)
      if (layouts.length === 0) {
        return [
          `# UI 布局文件`,
          ``,
          `目录：${dir}`,
          `（还没有布局文件）`,
          ``,
          `创建方式：`,
          `1. 让用户在侧边栏的「UI 布局工作室」里画一个布局；或`,
          `2. 调用 ui_layout_save 写入一个布局（区域用父容器内容盒的百分比：x/y/w/h）。`,
          ``,
          `注意：写任何 HUD / 界面代码前必须先确定布局，不要凭空猜坐标。`,
        ].join('\n')
      }
      const rows = layouts.map(item => `| ${item.id} | ${item.name} | ${TARGET_LABEL[item.target]} | ${item.baseWidth}×${item.baseHeight} | ${item.regionCount} | ${item.updatedAt} |`)
      return [
        `# UI 布局文件`,
        ``,
        `目录：${dir}`,
        ``,
        `| id | 名称 | 目标 | 基准 | 区域数 | 更新时间 |`,
        `|---|---|---|---|---:|---|`,
        ...rows,
        ``,
        `下一步：用 ui_layout_read 读取匹配的布局，按区域表实现界面。`,
      ].join('\n')
    },
  }), 'ui-layout-studio: list tool')

  ctx.effect(() => ctx.tools.register({
    name: 'ui_layout_read',
    description: 'Read one UI/HUD layout: returns the hierarchy, the percent-based region table (x/y/w/h relative to the parent content box, absolute canvas percentages, pixels at the base resolution, anchors), design notes and warnings. Use the table as the source of truth for positions, sizes and z-order. Set format="json" for the raw layout object, or "both" for JSON followed by the table.',
    parameters: {
      type: 'object',
      properties: {
        id: { type: 'string', description: 'Layout id, e.g. "main-hud". Use ui_layout_list to discover ids.' },
        format: { type: 'string', enum: ['table', 'json', 'both'], description: 'Default "table".' },
      },
      required: ['id'],
      additionalProperties: false,
    },
    output: toolOutput('Layout table (or raw JSON) plus the file path.'),
    async execute(args, exec) {
      const id = String(args?.id ?? '').trim().toLowerCase()
      if (!LAYOUT_ID_RE.test(id)) throw new Error('ui_layout_read: 需要合法的布局 id')
      const dir = await agentLayoutDir(exec)
      const { layout, file } = await readLayout(dir, id)
      const geometry = computeGeometry(layout)
      const format = args?.format === 'json' || args?.format === 'both' ? args.format : 'table'
      const header = `文件：${file}\n\n`
      if (format === 'json') return header + JSON.stringify(layout, null, 2)
      const table = renderMarkdown(layout, geometry)
      if (format === 'both') return header + table + '\n\n## 原始 JSON\n\n```json\n' + JSON.stringify(layout, null, 2) + '\n```'
      return header + table
    },
  }), 'ui-layout-studio: read tool')

  ctx.effect(() => ctx.tools.register({
    name: 'ui_layout_save',
    description: 'Create or overwrite a UI/HUD layout file under <workspace>/design/ui-layouts/<id>.json. Region geometry is percent-based: x/y/w/h are percentages of the parent region content box; the root canvas is 100×100. Containers use layout="row" | "column" (children sized by flex) or "grid" (children fill cols cells in order). Anchor presets are not stored: they are just x/y/w/h values. Use this when no layout exists yet or when the user asks you to change the layout.',
    parameters: {
      type: 'object',
      properties: {
        layout: {
          type: 'object',
          description: 'Full layout object: {version:1, id, name, target:"game-hud"|"web-app", canvas:{aspect:"16:9"|"16:10"|"4:3"|"3:2"|"21:9"|"1:1"|"9:16", baseWidth,baseHeight,safe:{top,right,bottom,left}}, regions:[{id,name,parent,x,y,w,h,z,bg,visible,clip,layout,gap,pad,flex,cols,cell,minW,minH,notes}]}. The screen shape is the aspect ratio; baseWidth/baseHeight are only the reference used for px conversion. id must match ^[a-z0-9][a-z0-9_-]{0,63}$.',
          additionalProperties: true,
        },
      },
      required: ['layout'],
      additionalProperties: false,
    },
    output: toolOutput('Saved file path and a short summary.'),
    async execute(args, exec) {
      const layout = normalizeLayout(args?.layout)
      const dir = await agentLayoutDir(exec)
      const file = await writeLayout(dir, layout)
      return [
        `已保存布局「${layout.name}」(${layout.id})`,
        `文件：${file}`,
        `区域：${layout.regions.length} 个 · 比例 ${layout.canvas.aspect} · 参考 ${layout.canvas.baseWidth}×${layout.canvas.baseHeight}`,
        ``,
        `接下来的界面代码请按 ui_layout_read 返回的区域表实现。`,
      ].join('\n')
    },
  }), 'ui-layout-studio: save tool')

  ctx.effect(() => ctx.systemPrompt.section({
    name: 'ui-layout-studio',
    order: 220,
    text: [
      '## UI / HUD 布局优先',
      '',
      '在本工作区写或改任何游戏 HUD、游戏内 UI、以及 Web 前端界面之前：',
      '',
      '1. 先调用 `ui_layout_list`。有匹配的布局就调用 `ui_layout_read` 读取区域表。',
      '2. 区域表是几何的唯一事实来源：位置只用百分比，`x/y/w/h` 是相对父容器内容盒的百分比，`abs` 是相对整个画布的百分比；像素只用于最小尺寸、字号和触控下限。不要凭空发明坐标、尺寸或层级。',
      '3. 表格里的 `anchor` 可以直接映射为 Godot `Control` 的 `anchor_left/top/right/bottom`；`layout=row/column/grid` 的容器优先用 HBoxContainer / VBoxContainer / GridContainer 或 CSS flex/grid 实现。',
      '4. 没有布局时：先和用户确认屏幕结构，再让用户在侧边栏「UI 布局工作室」里画，或用 `ui_layout_save` 写入；不要跳过布局直接写界面。',
      '5. 布局文件位于 `<workspace>/design/ui-layouts/*.json`，改了布局要重新 `ui_layout_read`，不要依赖记忆里的旧数值。',
    ].join('\n'),
  }), 'ui-layout-studio: prompt section')

  ctx.logger?.info?.('UI Layout Studio ready (routes under %s)', API)
}
