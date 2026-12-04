// Records the submission demo: two people (Maya and Leo) work on one board side by side.
// Every step also checks the result on the page, so this doubles as an end-to-end test.
//
//   node record.mjs                                 # local server on :3000
//   node record.mjs https://inkroom.onrender.com    # deployed app
//   node record.mjs --headed                        # watch it run
//   PACE=2 node record.mjs                          # longer pauses between steps
//
// Output: tmp/demo/inkroom-demo.mp4 (needs ffmpeg).

import { chromium } from "playwright-core"
import { execFileSync } from "node:child_process"
import { mkdirSync, rmSync, readdirSync, existsSync } from "node:fs"
import { homedir } from "node:os"
import path from "node:path"

const args = process.argv.slice(2)
const BASE = (args.find((a) => a.startsWith("http")) || "http://localhost:3000").replace(/\/$/, "")
const HEADED = args.includes("--headed")
const ROOT = path.resolve(import.meta.dirname, "../..")
const OUT = path.join(ROOT, "tmp/demo")
const SIZE = { width: 960, height: 760 }
const PACE = Number(process.env.PACE || 1.5) // >1 slows the pauses down for a calmer video

function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH
  const cache = path.join(homedir(), ".cache/ms-playwright")
  const dir = readdirSync(cache).filter((d) => /^chromium-\d+$/.test(d)).sort().pop()
  return path.join(cache, dir, "chrome-linux64/chrome")
}

const checks = []
function check(name, ok) {
  checks.push({ name, ok: !!ok })
  console.log(`${ok ? "✔" : "✘"} ${name}`)
}

// A standard Windows arrow pointer, because recorded videos do not show the real one.
const POINTER = () => {
  addEventListener("DOMContentLoaded", () => {
    const arrow = document.createElement("div")
    arrow.style.cssText = "position:fixed;z-index:99999;left:0;top:0;width:13px;height:21px;pointer-events:none"
    arrow.innerHTML = '<svg viewBox="0 0 13 21" width="13" height="21"><path d="M.5.5v17.2l4.1-4 2.9 6.8 2.6-1.1-2.9-6.7h5.7z" fill="#fff" stroke="#000" stroke-width="1"/></svg>'
    document.body.append(arrow)
    addEventListener("pointermove", (e) => (arrow.style.transform = `translate(${e.clientX}px, ${e.clientY}px)`), true)
  })
}

const wait = (page, ms) => page.waitForTimeout(ms * PACE)

async function person(browser, name) {
  const context = await browser.newContext({
    viewport: SIZE,
    recordVideo: { dir: path.join(OUT, name), size: SIZE },
    acceptDownloads: true
  })
  await context.addInitScript(POINTER)
  const page = await context.newPage()
  page.errors = []
  page.on("pageerror", (e) => page.errors.push(e.message))
  page.on("console", (m) => m.type() === "error" && page.errors.push(m.text()))
  page.mouse.pos = { x: SIZE.width / 2, y: SIZE.height / 2 }
  return { context, page }
}

// Human-ish pointer movement.
async function moveTo(page, x, y, steps = 18) {
  await page.mouse.move(x, y, { steps })
  page.mouse.pos = { x, y }
}

async function clickAt(page, locator) {
  const box = await page.locator(locator).first().boundingBox()
  await moveTo(page, box.x + box.width / 2, box.y + box.height / 2, 14)
  await page.mouse.down()
  await page.mouse.up()
}

async function typeSlow(page, text) {
  await page.keyboard.type(text, { delay: 55 })
}

async function drawPath(page, points, stepDelay = 12) {
  await moveTo(page, points[0][0], points[0][1])
  await page.mouse.down()
  for (const [x, y] of points.slice(1)) {
    await page.mouse.move(x, y, { steps: 2 })
    await wait(page, stepDelay)
  }
  await page.mouse.up()
}

async function drag(page, from, to, steps = 22) {
  await moveTo(page, ...from)
  await page.mouse.down()
  await page.mouse.move(...to, { steps })
  await page.mouse.up()
}

function wave(x, y, width, height, n = 40) {
  return Array.from({ length: n }, (_, i) => [x + (i / (n - 1)) * width, y + Math.sin((i / (n - 1)) * Math.PI * 2) * height])
}

function circle(cx, cy, rx, ry, n = 40) {
  return Array.from({ length: n + 3 }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2 - 1) * rx, cy + Math.sin((i / n) * Math.PI * 2 - 1) * ry])
}

const tool = (page, name) => clickAt(page, `.tool[data-tool="${name}"]`)
const count = (page) => page.evaluate(() => window.Stimulus.controllers.find((c) => c.identifier === "board").order.length)
const kinds = (page) => page.evaluate(() => [...window.Stimulus.controllers.find((c) => c.identifier === "board").elements.values()].map((e) => e.kind).sort().join(","))

async function main() {
  rmSync(OUT, { recursive: true, force: true })
  mkdirSync(OUT, { recursive: true })
  const browser = await chromium.launch({ executablePath: chromePath(), headless: !HEADED })
  const maya = await person(browser, "maya")
  const leo = await person(browser, "leo")
  const A = maya.page, B = leo.page

  await B.goto(`${BASE}/identity/new`)

  // 1. Maya arrives and picks a name
  await A.goto(`${BASE}/`)
  await wait(A, 5200)
  await clickAt(A, "#nickname")
  await typeSlow(A, "Maya")
  await clickAt(A, "text=Continue")
  await A.waitForURL(`${BASE}/`)
  check("Nickname leads to the board list", await A.locator(".me__name").textContent() === "Maya")
  await wait(A, 1200)

  // 2. New board
  await clickAt(A, ".appbar .button--primary")
  await wait(A, 500)
  await clickAt(A, "#board_name")
  await typeSlow(A, "Product launch")
  await wait(A, 300)
  await clickAt(A, "text=Create board")
  await A.waitForSelector(".board__canvas")
  await wait(A, 1000)
  const boardUrl = A.url().split("#")[0]
  check("Board opens full screen", (await A.locator(".board__canvas").boundingBox()).width === SIZE.width)

  // 3. Maya sketches with several tools and colors
  await tool(A, "text")
  await moveTo(A, 150, 150)
  await A.mouse.down(); await A.mouse.up()
  await typeSlow(A, "Launch plan")
  await A.keyboard.press("Escape")
  await tool(A, "stroke")
  await drawPath(A, wave(150, 200, 260, 6, 30))

  await clickAt(A, '.swatch[data-color="#2F5BFF"]')
  await tool(A, "rect")
  await drag(A, [160, 260], [360, 380])
  await tool(A, "arrow")
  await drag(A, [370, 320], [520, 320])
  await clickAt(A, '.swatch[data-color="#30A46C"]')
  await tool(A, "ellipse")
  await clickAt(A, ".size--fill")
  await drag(A, [530, 260], [720, 390])

  await tool(A, "sticky")
  await moveTo(A, 300, 540); await A.mouse.down(); await A.mouse.up()
  await typeSlow(A, "Landing page copy")
  await A.keyboard.press("Escape")
  await tool(A, "sticky")
  await clickAt(A, '.swatch--note[data-color="#BFD9FF"]')
  await moveTo(A, 540, 540); await A.mouse.down(); await A.mouse.up()
  await typeSlow(A, "Beta invites")
  await A.keyboard.press("Escape")
  check("Maya's drawing is on her board", (await count(A)) === 7)

  // 4. Leo opens the shared link
  await B.goto(boardUrl)
  await clickAt(B, "#nickname")
  await typeSlow(B, "Leo")
  await clickAt(B, "text=Continue")
  await B.waitForSelector(".board__canvas")
  await wait(B, 1500)
  check("Leo sees everything drawn before he joined", (await count(B)) === 7)
  check("Both people show up as present", (await A.locator(".avatars .avatar").count()) === 2 && (await B.locator(".avatars .avatar").count()) === 2)

  // 5. Both draw at the same time
  await tool(B, "highlighter")
  await clickAt(B, '.swatch[data-color="#FFC53D"]')
  await moveTo(A, 600, 160)
  await Promise.all([
    drawPath(B, [[140, 160], [200, 158], [260, 160], [320, 159]], 40),
    (async () => {
      await tool(A, "stroke")
      await clickAt(A, '.swatch[data-color="#E5484D"]')
      await drawPath(A, circle(400, 600, 260, 110), 18)
    })()
  ])
  await wait(A, 800)
  check("Strokes reach the other person live", (await count(A)) === 9 && (await count(B)) === 9)
  check("Leo's cursor is visible to Maya", await A.locator(".cursor:not([hidden])").count() >= 1)

  // 6. Leo moves a note, Maya erases and undoes
  await tool(B, "select")
  await drag(B, [600, 600], [760, 650], 26)
  await wait(B, 600)
  await tool(A, "eraser")
  await drawPath(A, [[120, 570], [150, 600], [125, 630], [155, 650]], 60)
  await wait(A, 600)
  check("Eraser removes the circle for both", (await count(A)) === 8 && (await count(B)) === 8)
  await clickAt(A, '[data-action="board#undo"]')
  await wait(A, 700)
  check("Undo brings it back for both", (await count(B)) === 9)

  // 7. Zoom and pan
  await moveTo(A, 480, 400)
  for (let i = 0; i < 4; i++) { await A.mouse.wheel(0, 70); await wait(A, 70) }
  await A.keyboard.down("Control")
  for (let i = 0; i < 5; i++) { await A.mouse.wheel(0, 60); await wait(A, 80) }
  await A.keyboard.up("Control")
  await wait(A, 400)
  await clickAt(A, '[data-action="board#zoomToFit"]')
  await wait(A, 600)

  // 8. Pages
  await clickAt(A, ".pages__head [data-action='board#addPage']")
  await wait(A, 900)
  check("A second page appears for Leo too", (await B.locator(".page-thumb").count()) === 2)
  await tool(A, "stroke")
  await clickAt(A, '.swatch[data-color="#8E4EC6"]')
  await drawPath(A, wave(260, 380, 400, 70, 50))
  await tool(A, "text")
  await moveTo(A, 260, 250); await A.mouse.down(); await A.mouse.up()
  await typeSlow(A, "Week 2: feedback")
  await A.keyboard.press("Escape")
  await wait(B, 400)
  await clickAt(B, ".page-thumb:nth-child(2) .page-thumb__open")
  await wait(B, 900)
  check("Leo follows to page 2 and sees it", (await count(B)) === 2)
  await clickAt(B, ".page-thumb:nth-child(1) .page-thumb__open")
  await wait(B, 2200)
  check("Page previews are rendered", (await A.locator(".page-thumb:not(.is-blank) img").count()) >= 1)

  // 9. Permissions: Maya makes Leo a viewer, then a page manager
  await clickAt(A, "text=Share")
  await wait(A, 700)
  const leoRow = A.locator(".member", { hasText: "Leo" })
  await leoRow.locator("select").selectOption("viewer")
  await wait(B, 1000)
  check("Leo becomes view-only immediately", await B.locator(".role-chip:has-text('View only')").isVisible() && !(await B.locator('.tool[data-tool="stroke"]').isVisible()))
  await wait(A, 900)
  await leoRow.locator("select").selectOption("manager")
  await wait(A, 900)
  await clickAt(A, ".modal--share [aria-label='Close']")
  check("Manager gets page controls", await B.locator(".pages__add").isVisible())
  await B.locator(".page-thumb:nth-child(2)").hover()
  await wait(B, 400)
  B.once("dialog", (d) => d.accept())
  await clickAt(B, ".page-thumb:nth-child(2) .page-thumb__delete")
  await wait(A, 1200)
  check("Deleting a page removes it for everyone", (await A.locator(".page-thumb").count()) === 1)

  // 10. Export
  await clickAt(A, ".menu > summary")
  await wait(A, 500)
  const [download] = await Promise.all([A.waitForEvent("download"), clickAt(A, "text=Export page as JPEG")])
  check("Export downloads a JPEG", download.suggestedFilename().endsWith(".jpg"))
  await wait(A, 800)

  // 11. Everything is kept: Leo reloads, Maya checks the board list
  await B.reload()
  await B.waitForSelector(".board__canvas")
  await wait(B, 1500)
  check("Drawing survives a reload", (await count(B)) === 9)
  check("Element kinds are kept", (await kinds(B)).includes("sticky"))
  await clickAt(A, ".topbar__start .icon-button")
  await A.waitForURL(`${BASE}/`)
  await wait(A, 1200)
  check("Board list shows a preview thumbnail", await A.locator(".board-card img").count() >= 1)
  await wait(A, 2000)

  check("No JavaScript errors", A.errors.length === 0 && B.errors.length === 0)
  if (A.errors.length || B.errors.length) console.log(A.errors, B.errors)

  const videoA = await A.video().path()
  const videoB = await B.video().path()
  await maya.context.close()
  await leo.context.close()
  await browser.close()

  const output = path.join(OUT, "inkroom-demo.mp4")
  execFileSync("ffmpeg", [
    "-y", "-loglevel", "error", "-i", videoA, "-i", videoB,
    "-filter_complex", "[0:v]pad=iw+8:ih:0:0:color=#1F2633[a];[a][1:v]hstack=inputs=2,format=yuv420p[v]",
    "-map", "[v]", "-c:v", "libx264", "-crf", "20", "-preset", "medium", "-movflags", "+faststart", output
  ])
  console.log(existsSync(output) ? `\nVideo: ${output}` : "\nVideo was not written")

  const failed = checks.filter((c) => !c.ok)
  console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`)
  process.exitCode = failed.length ? 1 : 0
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
