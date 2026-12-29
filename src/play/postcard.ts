import type { Kind } from '../content/landmarks'
import { drawing } from '../ui/stamps'

const W = 1500
const H = 1000

/** Turns the current view into a picture postcard. */
export async function makePostcard(view: HTMLCanvasElement, place: string, kind: Kind, now = new Date()): Promise<Blob> {
  const card = document.createElement('canvas')
  card.width = W
  card.height = H
  const c = card.getContext('2d')!
  // Copy the view first: the browser may clear it once we wait for anything.
  const [m, iw, ih] = [34, W - 68, H - 68]
  c.fillStyle = '#fbfcfa'
  c.fillRect(0, 0, W, H)
  const scale = Math.max(iw / view.width, ih / view.height)
  const [sw, sh] = [iw / scale, ih / scale]
  c.drawImage(view, (view.width - sw) / 2, (view.height - sh) / 2, sw, sh, m, m, iw, ih)
  await Promise.all([document.fonts.load('italic 60px "IM Fell DW Pica"'), document.fonts.load('150px "IM Fell DW Pica"'), document.fonts.load('700 30px "Alegreya Sans"')])

  const shade = c.createLinearGradient(0, H * 0.5, 0, H - m)
  shade.addColorStop(0, 'rgba(6,34,40,0)')
  shade.addColorStop(1, 'rgba(6,34,40,.72)')
  c.fillStyle = shade
  c.fillRect(m, m, iw, ih)
  c.fillStyle = '#fbfcfa'
  c.font = 'italic 58px "IM Fell DW Pica", serif'
  c.fillText('Greetings from', 84, H - 208)
  c.font = '158px "IM Fell DW Pica", serif'
  c.fillText('Galle Fort', 74, H - 82)
  c.textAlign = 'right'
  c.font = '700 31px "Alegreya Sans", sans-serif'
  c.fillText(place, W - 84, H - 122)
  c.font = '400 27px "Alegreya Sans", sans-serif'
  c.fillText(now.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }), W - 84, H - 84)

  // Postage stamp with a perforated edge, and its cancellation.
  const [sx, sy, w, h] = [W - 262, 78, 172, 212]
  c.fillStyle = '#fbfcfa'
  c.fillRect(sx, sy, w, h)
  c.save()
  c.beginPath()
  c.rect(sx, sy, w, h)
  c.clip()
  c.globalCompositeOperation = 'source-over'
  c.fillStyle = '#0e6d78'
  c.fillRect(sx + 14, sy + 14, w - 28, h - 28)
  c.restore()
  const art = new Image()
  art.src = `data:image/svg+xml,${encodeURIComponent(drawing(kind).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" ').replace('currentColor', '#fbfcfa'))}`
  await art.decode()
  c.drawImage(art, sx + 27, sy + 26, 118, 118)
  c.fillStyle = '#fbfcfa'
  c.textAlign = 'center'
  c.font = '800 23px "Alegreya Sans", sans-serif'
  c.fillText('SRI LANKA', sx + w / 2, sy + h - 30)
  c.strokeStyle = 'rgba(20,30,34,.75)'
  c.lineWidth = 4
  c.beginPath()
  c.arc(sx - 8, sy + h - 22, 62, 0, 7)
  c.stroke()
  c.beginPath()
  for (let i = 0; i < 4; i++) {
    for (let x = 0; x <= 170; x += 6) c.lineTo(sx + 50 + x * 0.8, sy + h - 56 + i * 21 + Math.sin(x * 0.1) * 6)
    c.moveTo(sx + 50, sy + h - 56 + (i + 1) * 21)
  }
  c.stroke()
  c.fillStyle = 'rgba(20,30,34,.8)'
  c.font = '800 22px "Alegreya Sans", sans-serif'
  c.fillText('GALLE', sx - 8, sy + h - 26)
  c.font = '700 19px "Alegreya Sans", sans-serif'
  c.fillText(now.toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: '2-digit' }), sx - 8, sy + h - 2)

  return new Promise((done, fail) => card.toBlob((b) => (b ? done(b) : fail(new Error('The picture could not be made'))), 'image/jpeg', 0.92))
}
