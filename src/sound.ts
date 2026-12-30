let context: AudioContext | undefined
export function chime(enabled: boolean, ...tones: number[]) {
  if (!enabled || !window.AudioContext) return
  try {
    context ??= new AudioContext()
    if (context.state === 'suspended') void context.resume().catch(() => {})
    for (const [i, hz] of tones.entries()) {
      const at = context.currentTime + i * 0.068
      const wave = context.createOscillator(),
        envelope = context.createGain()
      wave.type = 'triangle'
      wave.frequency.value = hz
      envelope.gain.setValueAtTime(0.001, at)
      envelope.gain.exponentialRampToValueAtTime(0.14, at + 0.008)
      envelope.gain.exponentialRampToValueAtTime(0.0001, at + 0.18)
      wave.connect(envelope).connect(context.destination)
      wave.start(at)
      wave.stop(at + 0.19)
    }
  } catch {
    // A silent browser is still playable.
  }
}
