import capture from './sfx/capture.mp3?inline'
import crown from './sfx/crown.mp3?inline'
import wood from './sfx/wood.mp3?inline'

type Cue =
  | 'enable'
  | 'select'
  | 'move'
  | 'ready'
  | 'tick'
  | 'capture'
  | 'miss'
  | 'lightning'
  | 'streak'
  | 'record'
  | 'finish'
  | 'perfect'
  | 'personal'

const clips = { capture, crown, wood }
type Clip = keyof typeof clips
const buffers: Partial<Record<Clip, AudioBuffer>> = {}
let context: AudioContext | undefined
let output: GainNode | undefined

// Vite embeds the clips as data URLs, including in the standalone file.
// Decode once without any fetch. Only future cues use the decoded clip.
async function decode(audio: AudioContext, name: Clip) {
  try {
    const bytes = atob(clips[name].split(',')[1])
    const data = Uint8Array.from(bytes, (byte) => byte.codePointAt(0)!)
    buffers[name] = await audio.decodeAudioData(data.buffer)
  } catch {
    // Use the synthesized cue if this browser can't decode MP3s.
  }
}

function play(bus: GainNode, name: Cue) {
  const audio = bus.context
  const now = audio.currentTime

  function pulse(from: number, to: number, length: number, peak: number, delay = 0) {
    const start = now + delay
    const wave = audio.createOscillator()
    const envelope = audio.createGain()
    wave.frequency.setValueAtTime(from, start)
    wave.frequency.exponentialRampToValueAtTime(to, start + length * 0.6)
    envelope.gain.setValueAtTime(0, start)
    envelope.gain.linearRampToValueAtTime(peak, start + 0.004)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + length)
    wave.connect(envelope).connect(bus)
    wave.start(start)
    wave.stop(start + length)
  }

  function sample(clip: Clip, speed = 1, delay = 0) {
    const buffer = buffers[clip]
    if (!buffer) {
      if (clip === 'wood') pulse(620, 180, 0.095, 0.16, delay)
      else pulse(clip === 'capture' ? 780 : 1210, 1290, 0.43, 0.12, delay)
      return
    }
    const source = audio.createBufferSource()
    source.buffer = buffer
    source.playbackRate.value = speed
    const level = audio.createGain()
    level.gain.value = clip === 'wood' ? 0.3 : 0.36
    source.connect(level).connect(bus)
    source.start(now + delay)
  }

  switch (name) {
    case 'enable':
      return pulse(500, 930, 0.17, 0.11)
    case 'select':
      return pulse(430, 690, 0.075, 0.08)
    case 'move':
      return sample('wood')
    case 'ready':
      return pulse(370, 920, 0.24, 0.13)
    case 'tick':
      return pulse(1150, 700, 0.043, 0.065)
    case 'miss':
      return pulse(300, 103, 0.37, 0.14)
    case 'capture':
      pulse(860, 850, 0.26, 0.075, 0.09)
      return sample('capture')
    case 'lightning':
      pulse(450, 1850, 0.15, 0.09)
      return sample('capture', 1.18, 0.04)
    case 'streak':
      sample('capture')
      return pulse(1210, 1190, 0.38, 0.08, 0.19)
    case 'record':
      pulse(360, 1580, 0.24, 0.12)
      pulse(1780, 1760, 0.4, 0.08, 0.3)
      return sample('crown', 1, 0.1)
    case 'finish':
      return pulse(710, 530, 0.38, 0.12)
    case 'perfect':
      sample('capture', 1.12)
      return sample('crown', 1.08, 0.24)
    case 'personal':
      pulse(205, 95, 0.2, 0.17)
      sample('crown', 0.94)
      return pulse(1750, 1720, 0.42, 0.08, 0.35)
  }
}

export function cue(enabled: boolean, name: Cue) {
  if (!enabled) {
    // Disconnect scheduled sounds too. Re-enabling creates a fresh output.
    output?.disconnect()
    output = undefined
    return
  }
  if (!window.AudioContext) return
  try {
    const first = !context
    context ??= new AudioContext()
    if (context.state !== 'running') void context.resume().catch(() => {})
    if (first) {
      for (const clip of Object.keys(clips) as Clip[]) void decode(context, clip)
    }
    if (!output) {
      output = context.createGain()
      output.connect(context.destination)
    }
    play(output, name)
  } catch {
    // A silent browser is still playable.
  }
}
