/**
 * UI Layout Studio — browser half.
 *
 * A percent-based, nested UI/HUD layout editor rendered as a central panel.
 * Geometry lives on the host (`design/ui-layouts/*.json`); this module only
 * edits it, previews it, and shows the generated layout table / Godot / web
 * code that the agent reads before writing UI code.
 */
window.__ModuleLoader__.load({
  id: '@local/ui-layout-studio',
  factory(require) {
    const React = require('react')
    const h = React.createElement
    const { useState, useEffect, useRef, useMemo, useCallback } = React

    const NS = 'ui-layout-studio'
    const PANEL = 'ui-layout-studio'
    const API = '/ui-layout-studio/api'

    // Screen shapes are defined by ratio. The pixel pair is only the reference
    // used to print px columns and min sizes; it never drives layout geometry.
    const ASPECT_PRESETS = {
      '16:9': [1920, 1080],
      '16:10': [1920, 1200],
      '4:3': [1440, 1080],
      '3:2': [1620, 1080],
      '21:9': [2520, 1080],
      '1:1': [1080, 1080],
      '9:16': [1080, 1920],
      '9:19.5': [1080, 2340],
    }
    const aspectKeyOf = (width, height) => {
      const ratio = width / height
      let best = ''
      let bestDiff = Infinity
      for (const [key, [w, h]] of Object.entries(ASPECT_PRESETS)) {
        const diff = Math.abs(ratio - w / h) / (w / h)
        if (diff < bestDiff) {
          bestDiff = diff
          best = key
        }
      }
      return bestDiff < 0.004 ? best : ''
    }

    /* ------------------------------------------------------------------ *
     * Dictionaries
     * ------------------------------------------------------------------ */

    const zh = {
      panel: 'UI 布局工作室',
      tagline: '把屏幕切成带锚点的百分比区域，导出布局表 / Godot / Web',
      workspace: '工作区',
      layout: '布局',
      newLayout: '新建布局',
      deleteLayout: '删除布局',
      createTitle: '新建 UI 布局',
      createHint: '布局 id 只允许小写字母、数字、- 和 _，保存为 design/ui-layouts/<id>.json。',
      name: '名称',
      id: 'ID',
      target: '目标',
      gameHud: '游戏 HUD',
      webApp: 'Web 前端',
      baseWidth: '基准宽',
      baseHeight: '基准高',
      preset: '预设',
      aspect: '屏幕比例',
      aspectHint: '画布按比例定义；参考像素只用于把百分比换算成 px，不影响布局。',
      referencePx: '参考像素（仅用于 px 换算）',
      refWidth: '参考宽 px',
      refHeight: '参考高 px',
      customAspect: '自定义比例',
      parentFrame: '父容器',
      create: '创建',
      cancel: '取消',
      delete: '删除',
      confirmDelete: '删除这个布局？',
      deleteWarn: '布局文件「{name}」会被删除，无法撤销。',
      tree: '区域树',
      addRoot: '新建区域',
      addChild: '新建子区域',
      duplicate: '复制区域',
      remove: '删除区域',
      selectHint: '在画布或区域树里选择一个区域',
      emptyTitle: '这个工作区还没有 UI 布局',
      emptyHint: '新建一个布局，把屏幕按百分比切成区域；之后写 HUD / 界面代码时，DSH 会先读这张布局表。',
      addFirst: '新建第一个布局',
      parent: '父级',
      root: '画布',
      position: '位置与尺寸（相对父容器内容盒的百分比）',
      x: 'X %',
      y: 'Y %',
      w: '宽 %',
      h: '高 %',
      z: '层级 z',
      minW: '最小宽 px',
      minH: '最小高 px',
      anchors: '锚点预设',
      fillParent: '铺满',
      topLeft: '左上',
      top: '上',
      topRight: '右上',
      left: '左',
      center: '居中',
      right: '右',
      bottomLeft: '左下',
      bottom: '下',
      bottomRight: '右下',
      container: '容器排版',
      layoutMode: '排版',
      free: '自由定位',
      row: '横排',
      column: '竖排',
      grid: '网格',
      gap: '间距 %',
      pad: '内边距 %',
      flex: '伸缩 flex',
      cols: '列数',
      cell: '格位序号',
      autoLayoutHint: '容器里的子区域由排版自动计算位置，不能直接拖动。',
      flexHint: '父容器是横排/竖排时，按 flex 分配主轴空间。',
      appearance: '外观',
      bg: '有背景（可点击区域）',
      visible: '可见',
      hidden: '隐藏',
      notes: '备注',
      notesPlaceholder: '例如：角色立绘，无背景，允许被特效覆盖',
      canvas: '画布',
      safeArea: '安全区 %（上 / 右 / 下 / 左）',
      top4: '上',
      right4: '右',
      bottom4: '下',
      left4: '左',
      exports: '导出',
      table: '布局表',
      godot: 'Godot',
      web: 'Web',
      copy: '复制',
      copied: '已复制',
      save: '保存',
      saving: '保存中…',
      saved: '已保存',
      unsaved: '未保存',
      loading: '读取中…',
      noWorkspace: '还没有打开的工作区',
      preview: '预览',
      edit: '编辑',
      showGrid: '网格',
      showSafe: '安全区',
      showLabels: '标签',
      warnings: '提醒',
      noWarnings: '没有越界、过小或重叠提醒',
      regions: '区域',
      base: '基准',
      updated: '更新',
      emptyCanvas: '新建区域后开始画布局',
      namePlaceholder: '主 HUD / 背包界面',
      idPlaceholder: 'main-hud',
      safeHint: '安全区用于避开刘海、圆角和手机手势区。',
      pxAt: '实际像素',
      containerChild: '位置由父容器排版决定',
      deleteRegionWarn: '删除区域「{name}」？子区域会上移到它的父级。',
      file: '文件',
      importJson: '导入',
      exportJson: '导出',
      copyTo: '复制到…',
      copyTitle: '复制布局到其他工作区',
      copyHint: '会以新的 id 写入目标工作区的 design/ui-layouts，不覆盖已有布局。',
      copyTarget: '目标工作区',
      copyAction: '复制',
      noOtherWorkspace: '没有其他工作区可复制',
      exported: '已导出 {name}.json',
      imported: '已导入「{name}」',
      importedRenamed: '已导入「{name}」，id 改为 {id}',
      copyDone: '已复制到「{workspace}」',
      importInvalid: '不是有效的布局文件（需要包含 regions 数组的 JSON）',
      importTooLarge: '文件太大（上限 4 MB）',
      addRegionName: '新区域',
    }

    const en = {
      panel: 'UI Layout Studio',
      tagline: 'Split the screen into anchored percent regions; export a layout table, Godot and web code.',
      workspace: 'Workspace',
      layout: 'Layout',
      newLayout: 'New layout',
      deleteLayout: 'Delete layout',
      createTitle: 'New UI layout',
      createHint: 'The id allows lowercase letters, digits, - and _, and is saved as design/ui-layouts/<id>.json.',
      name: 'Name',
      id: 'ID',
      target: 'Target',
      gameHud: 'Game HUD',
      webApp: 'Web frontend',
      baseWidth: 'Base width',
      baseHeight: 'Base height',
      preset: 'Preset',
      aspect: 'Aspect ratio',
      aspectHint: 'The canvas is defined by ratio; reference pixels only convert percentages to px.',
      referencePx: 'Reference pixels (px conversion only)',
      refWidth: 'Ref width px',
      refHeight: 'Ref height px',
      customAspect: 'Custom ratio',
      parentFrame: 'Parent',
      create: 'Create',
      cancel: 'Cancel',
      delete: 'Delete',
      confirmDelete: 'Delete this layout?',
      deleteWarn: 'The file “{name}” will be deleted. This cannot be undone.',
      tree: 'Regions',
      addRoot: 'New region',
      addChild: 'New child',
      duplicate: 'Duplicate',
      remove: 'Delete region',
      selectHint: 'Select a region on the canvas or in the tree',
      emptyTitle: 'No UI layout in this workspace yet',
      emptyHint: 'Create a layout and split the screen into percent regions. When you later write HUD or frontend code, DSH reads this table first.',
      addFirst: 'Create the first layout',
      parent: 'Parent',
      root: 'Canvas',
      position: 'Position and size (percent of the parent content box)',
      x: 'X %',
      y: 'Y %',
      w: 'W %',
      h: 'H %',
      z: 'Z',
      minW: 'Min width px',
      minH: 'Min height px',
      anchors: 'Anchor presets',
      fillParent: 'Fill',
      topLeft: '↖',
      top: '↑',
      topRight: '↗',
      left: '←',
      center: '•',
      right: '→',
      bottomLeft: '↙',
      bottom: '↓',
      bottomRight: '↘',
      container: 'Container layout',
      layoutMode: 'Mode',
      free: 'Free',
      row: 'Row',
      column: 'Column',
      grid: 'Grid',
      gap: 'Gap %',
      pad: 'Padding %',
      flex: 'Flex',
      cols: 'Columns',
      cell: 'Cell index',
      autoLayoutHint: 'Children of a container are placed automatically and cannot be dragged.',
      flexHint: 'In a row/column parent, flex shares the main axis.',
      appearance: 'Appearance',
      bg: 'Has background (hit area)',
      visible: 'Visible',
      hidden: 'Hidden',
      notes: 'Notes',
      notesPlaceholder: 'e.g. character portrait, no background, may sit under effects',
      canvas: 'Canvas',
      safeArea: 'Safe area % (top / right / bottom / left)',
      top4: 'Top',
      right4: 'Right',
      bottom4: 'Bottom',
      left4: 'Left',
      exports: 'Export',
      table: 'Layout table',
      godot: 'Godot',
      web: 'Web',
      copy: 'Copy',
      copied: 'Copied',
      save: 'Save',
      saving: 'Saving…',
      saved: 'Saved',
      unsaved: 'Unsaved',
      loading: 'Loading…',
      noWorkspace: 'No workspace is open',
      preview: 'Preview',
      edit: 'Edit',
      showGrid: 'Grid',
      showSafe: 'Safe',
      showLabels: 'Labels',
      warnings: 'Warnings',
      noWarnings: 'No overflow, tiny or overlapping regions',
      regions: 'regions',
      base: 'Base',
      updated: 'Updated',
      emptyCanvas: 'Add a region to start',
      namePlaceholder: 'Main HUD / inventory',
      idPlaceholder: 'main-hud',
      safeHint: 'Keep notches, rounded corners and gesture areas out of the safe area.',
      pxAt: 'Pixels',
      containerChild: 'Position is computed by the parent container',
      deleteRegionWarn: 'Delete “{name}”? Its children move up to its parent.',
      file: 'File',
      importJson: 'Import',
      exportJson: 'Export',
      copyTo: 'Copy to…',
      copyTitle: 'Copy layout to another workspace',
      copyHint: 'Writes the layout with a fresh id under the target workspace design/ui-layouts; existing layouts are never overwritten.',
      copyTarget: 'Target workspace',
      copyAction: 'Copy',
      noOtherWorkspace: 'No other workspace to copy into',
      exported: 'Exported {name}.json',
      imported: 'Imported “{name}”',
      importedRenamed: 'Imported “{name}” as {id}',
      copyDone: 'Copied to “{workspace}”',
      importInvalid: 'Not a layout file (JSON with a regions array is required)',
      importTooLarge: 'File is too large (4 MB max)',
      addRegionName: 'New region',
    }

    const tf = (t, key, vars) => {
      const raw = typeof t === 'function' ? t(key) : key
      let out = raw === undefined || raw === null || raw === '' ? key : String(raw)
      if (vars) {
        for (const [k, v] of Object.entries(vars)) out = out.split(`{${k}}`).join(String(v))
      }
      return out
    }

    /* ------------------------------------------------------------------ *
     * Utilities
     * ------------------------------------------------------------------ */

    const clone = value => JSON.parse(JSON.stringify(value))
    const round = (value, digits = 2) => {
      const factor = 10 ** digits
      return Math.round(value * factor) / factor
    }
    const clamp = (value, lo, hi, fallback = 0) => {
      const n = Number(value)
      return Math.min(hi, Math.max(lo, Number.isFinite(n) ? n : fallback))
    }
    const idOk = value => /^[a-z0-9][a-z0-9_-]{0,63}$/.test(value)
    const slug = value =>
      String(value || '')
        .toLowerCase()
        .replace(/[^a-z0-9_-]+/g, '-')
        .replace(/^-+|-+$/g, '')
        .slice(0, 48)

    function readPref(key) {
      try {
        return window.localStorage.getItem(key)
      } catch {
        return null
      }
    }
    function writePref(key, value) {
      try {
        if (value === null || value === undefined || value === '') window.localStorage.removeItem(key)
        else window.localStorage.setItem(key, String(value))
      } catch {
        /* storage can be disabled */
      }
    }

    async function request(path, options) {
      const response = await fetch(`${API}${path}`, {
        headers: { 'content-type': 'application/json' },
        ...options,
      })
      let data = null
      try {
        data = await response.json()
      } catch {
        data = null
      }
      if (!response.ok) throw new Error((data && data.error) || `HTTP ${response.status}`)
      return data
    }

    const qs = params =>
      Object.entries(params)
        .filter(([, value]) => value !== undefined && value !== null && value !== '')
        .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(value)}`)
        .join('&')

    const MODES = [
      ['free', 'free'],
      ['row', 'row'],
      ['column', 'column'],
      ['grid', 'grid'],
    ]

    function uniqueRegionId(layout, base) {
      const taken = new Set(layout.regions.map(region => region.id))
      if (!taken.has(base)) return base
      let index = 2
      while (taken.has(`${base}-${index}`)) index += 1
      return `${base}-${index}`
    }

    function descendants(layout, id) {
      const result = new Set()
      let changed = true
      while (changed) {
        changed = false
        for (const region of layout.regions) {
          if (region.parent === id || (region.parent !== null && result.has(region.parent))) {
            if (!result.has(region.id)) {
              result.add(region.id)
              changed = true
            }
          }
        }
      }
      return result
    }

    /* ------------------------------------------------------------------ *
     * Geometry (mirror of the host calculation)
     * ------------------------------------------------------------------ */

    function anchorOf(rect) {
      const horizontal = rect.x <= 0.5 ? 'left' : Math.abs(rect.x + rect.w / 2 - 50) <= 1.5 ? 'center' : rect.x + rect.w >= 99.5 ? 'right' : 'custom'
      const vertical = rect.y <= 0.5 ? 'top' : Math.abs(rect.y + rect.h / 2 - 50) <= 1.5 ? 'middle' : rect.y + rect.h >= 99.5 ? 'bottom' : 'custom'
      return `${horizontal}-${vertical}`
    }

    function geometryOf(layout) {
      const regions = Array.isArray(layout.regions) ? layout.regions : []
      const childMap = new Map()
      for (const region of regions) {
        const key = region.parent ?? null
        if (!childMap.has(key)) childMap.set(key, [])
        childMap.get(key).push(region)
      }
      const nodes = []
      const rootZone = { x: 0, y: 0, w: 100, h: 100 }

      const inset = (zone, region) => {
        const padX = (zone.w * region.pad) / 100
        const padY = (zone.h * region.pad) / 100
        return {
          x: zone.x + padX,
          y: zone.y + padY,
          w: Math.max(0.01, zone.w - padX * 2),
          h: Math.max(0.01, zone.h - padY * 2),
        }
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
          const mainAxis = parent.layout === 'row' ? 'w' : 'h'
          const gapMain = (parent.gap / 100) * zone[mainAxis]
          const available = zone[mainAxis] - gapMain * (siblings.length - 1)
          let cursor = parent.layout === 'row' ? zone.x : zone.y
          for (let i = 0; i < index; i += 1) {
            cursor += (available * siblings[i].flex) / total + gapMain
          }
          const main = Math.max(0.01, (available * kid.flex) / total)
          return parent.layout === 'row'
            ? { x: cursor, y: zone.y, w: main, h: zone.h }
            : { x: zone.x, y: cursor, w: zone.w, h: main }
        }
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
        const siblings = childMap.get(parent === null ? null : parent.region.id) ?? []
        siblings.forEach((region, index) => {
          const abs = place(parentZone, parent === null ? null : parent.region, siblings, index)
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
          node.rel =
            parentZone.w > 0 && parentZone.h > 0
              ? {
                  x: ((abs.x - parentZone.x) / parentZone.w) * 100,
                  y: ((abs.y - parentZone.y) / parentZone.h) * 100,
                  w: (abs.w / parentZone.w) * 100,
                  h: (abs.h / parentZone.h) * 100,
                }
              : { x: region.x, y: region.y, w: region.w, h: region.h }
          node.anchor = anchorOf(node.rel)
          nodes.push(node)
          if (parent !== null) parent.children.push(node)
          walk(node, content, depth + 1)
        })
      }
      walk(null, rootZone, 0)
      nodes.forEach((node, index) => {
        node.order = index + 1
      })
      const byId = new Map(nodes.map(node => [node.region.id, node]))
      return { nodes, byId }
    }

    /* ------------------------------------------------------------------ *
     * Small controls
     * ------------------------------------------------------------------ */

    function Btn(props) {
      const { children, primary, danger, active, small, ...rest } = props
      const className = ['uls-btn', primary ? 'is-primary' : '', danger ? 'is-danger' : '', active ? 'is-active' : '', small ? 'is-small' : '']
        .filter(Boolean)
        .join(' ')
      return h('button', { type: 'button', className, ...rest }, children)
    }

    function Num(props) {
      const { label, value, onChange, onFocus, min = -100, max = 200, step = 0.5, disabled, suffix } = props
      return h(
        'label',
        { className: 'uls-field' },
        h('span', { className: 'uls-field-label' }, label),
        h(
          'span',
          { className: 'uls-field-input' },
          h('input', {
            type: 'number',
            value: Number.isFinite(Number(value)) ? round(Number(value), 2) : 0,
            min,
            max,
            step,
            disabled,
            onFocus,
            onChange: event => onChange(Number(event.target.value)),
          }),
          suffix ? h('span', { className: 'uls-suffix' }, suffix) : null,
        ),
      )
    }

    function TextField(props) {
      const { label, value, onChange, onFocus, placeholder, mono } = props
      return h(
        'label',
        { className: 'uls-field is-block' },
        h('span', { className: 'uls-field-label' }, label),
        h('input', {
          type: 'text',
          value: value ?? '',
          placeholder,
          onFocus,
          spellCheck: false,
          style: mono ? { fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' } : undefined,
          onChange: event => onChange(event.target.value),
        }),
      )
    }

    function Row(props) {
      return h('div', { className: 'uls-row' }, props.children)
    }

    function Modal(props) {
      const { title, children, footer, onClose } = props
      return h(
        'div',
        {
          className: 'uls-modal-backdrop',
          onPointerDown: event => {
            if (event.target === event.currentTarget) onClose()
          },
        },
        h(
          'div',
          { className: 'uls-modal', role: 'dialog', 'aria-label': title },
          h('div', { className: 'uls-modal-head' }, h('strong', null, title)),
          h('div', { className: 'uls-modal-body' }, children),
          h('div', { className: 'uls-modal-foot' }, footer),
        ),
      )
    }

    /* ------------------------------------------------------------------ *
     * Panel icon
     * ------------------------------------------------------------------ */

    function PanelIcon(props) {
      const size = props.size || 18
      return h(
        'svg',
        {
          width: size,
          height: size,
          viewBox: '0 0 24 24',
          fill: 'none',
          stroke: 'currentColor',
          strokeWidth: 1.6,
          strokeLinecap: 'round',
          strokeLinejoin: 'round',
          style: { opacity: props.active ? 1 : 0.78 },
          'aria-hidden': 'true',
        },
        h('rect', { x: 3, y: 4, width: 18, height: 16, rx: 2 }),
        h('path', { d: 'M9 4v16' }),
        h('path', { d: 'M12 11h6v6h-6z', strokeDasharray: '2.2 2.2' }),
      )
    }

    /* ------------------------------------------------------------------ *
     * Canvas
     * ------------------------------------------------------------------ */

    function useFitSize(ref, baseWidth, baseHeight) {
      const [size, setSize] = useState({ w: 640, h: 360 })
      useEffect(() => {
        const element = ref.current
        if (!element) return undefined
        const measure = () => {
          const width = element.clientWidth - 28
          const height = element.clientHeight - 28
          if (width <= 40 || height <= 40) return
          const scale = Math.min(width / baseWidth, height / baseHeight)
          setSize({ w: Math.max(80, Math.round(baseWidth * scale)), h: Math.max(45, Math.round(baseHeight * scale)) })
        }
        measure()
        const observer = new ResizeObserver(measure)
        observer.observe(element)
        return () => observer.disconnect()
      }, [ref, baseWidth, baseHeight])
      return size
    }

    const HANDLES = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

    function handleStyle(handle) {
      const positions = {
        nw: [0, 0],
        n: [50, 0],
        ne: [100, 0],
        e: [100, 50],
        se: [100, 100],
        s: [50, 100],
        sw: [0, 100],
        w: [0, 50],
      }
      const [left, top] = positions[handle]
      const cursor =
        handle === 'nw' || handle === 'se'
          ? 'nwse-resize'
          : handle === 'ne' || handle === 'sw'
            ? 'nesw-resize'
            : handle === 'n' || handle === 's'
              ? 'ns-resize'
              : 'ew-resize'
      return { left: `${left}%`, top: `${top}%`, cursor }
    }

    function Canvas(props) {
      const { layout, geometry, selection, onSelect, onChange, pushHistory, previewMode, showGrid, showSafe, showLabels, t } = props
      const wrapRef = useRef(null)
      const canvasRef = useRef(null)
      const dragRef = useRef(null)
      const fit = useFitSize(wrapRef, layout.canvas.baseWidth, layout.canvas.baseHeight)
      const nodes = geometry.nodes
      const selectedNode = selection === null ? null : geometry.byId.get(selection) ?? null

      const startDrag = (event, node, mode, handle) => {
        if (previewMode) return
        event.preventDefault()
        event.stopPropagation()
        onSelect(node.region.id)
        const element = canvasRef.current
        if (!element) return
        const canFree = node.parentId === null || node.parentMode === 'free'
        if (mode !== 'move' && !canFree) return
        if (mode === 'move' && !canFree) return
        const rect = element.getBoundingClientRect()
        dragRef.current = {
          id: node.region.id,
          mode,
          handle,
          startX: event.clientX,
          startY: event.clientY,
          width: rect.width,
          height: rect.height,
          zone: node.parentContent,
          pushed: false,
          orig: {
            x: node.region.x,
            y: node.region.y,
            w: node.region.w,
            h: node.region.h,
          },
        }
        const move = moveEvent => {
          const drag = dragRef.current
          if (!drag) return
          if (!drag.pushed) {
            drag.pushed = true
            pushHistory()
          }
          const dx = ((moveEvent.clientX - drag.startX) / drag.width) * 100
          const dy = ((moveEvent.clientY - drag.startY) / drag.height) * 100
          const dxParent = (dx * 100) / drag.zone.w
          const dyParent = (dy * 100) / drag.zone.h
          const snap = value => {
            const step = moveEvent.shiftKey ? 0.1 : 0.5
            return Math.round(value / step) * step
          }
          const patch = {}
          if (drag.mode === 'move') {
            patch.x = round(snap(drag.orig.x + dxParent), 2)
            patch.y = round(snap(drag.orig.y + dyParent), 2)
          } else {
            let { x, y, w, h: height } = drag.orig
            const hd = drag.handle
            if (hd.includes('e')) w = drag.orig.w + dxParent
            if (hd.includes('s')) height = drag.orig.h + dyParent
            if (hd.includes('w')) {
              const nextW = drag.orig.w - dxParent
              if (nextW >= 0.5) {
                x = drag.orig.x + dxParent
                w = nextW
              } else {
                x = drag.orig.x + drag.orig.w - 0.5
                w = 0.5
              }
            }
            if (hd.includes('n')) {
              const nextH = drag.orig.h - dyParent
              if (nextH >= 0.5) {
                y = drag.orig.y + dyParent
                height = nextH
              } else {
                y = drag.orig.y + drag.orig.h - 0.5
                height = 0.5
              }
            }
            patch.x = round(snap(x), 2)
            patch.y = round(snap(y), 2)
            patch.w = round(Math.max(0.5, snap(w)), 2)
            patch.h = round(Math.max(0.5, snap(height)), 2)
          }
          onChange(drag.id, patch, { history: false })
        }
        const up = () => {
          dragRef.current = null
          window.removeEventListener('pointermove', move)
          window.removeEventListener('pointerup', up)
        }
        window.addEventListener('pointermove', move)
        window.addEventListener('pointerup', up)
      }

      const safe = layout.canvas.safe
      const safeInset = `${safe.top}% ${safe.right}% ${safe.bottom}% ${safe.left}%`
      const ancestors = []
      if (!previewMode && selectedNode) {
        let cursor = selectedNode
        while (cursor.parentId !== null) {
          const parent = geometry.byId.get(cursor.parentId)
          if (!parent) break
          ancestors.push(parent)
          cursor = parent
        }
      }
      const ratioLabel =
        typeof layout.canvas.aspect === 'string' && layout.canvas.aspect.includes(':')
          ? layout.canvas.aspect
          : aspectKeyOf(layout.canvas.baseWidth, layout.canvas.baseHeight)

      return h(
        'div',
        { className: 'uls-canvaswrap', ref: wrapRef },
        h(
          'div',
          {
            className: 'uls-canvas',
            ref: canvasRef,
            onPointerDown: () => onSelect(null),
            style: {
              width: `${fit.w}px`,
              height: `${fit.h}px`,
              backgroundImage: showGrid
                ? 'linear-gradient(to right, color-mix(in srgb, currentColor 7%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, currentColor 7%, transparent) 1px, transparent 1px)'
                : undefined,
              backgroundSize: showGrid ? '10% 10%' : undefined,
            },
          },
          showGrid
            ? h('div', {
                className: 'uls-canvas-finegrid',
                style: {
                  backgroundImage:
                    'linear-gradient(to right, color-mix(in srgb, currentColor 3.5%, transparent) 1px, transparent 1px), linear-gradient(to bottom, color-mix(in srgb, currentColor 3.5%, transparent) 1px, transparent 1px)',
                  backgroundSize: '2% 2%',
                },
              })
            : null,
          showSafe
            ? h('div', {
                className: 'uls-safe',
                style: { inset: safeInset },
                title: t('safeArea'),
              })
            : null,
          nodes.length === 0
            ? h('div', { className: 'uls-canvas-empty' }, t('emptyCanvas'))
            : null,
          nodes.map(node => {
            const region = node.region
            const isSelected = selection === region.id
            const canFree = node.parentId === null || node.parentMode === 'free'
            const bg = region.bg
            const label = previewMode ? String(node.order) : region.name
            const sizeText = `${Math.round(node.abs.w)}×${Math.round(node.abs.h)}%`
            return h(
              'div',
              {
                key: region.id,
                className: ['uls-region', isSelected ? 'is-sel' : '', bg ? 'is-bg' : '', region.visible ? '' : 'is-hidden', previewMode ? 'is-preview' : '']
                  .filter(Boolean)
                  .join(' '),
                style: {
                  left: `${node.abs.x}%`,
                  top: `${node.abs.y}%`,
                  width: `${node.abs.w}%`,
                  height: `${node.abs.h}%`,
                  zIndex: 10 + (region.z || 0) + (isSelected ? 500 : 0),
                  borderStyle: node.depth === 0 ? 'solid' : 'dashed',
                  borderWidth: bg ? '2px' : '1px',
                },
                title: `${region.name} · ${node.anchor} · ${Math.round(node.abs.w)}%×${Math.round(node.abs.h)}%`,
                onPointerDown: event => startDrag(event, node, 'move'),
              },
              h(
                'div',
                { className: 'uls-region-label' },
                previewMode && h('span', { className: 'uls-order' }, node.order),
                showLabels ? h('span', { className: 'uls-region-name' }, label) : null,
                showLabels && !previewMode ? h('span', { className: 'uls-region-size' }, sizeText) : null,
              ),
              isSelected && !previewMode && canFree
                ? h(
                    'div',
                    { className: 'uls-handles' },
                    HANDLES.map(handle =>
                      h('div', {
                        key: handle,
                        className: 'uls-handle',
                        style: handleStyle(handle),
                        onPointerDown: event => startDrag(event, node, 'resize', handle),
                      }),
                    ),
                  )
                : null,
              isSelected && !previewMode && region.layout !== 'free' && node.children.length > 0
                ? h('div', {
                    className: 'uls-content-outline',
                    style: {
                      inset: `${region.pad}%`,
                      borderColor: 'var(--dsw-alias-brand-primary, #7a8bff)',
                    },
                  })
                : null,
            )
          }),
          ancestors.map((node, index) =>
            h(
              'div',
              {
                key: `ancestor-${node.region.id}`,
                className: 'uls-ancestor',
                style: {
                  left: `${node.abs.x}%`,
                  top: `${node.abs.y}%`,
                  width: `${node.abs.w}%`,
                  height: `${node.abs.h}%`,
                  zIndex: 900 + index,
                },
              },
              h(
                'div',
                { className: 'uls-ancestor-label' },
                `${t('parentFrame')} · ${node.region.name} · ${Math.round(node.abs.w)}×${Math.round(node.abs.h)}%`,
              ),
              node.region.pad > 0
                ? h('div', { className: 'uls-ancestor-content', style: { inset: `${node.region.pad}%` } })
                : null,
            ),
          ),
        ),
        h(
          'div',
          { className: 'uls-canvas-meta' },
          h('span', null, `${ratioLabel || `${layout.canvas.baseWidth}×${layout.canvas.baseHeight}`} · ${t('referencePx')} ${layout.canvas.baseWidth} × ${layout.canvas.baseHeight}`),
          h('span', null, `${nodes.length} ${t('regions')}`),
          selectedNode ? h('span', null, `${t('pxAt')} ${Math.round((selectedNode.abs.w * layout.canvas.baseWidth) / 100)} × ${Math.round((selectedNode.abs.h * layout.canvas.baseHeight) / 100)}`) : null,
        ),
      )
    }

    /* ------------------------------------------------------------------ *
     * Tree
     * ------------------------------------------------------------------ */

    function Tree(props) {
      const { geometry, selection, onSelect, onAddRoot, t } = props
      return h(
        'div',
        { className: 'uls-tree' },
        h(
          'div',
          { className: 'uls-pane-head' },
          h('span', null, t('tree')),
          h(Btn, { small: true, onClick: onAddRoot, title: t('addRoot') }, '+'),
        ),
        h(
          'div',
          { className: 'uls-tree-scroll' },
          geometry.nodes.length === 0
            ? h('div', { className: 'uls-tree-empty' }, t('emptyCanvas'))
            : geometry.nodes.map(node =>
                h(
                  'div',
                  {
                    key: node.region.id,
                    className: `uls-tree-row${selection === node.region.id ? ' is-sel' : ''}`,
                    style: { paddingLeft: 8 + node.depth * 14 },
                    onClick: () => onSelect(node.region.id),
                  },
                  h('span', { className: `uls-tree-dot${node.region.bg ? ' is-bg' : ''}` }),
                  h('span', { className: 'uls-tree-name', title: node.region.notes || node.region.name }, node.region.name),
                  h('span', { className: 'uls-tree-mode' }, node.region.layout === 'free' ? '' : t(node.region.layout)),
                ),
              ),
        ),
      )
    }

    /* ------------------------------------------------------------------ *
     * Inspector
     * ------------------------------------------------------------------ */

    function Inspector(props) {
      const { layout, node, selection, geometry, t, onPatch, onLayoutPatch, onSelect, onAddChild, onDuplicate, onDelete, pushHistory, onDeleteLayout } = props

      if (!node) {
        return h(
          'div',
          { className: 'uls-inspector' },
          h('div', { className: 'uls-pane-head' }, h('span', null, t('canvas'))),
          h(
            'div',
            { className: 'uls-inspector-scroll' },
            h(TextField, {
              label: t('name'),
              value: layout.name,
              placeholder: t('namePlaceholder'),
              onFocus: pushHistory,
              onChange: value => onLayoutPatch({ name: value }),
            }),
            h(
              'div',
              { className: 'uls-field is-block' },
              h('span', { className: 'uls-field-label' }, t('target')),
              h(
                'div',
                { className: 'uls-segmented' },
                h(Btn, { small: true, active: layout.target === 'game-hud', onClick: () => onLayoutPatch({ target: 'game-hud' }, { history: true }) }, t('gameHud')),
                h(Btn, { small: true, active: layout.target === 'web-app', onClick: () => onLayoutPatch({ target: 'web-app' }, { history: true }) }, t('webApp')),
              ),
            ),
            h(
              'div',
              { className: 'uls-section-title' },
              t('base'),
            ),
            h(
              'div',
              { className: 'uls-field is-block' },
              h('span', { className: 'uls-field-label' }, t('aspect')),
              h(
                'select',
                {
                  value: aspectKeyOf(layout.canvas.baseWidth, layout.canvas.baseHeight) || 'custom',
                  onChange: event => {
                    const key = event.target.value
                    if (key === 'custom') return
                    const [width, height] = ASPECT_PRESETS[key]
                    onLayoutPatch({ canvas: { ...layout.canvas, aspect: key, baseWidth: width, baseHeight: height } }, { history: true })
                  },
                },
                Object.keys(ASPECT_PRESETS).map(key => h('option', { key, value: key }, key)),
                aspectKeyOf(layout.canvas.baseWidth, layout.canvas.baseHeight)
                  ? null
                  : h('option', { key: 'custom', value: 'custom' }, t('customAspect')),
              ),
            ),
            h(
              Row,
              null,
              h(Num, {
                label: t('refWidth'),
                value: layout.canvas.baseWidth,
                min: 240,
                max: 7680,
                step: 1,
                onFocus: pushHistory,
                onChange: value => onLayoutPatch({ canvas: { ...layout.canvas, baseWidth: clamp(value, 240, 7680, 1920) } }),
              }),
              h(Num, {
                label: t('refHeight'),
                value: layout.canvas.baseHeight,
                min: 240,
                max: 7680,
                step: 1,
                onFocus: pushHistory,
                onChange: value => onLayoutPatch({ canvas: { ...layout.canvas, baseHeight: clamp(value, 240, 7680, 1080) } }),
              }),
            ),
            h('p', { className: 'uls-hint' }, t('aspectHint')),
            h('div', { className: 'uls-section-title' }, t('safeArea')),
            h(
              Row,
              null,
              h(Num, {
                label: t('top4'),
                value: layout.canvas.safe.top,
                min: 0,
                max: 40,
                onFocus: pushHistory,
                onChange: value => onLayoutPatch({ canvas: { ...layout.canvas, safe: { ...layout.canvas.safe, top: clamp(value, 0, 40, 0) } } }),
              }),
              h(Num, {
                label: t('right4'),
                value: layout.canvas.safe.right,
                min: 0,
                max: 40,
                onFocus: pushHistory,
                onChange: value => onLayoutPatch({ canvas: { ...layout.canvas, safe: { ...layout.canvas.safe, right: clamp(value, 0, 40, 0) } } }),
              }),
              h(Num, {
                label: t('bottom4'),
                value: layout.canvas.safe.bottom,
                min: 0,
                max: 40,
                onFocus: pushHistory,
                onChange: value => onLayoutPatch({ canvas: { ...layout.canvas, safe: { ...layout.canvas.safe, bottom: clamp(value, 0, 40, 0) } } }),
              }),
              h(Num, {
                label: t('left4'),
                value: layout.canvas.safe.left,
                min: 0,
                max: 40,
                onFocus: pushHistory,
                onChange: value => onLayoutPatch({ canvas: { ...layout.canvas, safe: { ...layout.canvas.safe, left: clamp(value, 0, 40, 0) } } }),
              }),
            ),
            h('p', { className: 'uls-hint' }, t('safeHint')),
            h('div', { className: 'uls-spacer' }),
            h(Btn, { danger: true, onClick: onDeleteLayout }, t('deleteLayout')),
            h('p', { className: 'uls-hint' }, `${t('file')}: design/ui-layouts/${layout.id}.json`),
          ),
        )
      }

      const region = node.region
      const canFree = node.parentId === null || node.parentMode === 'free'
      const parentOptions = layout.regions.filter(item => item.id !== region.id && !descendants(layout, region.id).has(item.id))
      const parentRegions = new Map(layout.regions.map(item => [item.id, item]))
      const parentRegion = region.parent === null ? null : parentRegions.get(region.parent) ?? null

      const setAnchor = (horizontal, vertical) => {
        const x = horizontal === 'left' ? 0 : horizontal === 'center' ? 50 - region.w / 2 : 100 - region.w
        const y = vertical === 'top' ? 0 : vertical === 'middle' ? 50 - region.h / 2 : 100 - region.h
        onPatch({ x: round(x, 2), y: round(y, 2) }, { history: true })
      }

      return h(
        'div',
        { className: 'uls-inspector' },
        h(
          'div',
          { className: 'uls-pane-head' },
          h('span', null, region.name || region.id),
          h(
            'span',
            { className: 'uls-pane-actions' },
            h(Btn, { small: true, onClick: onDuplicate, title: t('duplicate') }, '⧉'),
            h(Btn, { small: true, danger: true, onClick: onDelete, title: t('remove') }, '✕'),
          ),
        ),
        h(
          'div',
          { className: 'uls-inspector-scroll' },
          h(TextField, {
            label: t('name'),
            value: region.name,
            onFocus: pushHistory,
            onChange: value => onPatch({ name: value }),
          }),
          h(
            'div',
            { className: 'uls-field is-block' },
            h('span', { className: 'uls-field-label' }, t('parent')),
            h(
              'select',
              {
                value: region.parent ?? '',
                onFocus: pushHistory,
                onChange: event => onPatch({ parent: event.target.value === '' ? null : event.target.value }),
              },
              h('option', { value: '' }, t('root')),
              parentOptions.map(item => h('option', { key: item.id, value: item.id }, item.name)),
            ),
          ),
          h('div', { className: 'uls-section-title' }, t('position')),
          canFree
            ? h(
                Row,
                null,
                h(Num, { label: t('x'), value: region.x, onFocus: pushHistory, onChange: value => onPatch({ x: round(value, 2) }) }),
                h(Num, { label: t('y'), value: region.y, onFocus: pushHistory, onChange: value => onPatch({ y: round(value, 2) }) }),
                h(Num, { label: t('w'), value: region.w, min: 0.5, onFocus: pushHistory, onChange: value => onPatch({ w: round(clamp(value, 0.5, 200, region.w), 2) }) }),
                h(Num, { label: t('h'), value: region.h, min: 0.5, onFocus: pushHistory, onChange: value => onPatch({ h: round(clamp(value, 0.5, 200, region.h), 2) }) }),
              )
            : h('p', { className: 'uls-hint' }, t('autoLayoutHint')),
          canFree
            ? h(
                'div',
                { className: 'uls-anchors' },
                h('div', { className: 'uls-anchor-grid' },
                  ['top', 'middle', 'bottom'].map(vertical =>
                    ['left', 'center', 'right'].map(horizontal =>
                      h(
                        'button',
                        {
                          key: `${horizontal}-${vertical}`,
                          type: 'button',
                          className: 'uls-anchor',
                          title: `${t(vertical === 'middle' ? 'center' : vertical)} ${t(horizontal === 'center' ? 'center' : horizontal)}`,
                          onClick: () => setAnchor(horizontal, vertical),
                        },
                        h('span', null, '·'),
                      ),
                    ),
                  ),
                ),
                h(Btn, { small: true, onClick: () => onPatch({ x: 0, y: 0, w: round(region.w, 2), h: round(region.h, 2) }, { history: true }) }, t('topLeft')),
                h(Btn, { small: true, onClick: () => onPatch({ x: 0, y: 0, w: 100, h: 100 }, { history: true }) }, t('fillParent')),
              )
            : null,
          h(
            Row,
            null,
            h(Num, { label: t('z'), value: region.z, min: -100, max: 100, step: 1, onFocus: pushHistory, onChange: value => onPatch({ z: Math.round(value) }) }),
            h(Num, { label: t('minW'), value: region.minW, min: 0, max: 4000, step: 1, onFocus: pushHistory, onChange: value => onPatch({ minW: Math.round(clamp(value, 0, 4000, 0)) }) }),
            h(Num, { label: t('minH'), value: region.minH, min: 0, max: 4000, step: 1, onFocus: pushHistory, onChange: value => onPatch({ minH: Math.round(clamp(value, 0, 4000, 0)) }) }),
          ),
          h('div', { className: 'uls-section-title' }, t('container')),
          h(
            'div',
            { className: 'uls-field is-block' },
            h('span', { className: 'uls-field-label' }, t('layoutMode')),
            h(
              'div',
              { className: 'uls-segmented' },
              MODES.map(([value]) => h(Btn, { key: value, small: true, active: region.layout === value, onClick: () => onPatch({ layout: value }, { history: true }) }, t(value))),
            ),
          ),
          region.layout !== 'free'
            ? h(
                Row,
                null,
                h(Num, { label: t('gap'), value: region.gap, min: 0, max: 30, onFocus: pushHistory, onChange: value => onPatch({ gap: round(clamp(value, 0, 30, 0), 2) }) }),
                region.layout === 'grid'
                  ? h(Num, { label: t('cols'), value: region.cols, min: 1, max: 24, step: 1, onFocus: pushHistory, onChange: value => onPatch({ cols: Math.round(clamp(value, 1, 24, 4)) }) })
                  : null,
              )
            : null,
          h(
            Row,
            null,
            h(Num, { label: t('pad'), value: region.pad, min: 0, max: 30, onFocus: pushHistory, onChange: value => onPatch({ pad: round(clamp(value, 0, 30, 0), 2) }) }),
            parentRegion && (parentRegion.layout === 'row' || parentRegion.layout === 'column')
              ? h(Num, { label: t('flex'), value: region.flex, min: 0.1, max: 50, onFocus: pushHistory, onChange: value => onPatch({ flex: round(clamp(value, 0.1, 50, 1), 2) }) })
              : null,
            parentRegion && parentRegion.layout === 'grid'
              ? h(Num, {
                  label: t('cell'),
                  value: region.cell === null || region.cell === undefined ? '' : region.cell,
                  min: 0,
                  max: 575,
                  step: 1,
                  onFocus: pushHistory,
                  onChange: value => onPatch({ cell: Number.isFinite(Number(value)) && String(value) !== '' ? Math.round(clamp(value, 0, 575, 0)) : null }),
                })
              : null,
          ),
          parentRegion && (parentRegion.layout === 'row' || parentRegion.layout === 'column')
            ? h('p', { className: 'uls-hint' }, t('flexHint'))
            : null,
          h('div', { className: 'uls-section-title' }, t('appearance')),
          h(
            'label',
            { className: 'uls-check' },
            h('input', { type: 'checkbox', checked: region.bg, onChange: event => onPatch({ bg: event.target.checked }, { history: true }) }),
            h('span', null, t('bg')),
          ),
          h(
            'label',
            { className: 'uls-check' },
            h('input', { type: 'checkbox', checked: region.visible, onChange: event => onPatch({ visible: event.target.checked }, { history: true }) }),
            h('span', null, t('visible')),
          ),
          h(
            'label',
            { className: 'uls-field is-block' },
            h('span', { className: 'uls-field-label' }, t('notes')),
            h('textarea', {
              value: region.notes,
              rows: 3,
              placeholder: t('notesPlaceholder'),
              onFocus: pushHistory,
              onChange: event => onPatch({ notes: event.target.value }),
            }),
          ),
          h(
            'div',
            { className: 'uls-meta' },
            h('div', null, `${t('pxAt')}: ${Math.round((node.abs.w * layout.canvas.baseWidth) / 100)} × ${Math.round((node.abs.h * layout.canvas.baseHeight) / 100)} px`),
            h('div', null, `abs: ${round(node.abs.x, 1)}, ${round(node.abs.y, 1)} · ${round(node.abs.w, 1)} × ${round(node.abs.h, 1)}%`),
            h('div', null, `anchor: ${node.anchor}`),
          ),
          h(Btn, { small: true, onClick: onAddChild }, `+ ${t('addChild')}`),
        ),
      )
    }

    /* ------------------------------------------------------------------ *
     * App
     * ------------------------------------------------------------------ */

    function App(props) {
      const { t, useWorkspaces } = props
      const snapshot = useWorkspaces(state => state)
      const workspaces = snapshot && Array.isArray(snapshot.items) ? snapshot.items : []

      const [workspaceId, setWorkspaceId] = useState(() => readPref('uls.workspace') || '')
      const [layouts, setLayouts] = useState([])
      const [layoutId, setLayoutId] = useState(() => readPref('uls.layout') || '')
      const [layout, setLayout] = useState(null)
      const [selection, setSelection] = useState(null)
      const [dirty, setDirty] = useState(false)
      const [saving, setSaving] = useState(false)
      const [status, setStatus] = useState(null)
      const [warnings, setWarnings] = useState([])
      const [dir, setDir] = useState('')
      const [loading, setLoading] = useState(false)
      const [tab, setTab] = useState('table')
      const [preview, setPreview] = useState({ markdown: '', godot: '', web: '' })
      const [copied, setCopied] = useState('')
      const [showGrid, setShowGrid] = useState(true)
      const [showSafe, setShowSafe] = useState(true)
      const [showLabels, setShowLabels] = useState(true)
      const [previewMode, setPreviewMode] = useState(false)
      const [createOpen, setCreateOpen] = useState(false)
      const [deleteTarget, setDeleteTarget] = useState(null)
      const [copyOpen, setCopyOpen] = useState(false)

      const layoutRef = useRef(null)
      const layoutIdRef = useRef(layoutId)
      const importRef = useRef(null)
      const pastRef = useRef([])
      const futureRef = useRef([])
      const [, setHistoryVersion] = useState(0)
      const saveTimerRef = useRef(null)
      const previewIdRef = useRef('')

      layoutIdRef.current = layoutId

      const applyLayout = useCallback(next => {
        layoutRef.current = next
        setLayout(next)
      }, [])

      const pushHistory = useCallback(() => {
        const current = layoutRef.current
        if (!current) return
        pastRef.current = [...pastRef.current.slice(-59), current]
        futureRef.current = []
        setHistoryVersion(value => value + 1)
      }, [])

      const commit = useCallback((next, options = {}) => {
        if (!layoutRef.current) return
        if (options.history !== false) pushHistory()
        layoutRef.current = next
        setLayout(next)
        setDirty(true)
      }, [pushHistory])

      const updateRegion = useCallback((id, patch, options = {}) => {
        const current = layoutRef.current
        if (!current) return
        const regions = current.regions.map(region => (region.id === id ? { ...region, ...patch } : region))
        commit({ ...current, regions }, { history: false, ...options })
      }, [commit])

      const patchLayout = useCallback((patch, options = {}) => {
        const current = layoutRef.current
        if (!current) return
        commit({ ...current, ...patch }, { history: false, ...options })
      }, [commit])

      /* ------------------------- data loading ------------------------- */

      useEffect(() => {
        if (workspaces.length === 0) return
        if (workspaceId && workspaces.some(item => item.workspaceId === workspaceId)) return
        const stored = readPref('uls.workspace')
        const pick = stored && workspaces.some(item => item.workspaceId === stored) ? stored : workspaces[0].workspaceId
        setWorkspaceId(pick)
      }, [workspaces, workspaceId])

      useEffect(() => {
        writePref('uls.workspace', workspaceId)
      }, [workspaceId])

      useEffect(() => {
        if (!workspaceId) return undefined
        let alive = true
        setLoading(true)
        request(`/state?${qs({ workspaceId })}`)
          .then(data => {
            if (!alive) return
            setLayouts(Array.isArray(data.layouts) ? data.layouts : [])
            setDir(data.dir || '')
            const stored = readPref(`uls.layout.${workspaceId}`)
            const current = layoutIdRef.current
            const pick =
              (current && data.layouts.find(item => item.id === current)) ||
              (stored && data.layouts.find(item => item.id === stored)) ||
              data.layouts[0] ||
              null
            if (pick) {
              setLayoutId(pick.id)
            } else {
              setLayoutId('')
              applyLayout(null)
              setDirty(false)
            }
          })
          .catch(error => setStatus({ kind: 'error', text: error.message }))
          .finally(() => {
            if (alive) setLoading(false)
          })
        return () => {
          alive = false
        }
      }, [workspaceId, applyLayout])

      useEffect(() => {
        if (!workspaceId || !layoutId) return undefined
        let alive = true
        setLoading(true)
        request(`/layout?${qs({ workspaceId, id: layoutId })}`)
          .then(data => {
            if (!alive) return
            applyLayout(data.layout)
            setWarnings(Array.isArray(data.warnings) ? data.warnings : [])
            setDirty(false)
            setSelection(null)
            pastRef.current = []
            futureRef.current = []
            setHistoryVersion(value => value + 1)
            writePref(`uls.layout.${workspaceId}`, layoutId)
            writePref('uls.layout', layoutId)
          })
          .catch(error => setStatus({ kind: 'error', text: error.message }))
          .finally(() => {
            if (alive) setLoading(false)
          })
        return () => {
          alive = false
        }
      }, [workspaceId, layoutId, applyLayout])

      /* ---------------------------- saving ---------------------------- */

      const refreshList = useCallback(async () => {
        if (!workspaceId) return null
        try {
          const data = await request(`/state?${qs({ workspaceId })}`)
          setLayouts(Array.isArray(data.layouts) ? data.layouts : [])
          setDir(data.dir || '')
          return data
        } catch {
          /* the next save will report a real error */
          return null
        }
      }, [workspaceId])

      const saveNow = useCallback(async () => {
        const current = layoutRef.current
        if (!current || !workspaceId) return
        setSaving(true)
        try {
          const data = await request(`/layout?${qs({ workspaceId })}`, {
            method: 'POST',
            body: JSON.stringify({ layout: current }),
          })
          if (layoutRef.current === current) {
            layoutRef.current = data.layout
            setLayout(data.layout)
            setDirty(false)
          } else {
            window.setTimeout(() => { void saveNow() }, 250)
          }
          setWarnings(Array.isArray(data.warnings) ? data.warnings : [])
          void refreshList()
        } catch (error) {
          setStatus({ kind: 'error', text: error.message })
        } finally {
          setSaving(false)
        }
      }, [workspaceId, refreshList])

      useEffect(() => {
        if (!dirty || !layout || !workspaceId) return undefined
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = window.setTimeout(() => { void saveNow() }, 800)
        return () => {
          if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
        }
      }, [layout, dirty, workspaceId, saveNow])

      useEffect(() => {
        if (!layout) {
          previewIdRef.current = ''
          setPreview({ markdown: '', godot: '', web: '' })
          return undefined
        }
        if (previewIdRef.current !== layout.id) {
          previewIdRef.current = layout.id
          setPreview({ markdown: '', godot: '', web: '' })
        }
        let alive = true
        const timer = window.setTimeout(() => {
          request('/render', { method: 'POST', body: JSON.stringify({ layout }) })
            .then(data => {
              if (!alive) return
              setPreview({ markdown: data.markdown || '', godot: data.godot || '', web: data.web || '' })
              if (Array.isArray(data.warnings)) setWarnings(data.warnings)
            })
            .catch(() => {})
        }, 350)
        return () => {
          alive = false
          window.clearTimeout(timer)
        }
      }, [layout])

      useEffect(() => {
        if (!status) return undefined
        const timer = window.setTimeout(() => setStatus(null), 4200)
        return () => window.clearTimeout(timer)
      }, [status])

      /* --------------------------- shortcuts -------------------------- */

      const undo = useCallback(() => {
        const previous = pastRef.current.pop()
        if (!previous || !layoutRef.current) return
        futureRef.current.unshift(layoutRef.current)
        layoutRef.current = previous
        setLayout(previous)
        setDirty(true)
        setHistoryVersion(value => value + 1)
      }, [])

      const redo = useCallback(() => {
        const next = futureRef.current.shift()
        if (!next || !layoutRef.current) return
        pastRef.current.push(layoutRef.current)
        layoutRef.current = next
        setLayout(next)
        setDirty(true)
        setHistoryVersion(value => value + 1)
      }, [])

      const removeRegion = useCallback((id) => {
        const current = layoutRef.current
        if (!current) return
        const target = current.regions.find(region => region.id === id)
        if (!target) return
        const regions = current.regions
          .filter(region => region.id !== id)
          .map(region => (region.parent === id ? { ...region, parent: target.parent } : region))
        commit({ ...current, regions })
        if (selection === id) setSelection(null)
      }, [commit, selection])

      const duplicateRegion = useCallback((id) => {
        const current = layoutRef.current
        if (!current) return
        const source = current.regions.find(region => region.id === id)
        if (!source) return
        const nextId = uniqueRegionId(current, `${source.id}-copy`)
        const copy = {
          ...clone(source),
          id: nextId,
          name: `${source.name} 副本`,
          x: source.x + 2,
          y: source.y + 2,
          z: source.z + 1,
        }
        commit({ ...current, regions: [...current.regions, copy] })
        setSelection(nextId)
      }, [commit])

      const addRegion = useCallback((parentId = null) => {
        const current = layoutRef.current
        if (!current) return
        const isChild = parentId !== null
        const region = {
          id: uniqueRegionId(current, 'region'),
          name: t('addRegionName'),
          parent: parentId,
          x: isChild ? 10 : 8,
          y: isChild ? 10 : 8,
          w: isChild ? 80 : 36,
          h: isChild ? 80 : 28,
          z: 0,
          bg: false,
          visible: true,
          clip: false,
          layout: 'free',
          gap: 0,
          pad: 0,
          flex: 1,
          cols: 4,
          cell: null,
          minW: 0,
          minH: 0,
          notes: '',
        }
        commit({ ...current, regions: [...current.regions, region] })
        setSelection(region.id)
      }, [commit, t])

      const geometry = useMemo(() => (layout ? geometryOf(layout) : { nodes: [], byId: new Map() }), [layout])
      const selectedNode = selection === null ? null : geometry.byId.get(selection) ?? null

      useEffect(() => {
        const onKeyDown = event => {
          const tag = (event.target && event.target.tagName) || ''
          const typing = tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || event.target?.isContentEditable
          const mod = event.metaKey || event.ctrlKey
          if (mod && event.key.toLowerCase() === 's') {
            event.preventDefault()
            void saveNow()
            return
          }
          if (mod && event.key.toLowerCase() === 'z') {
            event.preventDefault()
            if (event.shiftKey) redo()
            else undo()
            return
          }
          if (event.key === 'Escape') {
            if (copyOpen) setCopyOpen(false)
            else if (createOpen) setCreateOpen(false)
            else if (deleteTarget) setDeleteTarget(null)
            else setSelection(null)
            return
          }
          if (createOpen || deleteTarget || copyOpen) return
          if (mod && event.key.toLowerCase() === 'd' && !typing) {
            if (selection) {
              event.preventDefault()
              duplicateRegion(selection)
            }
            return
          }
          if (mod && event.key.toLowerCase() === 'd') return
          if (typing || previewMode) return
          if ((event.key === 'Delete' || event.key === 'Backspace') && selection) {
            event.preventDefault()
            const node = geometry.byId.get(selection)
            if (node && node.children.length > 0) setDeleteTarget({ id: selection })
            else removeRegion(selection)
            return
          }
          if (selection && event.key.startsWith('Arrow')) {
            const node = geometry.byId.get(selection)
            if (!node) return
            const canFree = node.parentId === null || node.parentMode === 'free'
            if (!canFree) return
            event.preventDefault()
            const step = event.shiftKey ? 5 : 0.5
            const patch = { x: node.region.x, y: node.region.y }
            if (event.key === 'ArrowLeft') patch.x = round(patch.x - step, 2)
            if (event.key === 'ArrowRight') patch.x = round(patch.x + step, 2)
            if (event.key === 'ArrowUp') patch.y = round(patch.y - step, 2)
            if (event.key === 'ArrowDown') patch.y = round(patch.y + step, 2)
            updateRegion(selection, patch, { history: true })
          }
        }
        window.addEventListener('keydown', onKeyDown)
        return () => window.removeEventListener('keydown', onKeyDown)
      }, [selection, geometry, previewMode, createOpen, deleteTarget, copyOpen, saveNow, undo, redo, duplicateRegion, removeRegion, updateRegion])

      /* ---------------------------- actions --------------------------- */

      const openCreate = () => setCreateOpen(true)

      const createLayout = async draft => {
        if (!workspaceId) return
        try {
          const body = {
            layout: {
              version: 1,
              id: draft.id,
              name: draft.name || draft.id,
              target: draft.target,
              canvas: {
                aspect: draft.aspect || aspectKeyOf(draft.baseWidth, draft.baseHeight),
                baseWidth: draft.baseWidth,
                baseHeight: draft.baseHeight,
                safe: { top: 0, right: 0, bottom: 0, left: 0 },
              },
              regions: [],
              updatedAt: new Date().toISOString(),
            },
          }
          await request(`/layout?${qs({ workspaceId })}`, { method: 'POST', body: JSON.stringify(body) })
          setCreateOpen(false)
          await refreshList()
          setLayoutId(draft.id)
        } catch (error) {
          setStatus({ kind: 'error', text: error.message })
        }
      }

      const deleteLayout = async () => {
        const target = deleteTarget
        if (!target || !workspaceId) return
        try {
          await request(`/delete?${qs({ workspaceId })}`, { method: 'POST', body: JSON.stringify({ id: target.id }) })
          setDeleteTarget(null)
          const wasCurrent = layoutId === target.id
          if (wasCurrent) {
            if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current)
            applyLayout(null)
            setDirty(false)
            setSelection(null)
          }
          const data = await refreshList()
          if (wasCurrent) {
            const remaining = data && Array.isArray(data.layouts) ? data.layouts : []
            setLayoutId(remaining[0] ? remaining[0].id : '')
          }
        } catch (error) {
          setStatus({ kind: 'error', text: error.message })
        }
      }

      const exportFile = () => {
        const current = layoutRef.current
        if (!current) return
        try {
          const blob = new Blob([`${JSON.stringify(current, null, 2)}\n`], { type: 'application/json' })
          const url = URL.createObjectURL(blob)
          const link = document.createElement('a')
          link.href = url
          link.download = `${current.id}.json`
          document.body.appendChild(link)
          link.click()
          link.remove()
          window.setTimeout(() => URL.revokeObjectURL(url), 1500)
          setStatus({ kind: 'ok', text: tf(t, 'exported', { name: current.id }) })
        } catch (error) {
          setStatus({ kind: 'error', text: error.message })
        }
      }

      const importFile = async file => {
        if (!file || !workspaceId) return
        if (file.size > 4 * 1024 * 1024) {
          setStatus({ kind: 'error', text: t('importTooLarge') })
          return
        }
        let raw = null
        try {
          const parsed = JSON.parse(await file.text())
          raw = parsed && typeof parsed === 'object' && parsed.layout && typeof parsed.layout === 'object' ? parsed.layout : parsed
        } catch {
          setStatus({ kind: 'error', text: t('importInvalid') })
          return
        }
        if (!raw || typeof raw !== 'object' || !Array.isArray(raw.regions)) {
          setStatus({ kind: 'error', text: t('importInvalid') })
          return
        }
        try {
          if (dirty) await saveNow()
          const data = await request(`/copy?${qs({ workspaceId })}`, {
            method: 'POST',
            body: JSON.stringify({ layout: raw, workspaceId }),
          })
          await refreshList()
          setLayoutId(data.layout.id)
          setStatus({
            kind: 'ok',
            text: data.renamed
              ? tf(t, 'importedRenamed', { name: data.layout.name, id: data.layout.id })
              : tf(t, 'imported', { name: data.layout.name }),
          })
        } catch (error) {
          setStatus({ kind: 'error', text: error.message })
        }
      }

      const copyToWorkspace = async targetId => {
        const current = layoutRef.current
        if (!current || !targetId) return
        try {
          const data = await request(`/copy?${qs({ workspaceId: targetId })}`, {
            method: 'POST',
            body: JSON.stringify({ layout: current, workspaceId: targetId }),
          })
          setCopyOpen(false)
          const workspaceName = (data.workspace && (data.workspace.title || data.workspace.path)) || targetId
          setStatus({
            kind: 'ok',
            text: `${tf(t, 'copyDone', { workspace: workspaceName })}${data.renamed ? ` (${data.id})` : ''}`,
          })
        } catch (error) {
          setStatus({ kind: 'error', text: error.message })
        }
      }

      const copy = async key => {
        const value = preview[key] || ''
        try {
          await navigator.clipboard.writeText(value)
          setCopied(key)
          window.setTimeout(() => setCopied(''), 1600)
        } catch {
          setStatus({ kind: 'error', text: 'Clipboard unavailable' })
        }
      }

      const currentLayoutOption = layouts.find(item => item.id === layoutId)
      const saveLabel = saving ? t('saving') : dirty ? t('unsaved') : t('saved')
      const previewKey = tab === 'table' ? 'markdown' : tab

      return h(
        'div',
        { className: 'uls-root' },
        h('style', null, CSS),
        h(
          'div',
          { className: 'uls-header' },
          h(
            'div',
            { className: 'uls-brand' },
            h('div', { className: 'uls-brand-title' }, t('panel')),
            h('div', { className: 'uls-brand-sub' }, t('tagline')),
          ),
          h(
            'div',
            { className: 'uls-header-controls' },
            h(
              'label',
              { className: 'uls-inline-field' },
              h('span', null, t('workspace')),
              h(
                'select',
                {
                  value: workspaceId,
                  onChange: event => {
                    const next = event.target.value
                    setWorkspaceId(next)
                    setSelection(null)
                    setLayouts([])
                    setLayoutId('')
                    applyLayout(null)
                  },
                },
                workspaces.length === 0 ? h('option', { value: '' }, t('noWorkspace')) : null,
                workspaces.map(item => h('option', { key: item.workspaceId, value: item.workspaceId }, item.title || item.path)),
              ),
            ),
            h(
              'label',
              { className: 'uls-inline-field' },
              h('span', null, t('layout')),
              h(
                'select',
                {
                  value: layoutId,
                  disabled: layouts.length === 0,
                  onChange: event => setLayoutId(event.target.value),
                },
                layouts.length === 0 ? h('option', { value: '' }, '—') : null,
                layouts.map(item => h('option', { key: item.id, value: item.id }, `${item.name} (${item.id})`)),
              ),
            ),
            h(Btn, { onClick: openCreate, disabled: !workspaceId }, `+ ${t('newLayout')}`),
            h('input', {
              ref: importRef,
              type: 'file',
              accept: 'application/json,.json',
              style: { display: 'none' },
              onChange: event => {
                const file = event.target.files && event.target.files[0]
                event.target.value = ''
                if (file) void importFile(file)
              },
            }),
            h(Btn, { small: true, disabled: !workspaceId, title: t('importJson'), onClick: () => importRef.current && importRef.current.click() }, t('importJson')),
            h(Btn, { small: true, disabled: !layout, title: t('exportJson'), onClick: exportFile }, t('exportJson')),
            h(Btn, { small: true, disabled: !layout || workspaces.length < 2, title: t('copyTo'), onClick: () => setCopyOpen(true) }, t('copyTo')),
            h(
              'span',
              { className: `uls-save-state${dirty ? ' is-dirty' : ''}` },
              loading ? t('loading') : saveLabel,
            ),
            h('span', { className: 'uls-grow' }),
            h(
              'div',
              { className: 'uls-toggles' },
              h(Btn, { small: true, active: !previewMode, onClick: () => setPreviewMode(false) }, t('edit')),
              h(Btn, { small: true, active: previewMode, onClick: () => setPreviewMode(true) }, t('preview')),
              h(Btn, { small: true, active: showGrid, onClick: () => setShowGrid(value => !value), title: t('showGrid') }, t('showGrid')),
              h(Btn, { small: true, active: showSafe, onClick: () => setShowSafe(value => !value), title: t('showSafe') }, t('showSafe')),
              h(Btn, { small: true, active: showLabels, onClick: () => setShowLabels(value => !value), title: t('showLabels') }, t('showLabels')),
            ),
            h(
              'div',
              { className: 'uls-toggles' },
              h(Btn, { small: true, onClick: undo, disabled: pastRef.current.length === 0, title: 'Ctrl/Cmd+Z' }, '↶'),
              h(Btn, { small: true, onClick: redo, disabled: futureRef.current.length === 0, title: 'Ctrl/Cmd+Shift+Z' }, '↷'),
            ),
          ),
        ),

        layout
          ? h(
              'div',
              { className: 'uls-body' },
              h(Tree, {
                geometry,
                selection,
                t,
                onSelect: setSelection,
                onAddRoot: () => addRegion(null),
              }),
              h(Canvas, {
                layout,
                geometry,
                selection,
                t,
                previewMode,
                showGrid,
                showSafe,
                showLabels,
                onSelect: setSelection,
                onChange: updateRegion,
                pushHistory,
              }),
              h(Inspector, {
                layout,
                node: selectedNode,
                selection,
                geometry,
                t,
                onPatch: patch => {
                  if (selection) updateRegion(selection, patch)
                },
                onLayoutPatch: patchLayout,
                onSelect: setSelection,
                onAddChild: () => {
                  if (selection) addRegion(selection)
                },
                onDuplicate: () => {
                  if (selection) duplicateRegion(selection)
                },
                onDelete: () => {
                  if (selection) setDeleteTarget({ id: selection, region: true })
                },
                pushHistory,
                onDeleteLayout: () => setDeleteTarget({ id: layout.id, layout: true }),
              }),
            )
          : h(
              'div',
              { className: 'uls-empty' },
              h('div', { className: 'uls-empty-icon' }, h(PanelIcon, { size: 44 })),
              h('div', { className: 'uls-empty-title' }, t('emptyTitle')),
              h('div', { className: 'uls-empty-hint' }, t('emptyHint')),
              h(Btn, { primary: true, onClick: openCreate, disabled: !workspaceId }, t('addFirst')),
            ),

        layout
          ? h(
              'div',
              { className: 'uls-exports' },
              h(
                'div',
                { className: 'uls-tabs' },
                ['table', 'godot', 'web'].map(key =>
                  h(
                    'button',
                    {
                      key,
                      type: 'button',
                      className: `uls-tab${tab === key ? ' is-active' : ''}`,
                      onClick: () => setTab(key),
                    },
                    t(key),
                  ),
                ),
                h('span', { className: 'uls-grow' }),
                h('span', { className: 'uls-export-hint' }, currentLayoutOption ? `${t('base')} ${currentLayoutOption.baseWidth}×${currentLayoutOption.baseHeight}` : ''),
                h(Btn, { small: true, onClick: () => copy(previewKey) }, copied === previewKey ? t('copied') : t('copy')),
              ),
              h('pre', { className: 'uls-pre' }, preview[previewKey] || '…'),
            )
          : null,

        h(
          'div',
          { className: 'uls-footer' },
          h('span', { className: 'uls-footer-dir', title: dir }, dir || ''),
          h('span', { className: 'uls-grow' }),
          warnings.length > 0
            ? h('span', { className: 'uls-warn', title: warnings.join('\n') }, `⚠ ${warnings.length} ${t('warnings')}`)
            : h('span', { className: 'uls-ok' }, `✓ ${t('noWarnings')}`),
        ),

        copyOpen && layout
          ? h(CopyDialog, {
              t,
              workspaces,
              currentId: workspaceId,
              layout,
              onClose: () => setCopyOpen(false),
              onCopy: copyToWorkspace,
            })
          : null,

        createOpen
          ? h(CreateDialog, {
              t,
              onClose: () => setCreateOpen(false),
              onCreate: createLayout,
              defaultName: t('newLayout'),
            })
          : null,

        deleteTarget
          ? h(Modal, {
              title: deleteTarget.region ? t('remove') : t('deleteLayout'),
              onClose: () => setDeleteTarget(null),
              footer: [
                h(Btn, { key: 'cancel', onClick: () => setDeleteTarget(null) }, t('cancel')),
                h(
                  Btn,
                  {
                    key: 'ok',
                    danger: true,
                    onClick: () => {
                      if (deleteTarget.region) {
                        removeRegion(deleteTarget.id)
                        setDeleteTarget(null)
                      } else {
                        void deleteLayout()
                      }
                    },
                  },
                  t('delete'),
                ),
              ],
            },
            h(
              'p',
              null,
              deleteTarget.region
                ? tf(t, 'deleteRegionWarn', { name: (layout && layout.regions.find(item => item.id === deleteTarget.id)?.name) || deleteTarget.id })
                : tf(t, 'deleteWarn', { name: (layouts.find(item => item.id === deleteTarget.id)?.name) || deleteTarget.id }),
            ))
          : null,

        status
          ? h('div', { className: `uls-toast is-${status.kind}` }, status.text)
          : null,
      )
    }

    function CopyDialog(props) {
      const { t, workspaces, currentId, layout, onClose, onCopy } = props
      const targets = workspaces.filter(item => item.workspaceId !== currentId)
      const [target, setTarget] = useState(targets[0] ? targets[0].workspaceId : '')
      const [busy, setBusy] = useState(false)
      const submit = async () => {
        if (!target || busy) return
        setBusy(true)
        try {
          await onCopy(target)
        } finally {
          setBusy(false)
        }
      }
      return h(
        Modal,
        {
          title: t('copyTitle'),
          onClose,
          footer: [
            h(Btn, { key: 'cancel', onClick: onClose }, t('cancel')),
            h(Btn, { key: 'ok', primary: true, disabled: !target || busy, onClick: submit }, busy ? t('saving') : t('copyAction')),
          ],
        },
        h('p', null, t('copyHint')),
        targets.length === 0
          ? h('p', { className: 'uls-hint' }, t('noOtherWorkspace'))
          : h(
              'label',
              { className: 'uls-field is-block' },
              h('span', { className: 'uls-field-label' }, t('copyTarget')),
              h(
                'select',
                { value: target, onChange: event => setTarget(event.target.value) },
                targets.map(item => h('option', { key: item.workspaceId, value: item.workspaceId }, item.title || item.path)),
              ),
            ),
        h('p', { className: 'uls-hint' }, `${layout.name} (${layout.id})`),
      )
    }

    function CreateDialog(props) {
      const { t, onClose, onCreate, defaultName } = props
      const [name, setName] = useState(defaultName === t('newLayout') ? '' : defaultName)
      const [id, setId] = useState('')
      const [idEdited, setIdEdited] = useState(false)
      const [target, setTarget] = useState('game-hud')
      const [aspect, setAspect] = useState('16:9')
      const [error, setError] = useState('')

      const effectiveId = idEdited ? id : slug(name) || 'layout'
      const submit = () => {
        if (!idOk(effectiveId)) {
          setError(t('createHint'))
          return
        }
        const [width, heightValue] = ASPECT_PRESETS[aspect] || ASPECT_PRESETS['16:9']
        onCreate({ name: name.trim() || effectiveId, id: effectiveId, target, aspect, baseWidth: width, baseHeight: heightValue })
      }

      return h(
        Modal,
        {
          title: t('createTitle'),
          onClose,
          footer: [
            h(Btn, { key: 'cancel', onClick: onClose }, t('cancel')),
            h(Btn, { key: 'create', primary: true, onClick: submit }, t('create')),
          ],
        },
        h(TextField, {
          label: t('name'),
          value: name,
          placeholder: t('namePlaceholder'),
          onChange: value => setName(value),
        }),
        h(TextField, {
          label: t('id'),
          value: effectiveId,
          placeholder: t('idPlaceholder'),
          mono: true,
          onChange: value => {
            setIdEdited(true)
            setId(slug(value))
          },
        }),
        h(
          'div',
          { className: 'uls-field is-block' },
          h('span', { className: 'uls-field-label' }, t('target')),
          h(
            'div',
            { className: 'uls-segmented' },
            h(Btn, { small: true, active: target === 'game-hud', onClick: () => setTarget('game-hud') }, t('gameHud')),
            h(Btn, { small: true, active: target === 'web-app', onClick: () => setTarget('web-app') }, t('webApp')),
          ),
        ),
        h(
          'div',
          { className: 'uls-field is-block' },
          h('span', { className: 'uls-field-label' }, t('aspect')),
          h(
            'select',
            { value: aspect, onChange: event => setAspect(event.target.value) },
            Object.keys(ASPECT_PRESETS).map(key => h('option', { key, value: key }, key)),
          ),
          h('p', { className: 'uls-hint' }, `${t('aspectHint')} ${t('referencePx')}: ${ASPECT_PRESETS[aspect].join(' × ')}`),
        ),
        h('p', { className: 'uls-hint' }, t('createHint')),
        error ? h('p', { className: 'uls-error' }, error) : null,
      )
    }

    /* ------------------------------------------------------------------ *
     * Styles
     * ------------------------------------------------------------------ */

    const CSS = `
.uls-root{position:relative;display:flex;flex-direction:column;height:100%;min-height:560px;overflow:hidden;background:var(--dsw-alias-bg-base,#141519);color:var(--dsw-alias-label-primary,#e8eaef);font-size:13px;line-height:1.45}
.uls-header{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l3,#2a2c33);flex-wrap:wrap;flex:none}
.uls-brand{min-width:170px;margin-right:6px}
.uls-brand-title{font-size:14px;font-weight:600;letter-spacing:.2px}
.uls-brand-sub{font-size:11px;color:var(--dsw-alias-label-tertiary,#8d93a3);margin-top:2px;max-width:300px}
.uls-header-controls{display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:1;min-width:0}
.uls-inline-field{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-tertiary,#8d93a3);font-size:12px;min-width:0}
.uls-inline-field select{max-width:210px}
.uls-root select,.uls-root input[type=text],.uls-root input[type=number],.uls-root textarea{background:var(--dsw-alias-bg-l2,#1d1f25);border:1px solid var(--dsw-alias-border-l3,#2f323b);color:inherit;border-radius:6px;padding:5px 7px;font:inherit;font-size:12px;outline:none;min-width:0}
.uls-root select:focus,.uls-root input:focus,.uls-root textarea:focus{border-color:var(--dsw-alias-brand-primary,#7a8bff);box-shadow:0 0 0 2px color-mix(in srgb,var(--dsw-alias-brand-primary,#7a8bff) 25%,transparent)}
.uls-root textarea{resize:vertical;width:100%}
.uls-btn{display:inline-flex;align-items:center;justify-content:center;gap:4px;background:var(--dsw-alias-bg-l2,#1d1f25);border:1px solid var(--dsw-alias-border-l3,#2f323b);color:var(--dsw-alias-label-primary,#e8eaef);border-radius:6px;padding:5px 10px;font:inherit;font-size:12px;cursor:pointer;white-space:nowrap;transition:background .12s,border-color .12s,color .12s}
.uls-btn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.07))}
.uls-btn:disabled{opacity:.42;cursor:not-allowed}
.uls-btn.is-primary{background:var(--dsw-alias-button-primary-fill,#4f6bff);border-color:transparent;color:#fff}
.uls-btn.is-primary:hover:not(:disabled){background:var(--dsw-alias-button-primary-hover,#6079ff)}
.uls-btn.is-danger{color:var(--dsw-alias-state-error-primary,#ff6b6b)}
.uls-btn.is-active{background:var(--dsw-alias-button-ghost-active-fill,rgba(122,139,255,.16));border-color:var(--dsw-alias-button-ghost-active-border,rgba(122,139,255,.5));color:var(--dsw-alias-brand-primary,#9aa7ff)}
.uls-btn.is-small{padding:3px 7px;font-size:11px}
.uls-save-state{font-size:11px;color:var(--dsw-alias-label-tertiary,#8d93a3);white-space:nowrap}
.uls-save-state.is-dirty{color:var(--dsw-alias-state-warn-primary,#ffb454)}
.uls-grow{flex:1}
.uls-toggles{display:flex;gap:4px;align-items:center}
.uls-body{display:grid;grid-template-columns:200px minmax(0,1fr) 286px;min-height:0;flex:1}
.uls-tree{border-right:1px solid var(--dsw-alias-border-l3,#2a2c33);display:flex;flex-direction:column;min-height:0;background:var(--dsw-alias-bg-l1,#17191e)}
.uls-pane-head{display:flex;align-items:center;justify-content:space-between;gap:6px;padding:8px 10px;font-size:12px;font-weight:600;color:var(--dsw-alias-label-secondary,#b8bdc9);border-bottom:1px solid var(--dsw-alias-border-l3,#2a2c33);flex:none}
.uls-pane-actions{display:flex;gap:4px}
.uls-tree-scroll{overflow:auto;padding:4px;min-height:0}
.uls-tree-row{display:flex;align-items:center;gap:6px;padding:4px 6px;border-radius:5px;cursor:pointer;color:var(--dsw-alias-label-secondary,#b8bdc9);font-size:12px;white-space:nowrap}
.uls-tree-row:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}
.uls-tree-row.is-sel{background:var(--dsw-alias-button-ghost-active-fill,rgba(122,139,255,.16));color:var(--dsw-alias-brand-primary,#9aa7ff)}
.uls-tree-dot{width:6px;height:6px;border-radius:2px;background:var(--dsw-alias-border-l2,#3a3e49);flex:none}
.uls-tree-dot.is-bg{background:var(--dsw-alias-brand-primary,#7a8bff)}
.uls-tree-name{overflow:hidden;text-overflow:ellipsis;flex:1}
.uls-tree-mode{font-size:10px;color:var(--dsw-alias-label-quaternary,#6b7080)}
.uls-tree-empty,.uls-canvas-empty{padding:16px;color:var(--dsw-alias-label-tertiary,#8d93a3);font-size:12px;text-align:center}
.uls-canvaswrap{position:relative;display:flex;align-items:center;justify-content:center;min-width:0;min-height:0;overflow:auto;padding:14px;background:var(--dsw-alias-bg-l1,#17191e)}
.uls-canvas{position:relative;flex:none;border:1px solid var(--dsw-alias-border-l2,#3a3e49);border-radius:4px;background:var(--dsw-alias-bg-base,#141519);overflow:hidden;touch-action:none}
.uls-canvas-finegrid{position:absolute;inset:0;pointer-events:none}
.uls-safe{position:absolute;border:1px dashed color-mix(in srgb,var(--dsw-alias-state-warn-primary,#ffb454) 55%,transparent);border-radius:2px;pointer-events:none;z-index:400}
.uls-region{position:absolute;box-sizing:border-box;border-color:color-mix(in srgb,var(--dsw-alias-border-l1,#4a4f5c) 90%,transparent);background:transparent;cursor:grab;overflow:hidden}
.uls-region.is-bg{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7a8bff) 9%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#7a8bff) 45%,transparent)}
.uls-region.is-sel{border-color:var(--dsw-alias-brand-primary,#7a8bff)!important;box-shadow:0 0 0 1px var(--dsw-alias-brand-primary,#7a8bff) inset;cursor:move}
.uls-region.is-hidden{opacity:.32}
.uls-region.is-preview{cursor:default;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7a8bff) 6%,transparent)}
.uls-region-label{position:absolute;left:0;top:0;display:flex;align-items:center;gap:4px;max-width:100%;padding:1px 4px;background:color-mix(in srgb,var(--dsw-alias-bg-base,#141519) 78%,transparent);border-bottom-right-radius:4px;font-size:10px;line-height:14px;color:var(--dsw-alias-label-secondary,#c3c8d4);pointer-events:none;white-space:nowrap;overflow:hidden}
.uls-region-name{overflow:hidden;text-overflow:ellipsis;max-width:160px}
.uls-region-size{color:var(--dsw-alias-label-quaternary,#7e8496)}
.uls-order{display:inline-flex;align-items:center;justify-content:center;min-width:14px;height:14px;border-radius:7px;background:var(--dsw-alias-brand-primary,#7a8bff);color:#fff;font-size:9px;font-weight:700}
.uls-handles{position:absolute;inset:0;pointer-events:none}
.uls-handle{position:absolute;width:9px;height:9px;margin:0;transform:translate(-50%,-50%);background:var(--dsw-alias-bg-base,#141519);border:1.5px solid var(--dsw-alias-brand-primary,#7a8bff);border-radius:2px;pointer-events:auto}
.uls-content-outline{position:absolute;border:1px dashed;pointer-events:none}
.uls-ancestor{position:absolute;box-sizing:border-box;pointer-events:none;border:1.5px dashed color-mix(in srgb,var(--dsw-alias-brand-primary,#7a8bff) 72%,transparent);border-radius:3px;box-shadow:0 0 0 1px color-mix(in srgb,var(--dsw-alias-bg-base,#141519) 55%,transparent)}
.uls-ancestor-label{position:absolute;left:0;top:0;max-width:100%;padding:1px 6px;border-bottom-right-radius:4px;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#7a8bff) 82%,var(--dsw-alias-bg-base,#141519));color:#fff;font-size:10px;line-height:14px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.uls-ancestor-content{position:absolute;border:1px dotted color-mix(in srgb,var(--dsw-alias-brand-primary,#7a8bff) 55%,transparent);border-radius:2px}
.uls-canvas-meta{position:absolute;left:18px;bottom:10px;display:flex;gap:10px;font-size:10px;color:var(--dsw-alias-label-quaternary,#6b7080);pointer-events:none}
.uls-inspector{border-left:1px solid var(--dsw-alias-border-l3,#2a2c33);display:flex;flex-direction:column;min-height:0;background:var(--dsw-alias-bg-l1,#17191e)}
.uls-inspector-scroll{overflow:auto;padding:10px;display:flex;flex-direction:column;gap:8px;min-height:0}
.uls-section-title{font-size:11px;font-weight:600;color:var(--dsw-alias-label-tertiary,#8d93a3);text-transform:uppercase;letter-spacing:.4px;margin-top:4px}
.uls-row{display:flex;gap:6px;flex-wrap:wrap}
.uls-field{display:flex;flex-direction:column;gap:3px;min-width:0;flex:1 1 60px}
.uls-field.is-block{flex-basis:100%}
.uls-field-label{font-size:10px;color:var(--dsw-alias-label-tertiary,#8d93a3)}
.uls-field-input{display:flex;align-items:center;gap:3px}
.uls-field-input input{width:100%}
.uls-suffix{font-size:10px;color:var(--dsw-alias-label-quaternary,#6b7080)}
.uls-segmented{display:flex;gap:3px;flex-wrap:wrap}
.uls-anchors{display:flex;flex-direction:column;gap:5px}
.uls-anchor-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:3px;width:104px}
.uls-anchor{height:22px;border:1px solid var(--dsw-alias-border-l3,#2f323b);background:var(--dsw-alias-bg-l2,#1d1f25);color:inherit;border-radius:4px;cursor:pointer;font-size:11px;line-height:1}
.uls-anchor:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.07))}
.uls-check{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--dsw-alias-label-secondary,#b8bdc9);cursor:pointer}
.uls-check input{accent-color:var(--dsw-alias-brand-primary,#7a8bff)}
.uls-hint{font-size:11px;color:var(--dsw-alias-label-quaternary,#7e8496);margin:2px 0 0}
.uls-error{font-size:11px;color:var(--dsw-alias-state-error-primary,#ff6b6b);margin:0}
.uls-meta{font-size:10px;color:var(--dsw-alias-label-quaternary,#6b7080);display:flex;flex-direction:column;gap:2px;padding:6px 7px;background:var(--dsw-alias-bg-l2,#1d1f25);border-radius:6px}
.uls-spacer{flex:1;min-height:8px}
.uls-empty{flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;text-align:center;padding:30px;color:var(--dsw-alias-label-tertiary,#8d93a3)}
.uls-empty-icon{opacity:.65;color:var(--dsw-alias-brand-primary,#7a8bff)}
.uls-empty-title{font-size:14px;font-weight:600;color:var(--dsw-alias-label-primary,#e8eaef)}
.uls-empty-hint{max-width:420px;font-size:12px;line-height:1.6}
.uls-exports{flex:none;height:210px;display:flex;flex-direction:column;border-top:1px solid var(--dsw-alias-border-l3,#2a2c33);background:var(--dsw-alias-bg-l1,#17191e);min-height:0}
.uls-tabs{display:flex;align-items:center;gap:4px;padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l3,#2a2c33);flex:none}
.uls-tab{background:transparent;border:1px solid transparent;color:var(--dsw-alias-label-tertiary,#8d93a3);padding:3px 9px;border-radius:5px;font:inherit;font-size:12px;cursor:pointer}
.uls-tab:hover{background:var(--dsw-alias-interactive-bg-hover,rgba(255,255,255,.06))}
.uls-tab.is-active{background:var(--dsw-alias-button-ghost-active-fill,rgba(122,139,255,.16));border-color:var(--dsw-alias-button-ghost-active-border,rgba(122,139,255,.45));color:var(--dsw-alias-brand-primary,#9aa7ff)}
.uls-export-hint{font-size:10px;color:var(--dsw-alias-label-quaternary,#6b7080);margin-right:6px}
.uls-pre{margin:0;padding:10px 14px;overflow:auto;flex:1;min-height:0;font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;font-size:11px;line-height:1.5;color:var(--dsw-alias-label-secondary,#c3c8d4);white-space:pre;tab-size:2}
.uls-footer{flex:none;display:flex;align-items:center;gap:10px;padding:4px 12px;border-top:1px solid var(--dsw-alias-border-l3,#2a2c33);font-size:10px;color:var(--dsw-alias-label-quaternary,#6b7080);min-height:22px}
.uls-footer-dir{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:60%}
.uls-warn{color:var(--dsw-alias-state-warn-primary,#ffb454);cursor:help}
.uls-ok{color:var(--dsw-alias-label-quaternary,#6b7080)}
.uls-toast{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);padding:7px 12px;border-radius:6px;font-size:12px;background:var(--dsw-alias-bg-overlay,#24262d);border:1px solid var(--dsw-alias-border-l2,#3a3e49);box-shadow:0 6px 22px rgba(0,0,0,.35);z-index:2000;max-width:70%}
.uls-toast.is-error{border-color:var(--dsw-alias-state-error-primary,#ff6b6b);color:var(--dsw-alias-state-error-primary,#ff8a8a)}
.uls-modal-backdrop{position:absolute;inset:0;background:rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center;z-index:3000;padding:20px}
.uls-modal{width:min(420px,100%);background:var(--dsw-alias-bg-l2,#1d1f25);border:1px solid var(--dsw-alias-border-l2,#3a3e49);border-radius:10px;box-shadow:0 18px 48px rgba(0,0,0,.45);overflow:hidden}
.uls-modal-head{padding:12px 14px;font-size:13px;border-bottom:1px solid var(--dsw-alias-border-l3,#2a2c33)}
.uls-modal-body{padding:12px 14px;display:flex;flex-direction:column;gap:9px}
.uls-modal-foot{display:flex;justify-content:flex-end;gap:8px;padding:10px 14px;border-top:1px solid var(--dsw-alias-border-l3,#2a2c33)}
@media (max-width:1100px){.uls-body{grid-template-columns:170px minmax(0,1fr) 260px}.uls-brand-sub{display:none}}
@media (max-width:860px){.uls-body{grid-template-columns:minmax(0,1fr) 250px}.uls-tree{display:none}.uls-exports{height:170px}}
`

    /* ------------------------------------------------------------------ *
     * Registration
     * ------------------------------------------------------------------ */

    function apply(ctx) {
      ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'ui-layout-studio: dictionaries')
      const translate = ctx.locale.bind(NS)
      ctx.slots.inject('main', () => ctx.slots.register({ name: 'main', key: PANEL, locale: NS }, App))
      ctx.slots.inject('sidebar.panellist', () =>
        ctx.slots.register(
          { name: 'sidebar.panellist', id: PANEL, order: 60, locale: NS, label: () => translate('panel') },
          PanelIcon,
        ),
      )
    }

    return { inject: ['slots', 'locale'], apply }
  },
})
