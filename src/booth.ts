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
const visitMs = 180_000
// Leave room for ten full clocks, their transitions and the results.
const entryMs = 45_000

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
  private visitStarted = Infinity
  private handoffTimer = 0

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
      if (!this.enabled || !entry.open || this.expireVisit()) return
      const name = publicName(field.value)
      if (field.value.trim() && !name) {
        $('booth-error').textContent =
          'Start with a letter or number. Use up to 16 letters, numbers, spaces, underscores or hyphens.'
        field.focus()
        return
      }
      this.player = name || this.data.guest()
      entry.close()
      this.scheduleHandoff()
      start()
    }
    entry.onclose = () => {
      if (entry.open) return
      field.value = ''
      if (!this.player) this.clearVisit()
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
    for (const event of ['click', 'pointerdown', 'keydown', 'input', 'wheel']) {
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
    this.clearVisit()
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
    this.visitStarted = Date.now()
    field.value = ''
    field.placeholder = this.data.guest()
    $('booth-error').textContent = ''
    entry.showModal()
    this.scheduleHandoff()
    $('booth-go').focus()
    this.activity()
    this.showCountdown('entry-seconds')
  }

  private get deadline() {
    return this.visitStarted + (entry.open ? entryMs : visitMs)
  }

  // Only Play and a successful nickname submission arm this timer. Activity
  // can extend the idle countdown but never move the original visit deadline.
  private scheduleHandoff() {
    clearTimeout(this.handoffTimer)
    this.handoffTimer = window.setTimeout(() => this.handoff(), this.deadline - Date.now())
  }

  private clearVisit() {
    clearTimeout(this.handoffTimer)
    this.visitStarted = Infinity
  }

  private handoff() {
    entry.close()
    quit.close('stay')
    this.home()
    $('start').focus({ preventScroll: true })
  }

  // A suspended page can resume input or a round before timers have fired.
  expireVisit() {
    if (Date.now() < this.deadline) return false
    this.handoff()
    return true
  }

  deal() {
    this.refresh()
    const deck = this.data.deal()
    return { deck, bests: this.data.bests(deck) }
  }

  record(run: Run) {
    return this.data.finish(this.player, run.splits)
  }

  showResults(result: ReturnType<BoothStore['finish']>) {
    const bar = $('booth-result')
    bar.hidden = false
    bar.querySelector('bdi')!.textContent = this.player
    bar.querySelector('strong')!.textContent = result.rank ? '#' + result.rank + ' today' : ''
    this.refresh()
    this.activity()
    this.showCountdown('booth-seconds')
    return { bests: result.bests, player: this.player }
  }

  private activity() {
    if (!this.enabled) return
    this.until = Math.min(Date.now() + this.idleLimit(), this.deadline)
  }

  private showCountdown(id: 'entry-seconds' | 'booth-seconds') {
    const seconds = String(Math.max(0, Math.ceil((this.until - Date.now()) / 1000)))
    if ($(id).textContent !== seconds) $(id).textContent = seconds
  }

  private idleLimit() {
    if (guide.open) return 60000
    if (entry.open || settings.open) return 30000
    return 10000
  }

  private tick() {
    if (this.expireVisit()) return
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
    const idle = now.getTime() >= this.until
    if (document.body.dataset.screen === 'finish') {
      if (idle) this.home()
      else this.showCountdown('booth-seconds')
      return
    }
    if (!idle) {
      if (entry.open) this.showCountdown('entry-seconds')
      return
    }
    if (quit.open) quit.close('end')
    if (settings.open || entry.open || guide.open) {
      settings.close()
      entry.close()
      guide.close()
      this.home()
    }
  }
}
