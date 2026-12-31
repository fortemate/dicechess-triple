import './practice.css'
import { icon } from './art.ts'
import { practiceOutcome, practiceStats, type Practice, type PracticeResult } from './practice.ts'
import { $, marker, pad } from './view.ts'

function duration(ms: number | undefined) {
  if (ms === undefined) return '—'
  if (ms < 1000) return '<1s'
  const seconds = Math.round(ms / 1000)
  return seconds < 60 ? seconds + 's' : Math.floor(seconds / 60) + 'm ' + pad(seconds % 60) + 's'
}

const coordinates = (uci: string) => uci.slice(0, 2) + '–' + uci.slice(2, 4)

function status(game: Practice, instruction: string, deadEnd: boolean) {
  if (game.solved) {
    const solved = game.hinted ? 'with hints' : 'on your own'
    const help = game.viewed ? 'after viewing the solution' : solved
    return 'Solved ' + help + ' · ' + duration(game.elapsed(performance.now()))
  }
  if (deadEnd) return 'No win from here. Undo a move to try again.'
  if (game.hintMove) {
    const move = game.hintMove
    $('trail').innerHTML = marker(move.slice(0, 2), move.slice(2, 4))
    return 'Hint · Try ' + coordinates(move)
  }
  return instruction
}

export function practicePanel(game: Practice, instruction: string, deadEnd: boolean) {
  const index = game.history.length
  const { missed } = game
  $('practice-number').textContent = missed ? index + 1 + '/' + missed.length : pad(index + 1)
  $('practice-mode').textContent = missed ? 'Round ' + pad(missed[index].round) : 'No time limit'
  $('practice-next-label').textContent = game.lastPuzzle ? 'View recap' : 'Next puzzle'
  $('solution-tools').hidden = true
  $('practice-tools').hidden = game.solved
  $('practice-line').hidden = !game.solved
  if (game.solved) $('practice-line').textContent = game.moves.map(coordinates).join('   →   ')
  $<HTMLButtonElement>('undo').disabled = !game.moves.length
  $('practice-hint').setAttribute('aria-pressed', String(!!game.hintMove))
  $('practice-status').textContent = status(game, instruction, deadEnd)
  $('practice-panel').classList.toggle('solved', game.solved)
}

export function solutionPanel(move: string | undefined, index: number) {
  $('practice-tools').hidden = true
  $('solution-tools').hidden = false
  $('practice-mode').textContent = 'Solution'
  $('practice-status').textContent = move
    ? 'Move ' + (index + 1) + ' of 3 · ' + coordinates(move)
    : 'King captured! Try it yourself.'
  $('step-label').textContent = move ? 'Step' : 'Reset'
}

const labels = {
  independent: 'On your own',
  assisted: 'With hints',
  viewed: 'Solution',
  skipped: 'Skipped',
}

export function practiceSummary(results: PracticeResult[]) {
  const unit = results[0]?.round === undefined ? 'Puzzle' : 'Round'
  $('practice-column').textContent = unit
  const { attempted, independent, assisted, viewed, skipped, average, fastest } =
    practiceStats(results)
  $('practice-stats').innerHTML = `
    <div class="practice-counts">
      <span><b>${attempted}</b>Puzzles</span>
      <span><b>${independent}</b>On your own</span>
      <span><b>${assisted}</b>With hints</span>
      <span><b>${viewed}</b>Viewed</span>
      <span><b>${skipped}</b>Skipped</span>
    </div>
    <p>Active time · Average <b>${duration(average)}</b> · Best <b>${duration(fastest)}</b></p>
    <small>Average and best exclude skipped puzzles and viewed solutions.</small>`
  $('practice-results').innerHTML = results
    .map((item, i) => {
      const outcome = practiceOutcome(item)
      const number = item.round ?? i + 1
      return `<button class="row" data-outcome="${outcome}" aria-label="Review ${unit.toLowerCase()} ${number}, ${labels[outcome]}, ${duration(item.elapsed)}"><span>${pad(number)}</span><span>${duration(item.elapsed)}</span><span>${labels[outcome]}</span><span>${icon('play')}</span></button>`
    })
    .join('')
  $('practice-list').scrollTop = 0
}
