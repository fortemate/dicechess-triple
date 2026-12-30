import './feedback.css'
import { achievement, holdsRecord } from './achievements.ts'
import { spark } from './art.ts'
import { squares } from './rules.ts'
import type { Split } from './run.ts'
import type { PuzzleBest, PuzzleBests } from './standings.ts'
import { $, number, reduced, seconds } from './view.ts'

const crown = `<svg class="crown" viewBox="0 0 88 64" aria-hidden="true">
  <g stroke="#211d42" stroke-width="4" stroke-linejoin="round">
    <path fill="#ffbc27" d="M17 51 7 19 29 32 44 8 59 32 81 19 71 51Z"/>
    <path fill="#ffe45b" d="M17 51 7 19 29 32 44 8 59 32 81 19 67 44Z"/>
    <rect x="14" y="46" width="60" height="12" rx="5" fill="#ffcf32"/>
    <g fill="#fff5ac"><circle cx="7" cy="18" r="5"/><circle cx="44" cy="7" r="5"/><circle cx="81" cy="18" r="5"/></g>
    <path d="M44 25 50 34 44 42 38 34Z" fill="#9983f4" stroke-width="3"/>
  </g></svg>`

export function showBestTime(best?: PuzzleBest | null) {
  const target = $('target')
  target.hidden = !best
  if (!best) return
  target.innerHTML = crown + seconds(best.ms)
  target.title = 'Puzzle best at start · ' + best.name
  target.setAttribute('aria-label', target.title + ' · ' + seconds(best.ms))
}

export function showHolder(best?: PuzzleBest | null) {
  const holder = $('holder')
  holder.hidden = !best
  if (!best) return
  holder.innerHTML = crown + 'Puzzle best · ' + seconds(best.ms) + ' · <bdi></bdi>'
  holder.querySelector('bdi')!.textContent = best.name
}

export function markRecords(splits: readonly Split[], bests: PuzzleBests, player?: string) {
  let count = 0
  for (const [i, row] of [...$('splits').children].entries()) {
    const held = holdsRecord(splits[i], bests[i], player)
    row.querySelector('.crown')?.remove()
    if (held) {
      count++
      row.firstElementChild!.insertAdjacentHTML('beforeend', crown)
      row.setAttribute('aria-description', 'You hold this puzzle record')
    } else row.removeAttribute('aria-description')
  }
  return count
}

// The board frame clips the particles. Replacing the banner discards the entire effect.
function celebrate(flash: HTMLElement, split: Split) {
  const i = squares.indexOf(split.moves.at(-1)!.slice(2, 4))
  flash.style.setProperty('--from-x', ((i % 8) - 3.5) * 12.5 + 'cqw')
  flash.style.setProperty('--from-y', (Math.floor(i / 8) - 2) * 12.5 + 'cqw')
  flash.insertAdjacentHTML('beforeend', crown)
  if (reduced.matches) return
  const colors = ['#fa678a', '#ffda46', '#76f2c8', '#fdf8ed', '#ab86ff']
  for (let n = 0; n < 20; n++) {
    const chip = document.createElement('i')
    const angle = n * 2.4
    chip.className = 'confetti'
    chip.style.background = colors[n % colors.length]
    chip.style.setProperty('--dx', (48 + (n % 5) * 4) * Math.cos(angle) + 'cqw')
    chip.style.setProperty('--dy', (53 + (n % 3) * 5) * Math.sin(angle) + 'cqw')
    chip.style.animationDelay = 110 + (n % 4) * 23 + 'ms'
    flash.append(chip)
  }
}

export function banner(kind: string, headline: string, caption: string, effect = '') {
  const flash = $('flash')
  flash.className = kind
  flash.dataset.effect = effect
  flash.innerHTML = `<div><strong>${headline}</strong><span>${caption}</span></div>`
  flash.hidden = false
  return flash
}

export function roundFeedback(splits: readonly Split[], target?: PuzzleBest | null) {
  const split = splits.at(-1)!
  const effect = achievement(splits, target)
  if (effect === 'miss') {
    const label = split.outcome === 'timeout' ? 'Time’s up' : 'Missed'
    $('hint').textContent = label + ' · 0 pts'
    banner('loss', label, '0 points')
    return effect
  }

  const pts = '+' + number(split.points)
  const time = seconds(split.elapsed)
  const labels = {
    capture: pts,
    lightning: 'Lightning!',
    streak: 'On fire!',
    perfect: 'Perfect run!',
    record: target ? seconds(target.ms - split.elapsed) + ' faster!' : '',
  }
  const caption = effect === 'capture' ? 'Captured in ' + time : time + ' · ' + pts + ' pts'
  const flash = banner('win', labels[effect], caption, effect)
  let hint = 'Captured'
  if (effect === 'streak') hint = '5 in a row!'
  if (effect === 'record') hint = 'Beat the puzzle best!'
  $('hint').textContent = hint + ' · ' + pts + ' pts'
  if (effect !== 'capture') flash.firstElementChild!.insertAdjacentHTML('beforeend', spark + spark)
  if (effect === 'record') celebrate(flash, split)
  return effect
}
