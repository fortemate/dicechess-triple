import { icon, piece, pieceNames } from './art.ts'
import { cells, squares, type Position } from './rules.ts'

export const $ = <T extends HTMLElement = HTMLElement>(id: string) =>
  document.getElementById(id) as T
export const pad = (n: number) => String(n).padStart(2, '0')
export const number = (n: number) => n.toLocaleString('en-US')
export const seconds = (ms: number) => (ms / 1000).toFixed(3) + 's'
export const reduced = window.matchMedia('(prefers-reduced-motion: reduce)')
export const faces = (dfen: string) => dfen.split(' ')[6] || ''
export const nameOf = (face: string) => pieceNames[face.toLowerCase()]
export function setIcon(id: string, label: string, key: string) {
  const b = $(id)
  b.setAttribute('aria-label', label)
  b.title = label
  b.innerHTML = icon(key)
}

export function marker(from: string, to: string) {
  const point = (s: string) => {
    const i = squares.indexOf(s)
    return [(i % 8) * 100 + 50, Math.floor(i / 8) * 100 + 50]
  }
  const [x, y] = point(from)
  const [u, v] = point(to)
  const angle = (Math.atan2(v - y, u - x) * 180) / Math.PI
  const length = Math.hypot(u - x, v - y)
  const end = length - 32
  const line = `M 37 0 H ${Math.max(38, end - 17)}`
  return `<g transform="translate(${x} ${y}) rotate(${angle})" stroke="#211d42" stroke-linecap="round" stroke-linejoin="round">
    <path d="${line}" stroke-width="14" stroke-dasharray="15 18"/>
    <path d="${line}" stroke="#ffde4f" stroke-width="6" stroke-dasharray="15 18"/>
    <path d="M${end + 8} 0 l-33 -20 6 20 -6 20Z" fill="#ffdb48" stroke-width="6"/>
  </g>`
}

let lastDice = ''
const tiles = squares.map((sq, i) => {
  const tile = document.createElement('button')
  tile.dataset.square = sq
  tile.className = 'cell' + ((i + Math.floor(i / 8)) % 2 ? ' dark' : '')
  $('board').append(tile)
  return tile
})
const square = (target: EventTarget | null) =>
  (target as Element | null)?.closest<HTMLElement>('[data-square]')?.dataset.square

function pieceLabel(c: string): string {
  if (c === ' ') return 'empty'
  return (c === c.toUpperCase() ? 'white ' : 'black ') + nameOf(c)
}

function tileStatus(chosen: boolean, dest: boolean, playable: boolean) {
  if (chosen) return 'selected'
  if (dest) return 'move here'
  if (playable) return 'playable'
  return ''
}

type Highlights = {
  active: ReadonlySet<string>
  targets: ReadonlySet<string>
  selected: string
  cursor: number
  last?: string
}

function renderTile(i: number, c: string, state: Highlights) {
  const tile = tiles[i]
  const sq = squares[i]
  const playable = state.active.has(sq)
  const dest = state.targets.has(sq)
  const chosen = sq === state.selected
  if (tile.dataset.piece !== c) {
    tile.dataset.piece = c
    tile.innerHTML =
      (c === ' ' ? '' : piece(c)) +
      (i % 8 === 0 ? '<b>' + sq[1] + '</b>' : '') +
      (i >= 56 ? '<em>' + sq[0] + '</em>' : '')
  }
  tile.classList.toggle('king', c === 'k')
  tile.classList.toggle('enabled', playable)
  tile.classList.toggle('chosen', chosen)
  tile.classList.toggle('dest', dest)
  tile.classList.toggle('take', dest && c !== ' ')
  tile.classList.toggle('last', state.last === sq)
  tile.tabIndex = state.cursor === i ? 0 : -1
  const status = tileStatus(chosen, dest, playable)
  tile.setAttribute('aria-label', [sq, pieceLabel(c), status].filter(Boolean).join(', '))
}

function playAnimation(animation: string | undefined, playing: boolean): void {
  if (!animation || reduced.matches) return
  const from = squares.indexOf(animation.slice(0, 2))
  const to = squares.indexOf(animation.slice(2, 4))
  const dx = (from % 8) - (to % 8)
  const dy = Math.floor(from / 8) - Math.floor(to / 8)
  tiles[to]
    .querySelector('.piece')
    ?.animate(
      [
        { transform: `translate(${(dx * 100) / 0.88}%,${(dy * 100) / 0.88}%)` },
        { transform: 'translate(0,0)' },
      ],
      { duration: playing ? 120 : 285, easing: 'cubic-bezier(.16,.76,.35,1)' },
    )
}

function countFace(roll: string, face: string) {
  let count = 0
  for (const die of roll) if (die === face) count++
  return count
}

function renderDice(
  roll: string,
  remaining: string,
  playing: boolean,
  available: ReadonlySet<string>,
) {
  const dice = Array.from(roll, (face, i) => {
    // Match remaining copies from the right so identical dice are spent from the left.
    const used = countFace(remaining, face) < countFace(roll.slice(i), face)
    let status = ''
    if (used) status = 'used'
    else if (playing && !available.has(face)) status = 'blocked'
    const disabled = status || !playing ? 'disabled' : ''
    const checkmark = used ? '<span>✓</span>' : ''
    return `<button data-face="${face}" class="die ${status}" aria-label="${nameOf(face)} ${status}" ${disabled}>${piece(face)}${checkmark}</button>`
  }).join('')
  if (lastDice !== dice || !$('dice').childElementCount) {
    lastDice = dice
    $('dice').innerHTML = dice
  }
}

export function showBoard(
  turn: Position,
  roll: string,
  selected: string,
  cursor: number,
  animation?: string,
): void {
  const pieces = cells(turn.dfen)
  const playing = cursor >= 0
  const moves = playing ? Object.keys(turn.moves) : []
  const active = new Set(moves.map((m) => m.slice(0, 2)))
  const targets = new Set(
    moves.filter((m) => selected && m.startsWith(selected)).map((m) => m.slice(2, 4)),
  )
  $('board').inert = !playing
  $('trail').innerHTML = ''
  const state = { active, targets, selected, cursor, last: animation?.slice(2, 4) }
  for (const i of tiles.keys()) renderTile(i, pieces[i], state)
  playAnimation(animation, playing)
  const available = new Set(Array.from(active, (sq) => pieces[squares.indexOf(sq)]))
  renderDice(roll, faces(turn.dfen), playing, available)
}

export function focusSquare(i: number) {
  tiles[i].focus({ preventScroll: true })
}
export function bindBoard(
  choose: (i: number) => void,
  navigate: (key: string) => void,
  pick: (face: string) => void,
) {
  const board = $('board')
  $('dice').onclick = (e) => {
    const f = (e.target as Element).closest<HTMLElement>('[data-face]')?.dataset.face
    if (f) pick(f)
  }
  board.onkeydown = (e) => {
    if (['Escape', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
      e.preventDefault()
      navigate(e.key)
    }
  }
  // Pointer actions live on the board, so ending a drag cannot double-submit a tap.
  board.onclick = (e) => {
    if (e.detail === 0) {
      const sq = square(e.target)
      if (sq) choose(squares.indexOf(sq))
    }
  }
  type Drag = { id: number; start: string; x: number; y: number; ghost?: SVGElement }
  let drag: Drag | undefined
  const clear = () => {
    if (!drag) return
    drag.ghost?.remove()
    if (board.hasPointerCapture(drag.id)) board.releasePointerCapture(drag.id)
    drag = undefined
  }
  board.onpointerdown = (e) => {
    const start = square(e.target)
    if (!start || e.button !== 0 || !e.isPrimary || board.inert) return
    clear()
    drag = { id: e.pointerId, start, x: e.clientX, y: e.clientY }
    board.setPointerCapture(e.pointerId)
  }
  board.onpointermove = (e) => {
    if (drag?.id !== e.pointerId || board.inert) return
    const tile = tiles[squares.indexOf(drag.start)]
    if (
      !drag.ghost &&
      tile.classList.contains('enabled') &&
      Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 7
    ) {
      if (!tile.classList.contains('chosen')) choose(squares.indexOf(drag.start))
      if (!drag || board.inert) return
      const ghost = tile.querySelector('.piece')?.cloneNode(true) as SVGElement | undefined
      if (!ghost) return
      ghost.classList.add('ghost')
      ghost.style.width = tile.offsetWidth + 'px'
      document.body.append(ghost)
      drag.ghost = ghost
    }
    if (drag.ghost)
      drag.ghost.style.transform = `translate(${e.clientX}px,${e.clientY}px) translate(-50%,-50%)`
  }
  board.onpointerup = (e) => {
    if (drag?.id !== e.pointerId) return
    const dest = square(document.elementFromPoint(e.clientX, e.clientY))
    const play = drag.ghost ? drag.start !== dest : drag.start === dest
    clear()
    if (!board.inert && play && dest) choose(squares.indexOf(dest))
  }
  board.onpointercancel = clear
  board.onlostpointercapture = clear
  return clear
}
