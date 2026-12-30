import './style.css'
import { feedbackMs, rankedLimit, readyMs } from './draw.ts'
import { deal, standalone, verify } from './online.ts'
import { openLeaderboard } from './leaderboard.ts'
import { icon, spark } from './art.ts'
import catalog from './catalog.json'
import { cells, squares } from './rules.ts'
import { best, draw, limits, Run, saveBest, type Limit } from './run.ts'
import { replay, sample } from './review.ts'
import {
  $,
  bindBoard,
  faces,
  focusSquare,
  marker,
  number,
  pad,
  reduced,
  seconds,
  setIcon,
  showBoard,
} from './view.ts'
import { stats, resultsCsv } from './report.ts'
import { chime } from './sound.ts'

const pref = (key: string, value?: string) => {
  try {
    const k = 'fortemate.triple.' + key
    if (value !== undefined) localStorage.setItem(k, value)
    return localStorage.getItem(k)
  } catch {
    return null
  }
}

let pace: Limit = limits.find((n) => n === Number(pref('pace'))) ?? 15
let sound = pref('sound') !== 'off'
let practice = false
let runId: string | undefined
let generation = 0
let run: Run | undefined
let selected = ''
let cursor = 0
let frame = 0,
  delay = 0
let recent: string[] = []
let screen: 'home' | 'play' | 'finish' = 'home'
let lesson = replay(sample)
let index = 0,
  playing = false
let reviewRound = 0

const guide = $<HTMLDialogElement>('guide')
const quit = $<HTMLDialogElement>('quit')
const retry = $<HTMLDialogElement>('retry')
for (const el of document.querySelectorAll<HTMLElement>('[data-icon]'))
  el.innerHTML = icon(el.dataset.icon!)
document.querySelector('h1')!.insertAdjacentHTML('beforeend', spark + spark)
const soundIcon = () =>
  setIcon('audio', sound ? 'Mute sound' : 'Enable sound', sound ? 'sound' : 'mute')
soundIcon()
$('audio').onclick = () => {
  sound = !sound
  pref('sound', sound ? 'on' : 'off')
  soundIcon()
  chime(sound, 490, 660)
}
$('help').onclick = () => guide.showModal()
$('leave').onclick = () => {
  if (screen === 'finish') home()
  else if (screen === 'play' && !run?.done) quit.showModal()
}
quit.onclose = () => {
  if (quit.returnValue === 'end' && screen === 'play') home()
  quit.returnValue = ''
}
$('scores').hidden = standalone
$('online-guide').hidden = standalone
$('scores').onclick = () => openLeaderboard()
let replayPace: Limit = pace
function selectLimit(value: Limit) {
  replayPace = value
  for (const node of $('retry-paces').querySelectorAll<HTMLButtonElement>('button'))
    node.setAttribute('aria-pressed', String(Number(node.dataset.pace) === value))
}
function showBest() {
  const record = best(rankedLimit)
  $('best').textContent = number(record) + ' pts'
  $('best').parentElement!.hidden = record === 0
  $('origin').hidden = record !== 0
}
for (const button of document.querySelectorAll<HTMLButtonElement>('[data-pace]')) {
  button.onclick = () => {
    const choice = Number(button.dataset.pace) as Limit
    selectLimit(choice)
    chime(sound, 380 + choice * 17)
  }
}
function stop() {
  clearTimeout(delay)
  cancelAnimationFrame(frame)
  cleanDrag()
  playing = false
  selected = ''
}
function switchScreen(to: typeof screen) {
  stop()
  screen = to
  document.body.dataset.screen = to
  for (const id of ['home', 'play', 'finish']) $(id).hidden = to !== id
  $('help').hidden = to !== 'home'
  $('leave').hidden = to === 'home'
  $('download').hidden = to !== 'finish'
  $('leave-label').textContent = to === 'play' ? 'Exit run' : 'Home'
  $('example').hidden = to === 'play'
  $('pace-summary').hidden = to !== 'finish'
  $('flash').hidden = true
  $('dice').classList.toggle('large', to === 'play')
  ;(to === 'play' ? $('tray') : $('example')).prepend($('dice'))
  $('stage').setAttribute(
    'aria-label',
    to === 'play' ? 'Chessboard' : to === 'home' ? 'Three-move example' : 'Review board',
  )
  window.scrollTo(0, 0)
}

function walkthrough() {
  const pos = lesson.frames[index]
  const move = lesson.path[index]
  const from = move?.slice(0, 2) ?? ''
  showBoard(pos, faces(lesson.frames[0].dfen), from, -1, index ? lesson.path[index - 1] : undefined)
  if (move) $('trail').innerHTML = marker(from, move.slice(2, 4))
  const complete = index === 3
  const heading =
    screen === 'home'
      ? 'Demo'
      : (run?.splits[reviewRound].outcome === 'capture' ? 'Your line' : 'Solution') +
        ' ' +
        pad(reviewRound + 1)
  $('example-label').textContent =
    heading + ' · ' + (complete ? 'Captured!' : 'Move ' + (index + 1) + ' of 3')
  $('path').innerHTML = lesson.path
    .map(
      (m, i) =>
        `<span class="${i === index ? 'current' : i < index ? 'past' : ''}">${m.slice(0, 2)}–${m.slice(2, 4)}</span>`,
    )
    .join('')
  if (complete && screen === 'finish') playing = false
  control()
}
function control() {
  clearTimeout(delay)
  const label = screen === 'home' ? 'demo' : 'replay'
  const ended = index === 3 && !playing
  setIcon(
    'toggle',
    (playing ? 'Pause ' : ended ? 'Restart ' : 'Play ') + label,
    playing ? 'pause' : ended ? 'retry' : 'play',
  )
  if (playing)
    delay = window.setTimeout(
      () => {
        index = (index + 1) % 4
        walkthrough()
      },
      index === 3 ? 1450 : screen === 'home' ? 1850 : 1450,
    )
}
$('toggle').onclick = () => {
  if (!playing && index === 3) index = 0
  playing = !playing
  if (playing && index === 0) walkthrough()
  else control()
}
function home() {
  switchScreen('home')
  run = undefined
  showBest()
  lesson = replay(sample)
  index = 0
  playing = !reduced.matches
  walkthrough()
}

function updateBoard(animation?: string) {
  if (!run || screen !== 'play') return
  const opening = run.active
    ? run.deck[run.splits.length]
    : (run.splits.at(-1)?.dfen ?? run.deck[0])
  showBoard(run.turn, faces(opening), selected, run.active ? cursor : -1, animation)
  if (run.active) {
    $('hint').textContent = selected
      ? 'Choose a marked square.'
      : run.moves.length === 2
        ? 'Last move. Aim for the king.'
        : 'Select a highlighted white piece.'
  }
}
function choose(i: number) {
  const game = run
  if (!game?.active || screen !== 'play' || quit.open) return
  const now = performance.now()
  if (game.expire(now)) return endRound()
  cursor = i
  const sq = squares[i]
  const uci = selected + sq
  if (selected && Object.hasOwn(game.turn.moves, uci)) {
    game.play(uci, now)
    selected = ''
    if (!game.active) return endRound(uci)
    chime(sound, 390 + game.moves.length * 75)
    updateBoard(uci)
  } else {
    const legal = Object.keys(game.turn.moves).some((m) => m.startsWith(sq))
    if (legal && selected !== sq) {
      selected = sq
      chime(sound, 320)
    } else selected = ''
    updateBoard()
  }
}
const cleanDrag = bindBoard(
  choose,
  (key) => {
    if (!run?.active) return
    if (key === 'Escape') selected = ''
    if (key === 'ArrowLeft' && cursor % 8) cursor--
    if (key === 'ArrowRight' && cursor % 8 < 7) cursor++
    if (key === 'ArrowDown' && cursor < 56) cursor += 8
    if (key === 'ArrowUp' && cursor >= 8) cursor -= 8
    updateBoard()
    focusSquare(cursor)
  },
  (face) => {
    if (!run?.active) return
    const pieces = cells(run.turn.dfen)
    const moves = Object.keys(run.turn.moves)
    const choices = squares.filter(
      (sq, i) => pieces[i] === face && moves.some((m) => m.startsWith(sq)),
    )
    if (!choices.length) return
    const next = choices[(choices.indexOf(selected) + 1) % choices.length]
    choose(squares.indexOf(next))
    if (run.active) focusSquare(cursor)
  },
)

const digits = [...$('clock').querySelectorAll('i')]
function clock(left: number, limit = run!.limit) {
  const text = String(left).padStart(5, '0')
  digits.forEach((d, i) => {
    if (d.textContent !== text[i]) d.textContent = text[i]
  })
  $('remaining').style.transform = 'scaleX(' + left / (limit * 1000) + ')'
  $('play').classList.toggle('urgent', left <= 2500)
}
function tick() {
  if (!run?.active) return
  const now = performance.now()
  if (run.expire(now)) return endRound()
  clock(run.remaining(now))
  frame = requestAnimationFrame(tick)
}
function progress() {
  if (!run) return
  $('number').textContent = pad(Math.min(10, run.splits.length + (run.active ? 1 : 0)) || 1)
  $('score').textContent = number(run.score)
  $('progress').innerHTML = run.deck
    .map(
      (_, i) =>
        `<i class="${run!.splits[i]?.outcome ?? (i === run!.splits.length ? 'now' : '')}"></i>`,
    )
    .join('')
}
function nextRound() {
  // Don't reveal unseen boards while the tab is hidden. An open round still expires.
  if (!run || screen !== 'play') return
  if (run.done) return finish()
  frame = requestAnimationFrame(() => {
    if (!run) return
    if (quit.open || document.hidden) {
      delay = window.setTimeout(nextRound, 100)
      return
    }
    $('flash').hidden = true
    run.start(performance.now())
    cursor = squares.indexOf(Object.keys(run.turn.moves)[0].slice(0, 2))
    progress()
    updateBoard()
    focusSquare(cursor)
    tick()
  })
}
function banner(kind: string, headline: string, caption: string) {
  const flash = $('flash')
  flash.className = kind
  flash.innerHTML = `<div><strong>${headline}</strong><span>${caption}</span></div>`
  flash.hidden = false
}
function endRound(uci?: string) {
  if (!run) return
  cancelAnimationFrame(frame)
  cleanDrag()
  selected = ''
  const split = run.splits.at(-1)!
  clock(run.remaining(performance.now()))
  progress()
  updateBoard(uci)
  const win = split.outcome === 'capture'
  const label = win ? 'Captured' : split.outcome === 'timeout' ? 'Time’s up' : 'Missed'
  const pts = '+' + number(split.points)
  $('hint').textContent = label + ' · ' + pts + ' pts'
  if (win) chime(sound, 523, 659, 784)
  else chime(sound, 240, 173)
  banner(
    win ? 'win' : 'loss',
    win ? pts : label,
    win ? 'Captured in ' + seconds(split.elapsed) : '0 points',
  )
  delay = window.setTimeout(nextRound, feedbackMs)
}
async function start(practiceLimit?: Limit, retryDeck?: readonly string[]) {
  const current = ++generation
  switchScreen('play')
  practice = practiceLimit !== undefined
  run = undefined
  runId = undefined
  $('play').classList.toggle('practice', practice)
  $('board').inert = true
  $('trail').innerHTML = ''
  $('dice').innerHTML = ''
  $('hint').textContent = 'Get ready to play White.'
  $('number').textContent = '01'
  $('score').textContent = '0'
  $('progress').replaceChildren()
  const limit = practiceLimit ?? rankedLimit
  clock(limit * 1000, limit)
  banner('ready', 'Get ready', limit + ' seconds per round')
  chime(sound, 440, 550)
  const session = practice ? undefined : await deal(catalog)
  if (screen !== 'play' || generation !== current) return
  runId = session?.runId
  const deck = retryDeck ?? session?.deck ?? draw(catalog, recent)
  if (!retryDeck) recent = [...recent, ...deck].slice(-150)
  run = new Run(deck, limit)
  progress()
  if (retryDeck) $('hint').textContent = 'Same ten positions'
  else if (!practice && !runId) $('hint').textContent = 'Local run · Play White.'
  delay = window.setTimeout(nextRound, readyMs)
}
$('start').onclick = () => start()
$('again').onclick = () => start(practice ? run!.limit : undefined)
function choosePractice(repeating: boolean) {
  $('retry-title').textContent = repeating ? 'Retry this set' : 'Practice'
  $('practice-info').textContent =
    (repeating ? 'Same ten puzzles, same order.' : 'Ten fresh puzzles at your pace.') +
    ' Practice stays on this device and doesn’t change your records.'
  selectLimit(repeating ? run!.limit : pace)
  retry.showModal()
}
$('practice').onclick = () => choosePractice(false)
$('repeat').onclick = () => choosePractice(true)
$('retry-start').onclick = () => {
  retry.close()
  pace = replayPace
  pref('pace', String(pace))
  void start(pace, run?.deck)
}

async function ranking(game: Run, id?: string) {
  const section = $('ranking')
  const status = $('verification')
  const post = $('post')
  post.hidden = true
  post.onclick = null
  section.hidden = practice || standalone
  if (section.hidden) return
  status.textContent = 'Local result · Not ranked'
  if (!id) return
  function showScores() {
    if (run !== game) return
    status.textContent = 'Run verified'
    post.textContent = 'Leaderboard'
    post.onclick = () => openLeaderboard()
  }
  if (!game.score) {
    status.textContent = 'Earn points to enter the leaderboard.'
    return
  }
  status.textContent = 'Checking your run…'
  const valid = await verify(id, game)
  if (run !== game) return
  if (!valid) {
    status.textContent = 'Local result · Couldn’t verify this run'
    return
  }
  status.textContent = 'Verified · Private'
  post.hidden = false
  post.textContent = 'Post score'
  post.onclick = () => openLeaderboard(id, showScores)
}

function inspect(i: number) {
  const split = run!.splits[i]
  reviewRound = i
  lesson = replay(split.dfen, split.outcome === 'capture' ? split.moves : undefined)
  index = 0
  playing = !reduced.matches
  for (const [j, row] of [...$('splits').children].entries())
    row.setAttribute('aria-pressed', String(i === j))
  walkthrough()
}
$('download').onclick = () => {
  if (!run?.done) return
  const sheet = resultsCsv(run.splits, run.limit, practice, catalog)
  const url = URL.createObjectURL(new Blob([sheet], { type: 'text/csv;charset=utf-8' }))
  const link = document.createElement('a')
  link.download =
    'triple-rush-' + run.limit + 's-' + (practice ? 'practice-' : '') + Date.now() + '.csv'
  link.href = url
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 30000)
}
function finish() {
  if (!run) return
  if (quit.open) quit.close('stay')
  switchScreen('finish')
  $('again-label').textContent = practice ? 'New practice' : 'New run'
  void ranking(run, runId)
  const { limit, score, splits } = run
  const record = !practice && saveBest(limit, score)
  const { solved, fastest, totalTime, thresholds } = stats(splits, limit)
  $('summary').textContent = practice ? 'Practice' : record ? 'Personal best!' : 'Run complete'
  $('points').textContent = number(score)
  $('stats').textContent = `${solved}/10 kings · ${limit}s per round · ${seconds(totalTime)} played`
  $('splits').innerHTML = splits
    .map((s, i) => {
      const label =
        s.outcome === 'capture'
          ? s.elapsed === fastest
            ? 'Best'
            : ''
          : s.outcome === 'timeout'
            ? 'Time up'
            : 'Miss'
      return `<button class="row" data-outcome="${s.outcome}" aria-label="Review round ${i + 1}, ${s.outcome}, ${seconds(s.elapsed)}, ${s.points} points"><span>${pad(i + 1)} ${label ? `<small>${label}</small>` : ''}</span><span>${seconds(s.elapsed)}</span><span>${number(s.points)}</span><span>${icon('play')}</span></button>`
    })
    .join('')
  ;[...$('splits').querySelectorAll('button')].forEach(
    (row, i) =>
      (row.onclick = () => {
        inspect(i)
        if (
          $('stage').getBoundingClientRect().bottom > innerHeight ||
          $('stage').getBoundingClientRect().top < 0
        )
          $('stage').scrollIntoView({
            block: 'center',
            behavior: reduced.matches ? 'auto' : 'smooth',
          })
      }),
  )
  $('pace-summary').innerHTML =
    '<b>Captures by time</b>' +
    thresholds.map((t) => `<span>Under ${t.seconds}s <b>${t.count}/10</b></span>`).join('')
  const missed = splits.findIndex((s) => s.outcome !== 'capture')
  inspect(missed < 0 ? 9 : missed)
  $('again').focus({ preventScroll: true })
  chime(sound, 493, 587, 740, 988)
}
home()
