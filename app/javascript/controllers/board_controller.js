import { Controller } from "@hotwired/stimulus"
import * as scene from "board/scene"
import Sync, { throttle, request } from "board/sync"

const ROLES = ["viewer", "editor", "manager", "owner"]
const ABILITIES = { view: "viewer", draw: "editor", manage_pages: "manager", administer: "owner" }
const MIN_ZOOM = 0.1
const MAX_ZOOM = 6
const TOOL_KEYS = { v: "select", h: "hand", p: "stroke", m: "highlighter", e: "eraser", l: "line", a: "arrow", r: "rect", o: "ellipse", t: "text", s: "sticky" }
const ROLE_LABELS = { viewer: "Can view", editor: "Can edit", manager: "Can edit and manage pages", owner: "Owner" }

const uid = () => crypto.randomUUID().replaceAll("-", "").slice(0, 20)
const round = (v) => Math.round(v * 10) / 10

export default class extends Controller {
  static targets = [
    "stage", "canvas", "cursors", "editor", "toolButton", "colorButton", "sizeButton", "fillButton",
    "stickyColorButton", "strokeOptions", "stickyOptions", "zoomLabel", "undoButton", "redoButton",
    "pageList", "pageTemplate", "pageLabel", "avatars", "boardName", "linkRole",
    "memberList", "memberTemplate", "shareDialog", "helpDialog", "toasts", "status", "roleBadge"
  ]

  static values = {
    boardId: Number,
    boardName: String,
    linkRole: String,
    pages: Array,
    members: Array,
    me: Object
  }

  // ---------- lifecycle ----------

  connect() {
    this.sid = uid()
    this.elements = new Map()
    this.order = []
    this.selection = new Set()
    this.undoStack = []
    this.redoStack = []
    this.drafts = new Map()
    this.peers = new Map()
    this.pointers = new Map()
    this.camera = { x: 0, y: 0, zoom: 1 }
    this.cameras = new Map()
    this.style = { color: "#1F2633", size: 4, fill: false, sticky: "#FFE58F" }
    this.tool = "stroke"
    this.members = new Map(this.membersValue.map((m) => [m.token_hint, m]))
    this.me = this.meValue
    this.pages = this.pagesValue
    this.ctx = this.canvasTarget.getContext("2d")

    this.sendCursor = throttle((p) => this.sync.send("cursor", { page_id: this.pageId, x: p.x, y: p.y }), 40)
    this.sendDraft = throttle((el) => this.sync.send("draft", { page_id: this.pageId, element: el }), 50)
    this.sendMove = throttle((els) => this.sync.send("update_elements", { elements: els.map(({ uid, data }) => ({ uid, data })) }), 80)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(this.stageTarget)
    this.resize()

    this.bindInput()
    this.applyRole()
    this.selectTool(this.can("draw") ? "stroke" : "hand")
    this.renderPages()
    this.renderAvatars()

    document.fonts?.load(`20px ${scene.STICKY_FONT}`).then(() => this.invalidate())
    document.fonts?.load(`500 20px ${scene.TEXT_FONT}`).then(() => this.invalidate())

    this.sync = new Sync({
      boardId: this.boardIdValue,
      sid: this.sid,
      onMessage: (data) => this.receive(data),
      onStatus: (status) => this.connectionChanged(status)
    })

    const fromHash = Number(new URLSearchParams(location.hash.slice(1)).get("page"))
    const initial = this.pages.find((p) => p.position === fromHash) || this.pages[0]
    this.openPage(initial.id)
  }

  disconnect() {
    this.sync?.disconnect()
    this.resizeObserver?.disconnect()
    this.unbindInput()
    clearTimeout(this.thumbnailTimer)
    cancelAnimationFrame(this.frame)
  }

  // ---------- permissions ----------

  can(ability) {
    return ROLES.indexOf(this.me.role) >= ROLES.indexOf(ABILITIES[ability])
  }

  applyRole() {
    this.element.dataset.role = this.me.role
    this.element.classList.toggle("is-viewer", !this.can("draw"))
    this.element.classList.toggle("can-manage-pages", this.can("manage_pages"))
    this.element.classList.toggle("is-owner", this.can("administer"))
    this.boardNameTarget.readOnly = !this.can("administer")
    if (!this.can("draw") && !["hand", "select"].includes(this.tool)) this.selectTool("hand")
    this.roleBadgeTarget.hidden = this.can("draw")
  }

  // ---------- camera ----------

  resize() {
    const { clientWidth: w, clientHeight: h } = this.stageTarget
    const dpr = window.devicePixelRatio || 1
    this.width = w
    this.height = h
    this.canvasTarget.width = Math.round(w * dpr)
    this.canvasTarget.height = Math.round(h * dpr)
    this.dpr = dpr
    this.invalidate()
  }

  toWorld(sx, sy) {
    return { x: (sx - this.camera.x) / this.camera.zoom, y: (sy - this.camera.y) / this.camera.zoom }
  }

  toScreen(wx, wy) {
    return { x: wx * this.camera.zoom + this.camera.x, y: wy * this.camera.zoom + this.camera.y }
  }

  eventPoint(e) {
    const rect = this.canvasTarget.getBoundingClientRect()
    return { sx: e.clientX - rect.left, sy: e.clientY - rect.top }
  }

  zoomAt(sx, sy, zoom) {
    zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
    const world = this.toWorld(sx, sy)
    this.camera.zoom = zoom
    this.camera.x = sx - world.x * zoom
    this.camera.y = sy - world.y * zoom
    this.invalidate()
  }

  zoomIn() { this.zoomAt(this.width / 2, this.height / 2, this.camera.zoom * 1.25) }
  zoomOut() { this.zoomAt(this.width / 2, this.height / 2, this.camera.zoom / 1.25) }
  resetZoom() { this.zoomAt(this.width / 2, this.height / 2, 1) }

  zoomToFit() {
    const box = scene.unionBounds(this.pageElements())
    if (!box) {
      this.camera = { x: this.width / 2, y: this.height / 2, zoom: 1 }
      return this.invalidate()
    }
    const pad = 80
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, Math.min((this.width - pad * 2) / box.w, (this.height - pad * 2) / box.h, 1.5)))
    this.camera.zoom = zoom
    this.camera.x = this.width / 2 - (box.x + box.w / 2) * zoom
    this.camera.y = this.height / 2 - (box.y + box.h / 2) * zoom
    this.invalidate()
  }

  // ---------- rendering ----------

  invalidate() {
    if (this.frame) return
    this.frame = requestAnimationFrame(() => {
      this.frame = null
      this.draw()
    })
  }

  draw() {
    const { ctx, camera, dpr } = this
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvasTarget.width, this.canvasTarget.height)
    ctx.setTransform(dpr * camera.zoom, 0, 0, dpr * camera.zoom, dpr * camera.x, dpr * camera.y)

    const view = { ...this.toWorld(0, 0), w: this.width / camera.zoom, h: this.height / camera.zoom }
    const hidden = this.hiddenUids()
    for (const id of this.order) {
      const el = this.elements.get(id)
      if (!el || hidden.has(id) || !scene.rectsIntersect(scene.bounds(el), view)) continue
      if (this.erasing?.has(id)) ctx.globalAlpha = 0.25
      scene.drawElement(ctx, el)
      ctx.globalAlpha = 1
    }

    const now = performance.now()
    for (const [sid, draft] of this.drafts) {
      if (now - draft.at > 4000) { this.drafts.delete(sid); continue }
      if (draft.pageId === this.pageId && draft.element) scene.drawElement(ctx, draft.element)
    }
    if (this.action?.element) scene.drawElement(ctx, this.action.element)

    this.drawSelection(ctx)
    this.drawEraser(ctx)
    this.updateStageBackground()
    this.positionCursors()
    this.positionEditor()
    this.zoomLabelTarget.textContent = `${Math.round(camera.zoom * 100)}%`
  }

  hiddenUids() {
    const hidden = new Set()
    if (this.editing && !this.editing.isNew) hidden.add(this.editing.element.uid)
    return hidden
  }

  drawSelection(ctx) {
    const z = this.camera.zoom
    ctx.lineWidth = 1.5 / z
    ctx.strokeStyle = "#2F5BFF"
    ctx.setLineDash([])
    for (const id of this.selection) {
      const el = this.elements.get(id)
      if (!el) continue
      const b = scene.bounds(el)
      const pad = 4 / z
      ctx.strokeRect(b.x - pad, b.y - pad, b.w + pad * 2, b.h + pad * 2)
    }
    if (this.action?.type === "marquee" && this.action.rect) {
      const r = this.action.rect
      ctx.fillStyle = "rgba(47, 91, 255, 0.08)"
      ctx.fillRect(r.x, r.y, r.w, r.h)
      ctx.setLineDash([4 / z, 4 / z])
      ctx.strokeRect(r.x, r.y, r.w, r.h)
      ctx.setLineDash([])
    }
  }

  drawEraser(ctx) {
    if (this.tool !== "eraser" || !this.hover) return
    ctx.beginPath()
    ctx.arc(this.hover.x, this.hover.y, this.eraserRadius(), 0, Math.PI * 2)
    ctx.lineWidth = 1.5 / this.camera.zoom
    ctx.strokeStyle = "rgba(31, 38, 51, 0.6)"
    ctx.fillStyle = "rgba(255, 255, 255, 0.5)"
    ctx.fill()
    ctx.stroke()
  }

  updateStageBackground() {
    let gap = 24 * this.camera.zoom
    while (gap < 12) gap *= 2
    const s = this.stageTarget.style
    s.backgroundSize = `${gap}px ${gap}px`
    s.backgroundPosition = `${this.camera.x % gap}px ${this.camera.y % gap}px`
  }

  eraserRadius() {
    return 10 / this.camera.zoom
  }

  // ---------- element store ----------

  pageElements() {
    return this.order.map((id) => this.elements.get(id)).filter(Boolean)
  }

  put(el) {
    const fresh = { uid: el.uid, kind: el.kind, data: el.data, page_id: el.page_id ?? this.pageId }
    if (!this.elements.has(el.uid)) this.order.push(el.uid)
    this.elements.set(el.uid, fresh)
    return fresh
  }

  remove(id) {
    if (!this.elements.delete(id)) return
    this.order.splice(this.order.indexOf(id), 1)
    this.selection.delete(id)
  }

  // Local edits: apply, send, and remember for undo.
  commitCreate(els, { record = true } = {}) {
    for (const el of els) {
      this.put(el)
      this.sync.send("create_element", { uid: el.uid, page_id: this.pageId, kind: el.kind, data: el.data })
    }
    if (record) this.record({ type: "create", els })
    this.changed()
  }

  commitDelete(ids, { record = true } = {}) {
    const els = ids.map((id) => this.elements.get(id)).filter(Boolean)
    if (!els.length) return
    els.forEach((el) => this.remove(el.uid))
    this.sync.send("delete_elements", { uids: els.map((el) => el.uid) })
    if (record) this.record({ type: "delete", els })
    this.changed()
  }

  commitUpdate(after, before, { record = true, send = true } = {}) {
    after.forEach((el) => this.put(el))
    if (send) this.sync.send("update_elements", { elements: after.map(({ uid, data }) => ({ uid, data })) })
    if (record) this.record({ type: "update", before, after })
    this.changed()
  }

  record(entry) {
    this.undoStack.push(entry)
    if (this.undoStack.length > 200) this.undoStack.shift()
    this.redoStack = []
    this.updateHistoryButtons()
  }

  undo() { this.travel(this.undoStack, this.redoStack, true) }
  redo() { this.travel(this.redoStack, this.undoStack, false) }

  travel(from, to, backwards) {
    if (!this.can("draw")) return
    const entry = from.pop()
    if (!entry) return
    const forward = { create: "create", delete: "delete", update: "update" }[entry.type]
    const op = backwards ? { create: "delete", delete: "create", update: "update" }[forward] : forward
    if (op === "create") this.commitCreate(entry.els, { record: false })
    if (op === "delete") this.commitDelete(entry.els.map((el) => el.uid), { record: false })
    if (op === "update") {
      const target = backwards ? entry.before : entry.after
      this.commitUpdate(target.filter((el) => this.elements.has(el.uid)), [], { record: false })
    }
    to.push(entry)
    this.updateHistoryButtons()
  }

  updateHistoryButtons() {
    this.undoButtonTarget.disabled = !this.undoStack.length
    this.redoButtonTarget.disabled = !this.redoStack.length
  }

  changed() {
    this.invalidate()
    this.scheduleThumbnail()
  }

  // ---------- pages ----------

  async openPage(pageId) {
    if (this.pageId) this.cameras.set(this.pageId, { ...this.camera })
    this.finishEditing()
    this.pageId = pageId
    this.elements.clear()
    this.order = []
    this.selection.clear()
    this.undoStack = []
    this.redoStack = []
    this.updateHistoryButtons()
    this.renderPages()
    this.positionCursors()
    this.invalidate()

    const page = this.pages.find((p) => p.id === pageId)
    history.replaceState(null, "", `#page=${page.position}`)
    await this.loadElements({ fit: !this.cameras.has(pageId) })
    if (this.cameras.has(pageId)) {
      this.camera = { ...this.cameras.get(pageId) }
      this.invalidate()
    }
  }

  // Events that arrive while the page loads are replayed on top of the snapshot.
  async loadElements({ fit = false } = {}) {
    const pageId = this.pageId
    this.buffer = []
    try {
      const list = await request(`/boards/${this.boardIdValue}/pages/${pageId}/elements`)
      if (pageId !== this.pageId) return
      const pending = this.buffer
      this.buffer = null
      this.elements.clear()
      this.order = []
      list.forEach((el) => this.put(el))
      pending.forEach((data) => this.receive(data))
      if (fit) this.zoomToFit()
      this.invalidate()
    } catch (error) {
      this.buffer = null
      this.toast(error.message)
    }
  }

  renderPages() {
    const list = this.pageListTarget
    list.replaceChildren(...this.pages.map((page) => {
      const item = this.pageTemplateTarget.content.firstElementChild.cloneNode(true)
      item.dataset.pageId = page.id
      item.classList.toggle("is-current", page.id === this.pageId)
      item.querySelector("[data-number]").textContent = page.position
      const img = item.querySelector("img")
      img.alt = `Page ${page.position}`
      if (page.thumbnail) img.src = this.thumbnailUrl(page)
      else item.classList.add("is-blank")
      const peers = [...this.peers.values()].filter((peer) => peer.pageId === page.id)
      item.querySelector("[data-peers]").replaceChildren(...this.uniquePeers(peers).map((m) => this.avatar(m, "avatar--xs")))
      return item
    }))
    const current = this.pages.find((p) => p.id === this.pageId)
    if (current) this.pageLabelTarget.textContent = `Page ${current.position} of ${this.pages.length}`
  }

  thumbnailUrl(page) {
    return `/boards/${this.boardIdValue}/pages/${page.id}/thumbnail?v=${page.version}`
  }

  goToPage(event) {
    const id = Number(event.currentTarget.closest("[data-page-id]").dataset.pageId)
    if (id !== this.pageId) this.openPage(id)
  }

  stepPage(delta) {
    const index = this.pages.findIndex((p) => p.id === this.pageId) + delta
    if (this.pages[index]) this.openPage(this.pages[index].id)
  }

  async addPage() {
    try {
      const page = await request(`/boards/${this.boardIdValue}/pages`, { method: "POST" })
      if (!this.pages.some((p) => p.id === page.id)) this.pages = [...this.pages, page]
      this.openPage(page.id)
    } catch (error) {
      this.toast(error.message)
    }
  }

  async deletePage(event) {
    event.stopPropagation()
    const id = Number(event.currentTarget.closest("[data-page-id]").dataset.pageId)
    const page = this.pages.find((p) => p.id === id)
    if (!confirm(`Delete page ${page.position} and everything on it? This can't be undone.`)) return
    try {
      await request(`/boards/${this.boardIdValue}/pages/${id}`, { method: "DELETE" })
    } catch (error) {
      this.toast(error.message)
    }
  }

  pagesUpdated(pages) {
    const currentIndex = this.pages.findIndex((p) => p.id === this.pageId)
    this.pages = pages
    if (!pages.some((p) => p.id === this.pageId)) {
      this.toast("The page you were on was deleted.")
      this.openPage(pages[Math.min(currentIndex, pages.length - 1)].id)
    } else {
      this.renderPages()
    }
  }

  togglePages() {
    this.element.classList.toggle("pages-toggled")
  }

  // ---------- thumbnails ----------

  scheduleThumbnail() {
    if (!this.can("draw")) return
    clearTimeout(this.thumbnailTimer)
    const pageId = this.pageId
    this.thumbnailTimer = setTimeout(() => this.uploadThumbnail(pageId), 1500)
  }

  async uploadThumbnail(pageId) {
    if (pageId !== this.pageId) return
    const canvas = scene.renderToCanvas(this.pageElements(), { width: 480, height: 300, padding: 24 })
    let thumbnail = canvas.toDataURL("image/webp", 0.8)
    if (!thumbnail.startsWith("data:image/webp")) thumbnail = canvas.toDataURL("image/jpeg", 0.8)
    try {
      await request(`/boards/${this.boardIdValue}/pages/${pageId}/thumbnail`, { method: "PATCH", body: { thumbnail } })
    } catch {
      // A missed thumbnail only makes a preview stale; the next edit retries.
    }
  }

  // ---------- export ----------

  async exportPage() {
    const page = this.pages.find((p) => p.id === this.pageId)
    this.downloadJpeg(this.pageElements(), `${this.fileName()}-page-${page.position}.jpg`)
  }

  async exportAllPages() {
    this.toast(`Exporting ${this.pages.length} pages…`)
    for (const page of this.pages) {
      const list = page.id === this.pageId
        ? this.pageElements()
        : await request(`/boards/${this.boardIdValue}/pages/${page.id}/elements`)
      await this.downloadJpeg(list, `${this.fileName()}-page-${page.position}.jpg`)
      await new Promise((resolve) => setTimeout(resolve, 300))
    }
  }

  downloadJpeg(list, filename) {
    const box = scene.unionBounds(list) || { w: 800, h: 500 }
    const scale = Math.min(2, 8000 / (box.w + 96), 8000 / (box.h + 96))
    const canvas = scene.renderToCanvas(list, { scale, padding: 48 })
    return new Promise((resolve) => canvas.toBlob((blob) => {
      const link = document.createElement("a")
      link.href = URL.createObjectURL(blob)
      link.download = filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      resolve()
    }, "image/jpeg", 0.92))
  }

  fileName() {
    return this.boardNameTarget.value.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") || "board"
  }

  // ---------- tools & style ----------

  pickTool(event) {
    this.selectTool(event.currentTarget.dataset.tool)
  }

  selectTool(tool) {
    if (!this.can("draw") && !["hand", "select"].includes(tool)) return
    this.finishEditing()
    this.tool = tool
    if (tool !== "select") this.selection.clear()
    this.element.dataset.tool = tool
    this.toolButtonTargets.forEach((b) => b.setAttribute("aria-pressed", b.dataset.tool === tool))
    this.strokeOptionsTarget.hidden = ["select", "hand", "eraser", "sticky"].includes(tool)
    this.stickyOptionsTarget.hidden = tool !== "sticky"
    this.fillButtonTarget.hidden = !["rect", "ellipse"].includes(tool)
    this.invalidate()
  }

  pickColor(event) {
    this.setColor(event.currentTarget.dataset.color)
  }

  pickCustomColor(event) {
    this.setColor(event.currentTarget.value.toUpperCase())
  }

  setColor(color) {
    this.style.color = color
    this.colorButtonTargets.forEach((b) => b.setAttribute("aria-pressed", b.dataset.color === color))
    this.restyleSelection((el) => el.kind !== "sticky" && { ...el.data, color })
  }

  pickSize(event) {
    const size = Number(event.currentTarget.dataset.size)
    this.style.size = size
    this.sizeButtonTargets.forEach((b) => b.setAttribute("aria-pressed", Number(b.dataset.size) === size))
    this.restyleSelection((el) => !["text", "sticky"].includes(el.kind) && { ...el.data, size })
  }

  toggleFill() {
    this.style.fill = !this.style.fill
    this.fillButtonTarget.setAttribute("aria-pressed", this.style.fill)
    this.restyleSelection((el) => ["rect", "ellipse"].includes(el.kind) && { ...el.data, fill: this.style.fill })
  }

  pickStickyColor(event) {
    const color = event.currentTarget.dataset.color
    this.style.sticky = color
    this.stickyColorButtonTargets.forEach((b) => b.setAttribute("aria-pressed", b.dataset.color === color))
    this.restyleSelection((el) => el.kind === "sticky" && { ...el.data, color })
  }

  restyleSelection(change) {
    if (!this.selection.size || !this.can("draw")) return
    const before = [], after = []
    for (const id of this.selection) {
      const el = this.elements.get(id)
      const data = el && change(el)
      if (!data) continue
      before.push(el)
      after.push({ ...el, data, _b: null })
    }
    if (after.length) this.commitUpdate(after, before)
  }

  newElement(kind, data) {
    return { uid: uid(), kind, page_id: this.pageId, data }
  }

  // ---------- input ----------

  bindInput() {
    const c = this.canvasTarget
    this.listeners = [
      [c, "pointerdown", (e) => this.pointerDown(e)],
      [c, "pointermove", (e) => this.pointerMove(e)],
      [c, "pointerup", (e) => this.pointerUp(e)],
      [c, "pointercancel", (e) => this.pointerUp(e, true)],
      [c, "pointerleave", () => { this.hover = null; this.invalidate() }],
      [c, "dblclick", (e) => this.doubleClick(e)],
      [c, "wheel", (e) => this.wheel(e), { passive: false }],
      [window, "keydown", (e) => this.keyDown(e)],
      [window, "keyup", (e) => this.keyUp(e)],
      [window, "blur", () => { this.spaceHeld = false }],
      [this.editorTarget, "blur", () => this.finishEditing()],
      [this.editorTarget, "input", () => this.positionEditor()],
      [this.editorTarget, "keydown", (e) => this.editorKey(e)]
    ]
    this.listeners.forEach(([target, type, fn, options]) => target.addEventListener(type, fn, options))
  }

  unbindInput() {
    this.listeners?.forEach(([target, type, fn, options]) => target.removeEventListener(type, fn, options))
  }

  pointerDown(e) {
    if (this.editing) return this.finishEditing()
    this.canvasTarget.setPointerCapture(e.pointerId)
    const { sx, sy } = this.eventPoint(e)
    this.pointers.set(e.pointerId, { sx, sy })

    if (this.pointers.size === 2) return this.startPinch()
    if (this.pointers.size > 2) return

    const p = this.toWorld(sx, sy)
    const panning = e.button === 1 || this.spaceHeld || this.tool === "hand" || (e.button === 0 && e.pointerType === "touch" && !this.can("draw"))
    if (panning) {
      this.action = { type: "pan", sx, sy, camera: { ...this.camera } }
      this.element.classList.add("is-panning")
      return
    }
    if (e.button !== 0) return

    switch (this.tool) {
      case "stroke":
      case "highlighter":
        this.action = { type: "draw", element: this.newElement(this.tool, { pts: [round(p.x), round(p.y)], color: this.style.color, size: this.style.size }) }
        break
      case "line":
      case "arrow":
        this.action = { type: "shape", start: p, element: this.newElement(this.tool, { x1: p.x, y1: p.y, x2: p.x, y2: p.y, color: this.style.color, size: this.style.size }) }
        break
      case "rect":
      case "ellipse":
        this.action = { type: "shape", start: p, element: this.newElement(this.tool, { x: p.x, y: p.y, w: 0, h: 0, color: this.style.color, size: this.style.size, fill: this.style.fill }) }
        break
      case "eraser":
        this.action = { type: "erase" }
        this.erasing = new Set()
        this.eraseAt(p)
        break
      case "text": {
        e.preventDefault()
        const hit = this.hitAt(p, (el) => el.kind === "text")
        if (hit) this.startEditing(hit, false)
        else this.startEditing(this.newElement("text", { x: round(p.x), y: round(p.y - 14), text: "", color: this.style.color, size: 20 + this.style.size * 2 }), true)
        break
      }
      case "sticky": {
        e.preventDefault()
        const hit = this.hitAt(p, (el) => el.kind === "sticky")
        if (hit) this.startEditing(hit, false)
        else this.startEditing(this.newElement("sticky", { x: round(p.x - 100), y: round(p.y - 100), w: 200, h: 200, text: "", color: this.style.sticky }), true)
        break
      }
      case "select":
        this.selectDown(p, e.shiftKey)
        break
    }
    this.invalidate()
  }

  pointerMove(e) {
    const { sx, sy } = this.eventPoint(e)
    if (this.pointers.has(e.pointerId)) this.pointers.set(e.pointerId, { sx, sy })
    if (this.pinch) return this.updatePinch()

    const p = this.toWorld(sx, sy)
    this.hover = p
    this.sendCursor(p)
    const a = this.action
    if (!a) {
      if (this.tool === "eraser") this.invalidate()
      if (this.tool === "select") this.canvasTarget.style.cursor = this.hitAt(p) && this.can("draw") ? "move" : ""
      return
    }

    switch (a.type) {
      case "pan":
        this.camera.x = a.camera.x + sx - a.sx
        this.camera.y = a.camera.y + sy - a.sy
        break
      case "draw": {
        const pts = a.element.data.pts
        const lx = pts[pts.length - 2], ly = pts[pts.length - 1]
        const events = e.getCoalescedEvents?.() || [e]
        for (const ev of events) {
          const q = this.toWorld(...Object.values(this.eventPoint(ev)))
          if (Math.hypot(q.x - lx, q.y - ly) * this.camera.zoom < 1.5) continue
          pts.push(round(q.x), round(q.y))
        }
        a.element._b = null
        this.sendDraft(a.element)
        break
      }
      case "shape":
        this.updateShape(a, p, e.shiftKey)
        this.sendDraft(a.element)
        break
      case "erase":
        this.eraseAt(p)
        break
      case "move":
        this.moveSelection(a, p)
        break
      case "marquee":
        a.rect = { x: Math.min(a.start.x, p.x), y: Math.min(a.start.y, p.y), w: Math.abs(p.x - a.start.x), h: Math.abs(p.y - a.start.y) }
        break
    }
    this.invalidate()
  }

  pointerUp(e, cancelled = false) {
    this.pointers.delete(e.pointerId)
    if (this.pinch) {
      if (this.pointers.size < 2) this.pinch = null
      return
    }
    const a = this.action
    this.action = null
    this.element.classList.remove("is-panning")
    if (!a) return

    if (cancelled) {
      this.erasing = null
      this.sync.send("draft", { page_id: this.pageId, element: null })
      return this.invalidate()
    }

    switch (a.type) {
      case "draw":
        this.commitCreate([a.element])
        break
      case "shape": {
        const b = scene.bounds({ ...a.element, _b: null })
        const tiny = Math.max(b.w, b.h) * this.camera.zoom < 4
        if (!tiny) this.commitCreate([a.element])
        else this.sync.send("draft", { page_id: this.pageId, element: null })
        break
      }
      case "erase":
        if (this.erasing.size) this.commitDelete([...this.erasing])
        this.erasing = null
        break
      case "move":
        if (a.moved) {
          const after = [...this.selection].map((id) => this.elements.get(id)).filter(Boolean)
          this.sync.send("update_elements", { elements: after.map(({ uid, data }) => ({ uid, data })) })
          this.record({ type: "update", before: a.originals, after })
          this.scheduleThumbnail()
        }
        break
      case "marquee":
        if (a.rect) {
          this.pageElements().filter((el) => scene.rectContains(a.rect, scene.bounds(el))).forEach((el) => this.selection.add(el.uid))
        }
        break
    }
    this.invalidate()
  }

  updateShape(a, p, constrain) {
    const d = a.element.data
    const s = a.start
    let dx = p.x - s.x, dy = p.y - s.y
    if (a.element.kind === "line" || a.element.kind === "arrow") {
      if (constrain) {
        const angle = Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) * (Math.PI / 4)
        const len = Math.hypot(dx, dy)
        dx = Math.cos(angle) * len
        dy = Math.sin(angle) * len
      }
      d.x2 = round(s.x + dx)
      d.y2 = round(s.y + dy)
      d.x1 = round(s.x)
      d.y1 = round(s.y)
    } else {
      if (constrain) {
        const side = Math.max(Math.abs(dx), Math.abs(dy))
        dx = Math.sign(dx || 1) * side
        dy = Math.sign(dy || 1) * side
      }
      d.x = round(Math.min(s.x, s.x + dx))
      d.y = round(Math.min(s.y, s.y + dy))
      d.w = round(Math.abs(dx))
      d.h = round(Math.abs(dy))
    }
    a.element._b = null
  }

  hitAt(p, filter = () => true) {
    const r = 6 / this.camera.zoom
    for (let i = this.order.length - 1; i >= 0; i--) {
      const el = this.elements.get(this.order[i])
      if (el && filter(el) && scene.hitTest(el, p.x, p.y, r)) return el
    }
    return null
  }

  eraseAt(p) {
    const r = this.eraserRadius()
    for (const el of this.pageElements()) {
      if (!this.erasing.has(el.uid) && scene.hitTest(el, p.x, p.y, r)) this.erasing.add(el.uid)
    }
  }

  selectDown(p, additive) {
    const hit = this.hitAt(p)
    if (hit) {
      if (!this.selection.has(hit.uid)) {
        if (!additive) this.selection.clear()
        this.selection.add(hit.uid)
      } else if (additive) {
        this.selection.delete(hit.uid)
        return
      }
      if (!this.can("draw")) return
      const originals = [...this.selection].map((id) => this.elements.get(id))
      this.action = { type: "move", start: p, originals, moved: false }
    } else {
      if (!additive) this.selection.clear()
      this.action = { type: "marquee", start: p }
    }
  }

  moveSelection(a, p) {
    const dx = p.x - a.start.x, dy = p.y - a.start.y
    if (!a.moved && Math.hypot(dx, dy) * this.camera.zoom < 2) return
    a.moved = true
    const moved = a.originals.map((el) => this.put(scene.translated(el, dx, dy)))
    this.sendMove(moved)
  }

  doubleClick(e) {
    if (!this.can("draw")) return
    const { sx, sy } = this.eventPoint(e)
    const hit = this.hitAt(this.toWorld(sx, sy), (el) => el.kind === "text" || el.kind === "sticky")
    if (hit) this.startEditing(hit, false)
  }

  wheel(e) {
    e.preventDefault()
    const { sx, sy } = this.eventPoint(e)
    if (e.ctrlKey || e.metaKey) {
      this.zoomAt(sx, sy, this.camera.zoom * Math.exp(-e.deltaY * 0.01))
    } else {
      const unit = e.deltaMode === 1 ? 16 : 1
      this.camera.x -= (e.shiftKey ? e.deltaY : e.deltaX) * unit
      this.camera.y -= (e.shiftKey ? 0 : e.deltaY) * unit
      this.invalidate()
    }
  }

  startPinch() {
    if (this.action?.type === "draw" || this.action?.type === "shape") this.sync.send("draft", { page_id: this.pageId, element: null })
    this.action = null
    this.erasing = null
    const [a, b] = [...this.pointers.values()]
    this.pinch = { distance: Math.hypot(a.sx - b.sx, a.sy - b.sy), mid: { x: (a.sx + b.sx) / 2, y: (a.sy + b.sy) / 2 }, camera: { ...this.camera } }
  }

  updatePinch() {
    const [a, b] = [...this.pointers.values()]
    const { distance, mid, camera } = this.pinch
    const zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, camera.zoom * Math.hypot(a.sx - b.sx, a.sy - b.sy) / distance))
    const now = { x: (a.sx + b.sx) / 2, y: (a.sy + b.sy) / 2 }
    const world = { x: (mid.x - camera.x) / camera.zoom, y: (mid.y - camera.y) / camera.zoom }
    this.camera = { zoom, x: now.x - world.x * zoom, y: now.y - world.y * zoom }
    this.invalidate()
  }

  keyDown(e) {
    if (e.target.closest("input, textarea, select, dialog[open]")) return
    const key = e.key.toLowerCase()
    const mod = e.ctrlKey || e.metaKey

    if (key === " ") {
      this.spaceHeld = true
      this.element.classList.add("is-space")
      e.preventDefault()
    } else if (mod && key === "z") {
      e.preventDefault()
      e.shiftKey ? this.redo() : this.undo()
    } else if (mod && key === "y") {
      e.preventDefault()
      this.redo()
    } else if (mod && key === "a") {
      e.preventDefault()
      this.selectTool("select")
      this.order.forEach((id) => this.selection.add(id))
      this.invalidate()
    } else if ((key === "delete" || key === "backspace") && this.selection.size && this.can("draw")) {
      e.preventDefault()
      this.commitDelete([...this.selection])
    } else if (key === "escape") {
      this.selection.clear()
      this.invalidate()
    } else if (mod && (key === "=" || key === "+")) {
      e.preventDefault()
      this.zoomIn()
    } else if (mod && key === "-") {
      e.preventDefault()
      this.zoomOut()
    } else if (mod && key === "0") {
      e.preventDefault()
      this.resetZoom()
    } else if (e.shiftKey && key === "!") {
      this.zoomToFit()
    } else if (key === "?") {
      this.helpDialogTarget.showModal()
    } else if (key === "pagedown") {
      this.stepPage(1)
    } else if (key === "pageup") {
      this.stepPage(-1)
    } else if (!mod && !e.altKey && TOOL_KEYS[key]) {
      this.selectTool(TOOL_KEYS[key])
    }
  }

  keyUp(e) {
    if (e.key === " ") {
      this.spaceHeld = false
      this.element.classList.remove("is-space")
    }
  }

  // ---------- text editing ----------

  startEditing(element, isNew) {
    this.finishEditing()
    this.selection.clear()
    this.editing = { element, isNew }
    const editor = this.editorTarget
    editor.value = element.data.text
    editor.className = `board__editor board__editor--${element.kind}`
    editor.hidden = false
    this.positionEditor()
    editor.focus({ preventScroll: true })
    this.invalidate()
  }

  positionEditor() {
    if (!this.editing) return
    const { element } = this.editing
    const d = element.data
    const z = this.camera.zoom
    const editor = this.editorTarget
    const pos = this.toScreen(d.x, d.y)
    const s = editor.style
    s.left = `${pos.x}px`
    s.top = `${pos.y}px`
    s.color = d.color
    if (element.kind === "sticky") {
      const size = scene.stickyFontSize({ ...d, text: editor.value })
      s.width = `${d.w * z}px`
      s.height = `${d.h * z}px`
      s.padding = `${scene.STICKY_PADDING * z}px`
      s.fontSize = `${size * z}px`
      s.background = d.color
      s.color = "#1F2633"
    } else {
      s.fontSize = `${d.size * z}px`
      s.padding = "0"
      s.background = "transparent"
      s.height = "auto"
      s.height = `${Math.max(editor.scrollHeight, d.size * scene.LINE_HEIGHT * z)}px`
      s.width = `${Math.max(40, ...editor.value.split("\n").map((l) => l.length + 2)) * d.size * 0.55 * z}px`
    }
  }

  editorKey(e) {
    if (e.key === "Escape" || (e.key === "Enter" && (e.ctrlKey || e.metaKey))) {
      e.preventDefault()
      this.finishEditing()
    }
    e.stopPropagation()
  }

  finishEditing() {
    if (!this.editing) return
    const { element, isNew } = this.editing
    this.editing = null
    const text = this.editorTarget.value.replace(/\s+$/, "")
    this.editorTarget.hidden = true
    this.editorTarget.blur()

    if (isNew) {
      if (text || element.kind === "sticky") this.commitCreate([{ ...element, data: { ...element.data, text } }])
    } else if (!text && element.kind === "text") {
      this.commitDelete([element.uid])
    } else if (text !== element.data.text) {
      this.commitUpdate([{ ...element, data: { ...element.data, text }, _b: null }], [element])
    }
    this.invalidate()
  }

  // ---------- realtime ----------

  connectionChanged(status) {
    this.statusTarget.dataset.status = status
    this.statusTarget.hidden = status === "connected"
    if (status === "rejected") this.statusTarget.textContent = "You no longer have access to this board."
    if (status === "connected") {
      if (this.wasDisconnected) this.loadElements()
      this.wasDisconnected = false
    }
    if (status === "disconnected") {
      this.wasDisconnected = true
      this.peers.clear()
      this.renderAvatars()
      this.positionCursors()
    }
  }

  receive(data) {
    if (this.buffer && ["created", "updated", "deleted"].includes(data.type)) return this.buffer.push(data)
    const mine = data.sid === this.sid

    switch (data.type) {
      case "join":
        this.rememberMember(data.member)
        if (!mine) {
          const known = [...this.peers.values()].some((p) => p.member.token_hint === data.member.token_hint)
          if (!known && data.member.token_hint !== this.me.token_hint) this.toast(`${data.member.name} joined the board`)
          this.peers.set(data.sid, { member: data.member, pageId: null })
          this.sync.send("here")
          this.renderAvatars()
        }
        break
      case "here":
        if (!mine && !this.peers.has(data.sid)) {
          this.rememberMember(data.member)
          this.peers.set(data.sid, { member: data.member, pageId: null })
          this.renderAvatars()
        }
        break
      case "leave":
        this.peers.get(data.sid)?.cursor?.remove()
        this.peers.delete(data.sid)
        this.drafts.delete(data.sid)
        this.renderAvatars()
        this.renderPages()
        this.invalidate()
        break
      case "cursor":
        if (!mine) this.moveCursor(data)
        break
      case "draft":
        if (!mine) {
          this.drafts.set(data.sid, { element: data.element, pageId: data.page_id, at: performance.now() })
          this.invalidate()
        }
        break
      case "created":
        if (!mine) this.drafts.delete(data.sid)
        if (data.element.page_id === this.pageId && !(mine && this.elements.has(data.element.uid))) this.put(data.element)
        this.invalidate()
        break
      case "updated":
        if (mine) break
        data.elements.forEach((el) => el.page_id === this.pageId && this.put(el))
        this.invalidate()
        break
      case "deleted":
        if (mine) break
        data.uids.forEach((id) => this.remove(id))
        this.invalidate()
        break
      case "pages":
        this.pagesUpdated(data.pages)
        break
      case "thumbnail":
        this.pages = this.pages.map((p) => (p.id === data.page.id ? data.page : p))
        this.renderPages()
        break
      case "board":
        if (document.activeElement !== this.boardNameTarget) this.boardNameTarget.value = data.name
        document.title = `${data.name} · Inkroom`
        this.linkRoleValue = data.link_role
        this.renderShare()
        break
      case "member":
        this.rememberMember(data.member)
        if (data.member.token_hint === this.me.token_hint) {
          this.me = { ...this.me, role: data.member.role }
          this.applyRole()
          this.renderPages()
          this.toast(`Your access changed: ${ROLE_LABELS[data.member.role].toLowerCase()}.`)
        }
        break
      case "board_deleted":
        if (!mine) {
          alert("This board was deleted by its owner.")
          location.href = "/"
        }
        break
      case "forbidden":
        this.toast("You don't have permission to do that.")
        this.loadElements()
        break
      case "error":
        this.toast(data.message)
        break
    }
  }

  rememberMember(member) {
    this.members.set(member.token_hint, member)
    for (const peer of this.peers.values()) if (peer.member.token_hint === member.token_hint) peer.member = member
    if (this.shareDialogTarget.open) this.renderShare()
  }

  moveCursor(data) {
    let peer = this.peers.get(data.sid)
    if (!peer) return
    const pageChanged = peer.pageId !== data.page_id
    peer.pageId = data.page_id
    peer.x = data.x
    peer.y = data.y
    peer.seen = performance.now()
    if (!peer.cursor) {
      peer.cursor = document.createElement("div")
      peer.cursor.className = "cursor"
      peer.cursor.style.setProperty("--peer", peer.member.color)
      peer.cursor.innerHTML = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 2l14 7-6 1.6L8.4 17z"/></svg><span></span>'
      this.cursorsTarget.append(peer.cursor)
    }
    peer.cursor.querySelector("span").textContent = peer.member.name
    if (pageChanged) this.renderPages()
    this.positionCursors()
  }

  positionCursors() {
    const now = performance.now()
    for (const peer of this.peers.values()) {
      if (!peer.cursor) continue
      const visible = peer.pageId === this.pageId && now - peer.seen < 15000
      peer.cursor.hidden = !visible
      if (!visible) continue
      const p = this.toScreen(peer.x, peer.y)
      peer.cursor.style.transform = `translate(${p.x}px, ${p.y}px)`
    }
  }

  // ---------- presence & sharing ----------

  uniquePeers(peers) {
    const seen = new Map()
    for (const peer of peers) seen.set(peer.member.token_hint, peer.member)
    return [...seen.values()]
  }

  renderAvatars() {
    const others = this.uniquePeers([...this.peers.values()]).filter((m) => m.token_hint !== this.me.token_hint)
    const people = [this.members.get(this.me.token_hint) || this.me, ...others]
    const shown = people.slice(0, 5).map((m, i) => {
      const a = this.avatar(m)
      if (i === 0) a.title = `${m.name} (you)`
      return a
    })
    if (people.length > 5) {
      const more = document.createElement("span")
      more.className = "avatar avatar--more"
      more.textContent = `+${people.length - 5}`
      shown.push(more)
    }
    this.avatarsTarget.replaceChildren(...shown)
    this.avatarsTarget.setAttribute("aria-label", `${people.length} ${people.length === 1 ? "person" : "people"} here now`)
    if (this.shareDialogTarget.open) this.renderShare()
  }

  avatar(member, extra = "") {
    const el = document.createElement("span")
    el.className = `avatar ${extra}`
    el.style.setProperty("--peer", member.color)
    el.textContent = member.name.trim().slice(0, 1).toUpperCase()
    el.title = member.name
    return el
  }

  openShare() {
    this.renderShare()
    this.shareDialogTarget.showModal()
  }

  renderShare() {
    this.linkRoleTarget.value = this.linkRoleValue
    this.linkRoleTarget.disabled = !this.can("administer")
    const online = new Set([this.me.token_hint, ...[...this.peers.values()].map((p) => p.member.token_hint)])
    const ranked = [...this.members.values()].sort((a, b) => ROLES.indexOf(b.role) - ROLES.indexOf(a.role) || a.name.localeCompare(b.name))
    this.memberListTarget.replaceChildren(...ranked.map((member) => {
      const row = this.memberTemplateTarget.content.firstElementChild.cloneNode(true)
      row.dataset.memberId = member.id
      row.querySelector("[data-avatar]").replaceWith(this.avatar(member))
      row.querySelector("[data-name]").textContent = member.token_hint === this.me.token_hint ? `${member.name} (you)` : member.name
      row.querySelector("[data-online]").hidden = !online.has(member.token_hint)
      const select = row.querySelector("select")
      const label = row.querySelector("[data-role-label]")
      if (member.role === "owner" || !this.can("administer")) {
        select.remove()
        label.textContent = ROLE_LABELS[member.role]
      } else {
        label.remove()
        select.value = member.role
      }
      return row
    }))
  }

  async changeLinkRole(event) {
    try {
      await request(`/boards/${this.boardIdValue}`, { method: "PATCH", body: { board: { link_role: event.target.value } } })
      this.toast("New visitors will get this access.")
    } catch (error) {
      this.toast(error.message)
    }
  }

  async changeMemberRole(event) {
    const id = event.target.closest("[data-member-id]").dataset.memberId
    try {
      await request(`/boards/${this.boardIdValue}/memberships/${id}`, { method: "PATCH", body: { membership: { role: event.target.value } } })
    } catch (error) {
      this.toast(error.message)
    }
  }

  async copyLink(event) {
    const button = event.currentTarget
    await navigator.clipboard.writeText(location.href.split("#")[0])
    const label = button.textContent
    button.textContent = "Link copied"
    setTimeout(() => (button.textContent = label), 1600)
  }

  async rename() {
    const name = this.boardNameTarget.value.trim()
    if (!name) return (this.boardNameTarget.value = this.boardNameValue)
    try {
      await request(`/boards/${this.boardIdValue}`, { method: "PATCH", body: { board: { name } } })
      this.boardNameValue = name
      document.title = `${name} · Inkroom`
    } catch (error) {
      this.boardNameTarget.value = this.boardNameValue
      this.toast(error.message)
    }
  }

  nameKey(event) {
    if (event.key === "Enter") event.target.blur()
    if (event.key === "Escape") {
      event.target.value = this.boardNameValue
      event.target.blur()
    }
  }

  openHelp() {
    this.helpDialogTarget.showModal()
  }

  closeDialog(event) {
    event.target.closest("dialog").close()
  }

  backdropClose(event) {
    if (event.target === event.currentTarget) event.currentTarget.close()
  }

  clearPage() {
    if (!this.order.length) return
    if (!confirm("Clear everything on this page? You can undo this.")) return
    this.commitDelete([...this.order])
  }

  toast(message) {
    const el = document.createElement("div")
    el.className = "toast"
    el.setAttribute("role", "status")
    el.textContent = message
    this.toastsTarget.append(el)
    setTimeout(() => el.classList.add("is-leaving"), 3200)
    setTimeout(() => el.remove(), 3600)
  }
}
