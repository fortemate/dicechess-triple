import { replay, sample } from './review.ts'
import { squares } from './rules.ts'
import { $, faces, focusSquare, marker, setIcon, showBoard } from './view.ts'

export const captions = [
  'Move the white rook',
  'Move the same rook again',
  'Take the black king',
  'Three dice, three moves!',
]

// A visitor can rehearse the animated example without dealing a scored set.
export class Tutorial {
  private readonly example = replay(sample)
  private readonly reset: () => void
  private readonly sound: (cue: 'select' | 'move' | 'capture') => void
  private step = 0
  private selected = false
  private timer = 0

  constructor(reset: () => void, sound: (cue: 'select' | 'move' | 'capture') => void) {
    this.reset = reset
    this.sound = sound
  }

  get active() {
    return this.timer !== 0
  }

  start() {
    this.step = 0
    this.selected = false
    setIcon('toggle', 'Exit guided example', 'close')
    $('stage').setAttribute('aria-label', 'Guided example')
    $('path').setAttribute('aria-live', 'polite')
    this.show()
    $('stage').scrollIntoView({ block: 'nearest' })
  }

  stop() {
    clearTimeout(this.timer)
    this.timer = 0
    $('path').removeAttribute('aria-live')
  }

  private focusTarget() {
    const move = this.example.path[this.step]
    if (move) focusSquare(squares.indexOf(this.selected ? move.slice(2, 4) : move.slice(0, 2)))
  }

  key(key: string) {
    if (key === 'Escape') this.reset()
    else this.focusTarget()
  }

  choose(i?: number) {
    const move = this.example.path[this.step]
    if (!move) return
    const square = i === undefined ? move.slice(0, 2) : squares[i]
    if (square === move.slice(0, 2)) {
      this.selected = true
      this.sound('select')
      this.show()
    } else if (this.selected && square === move.slice(2, 4)) {
      this.selected = false
      this.step++
      this.sound(this.step === 3 ? 'capture' : 'move')
      this.show(move)
    } else this.focusTarget()
  }

  private show(animation?: string) {
    clearTimeout(this.timer)
    const { frames, path } = this.example
    const pos = frames[this.step]
    const move = path[this.step]
    const roll = faces(sample)
    if (!move) {
      showBoard(pos, roll, '', -1, animation)
      $('example-label').textContent = 'Captured!'
      $('path').textContent = 'Ready for a run?'
      $('start').focus({ preventScroll: true })
      this.timer = window.setTimeout(this.reset, 3000)
      return
    }
    const from = move.slice(0, 2)
    const to = move.slice(2, 4)
    const focus = squares.indexOf(this.selected ? to : from)
    const guided = { dfen: pos.dfen, moves: { [move]: pos.moves[move] } }
    showBoard(guided, roll, this.selected ? from : '', focus, animation)
    if (this.selected) $('trail').innerHTML = marker(from, to)
    $('example-label').textContent = 'Try it · ' + (this.step + 1) + '/3'
    $('path').textContent = this.selected
      ? 'Tap ' + to + ' to move'
      : 'Tap the white rook on ' + from
    focusSquare(focus)
    this.timer = window.setTimeout(this.reset, 30000)
  }
}
