import { icon } from './art.ts'
import type { BoothEntry as Entry } from './booth-store.ts'
import { standalone } from './online.ts'
import { $, number } from './view.ts'
import './spectator.css'

function popup() {
  let view: Window | null = null
  try {
    view = window.open('', '_blank', 'popup,width=1280,height=800')
    if (!view) return null
    view.opener = null
    setup(view.document)
    return view
  } catch {
    // A locked-down browser can reject the popup or prevent styling it.
    view?.close()
    return null
  }
}

function ruleText(rule: CSSRule, includeFonts: boolean) {
  if (!(rule instanceof CSSFontFaceRule)) return rule.cssText
  if (!includeFonts) return ''
  // The standalone file embeds data URLs. Vite's Web build uses paths
  // relative to the CSS file. Resolve them before copying to about:blank.
  const base = rule.parentStyleSheet?.href
  if (!base) return rule.cssText
  return rule.cssText.replace(
    /url\("([^"]+)"\)/,
    (_, path) => 'url("' + new URL(path, base).href + '")',
  )
}

// Copy the already loaded rules. Reusing the link would require the spectator
// to download CSS again if Wi-Fi drops before the second window is opened.
function displayStyles(doc: Document) {
  const fonts = standalone || navigator.onLine
  const css = new doc.defaultView!.CSSStyleSheet()
  const rules: string[] = []
  for (const sheet of document.styleSheets) {
    if (sheet.href && new URL(sheet.href).origin !== location.origin) continue
    for (const rule of sheet.cssRules) rules.push(ruleText(rule, fonts))
  }
  css.replaceSync(rules.join('\n'))
  doc.adoptedStyleSheets = [css]
  doc.body.classList.toggle('system-font', !fonts)
}

function setup(doc: Document) {
  doc.title = 'Triple Rush · Spectator'
  doc.documentElement.lang = 'en'
  doc.head.append(document.querySelector('meta[name="viewport"]')!.cloneNode(true))
  doc.body.className = 'spectator'
  displayStyles(doc)
  doc.body.append($<HTMLTemplateElement>('spectator').content.cloneNode(true))
  // Only the separate document needs the player's IDs for the shared layout and clock.
  for (const slot of doc.querySelectorAll<HTMLElement>('[data-mirror]'))
    slot.id = slot.dataset.mirror!
  doc.querySelector('h2')!.insertAdjacentHTML('afterbegin', icon('trophy'))
  doc.querySelector('.standings')!.append(document.querySelector('.phone-invite')!.cloneNode(true))
  const mast = doc.querySelector('.mast')!
  const brand = document.querySelector('.brand')!
  const copy = brand.cloneNode(false) as Element
  copy.textContent = brand.textContent
  const die = brand.querySelector('img')!
  if (die.naturalWidth) {
    const canvas = doc.createElement('canvas')
    canvas.width = 128
    canvas.height = 128
    canvas.setAttribute('aria-hidden', 'true')
    canvas.getContext('2d')?.drawImage(die, 0, 0, 128, 128)
    copy.prepend(canvas)
  }
  mast.prepend(copy, document.querySelector('h1')!.cloneNode(true))
  const button = doc.querySelector('button')!
  button.innerHTML = icon('expand')
  button.hidden = !doc.fullscreenEnabled
  button.onclick = async () => {
    try {
      if (doc.fullscreenElement) await doc.exitFullscreen()
      else await doc.documentElement.requestFullscreen()
    } catch {
      button.title = 'Use your browser’s fullscreen control'
    }
  }
  doc.onfullscreenchange = () => {
    button.setAttribute(
      'aria-label',
      doc.fullscreenElement ? 'Exit fullscreen' : 'Enter fullscreen',
    )
  }
}

function standings(doc: Document, top: readonly Entry[]) {
  doc.querySelector('time')!.textContent = new Date().toLocaleDateString('en', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
  const rows = Array.from({ length: 5 }, (_, i) => {
    const row = top[i]
    const item = doc.createElement('li')
    const rank = doc.createElement('b')
    rank.textContent = String(i + 1)
    const name = doc.createElement('bdi')
    name.textContent = row?.name ?? 'Open spot'
    const score = doc.createElement('strong')
    score.textContent = row ? number(row.score) : '–'
    item.classList.toggle('vacant', !row)
    item.append(rank, name, score)
    return item
  })
  doc.querySelector('ol')!.replaceChildren(...rows)
}

function lead(top: readonly Entry[], score: number) {
  if (!top.length) return 'Set the first score!'
  const gap = top[0].score - score
  if (gap === 0) return '1 pt to take the lead'
  if (gap < 0) return 'New high score!'
  return number(gap + 1) + ' pts to take the lead'
}

function copySlot(doc: Document, id: string, visible = true) {
  const nodes = visible ? Array.from($(id).childNodes, (node) => node.cloneNode(true)) : []
  const dest = doc.getElementById(id)!
  dest.replaceChildren(...nodes)
  dest.hidden = !visible
}

function status(doc: Document, top: readonly Entry[], player: string) {
  const phase = document.body.dataset.screen
  doc.body.dataset.screen = phase
  const playing = phase === 'play'
  const finish = phase === 'finish'
  const points = $(finish ? 'points' : 'score').textContent
  const title = playing ? 'Now playing' : 'Final score'
  doc.querySelector('.phase')!.textContent = phase === 'home' ? 'Demo' : title
  doc.querySelector('.entrant')!.textContent = playing || finish ? player : ''
  doc.querySelector('#number')!.textContent = playing ? $('number').textContent : ''
  doc.querySelector('#score')!.textContent = playing || finish ? points : ''
  doc.querySelector('#example-label')!.textContent = playing ? '' : $('example-label').textContent
  doc.querySelector('.captures')!.textContent = finish
    ? $('progress').querySelectorAll('.capture').length + ' / 10 kings'
    : ''
  doc.querySelector('.gap')!.textContent = playing
    ? lead(top, Number(points.replaceAll(',', '')))
    : ''
  copySlot(doc, 'progress', playing)
  copySlot(doc, 'dice')
  copySlot(doc, 'target', playing && !$('target').hidden)
  copySlot(doc, 'path', !playing)
}

function board(doc: Document) {
  const frame = document.querySelector('.frame')!
  const mirror = doc.querySelector('.mirror')!
  const copy = frame.cloneNode(false) as Element
  const flash = $('flash')
  // During the countdown the player board still contains the previous diagram.
  // Never send that diagram or a hidden feedback banner to the audience.
  const waiting = !flash.hidden && flash.classList.contains('ready')
  if (!waiting) copy.append($('board').cloneNode(true), $('trail').cloneNode(true))
  if (!flash.hidden) copy.append(flash.cloneNode(true))
  mirror.replaceChildren(copy)
  if (waiting) return
  // cloneNode copies the pieces, markers and CSS feedback, but not a moving piece's animation.
  const motion = frame.querySelector('.last .piece')?.getAnimations()[0]?.effect
  if (motion instanceof KeyframeEffect)
    mirror.querySelector('.last .piece')?.animate(motion.getKeyframes(), motion.getTiming())
}

// Only the player's clock runs. Mirror changing digits and the bar without
// touching the board, standings or dice on animation frames.
function mirrorClock(doc: Document) {
  const timer = doc.querySelector('.timer')!
  const clock = $('clock').cloneNode(true) as HTMLElement
  const digits = [...$('clock').querySelectorAll('i')]
  const copies = [...clock.querySelectorAll('i')]
  const bar = doc.getElementById('remaining')!
  const tick = () => {
    if (document.body.dataset.screen !== 'play') {
      clock.remove()
      bar.style.removeProperty('transform')
      timer.classList.remove('urgent')
      return
    }
    if (!clock.isConnected) timer.prepend(clock)
    for (const [i, digit] of digits.entries()) {
      if (digit.textContent !== copies[i].textContent) copies[i].textContent = digit.textContent
    }
    bar.style.transform = $('remaining').style.transform
    timer.classList.toggle('urgent', $('play').classList.contains('urgent'))
  }
  tick()
  return tick
}

export class Spectator {
  private view?: Window
  private doc?: Document
  private observers: MutationObserver[] = []
  private top: readonly Entry[] = []
  private player = ''

  get active() {
    return (
      !!this.view &&
      !this.view.closed &&
      this.doc?.defaultView === this.view &&
      !!this.doc.body.isConnected
    )
  }

  open() {
    if (this.active) {
      this.view?.focus()
      return true
    }
    this.detach()
    const view = popup()
    if (!view) return false
    this.view = view
    const doc = view.document
    this.doc = doc
    this.observe(doc)
    view.addEventListener(
      'pagehide',
      () => {
        if (this.doc === doc) this.detach()
      },
      { once: true },
    )
    window.addEventListener('pagehide', this.leave)
    return true
  }

  private observe(doc: Document) {
    const watch = (refresh: () => void) =>
      new MutationObserver(() => {
        // Some browsers close a popup without firing pagehide.
        if (this.active) refresh()
        else this.detach()
      })
    const timer = watch(mirrorClock(doc))
    timer.observe(document.body, { attributeFilter: ['data-screen'] })
    timer.observe($('remaining'), { attributeFilter: ['style'] })
    const mirror = watch(() => board(doc))
    mirror.observe(document.querySelector('.frame')!, {
      subtree: true,
      childList: true,
      attributeFilter: ['class', 'hidden', 'data-effect'],
    })
    const hud = watch(() => status(doc, this.top, this.player))
    hud.observe(document.body, { attributeFilter: ['data-screen'] })
    for (const id of [
      'number',
      'progress',
      'dice',
      'score',
      'target',
      'points',
      'path',
      'example-label',
    ])
      hud.observe($(id), { subtree: true, childList: true, attributeFilter: ['hidden'] })
    this.observers = [timer, mirror, hud]
    board(doc)
    this.update(this.top, this.player)
  }

  private readonly leave = () => this.close()

  private detach() {
    for (const observer of this.observers) observer.disconnect()
    this.observers = []
    this.view = undefined
    this.doc = undefined
    window.removeEventListener('pagehide', this.leave)
  }

  close() {
    if (this.active) this.view?.close()
    this.detach()
  }

  update(top: readonly Entry[], player: string) {
    this.top = top
    this.player = player
    if (!this.active) return this.detach()
    standings(this.doc!, top)
    status(this.doc!, top, player)
  }
}
