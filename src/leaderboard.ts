import './leaderboard.css'
import { icon } from './art.ts'
import { leaderboard } from './online.ts'
import { publicName, type Standing, type Standings } from './standings.ts'
import { number } from './view.ts'

const errors: Record<string, string> = {
  invalid_name: 'Choose a nickname that follows the rules above.',
  name_taken: 'That nickname is taken. Try another one.',
  invalid_run: 'This score can no longer be posted. Finish a new run to try again.',
  not_posted: 'Your entry is no longer available. Reopen the leaderboard to refresh it.',
  rate_limit: 'Too many requests. Wait a moment and try again.',
  unavailable: 'The leaderboard is unavailable. Please try again later.',
}

function row(body: HTMLTableSectionElement, player: Standing, me: Standing | null) {
  const tr = body.insertRow()
  const rank = document.createElement('span')
  rank.textContent = number(player.rank)
  if (player.rank <= 3) rank.dataset.medal = String(player.rank)
  tr.insertCell().append(rank)
  const cell = document.createElement('th')
  cell.scope = 'row'
  const name = document.createElement('bdi')
  name.textContent = player.name
  cell.append(name)
  if (player.name === me?.name) {
    tr.setAttribute('aria-current', 'true')
    const tag = document.createElement('small')
    tag.textContent = 'You'
    cell.append(tag)
  }
  tr.append(cell)
  tr.insertCell().textContent = String(player.kings)
  tr.insertCell().textContent = number(player.score)
  return tr
}

function rankSummary({ me, total, gap }: Standings) {
  const summary = document.createElement('div')
  summary.className = 'rank-summary'
  if (me) {
    summary.id = 'your-rank'
    const rank = document.createElement('strong')
    rank.textContent = `Your rank #${number(me.rank)} of ${number(total)}`
    summary.append(rank)
    if (total >= 10) {
      const badge = document.createElement('b')
      badge.textContent = 'Top ' + Math.ceil((1000 * me.rank) / total) / 10 + '%'
      summary.append(badge)
    }
    const target = document.createElement('span')
    const unit = gap === 1 ? 'point' : 'points'
    target.textContent =
      gap === null
        ? 'You have the highest score!'
        : `${number(gap)} more ${unit} to pass the next score`
    summary.append(target)
  } else {
    summary.textContent = number(total) + (total === 1 ? ' player' : ' players')
  }
  return summary
}

function results(panel: HTMLElement, standings: Standings) {
  const { top, me } = standings
  panel.append(rankSummary(standings))
  if (top.length) {
    const list = document.createElement('div')
    list.className = 'rank-list'
    list.tabIndex = 0
    list.innerHTML = `
      <table aria-label="All-time scores">
        <thead><tr>
          <th scope="col" aria-label="Rank">#</th><th scope="col">Player</th>
          <th scope="col">Kings</th><th scope="col">Points</th>
        </tr></thead>
        <tbody></tbody>
      </table>`
    const body = list.querySelector('tbody')!
    for (const player of top) row(body, player, me)
    // A tie can put a player outside the first 20 rows even at rank 20 or better.
    if (me && !top.some((player) => player.name === me.name))
      row(body, me, me).className = 'outside'
    panel.append(list)
  }
  const note = document.createElement('small')
  note.textContent = !top.length
    ? 'No scores yet. Finish a ranked run and post the first one!'
    : 'Top 20 · Best posted score per player'
  panel.append(note)
}

const forms = {
  post: {
    title: 'Post score',
    label: 'Post score',
    message:
      'Posting makes your nickname, best score and any puzzle records public. You can beat a puzzle record even on a slower run. Manage your entry in this browser. Clearing site data removes your access.',
  },
  rename: {
    title: 'Edit nickname',
    label: 'Save changes',
    message: 'Your new nickname will appear next to your best score and puzzle records.',
  },
  withdraw: {
    title: 'Leave leaderboard?',
    label: 'Remove score',
    message:
      'Remove your public nickname, score and puzzle records? You won’t be able to post past runs again. Your personal best stays on this device.',
  },
}
let knownName = ''

export function openLeaderboard(
  runId?: string,
  onChange?: (board: Standings, previousName?: string) => void,
): void {
  const dialog = document.createElement('dialog')
  dialog.id = 'leaderboard'
  dialog.setAttribute('aria-labelledby', 'rank-title')
  dialog.innerHTML = `
    <button class="tool circle" aria-label="Close">${icon('close')}</button>
    <h2 id="rank-title">Leaderboard</h2>
    <div class="rank-mode">Global · All time · 10 rounds × 10s</div>
    <div class="rank-panel"></div>`
  const close = dialog.querySelector('button')!
  const title = dialog.querySelector('h2')!
  const panel = dialog.querySelector<HTMLElement>('.rank-panel')!
  close.onclick = () => dialog.close()
  dialog.onclose = () => dialog.remove()
  document.body.append(dialog)

  function display(data: Standings) {
    knownName = data.me?.name ?? ''
    if (!dialog.open) return
    title.textContent = 'Leaderboard'
    panel.replaceChildren()
    results(panel, data)
    if (data.me) {
      const controls = document.createElement('div')
      controls.className = 'rank-actions'
      controls.innerHTML = '<button>Edit nickname</button><button>Leave leaderboard</button>'
      const [edit, leave] = controls.querySelectorAll('button')
      edit.onclick = () => form('rename', data)
      leave.onclick = () => form('withdraw', data)
      panel.append(controls)
    }
    close.focus()
  }

  async function load() {
    panel.innerHTML = '<p role="status">Loading scores…</p>'
    try {
      display(await leaderboard())
    } catch (error) {
      panel.innerHTML = '<p role="alert"></p><button class="tool">Try again</button>'
      panel.querySelector('p')!.textContent =
        error instanceof Error && error.message === 'rate_limit'
          ? errors.rate_limit
          : errors.unavailable
      panel.querySelector('button')!.onclick = load
    }
  }

  function form(action: keyof typeof forms, previous?: Standings) {
    const leaving = action === 'withdraw'
    const posting = action === 'post'
    const { title: heading, label, message } = forms[action]
    title.textContent = heading
    panel.innerHTML = `
      <form>
        <p></p>
        <div>
          <label for="rank-name">Nickname</label>
          <input id="rank-name" aria-describedby="rank-help" autocomplete="off" spellcheck="false">
          <small id="rank-help">Start with a letter or number. Up to 16 characters, including spaces, underscores and hyphens.</small>
        </div>
        <p role="alert"></p>
        <div class="rank-actions">
          <button type="button" class="tool">Cancel</button>
          <button type="submit" class="tool"></button>
        </div>
      </form>`
    const editor = panel.querySelector('form')!
    const field = editor.querySelector('input')!
    const alert = editor.querySelector<HTMLElement>('[role="alert"]')!
    const [cancel, save] = editor.querySelectorAll('button')
    save.textContent = label
    cancel.onclick = () => (previous ? display(previous) : dialog.close())
    editor.querySelector('p')!.textContent = message
    if (leaving) {
      field.parentElement!.remove()
      cancel.focus()
    } else {
      field.defaultValue = knownName
      field.autofocus = true
      field.select()
    }
    if (posting && !knownName) {
      // defaultValue leaves any edits made while waiting for the profile intact.
      void leaderboard()
        .catch(() => null)
        .then((data) => {
          field.defaultValue = data?.me?.name ?? ''
        })
    }
    editor.onsubmit = async (event) => {
      event.preventDefault()
      if (save.disabled) return
      const name = publicName(field.value)
      if (!leaving && !name) {
        alert.textContent = errors.invalid_name
        field.focus()
        return
      }
      alert.textContent = ''
      save.disabled = cancel.disabled = field.disabled = true
      save.textContent = 'Saving…'
      let updated: Standings
      try {
        updated = await leaderboard(action, leaving ? undefined : name, posting ? runId : undefined)
      } catch (error) {
        const code = error instanceof Error ? error.message : 'unavailable'
        alert.textContent = errors[code] ?? errors.unavailable
        cancel.disabled = false
        save.disabled = field.disabled = code === 'invalid_run' || code === 'not_posted'
        save.textContent = label
        if (leaving || save.disabled) cancel.focus()
        else field.focus()
        return
      }
      onChange?.(updated, previous?.me?.name)
      display(updated)
    }
  }

  if (runId) form('post')
  else void load()
  dialog.showModal()
}
