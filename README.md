# UI Layout Studio

Visual, percent-based layout editor for game HUDs and web front-ends. Draw the screen once in the
DSH Web GUI, keep the result as a layout table in the project, and let the agent read that table
before it writes Godot Control or CSS code.

## Install

Requires a DeepSeek Harness build with the Web GUI and the `web` profile (`dsh web`).

1. Get the folder onto your machine:

   ```bash
   git clone https://github.com/fyuuu12bit/dsh-ui-layout-studio.git
   ```

   or download the repository ZIP from GitHub and unzip it. Put it somewhere permanent, e.g.
   `C:\Users\<you>\dsh-plugins\ui-layout-studio`.
   A local install is a **link** to this directory — moving or deleting it breaks the plugin.
2. Open the DSH Web GUI → **Plugins** page → **Install a third-party plugin**, paste the folder's
   absolute path (the directory that contains `package.json`), confirm.
   (Or ask the DSH agent to run `plugin_manager install_bundle` on that path.)
3. Refresh the page. The sidebar shows **UI Layout Studio / UI 布局工作室**.

Uninstall from the Plugins page; layout files in each workspace are left untouched. To upgrade,
uninstall first, then install again.

## Why

Free-form prompting makes the agent invent geometry: HUDs drift, scaling breaks, and nested
containers lose their anchors. This plugin makes the layout explicit:

- everything is placed in **percent of the parent content box**, so it scales with the screen;
- containers are **nested regions** with their own anchors, padding, gap, flex/grid mode;
- the saved file is both machine-readable (JSON) and human-readable (markdown table + code hints);
- the agent gets tools (`ui_layout_list`, `ui_layout_read`, `ui_layout_save`) plus a prompt rule to
  read the table before touching UI code.

## Where layouts live

`<workspace>/design/ui-layouts/<id>.json`, one file per layout. `id` is a slug
(`^[a-z0-9][a-z0-9_-]{0,63}$`), so files stay portable and safe to reference.

## Editor

Open the **UI 布局工作室 / UI Layout Studio** entry in the sidebar.

- **Canvas** — drag to move, 8 handles to resize. Snaps to 0.5% (hold Shift for 0.1%).
  Aspect presets (16:9, 16:10, 4:3, 21:9, 9:16 …) define the screen shape; the reference pixel
  size is only used to print px equivalents.
- **Parent frames** — select a nested region to see every ancestor's boundary and content box
  drawn on the canvas.
- **Inspector** — position, size, z, min width/height in px, 9 anchor presets, layout mode
  (free / row / column / grid), gap, padding, flex weight, grid columns and cell order, background
  and visibility, free-form notes.
- **Tree** — the same hierarchy the code will use; select a container and add children.
- **Overlays** — percentage grid, safe area, labels, preview mode (order badges, no editing).
- **Exports** — the markdown layout table, a Godot 4 `Control` builder, and an HTML/CSS snippet.
  Copy any of them into the project.
- **Import / export / copy** — 导出 downloads the current layout as JSON; 导入 loads a layout JSON
  into the current workspace and never overwrites an existing file (a colliding id gets `-copy`,
  `-copy-2` …); 复制到… copies the layout into another workspace with a fresh id.
- **Shortcuts** — Ctrl/Cmd+S save, Ctrl/Cmd+Z undo, Ctrl/Cmd+Shift+Z redo, Ctrl/Cmd+D duplicate,
  Delete removes (with confirmation when it has children), arrows nudge (Shift = 5%), Esc clears.

Saving is automatic (debounced). The save indicator in the header shows saved / unsaved / saving.

## Agent tools

| tool | purpose |
| --- | --- |
| `ui_layout_list` | list layouts in the session workspace |
| `ui_layout_read` | read one layout as a markdown table, raw JSON, or both |
| `ui_layout_save` | create or update a layout (JSON body, normalized server-side) |

The prompt section tells the agent to call these before any HUD/UI/front-end work and to keep
percentages for placement, px only for minimum sizes and font sizes.

## HTTP API

All routes are same-origin under `/ui-layout-studio/api`:

| method | path | body / query |
| --- | --- | --- |
| GET | `/state` | `workspaceId` |
| GET | `/layout` | `workspaceId`, `id` |
| POST | `/layout` | `{ layout }` |
| POST | `/copy` | `{ layout }` + `workspaceId` query — writes with a unique id, never overwrites |
| POST | `/delete` | `{ id }` + `workspaceId` query |
| POST | `/render` | `{ layout }` — preview only, no disk write |
| GET | `/export` | `workspaceId`, `id`, `format=markdown\|godot\|web` |

## Data model

```json
{
  "version": 1,
  "id": "battle-hud",
  "name": "Battle HUD",
  "target": "game-hud",
  "canvas": {
    "baseWidth": 1920,
    "baseHeight": 1080,
    "safe": { "top": 0, "right": 0, "bottom": 0, "left": 0 }
  },
  "regions": [
    {
      "id": "portrait",
      "name": "角色立绘",
      "parent": null,
      "x": 4, "y": 22, "w": 26, "h": 62,
      "z": 0,
      "bg": false,
      "visible": true,
      "clip": false,
      "layout": "free",
      "gap": 0,
      "pad": 0,
      "flex": 1,
      "cols": 4,
      "cell": null,
      "minW": 0,
      "minH": 0,
      "notes": "无背景，透明立绘"
    }
  ],
  "updatedAt": "2026-11-27T00:00:00.000Z"
}
```

`x/y/w/h` are percentages of the **parent content box**. For children of a `row`, `column` or
`grid` container they are ignored and the container computes the rect; `flex` (row/column) and
`cell` (grid cell index) control the order and share.

## Godot and web semantics

- `anchor` in the table is derived: `left = x/100`, `top = y/100`, `right = (x+w)/100`,
  `bottom = (y+h)/100`, offsets 0 — exactly what the generated GDScript sets.
- `row` / `column` / `grid` map to `HBoxContainer` / `VBoxContainer` / `GridContainer` in a real
  game UI, and to `display:flex` / `display:grid` in the exported CSS.
- The generated code is a **scaffold**: replace the empty region nodes with the real widgets, but
  keep the anchors and percentage geometry.
