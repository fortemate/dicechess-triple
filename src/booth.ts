import './booth.css'
import { Spectator } from './spectator.ts'
import { BoothStore, type BoothEntry } from './booth-store.ts'
import type { Run } from './run.ts'
import { publicName } from './standings.ts'
import { $, number } from './view.ts'

function browserStorage() {
  try {
    return window.localStorage
  } catch {
    return undefined
  }
}

function standings(top: BoothEntry[]) {
  $('booth-empty').hidden = top.length > 0
  $('booth-top').replaceChildren(
    ...top.map(({ name, score }, i) => {
      const row = document.createElement('li')
      const place = document.createElement('span')
      place.textContent = String(i + 1)
      const player = document.createElement('bdi')
      player.textContent = name
      row.append(place, player, number(score) + ' pts')
      return row
    }),
  )
}

const settings = $<HTMLDialogElement>('booth-settings')
const entry = $<HTMLDialogElement>('booth-entry')
const field = $<HTMLInputElement>('booth-name')
const quit = $<HTMLDialogElement>('quit')
const guide = $<HTMLDialogElement>('guide')

export class Booth {
  private readonly display = new Spectator()
  private readonly data: BoothStore
  private readonly home: () => void
  private enabled = false
  private player = ''
  private timer = 0
  private day = ''
  private until = 0
  private hiddenUntil = 0

  constructor(catalog: readonly string[], home: () => void, start: () => void) {
    this.data = new BoothStore(catalog, browserStorage())
    this.home = home
    $('booth').onclick = () => {
      $('display-error').textContent = ''
      $('booth-enable').hidden = this.enabled && !this.display.active
      settings.showModal()
    }
    $('booth-enable').onclick = () => {
      this.display.close()
      this.switch(true)
    }
    $('booth-display').onclick = () => {
      if (this.display.open()) this.switch(true)
      else
        $('display-error').textContent =
          'The second window was blocked. Allow pop-ups for this page or play on one screen.'
    }
    $('booth-disable').onclick = () => this.switch(false)
    $('booth-form').onsubmit = (event) => {
      event.preventDefault()
      if (!this.enabled || !entry.open) return
      const name = publicName(field.value)
      if (field.value.trim() && !name) {
        $('booth-error').textContent =
          'Start with a letter or number. Use up to 16 letters, numbers, spaces, underscores or hyphens.'
        field.focus()
        return
      }
      this.player = name || this.data.guest()
      entry.close()
      start()
    }
    entry.onclose = () => {
      field.value = ''
    }
    document.addEventListener('visibilitychange', () => {
      if (!this.enabled) return
      if (document.hidden && document.body.dataset.screen === 'play')
        this.hiddenUntil = Date.now() + 10000
      else {
        this.tick()
        this.hiddenUntil = 0
      }
    })
    for (const event of ['click', 'pointerdown', 'keydown', 'input', 'wheel', 'pointermove']) {
      document.addEventListener(event, () => this.activity(), { passive: true })
    }
  }

  get active() {
    return this.enabled
  }

  private switch(on: boolean) {
    settings.close()
    if (!on) this.display.close()
    this.enabled = on
    document.body.toggleAttribute('data-booth', on)
    $('booth-label').textContent = on ? 'Booth on' : 'Booth mode'
    $('booth').setAttribute('aria-pressed', String(on))
    $('booth-enable').hidden = on
    $('booth-disable').hidden = !on
    $('booth-standings').hidden = !on
    $('booth-guide').hidden = !on
    clearInterval(this.timer)
    if (on) this.timer = window.setInterval(() => this.tick(), 250)
    this.home()
    $('start').focus({ preventScroll: true })
  }

  welcome() {
    this.hiddenUntil = 0
    this.player = ''
    if (this.enabled) this.refresh()
  }

  private refresh() {
    this.day = new Date().toDateString()
    const top = this.data.top()
    standings(top)
    this.display.update(top, this.player)
  }

  ask() {
    field.value = ''
    field.placeholder = this.data.guest()
    $('booth-error').textContent = ''
    entry.showModal()
    $('booth-go').focus()
    this.activity()
  }

  deal() {
    this.refresh()
    const deck = this.data.deal()
    return { deck, bests: this.data.bests(deck) }
  }

  finish(run: Run) {
    const result = this.data.finish(this.player, run.splits)
    const bar = $('booth-result')
    bar.hidden = false
    bar.querySelector('bdi')!.textContent = this.player
    bar.querySelector('strong')!.textContent = result.rank ? '#' + result.rank + ' today' : ''
    this.refresh()
    $('booth-seconds').textContent = '10'
    this.activity()
    return { bests: result.bests, player: this.player }
  }

  private activity() {
    if (!this.enabled) return
    this.until = Date.now() + this.idleLimit()
  }

  private idleLimit() {
    if (guide.open) return 60000
    if (entry.open || settings.open) return 30000
    return 10000
  }

  private tick() {
    const now = new Date()
    if (this.day !== now.toDateString()) {
      $('booth-result').querySelector('strong')!.textContent = ''
      this.refresh()
    }
    if (this.hiddenUntil && now.getTime() >= this.hiddenUntil) {
      quit.close('stay')
      this.home()
      return
    }
    const left = Math.ceil((this.until - now.getTime()) / 1000)
    if (document.body.dataset.screen === 'finish') {
      if (left <= 0) this.home()
      else if ($('booth-seconds').textContent !== String(left))
        $('booth-seconds').textContent = String(left)
      return
    }
    if (left > 0) return
    if (quit.open) quit.close('end')
    if (settings.open || entry.open || guide.open) {
      settings.close()
      entry.close()
      guide.close()
      this.home()
    }
  }
}
