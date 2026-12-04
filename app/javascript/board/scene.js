// Geometry and rendering of board elements. Everything here works in world coordinates;
// the caller sets up the canvas transform.

export const TEXT_FONT = '"Instrument Sans", system-ui, sans-serif'
export const STICKY_FONT = '"Kalam", "Comic Sans MS", cursive'
export const STICKY_PADDING = 16
export const LINE_HEIGHT = 1.3

const measureCtx = document.createElement("canvas").getContext("2d")

// ---------- bounds ----------

export function bounds(el) {
  if (el._b) return el._b
  const d = el.data
  let b
  switch (el.kind) {
    case "stroke":
    case "highlighter": {
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
      for (let i = 0; i < d.pts.length; i += 2) {
        const x = d.pts[i], y = d.pts[i + 1]
        if (x < minX) minX = x
        if (y < minY) minY = y
        if (x > maxX) maxX = x
        if (y > maxY) maxY = y
      }
      const pad = strokeWidth(el) / 2
      b = { x: minX - pad, y: minY - pad, w: maxX - minX + pad * 2, h: maxY - minY + pad * 2 }
      break
    }
    case "line":
    case "arrow": {
      const pad = d.size * (el.kind === "arrow" ? 3 : 1)
      b = {
        x: Math.min(d.x1, d.x2) - pad, y: Math.min(d.y1, d.y2) - pad,
        w: Math.abs(d.x2 - d.x1) + pad * 2, h: Math.abs(d.y2 - d.y1) + pad * 2
      }
      break
    }
    case "text": {
      const lines = textLines(d.text)
      measureCtx.font = `500 ${d.size}px ${TEXT_FONT}`
      const w = Math.max(...lines.map((line) => measureCtx.measureText(line).width), d.size * 0.5)
      b = { x: d.x, y: d.y, w, h: lines.length * d.size * LINE_HEIGHT }
      break
    }
    default:
      b = { x: d.x - (d.size || 0) / 2, y: d.y - (d.size || 0) / 2, w: d.w + (d.size || 0), h: d.h + (d.size || 0) }
  }
  el._b = b
  return b
}

export function unionBounds(elements) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const el of elements) {
    const b = bounds(el)
    minX = Math.min(minX, b.x)
    minY = Math.min(minY, b.y)
    maxX = Math.max(maxX, b.x + b.w)
    maxY = Math.max(maxY, b.y + b.h)
  }
  return minX === Infinity ? null : { x: minX, y: minY, w: maxX - minX, h: maxY - minY }
}

export function rectsIntersect(a, b) {
  return a.x <= b.x + b.w && a.x + a.w >= b.x && a.y <= b.y + b.h && a.y + a.h >= b.y
}

export function rectContains(outer, inner) {
  return inner.x >= outer.x && inner.y >= outer.y &&
    inner.x + inner.w <= outer.x + outer.w && inner.y + inner.h <= outer.y + outer.h
}

// ---------- hit testing ----------

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1
  const len = dx * dx + dy * dy
  let t = len ? ((px - x1) * dx + (py - y1) * dy) / len : 0
  t = Math.max(0, Math.min(1, t))
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy))
}

// r: tolerance in world units
export function hitTest(el, x, y, r) {
  const b = bounds(el)
  if (x < b.x - r || y < b.y - r || x > b.x + b.w + r || y > b.y + b.h + r) return false
  const d = el.data
  switch (el.kind) {
    case "stroke":
    case "highlighter": {
      const tol = r + strokeWidth(el) / 2
      const p = d.pts
      if (p.length === 2) return Math.hypot(x - p[0], y - p[1]) <= tol
      for (let i = 0; i < p.length - 2; i += 2) {
        if (distToSegment(x, y, p[i], p[i + 1], p[i + 2], p[i + 3]) <= tol) return true
      }
      return false
    }
    case "line":
    case "arrow":
      return distToSegment(x, y, d.x1, d.y1, d.x2, d.y2) <= r + d.size / 2
    case "rect": {
      if (d.fill) return true
      const inner = x > d.x + r + d.size && x < d.x + d.w - r - d.size && y > d.y + r + d.size && y < d.y + d.h - r - d.size
      return !inner
    }
    case "ellipse": {
      const rx = d.w / 2, ry = d.h / 2
      if (rx < 1 || ry < 1) return true
      const nx = (x - (d.x + rx)) / rx, ny = (y - (d.y + ry)) / ry
      const dist = Math.sqrt(nx * nx + ny * ny)
      if (d.fill) return dist <= 1 + r / Math.min(rx, ry)
      return Math.abs(dist - 1) * Math.min(rx, ry) <= r + d.size
    }
    default:
      return true // text and sticky: the bounding box is the hit area
  }
}

// ---------- transforms ----------

export function translated(el, dx, dy) {
  const d = { ...el.data }
  switch (el.kind) {
    case "stroke":
    case "highlighter":
      d.pts = d.pts.map((v, i) => Math.round((v + (i % 2 ? dy : dx)) * 10) / 10)
      break
    case "line":
    case "arrow":
      d.x1 += dx; d.x2 += dx; d.y1 += dy; d.y2 += dy
      break
    default:
      d.x += dx; d.y += dy
  }
  return { ...el, data: d, _b: null }
}

// ---------- rendering ----------

export function strokeWidth(el) {
  return el.kind === "highlighter" ? el.data.size * 4 : el.data.size
}

export function textLines(text) {
  return (text || "").split("\n")
}

export function drawElement(ctx, el) {
  const d = el.data
  ctx.save()
  ctx.lineCap = "round"
  ctx.lineJoin = "round"
  switch (el.kind) {
    case "stroke":
    case "highlighter":
      drawStroke(ctx, el)
      break
    case "line":
    case "arrow":
      ctx.strokeStyle = d.color
      ctx.lineWidth = d.size
      ctx.beginPath()
      ctx.moveTo(d.x1, d.y1)
      ctx.lineTo(d.x2, d.y2)
      ctx.stroke()
      if (el.kind === "arrow") drawArrowHead(ctx, d)
      break
    case "rect":
      ctx.lineWidth = d.size
      ctx.strokeStyle = d.color
      ctx.beginPath()
      ctx.roundRect(d.x, d.y, d.w, d.h, Math.min(8, Math.abs(d.w) / 4, Math.abs(d.h) / 4))
      if (d.fill) { ctx.fillStyle = tint(d.color); ctx.fill() }
      ctx.stroke()
      break
    case "ellipse":
      ctx.lineWidth = d.size
      ctx.strokeStyle = d.color
      ctx.beginPath()
      ctx.ellipse(d.x + d.w / 2, d.y + d.h / 2, Math.abs(d.w / 2), Math.abs(d.h / 2), 0, 0, Math.PI * 2)
      if (d.fill) { ctx.fillStyle = tint(d.color); ctx.fill() }
      ctx.stroke()
      break
    case "text":
      ctx.fillStyle = d.color
      ctx.font = `500 ${d.size}px ${TEXT_FONT}`
      ctx.textBaseline = "top"
      textLines(d.text).forEach((line, i) => ctx.fillText(line, d.x, d.y + i * d.size * LINE_HEIGHT + d.size * 0.1))
      break
    case "sticky":
      drawSticky(ctx, d)
      break
  }
  ctx.restore()
}

function drawStroke(ctx, el) {
  const d = el.data
  const p = d.pts
  ctx.strokeStyle = d.color
  ctx.fillStyle = d.color
  ctx.lineWidth = strokeWidth(el)
  if (el.kind === "highlighter") {
    ctx.globalAlpha = 0.35
    ctx.globalCompositeOperation = "multiply"
    ctx.lineCap = "square"
  }
  if (p.length <= 4) {
    ctx.beginPath()
    ctx.arc(p[0], p[1], ctx.lineWidth / 2, 0, Math.PI * 2)
    ctx.fill()
    if (p.length === 2) return
  }
  // Quadratic curves through midpoints give smooth lines from sparse samples.
  ctx.beginPath()
  ctx.moveTo(p[0], p[1])
  for (let i = 2; i < p.length - 2; i += 2) {
    const mx = (p[i] + p[i + 2]) / 2, my = (p[i + 1] + p[i + 3]) / 2
    ctx.quadraticCurveTo(p[i], p[i + 1], mx, my)
  }
  ctx.lineTo(p[p.length - 2], p[p.length - 1])
  ctx.stroke()
}

function drawArrowHead(ctx, d) {
  const angle = Math.atan2(d.y2 - d.y1, d.x2 - d.x1)
  const len = Math.max(12, d.size * 4)
  ctx.beginPath()
  ctx.moveTo(d.x2, d.y2)
  ctx.lineTo(d.x2 - len * Math.cos(angle - 0.45), d.y2 - len * Math.sin(angle - 0.45))
  ctx.moveTo(d.x2, d.y2)
  ctx.lineTo(d.x2 - len * Math.cos(angle + 0.45), d.y2 - len * Math.sin(angle + 0.45))
  ctx.stroke()
}

export function stickyFontSize(d) {
  const inner = d.w - STICKY_PADDING * 2
  for (let size = 24; size > 10; size -= 2) {
    measureCtx.font = `${size}px ${STICKY_FONT}`
    const lines = wrap(measureCtx, d.text, inner)
    if (lines.length * size * LINE_HEIGHT <= d.h - STICKY_PADDING * 2) return size
  }
  return 10
}

function drawSticky(ctx, d) {
  ctx.shadowColor = "rgba(31, 38, 51, 0.18)"
  ctx.shadowBlur = 12
  ctx.shadowOffsetY = 4
  ctx.fillStyle = d.color
  ctx.beginPath()
  ctx.roundRect(d.x, d.y, d.w, d.h, 4)
  ctx.fill()
  ctx.shadowColor = "transparent"
  if (!d.text) return
  const size = stickyFontSize(d)
  ctx.font = `${size}px ${STICKY_FONT}`
  ctx.fillStyle = "#1F2633"
  ctx.textBaseline = "top"
  wrap(ctx, d.text, d.w - STICKY_PADDING * 2).forEach((line, i) => {
    ctx.fillText(line, d.x + STICKY_PADDING, d.y + STICKY_PADDING + i * size * LINE_HEIGHT)
  })
}

function wrap(ctx, text, width) {
  const out = []
  for (const paragraph of textLines(text)) {
    let line = ""
    for (const word of paragraph.split(" ")) {
      const candidate = line ? `${line} ${word}` : word
      if (ctx.measureText(candidate).width > width && line) {
        out.push(line)
        line = word
      } else {
        line = candidate
      }
    }
    out.push(line)
  }
  return out
}

function tint(hex) {
  return `${hex}2e` // ~18% alpha of the stroke color
}

// Renders a list of elements to a new canvas, fitted into width x height (or at `scale`).
export function renderToCanvas(elements, { width, height, scale, padding = 32, background = "#FFFFFF" }) {
  const box = unionBounds(elements) || { x: 0, y: 0, w: 800, h: 500 }
  const canvas = document.createElement("canvas")
  let s
  if (scale) {
    s = scale
    canvas.width = Math.ceil((box.w + padding * 2) * s)
    canvas.height = Math.ceil((box.h + padding * 2) * s)
  } else {
    canvas.width = width
    canvas.height = height
    s = Math.min((width - padding * 2) / box.w, (height - padding * 2) / box.h, 2)
  }
  const ctx = canvas.getContext("2d")
  ctx.fillStyle = background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.translate(canvas.width / 2, canvas.height / 2)
  ctx.scale(s, s)
  ctx.translate(-(box.x + box.w / 2), -(box.y + box.h / 2))
  elements.forEach((el) => drawElement(ctx, el))
  return canvas
}
