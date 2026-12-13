// Generates pitch.pdf — exactly 3 slides, 16:9 (960x540pt).
// Run: node scripts/generate-pitch.mjs
import PDFDocument from 'pdfkit'
import { createWriteStream } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))
const out = createWriteStream(join(__dirname, '..', 'pitch.pdf'))
const doc = new PDFDocument({ size: [960, 540], margin: 0, autoFirstPage: false })
doc.pipe(out)

const W = 960
const H = 540
const GREEN = '#059669'
const DARK = '#0f172a'
const SLATE = '#475569'
const CREAM = '#faf7f0'

function slide(bg = '#ffffff') {
  doc.addPage({ size: [W, H], margin: 0 })
  doc.rect(0, 0, W, H).fill(bg)
}

function header(title, subtitle) {
  doc.font('Helvetica-Bold').fontSize(30).fillColor(DARK).text(title, 60, 52)
  if (subtitle) doc.font('Helvetica').fontSize(14).fillColor(SLATE).text(subtitle, 60, 92)
  doc.moveTo(60, 128).lineTo(W - 60, 128).lineWidth(2).strokeColor(GREEN).stroke()
}

function bullet(x, y, text, opts = {}) {
  const { size = 15, color = SLATE, width = W - 140 } = opts
  doc.font('Helvetica').fontSize(size).fillColor(color)
  doc.text(`•  ${text}`, x, y, { width, lineGap: 4 })
}

function box(x, y, w, h, title, lines, accent = false) {
  doc.roundedRect(x, y, w, h, 10).fillAndStroke(accent ? GREEN : '#f1f5f9', accent ? GREEN : '#e2e8f0')
  doc.font('Helvetica-Bold').fontSize(14).fillColor(accent ? '#ffffff' : DARK).text(title, x + 16, y + 14, { width: w - 32 })
  doc.font('Helvetica').fontSize(12).fillColor(accent ? '#d1fae5' : SLATE)
  let ty = y + 40
  for (const l of lines) {
    doc.text(l, x + 16, ty, { width: w - 32, lineGap: 2 })
    ty += doc.heightOfString(l, { width: w - 32 }) + 4
  }
}

// ============ SLIDE 1 — Client problem ============
slide('#ffffff')
doc.font('Helvetica-Bold').fontSize(13).fillColor(GREEN).text('DIGITAL INNOVATORS · SUMMER AI INTERNSHIP 2027 · BRIEF 2', 60, 44)
doc.font('Helvetica-Bold').fontSize(34).fillColor(DARK).text('The Client Problem', 60, 70)
doc.font('Helvetica').fontSize(15).fillColor(SLATE).text('Gokula Fresh Dairy — a family dairy delivering milk every morning to 180 households on monthly subscriptions.', 60, 112, { width: W - 120 })

const p1 = [
  ['Paper notebooks', 'Delivery staff record every drop in notebooks — no backup, no search.'],
  ['Missed pause requests', 'Customers call or WhatsApp to pause while travelling; requests are frequently missed.'],
  ['2 days of billing', 'The owner spends two full working days every month calculating bills by hand.'],
  ['~12 disputes / month', 'Most disputes are customers charged for days they paused — eroding trust.'],
]
let y = 170
for (const [t, s] of p1) {
  doc.roundedRect(60, y, W - 120, 62, 8).fill('#fef2f2')
  doc.rect(60, y, 6, 62).fill('#dc2626')
  doc.font('Helvetica-Bold').fontSize(15).fillColor('#991b1b').text(t, 84, y + 10)
  doc.font('Helvetica').fontSize(12.5).fillColor('#7f1d1d').text(s, 84, y + 30, { width: W - 160 })
  y += 74
}
doc.roundedRect(60, y + 4, W - 120, 56, 8).fill(GREEN)
doc.font('Helvetica-Bold').fontSize(16).fillColor('#ffffff').text('Milk price: ₹56 per litre  ·  180 households  ·  every morning, every household', 84, y + 22)

// ============ SLIDE 2 — Our solution ============
slide(CREAM)
doc.font('Helvetica-Bold').fontSize(13).fillColor(GREEN).text('DAIRYFLOW — SMART MILK DELIVERY & BILLING', 60, 40)
doc.font('Helvetica-Bold').fontSize(32).fillColor(DARK).text('Our Solution', 60, 64)

box(60, 120, 400, 130, 'Customer portal', [
  'View subscription, running bill & history',
  'Schedule / shorten / cancel pauses',
  'Resume deliveries anytime',
])
box(500, 120, 400, 130, 'Delivery staff app', [
  'Mobile-first daily route list',
  'One-tap delivered / missed',
  'Paused households clearly blocked',
])
box(60, 270, 400, 130, 'Owner dashboard', [
  'Household, delivery & billing mgmt',
  'Monthly invoices + CSV export',
  'Analytics & business impact',
])
box(500, 270, 400, 130, 'Automatic billing engine', [
  'Bills = delivered litres × recorded price',
  'Paused / missed / pending never billed',
  'Duplicate-safe, paise-precise math',
], true)

// workflow strip
doc.font('Helvetica-Bold').fontSize(13).fillColor(DARK).text('How it flows:', 60, 428)
const steps = ['Customer schedules pause', '→', 'Delivery schedule updates', '→', 'Staff sees "Paused"', '→', 'Bill excludes those days']
doc.font('Helvetica').fontSize(13).fillColor(SLATE)
let sx = 60
for (const s of steps) {
  const w = doc.widthOfString(s) + 8
  if (s !== '→') doc.roundedRect(sx, 448, w, 30, 15).fill('#e6f4f1')
  doc.fillColor(s === '→' ? GREEN : '#0f766e').text(s, sx + 4, 456)
  sx += w + 8
}

// ============ SLIDE 3 — Client value ============
slide('#ffffff')
doc.font('Helvetica-Bold').fontSize(13).fillColor(GREEN).text('CLIENT VALUE IN NUMBERS', 60, 40)
doc.font('Helvetica-Bold').fontSize(32).fillColor(DARK).text('Measurable Impact', 60, 64)
doc.font('Helvetica').fontSize(13).fillColor(SLATE).text('Official baseline → DairyFlow target. Estimated targets are labelled as estimates.', 60, 100)

const v = [
  ['16 hrs', 'Billing effort today\n(2 days × 8 hrs)', '#fecaca', '#991b1b'],
  ['0.5 hrs', 'Target after DairyFlow\n(~30 min review — estimate)', '#d1fae5', '#065f46'],
  ['15.5 hrs/mo', 'Potential saving\n186 hrs/year · 96.9% less', '#d1fae5', '#065f46'],
]
let vx = 60
for (const [big, small, bg, fg] of v) {
  doc.roundedRect(vx, 128, 260, 120, 12).fill(bg)
  doc.font('Helvetica-Bold').fontSize(30).fillColor(fg).text(big, vx + 20, 150)
  doc.font('Helvetica').fontSize(11.5).fillColor(fg).text(small, vx + 20, 200, { width: 220, lineGap: 2 })
  vx += 280
}

// ₹616 box
doc.roundedRect(60, 280, W - 120, 120, 12).fill('#fffbeb')
doc.font('Helvetica-Bold').fontSize(20).fillColor('#92400e').text('₹616 in wrong charges prevented — 8-household Dec simulation', 84, 300)
doc.font('Helvetica').fontSize(13).fillColor('#78350f')
doc.text('Khan: 5 paused days × 1 L × ₹56 = ₹280      Reddy: 3 paused days × 2 L × ₹56 = ₹336      →  ₹280 + ₹336 = ₹616', 84, 330, { width: W - 170 })
doc.text('Paused litres correctly excluded: 11 L.  Without pause logic the month bills ₹16,492; correctly it is ₹15,876.', 84, 362, { width: W - 170 })
doc.font('Helvetica-Oblique').fontSize(11).fillColor('#a16207').text('This is a billing-accuracy benefit (charges customers never should have paid) — not extra revenue. Simulated = all eligible days delivered.', 84, 388)

// bottom line
doc.roundedRect(60, 424, W - 120, 70, 12).fill(GREEN)
doc.font('Helvetica-Bold').fontSize(15).fillColor('#ffffff').text('DairyFlow turns two days of manual billing into a ~30-minute review — and makes "charged for a paused day" impossible.', 84, 446, { width: W - 170 })

doc.end()
out.on('finish', () => console.log('pitch.pdf written'))
