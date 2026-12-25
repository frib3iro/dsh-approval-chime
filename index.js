/**
 * Plays a short chime when the Harness starts waiting for an approval and
 * reminds the user once a minute while that approval stays pending.
 * The listener only observes the approval waterfall; it never answers it.
 */
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import z from '@deepseek-ai/schemastery'

export const inject = ['subprocess']
export const Config = z.object({
  enabled: z.boolean().default(true).volatile(),
})

const PACKAGE_DIR = dirname(fileURLToPath(import.meta.url))
const SOUND_FILE = join(PACKAGE_DIR, 'approval-chime.wav')
const REMINDER_INTERVAL_MS = 60_000
const STDIO = {
  stdin: 'ignore',
  stdout: { maxBytes: 1024 },
  stderr: { maxBytes: 4096 },
}

function playbackCandidates() {
  if (process.platform === 'win32') {
    const windowsRoot = process.env.SystemRoot || process.env.WINDIR || 'C:\\Windows'
    return [{
      executable: join(windowsRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe'),
      args: [
        '-NoProfile',
        '-NonInteractive',
        '-WindowStyle',
        'Hidden',
        '-Command',
        "$ErrorActionPreference = 'Stop'; $player = New-Object System.Media.SoundPlayer $env:DSH_APPROVAL_CHIME_FILE; $player.PlaySync()",
      ],
      env: { DSH_APPROVAL_CHIME_FILE: SOUND_FILE },
    }]
  }

  if (process.platform === 'darwin') {
    return [{ executable: '/usr/bin/afplay', args: [SOUND_FILE], env: {} }]
  }

  if (process.platform === 'linux') {
    return [
      { executable: 'pw-play', args: [SOUND_FILE], env: {} },
      { executable: 'paplay', args: [SOUND_FILE], env: {} },
      { executable: 'aplay', args: ['-q', SOUND_FILE], env: {} },
      { executable: 'canberra-gtk-play', args: ['-f', SOUND_FILE], env: {} },
    ]
  }

  return []
}

function errorText(error) {
  return error instanceof Error ? error.message : String(error)
}

/**
 * @param {import('@deepseek-ai/cordis').Context} ctx - Host plugin context.
 * @param {{ enabled: { get(): boolean } }} config - Live plugin configuration.
 */
export function apply(ctx, config) {
  const runtime = ctx.subprocess
  const active = new Set()
  const reminders = new Set()
  const warned = new Set()
  let stopped = false
  let playerPromise

  const warnOnce = (key, message) => {
    if (warned.has(key)) return
    warned.add(key)
    ctx.logger.warn(`approval-chime: ${message}`)
  }

  /** Resolve an installed player once per plugin activation. */
  const selectPlayer = () => {
    playerPromise ??= (async () => {
      for (const candidate of playbackCandidates()) {
        try {
          const executable = await runtime.resolveExecutable(candidate.executable, candidate.env)
          return { ...candidate, executable }
        } catch {
          // Try the next player on this platform.
        }
      }
      return undefined
    })()
    return playerPromise
  }

  const playAlert = async () => {
    try {
      const player = await selectPlayer()
      if (stopped) return
      if (player === undefined) {
        warnOnce('missing-player', `no supported audio player was found on ${process.platform}`)
        return
      }

      const handle = runtime.spawn({
        argv: [player.executable, ...player.args],
        cwd: PACKAGE_DIR,
        stdio: STDIO,
        env: player.env,
        graceMs: 2000,
      })
      active.add(handle)
      void handle.done.then((outcome) => {
        active.delete(handle)
        if (outcome.exitCode !== 0 && !stopped) {
          warnOnce(
            `exit-${String(outcome.exitCode)}`,
            `audio player exited with code ${String(outcome.exitCode)}`,
          )
        }
      }, (error) => {
        active.delete(handle)
        if (!stopped) warnOnce('spawn-error', `could not start audio player: ${errorText(error)}`)
      })
    } catch (error) {
      if (!stopped) warnOnce('play-error', `could not play approval chime: ${errorText(error)}`)
    }
  }

  ctx.effect(() => () => {
    stopped = true
    for (const timer of reminders) clearInterval(timer)
    reminders.clear()
    for (const handle of active) {
      try {
        handle.terminate()
      } catch {
        // The player may already have finished; teardown remains best-effort.
      }
    }
    active.clear()
  }, 'approval-chime: stop reminders and audio players')

  // This observer must sit outside every answerer: an answerer that returns an
  // outcome normally never calls next(), so a later listener would not run.
  ctx.on('approval/request', (_request, next) => {
    const outcome = next()

    // A policy-only decision (or a missing answerer) settles immediately and
    // never puts a prompt on screen. Only sound for a request still pending
    // after the current turn of the event loop.
    let settled = false
    let reminder = null
    const finish = () => {
      if (settled) return
      settled = true
      if (reminder !== null) {
        clearInterval(reminder)
        reminders.delete(reminder)
        reminder = null
      }
    }
    Promise.resolve(outcome).then(finish, finish)
    queueMicrotask(() => {
      if (settled || stopped) return
      if (config.enabled.get()) void playAlert()

      // Keep the prompt on the user's radar for as long as it is pending. The
      // timer starts with the first pending moment, so the first reminder is
      // one minute after the initial chime and every minute after that.
      reminder = setInterval(() => {
        if (settled || stopped) {
          finish()
          return
        }
        if (config.enabled.get()) void playAlert()
      }, REMINDER_INTERVAL_MS)
      reminders.add(reminder)
    })

    return outcome
  }, { prepend: true })
}
