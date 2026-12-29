import { ICON } from './icons'

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)

export interface Sheet {
  title: string
  sub?: string
  /** Sits between the heading and the scrolling part. */
  chips?: string
  body: string
  foot?: string
  flush?: boolean
  tall?: boolean
}

/** The one side panel (a bottom sheet on phones). Buttons inside carry data-act and are handled by whoever opened it. */
export class Panel {
  showing: string | null = null
  onClose?: () => void
  private back: HTMLElement | null = null
  private act: (name: string, data: DOMStringMap) => void = () => {}

  constructor(readonly el: HTMLElement) {
    el.addEventListener('click', (e) => {
      const hit = (e.target as Element).closest<HTMLElement | SVGElement>('[data-act], [data-place]')
      if (!hit) return
      if (hit.dataset.act === 'close') this.close()
      else this.act(hit.dataset.act ?? 'place', hit.dataset)
    })
    addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.showing) this.close()
    })
  }

  open(id: string, sheet: Sheet, act: (name: string, data: DOMStringMap) => void) {
    const again = this.showing === id
    const scroll = again ? this.el.querySelector('.body')!.scrollTop : 0
    if (!this.showing) this.back = document.activeElement as HTMLElement | null
    this.act = act
    this.showing = id
    this.el.classList.toggle('tall', !!sheet.tall)
    this.el.innerHTML = `
      <header><div><h2 id="panel-title">${sheet.title}</h2>${sheet.sub ? `<p>${sheet.sub}</p>` : ''}</div>
      <button class="close" type="button" data-act="close" aria-label="Close">${ICON.close}</button></header>
      ${sheet.chips ?? ''}<div class="body${sheet.flush ? ' flush' : ''}">${sheet.body}</div>${sheet.foot ? `<div class="foot">${sheet.foot}</div>` : ''}`
    this.el.querySelector('.body')!.scrollTop = scroll
    if (!again) {
      this.el.hidden = true
      void this.el.offsetWidth // restart the entrance
      this.el.hidden = false
      this.el.querySelector<HTMLElement>('.close')!.focus({ preventScroll: true })
    }
  }
  close() {
    if (!this.showing) return
    this.showing = null
    this.el.hidden = true
    this.el.innerHTML = ''
    if (this.back?.isConnected) this.back.focus({ preventScroll: true })
    else (document.activeElement as HTMLElement | null)?.blur()
    this.onClose?.()
  }
}
