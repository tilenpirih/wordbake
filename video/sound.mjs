// The films' sound and the HyperFrames CLI that renders them (after Kova's scripts/demo-video/sound.mjs). The narrator:
// each line read by Kokoro, HyperFrames' local voice (offline, no account), one WAV per line in .work/voice, cached by
// voice and text. The music: Kevin MacLeod's, CC BY.
//   VOICE=af_heart …    another voice (hyperframes tts --list)
import { execFile, spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { promisify } from 'node:util'

const exec = promisify(execFile)
export const WORK = new URL('./.work/', import.meta.url).pathname
// The CLI lives apart from the package's dependencies: its puppeteer needs a pin (see below).
export const CLI = `${WORK}hf-cli/`
const VERSION = '0.8.193'
const VENV = `${WORK}tts-venv/`
const DIR = `${WORK}voice/`
const VOICE = process.env.VOICE ?? 'am_michael'
/** The films' size: 1080p, RES=4k for a master, RES=720p for a quick look. */
export const RES = ['4k', '720p'].includes(process.env.RES) ? process.env.RES : '1080p'

export const hfEnv = {
  ...process.env,
  HYPERFRAMES_NO_TELEMETRY: '1',
  HYPERFRAMES_NO_UPDATE_CHECK: '1',
  HYPERFRAMES_SKIP_SKILLS: '1',
  // Every frame of every clip is extracted: GBs, so on disk, not in /tmp (tmpfs).
  HYPERFRAMES_EXTRACT_CACHE_DIR: `${WORK}hf-cache`,
  HYPERFRAMES_PYTHON: `${VENV}bin/python`,
}

export function installCli() {
  const pkg = `${CLI}node_modules/hyperframes/package.json`
  if (existsSync(pkg) && JSON.parse(readFileSync(pkg, 'utf8')).version === VERSION)
    return
  mkdirSync(CLI, { recursive: true })
  writeFileSync(`${CLI}package.json`, JSON.stringify({ private: true, devDependencies: { hyperframes: VERSION } }))
  writeFileSync(`${CLI}pnpm-workspace.yaml`, `trustPolicy: no-downgrade
overrides:
  # puppeteer-core 25.13+ needs chromium-bidi 157.x, published without the provenance 13–17.x had: pnpm calls it a takeover risk
  puppeteer-core: 25.12.0
allowBuilds:
  esbuild: true
`)
  sh('pnpm', ['install'], { cwd: CLI })
}

/** Kokoro's Python packages and its model, once. */
export function prepareVoice() {
  installCli()
  // onnxruntime's wheels lag new Pythons: uv brings a Python they exist for.
  if (!existsSync(`${VENV}bin/python`))
    sh('uv', ['venv', '-q', '--python', '3.12', VENV])
  sh('uv', ['pip', 'install', '-q', '--python', `${VENV}bin/python`, 'kokoro-onnx', 'soundfile'])
}

// What the narrator says where reading the text as is would sound wrong.
const SPOKEN = [
  [/\buseI18n\b/g, 'use i eighteen n'],
  [/\$t\b/g, 'dollar t'],
  [/\blocalePath\b/g, 'locale path'],
  [/\bt\(\)/g, 'tee'],
  [/\bvue-i18n\b/g, 'view i eighteen n'],
  [/@nuxtjs\/i18n/g, 'nuxt i eighteen n'],
  [/\bi18n\b/g, 'i eighteen n'],
  [/\bNuxt\b/g, 'Nuxt'],
  [/\bSSR\b/g, 'S S R'],
  [/\bSPA\b/g, 'S P A'],
  [/\bJS\b/g, 'JavaScript'],
  [/\bCI\b/g, 'C I'],
  [/\bAPI\b/g, 'A P I'],
  [/(\d+) KB\b/g, '$1 kilobytes'],
  [/(\d+(?:\.\d+)?) MB\b/g, '$1 megabytes'],
  [/(\d+(?:\.\d+)?) ms\b/g, '$1 milliseconds'],
  [/\bwordbake\b/gi, 'wordbake'],
]
export const spoken = text => SPOKEN.reduce((s, [re, to]) => s.replace(re, to), text).trim()

const lines = new Map()
/** A line said: its WAV and how long it lasts. */
export function speak(text, voice = VOICE) {
  const said = spoken(text)
  const file = `${DIR}${createHash('sha1').update(`${voice}\n${said}`).digest('hex').slice(0, 16)}.wav`
  if (!lines.has(file)) {
    lines.set(file, (async () => {
      if (!existsSync(file)) {
        mkdirSync(DIR, { recursive: true })
        await exec(`${CLI}node_modules/.bin/hyperframes`, ['tts', said, '-v', voice, '-o', `${file}.part.wav`], { env: hfEnv })
        renameSync(`${file}.part.wav`, file)
      }
      const { stdout } = await exec('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', file])
      return { file, duration: Number(stdout) }
    })())
  }
  return lines.get(file)
}

const MACLEOD = 'https://incompetech.com/music/royalty-free/mp3-royaltyfree/'
const CC_BY_4 = 'licensed under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/'
/** A MacLeod track by its title, downloaded once, and the credit line the film's description needs. */
export function track(title) {
  const path = `${WORK}music/${title}.mp3`
  if (!existsSync(path)) {
    mkdirSync(`${WORK}music`, { recursive: true })
    sh('curl', ['-sfL', '--max-time', '300', '-o', `${path}.part`, `${MACLEOD}${encodeURIComponent(title)}.mp3`])
    renameSync(`${path}.part`, path)
  }
  return { file: path, credit: `Music: "${title}" by Kevin MacLeod (incompetech.com), ${CC_BY_4}` }
}

/**
 * A hyperframes command on a project folder. With none, the master: RES, 60 fps, into `video`, then as loud as
 * YouTube plays it (-14 LUFS).
 *   GPU=0   encode with x264 on the CPU instead of the GPU
 */
export function hyperframes(project, video, [command = 'render', ...args]) {
  const env = { ...hfEnv }
  // Playwright's chrome-headless-shell: system Chrome can't do the fast BeginFrame capture.
  const pw = `${homedir()}/.cache/ms-playwright/`
  const shell = existsSync(pw) && readdirSync(pw).filter(d => d.startsWith('chromium_headless_shell-')).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1)
  if (shell)
    env.HYPERFRAMES_BROWSER_PATH = `${pw}${shell}/chrome-headless-shell-linux64/chrome-headless-shell`
  const master = command === 'render' && args.length === 0
  if (master)
    args.push('--output', video, '--resolution', RES, '--video-frame-format', 'png', ...(process.env.GPU !== '0' ? ['--gpu', '--crf', '18'] : ['--crf', '14']))
  sh(`${CLI}node_modules/.bin/hyperframes`, [command, project, ...args], { env })
  if (master) {
    loudness(video)
    rmSync(hfEnv.HYPERFRAMES_EXTRACT_CACHE_DIR, { recursive: true, force: true })
  }
}

/**
 * The film's sound at -14 LUFS, measured, then one gain for the whole film (loudnorm's second pass rides the gain on
 * a film with drops), and a limiter for the peaks.
 */
export function loudness(video) {
  const { stderr } = spawnSync('ffmpeg', ['-hide_banner', '-i', video, '-vn', '-af', 'loudnorm=print_format=json', '-f', 'null', '-'], { encoding: 'utf8' })
  const gain = -14 - JSON.parse(stderr.slice(stderr.lastIndexOf('{'), stderr.lastIndexOf('}') + 1)).input_i
  const loud = video.replace(/\.mp4$/, '-loud.mp4')
  sh('ffmpeg', ['-v', 'error', '-y', '-i', video, '-c:v', 'copy', '-af', `volume=${gain.toFixed(2)}dB,alimiter=limit=0.75:level=disabled`, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', loud])
  renameSync(loud, video)
}

export function sh(cmd, args, options) {
  const { status } = spawnSync(cmd, args, { stdio: 'inherit', ...options })
  if (status)
    throw new Error(`${cmd} ${args.slice(0, 3).join(' ')}… exited with ${status}`)
}

// node video/sound.mjs "text": says it (and checks what the narrator makes of the words it changes).
if (import.meta.url === `file://${process.argv[1]}`) {
  const checks = {
    'Write t() anywhere.': 'Write tee anywhere.',
    'vue-i18n and @nuxtjs/i18n': 'view i eighteen n and nuxt i eighteen n',
    '102 KB, not 209 KB': '102 kilobytes, not 209 kilobytes',
    'useI18n, $t, localePath': 'use i eighteen n, dollar t, locale path',
  }
  for (const [text, want] of Object.entries(checks)) {
    if (spoken(text) !== want)
      throw new Error(`spoken("${text}") = "${spoken(text)}", not "${want}"`)
  }
  if (process.argv[2]) {
    prepareVoice()
    console.log(await speak(process.argv[2]))
  }
  else {
    console.log('spoken(): ok')
  }
}
