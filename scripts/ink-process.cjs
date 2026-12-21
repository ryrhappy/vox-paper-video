'use strict'

const drawObject = require('./ink-objects.cjs')
const clamp = x => Math.max(0, Math.min(1, x))

// Capture one local pose, not a bitmap. Replaying the existing transform stack
// keeps reflected pages, spinning wheels and moving parts attached to their ink.
function marksFor(name, time, decorated) {
  const ops = [], marks = [], alphas = []
  let mark
  const pen = {
    globalAlpha: 1,
    save() {
      alphas.push(this.globalAlpha)
      ops.push(g => g.save())
    },
    restore() {
      this.globalAlpha = alphas.pop()
      ops.push(g => g.restore())
    },
    translate(x, y) { ops.push(g => g.translate(x, y)) },
    rotate(a) { ops.push(g => g.rotate(a)) },
    scale(x, y) { ops.push(g => g.scale(x, y)) },
    setLineDash(dash) { ops.push(g => g.setLineDash(dash)) },
    set lineDashOffset(dx) { ops.push(g => { g.lineDashOffset = dx }) },
    beginPath() {
      mark = { path: [], length: 0, x0: Infinity, y0: Infinity,
        x1: -Infinity, y1: -Infinity, alpha: this.globalAlpha }
      marks.push(mark)
      ops.push(mark)
    },
    fill() { mark.fill = this.fillStyle },
    stroke() {
      mark.stroke = this.strokeStyle
      mark.width = this.lineWidth
    }
  }

  function point(x, y) {
    if (mark.x !== undefined) mark.length += Math.hypot(x - mark.x, y - mark.y)
    mark.x = x
    mark.y = y
    mark.x0 = Math.min(mark.x0, x)
    mark.y0 = Math.min(mark.y0, y)
    mark.x1 = Math.max(mark.x1, x)
    mark.y1 = Math.max(mark.y1, y)
  }

  // Sampling is used only for the brush clock and bounds. Actual curves are
  // stroked by the canvas at output resolution with a single growing dash.
  for (const kind of ['moveTo', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'ellipse', 'closePath']) {
    pen[kind] = (...a) => {
      mark.path.push([kind, a])
      const [x, y, b, c, d, e] = a
      const u = mark.x, v = mark.y
      switch (kind) {
        case 'moveTo':
          mark.first = a
          point(x, y)
          break
        case 'lineTo': point(x, y); break
        case 'closePath': point(...mark.first); break
        case 'ellipse': {
          // ink-objects constructs full, axis-aligned ellipses.
          mark.x0 = x - b
          mark.x1 = x + b
          mark.y0 = y - c
          mark.y1 = y + c
          const h = ((b - c) / (b + c)) ** 2
          mark.length = Math.PI * (b + c) * (1 + 3 * h / (10 + Math.sqrt(4 - 3 * h)))
          break
        }
        default:
          for (let j = 1; j <= 12; j++) {
            const f = j / 12, q = 1 - f
            if (kind === 'quadraticCurveTo') {
              point(q*q*u + 2*q*f*x + f*f*b, q*q*v + 2*q*f*y + f*f*c)
            } else {
              point(q**3*u + 3*q*q*f*x + 3*q*f*f*b + f**3*d,
                    q**3*v + 3*q*q*f*y + 3*q*f*f*c + f**3*e)
            }
          }
      }
    }
  }
  drawObject(pen, name, time, decorated)
  return { ops, marks }
}

function path(g, mark) {
  g.beginPath()
  for (const [command, args] of mark.path) g[command](...args)
}

function stroke(g, mark, amount, pencil) {
  if (amount <= 0) return
  g.save()
  if (amount < 1) {
    g.lineDashOffset = 0
    g.setLineDash([mark.length * amount, mark.length * 2 + 1])
  }
  g.lineWidth = pencil ? Math.min(mark.width, 2.2) : mark.width
  g.strokeStyle = pencil ? '#8f795e' : mark.stroke
  path(g, mark)
  g.stroke()
  g.restore()
}

// A dab grows outwards inside its own shape, with a lightly scalloped wet edge.
// Later shapes keep their original occlusion order, even during the colour pass.
function wash(g, mark, amount) {
  if (amount <= 0) return
  path(g, mark)
  g.fillStyle = mark.fill
  if (amount >= 1) {
    g.fill()
    return
  }
  g.save()
  g.clip()
  const a = mark.x1 - mark.x0, b = mark.y1 - mark.y0
  const angle = mark.x0 * .57 + mark.y1 * .11
  const x = mark.x0 + a * (.5 + .11 * Math.sin(angle))
  const y = mark.y0 + b * (.5 + .11 * Math.cos(angle))
  g.beginPath()
  for (let j = 0; j < 40; j++) {
    const theta = j * Math.PI / 20
    const radius = amount * (1 + .067 * Math.cos(5*theta + angle) + .038 * Math.sin(9*theta + angle))
    g.lineTo(x + (a + 1) * radius * Math.cos(theta), y + (b + 1) * radius * Math.sin(theta))
  }
  g.closePath()
  g.fill()
  g.restore()
}

function lightness(mark) {
  const n = parseInt(mark.fill.slice(1, 7), 16)
  return ((n >> 16) * .3 + (n >> 8 & 255) * .59 + (n & 255) * .11)
}

// No evolving frame cache. A seek or second render produces the same pose.
// Pass a value in [0, 1] for progress. Leave mode unset for the original art.
module.exports = function drawInk(g, name, t, mode, progress = 1, decorated = true) {
  if (progress >= 1 || (mode !== 'trace' && mode !== 'wash')) {
    return drawObject(g, name, t, decorated)
  }
  if (!(progress > 0)) return

  const { ops, marks } = marksFor(name, t, decorated)
  const pencil = mode === 'wash'
  let total = 0
  for (const mark of marks) {
    if (!mark.stroke) continue
    mark.start = total
    // Slow down on short details, accelerate on longer curves.
    mark.weight = Math.sqrt(mark.length) + 1
    total += mark.weight
  }
  const fills = marks.filter(m => m.fill)
  if (pencil) fills.sort((a, b) => lightness(b) - lightness(a))
  fills.forEach((m, j) => { m.dab = j / Math.max(1, fills.length - 1) })

  const outline = clamp(progress / (pencil ? .39 : .64)) * total
  const colour = clamp((progress - (pencil ? .39 : .64)) / (pencil ? .46 : .36))
  const finish = clamp((progress - .82) / .18) * total
  const alpha = g.globalAlpha
  for (const op of ops) {
    if (typeof op === 'function') { op(g); continue }
    g.globalAlpha = alpha * op.alpha
    g.lineJoin = g.lineCap = 'round'
    if (op.fill) wash(g, op, clamp((colour - .52 * op.dab) / .48))
    if (op.stroke) {
      const first = clamp((outline - op.start) / op.weight)
      const final = pencil ? clamp((finish - op.start) / op.weight) : 1
      if (final < 1) stroke(g, op, first, true)
      if (final > 0) stroke(g, op, pencil ? final : first, false)
    }
  }
}
