// 教程验收脚本：按课程地图顺序运行每一课，把输出存到 <课目>/.run-output.txt
// 用法：node --import tsx/esm scripts/run-all-lessons.ts [--keep]
//   --keep  不删除已有 .sessions（默认先清干净路径产物，再跑一遍；需要恢复路径的课目会自动跑第二遍）
import { execFile } from 'node:child_process'
import { existsSync, rmSync } from 'node:fs'
import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'

const execFileAsync = promisify(execFile)
const root = path.resolve(import.meta.dirname, '..')

/** 每课跑几遍：1 = 干净路径；2 = 干净路径 + 恢复路径（第二次复用第一次的 .sessions） */
const passes: Record<string, number> = {
  'part2/15-fold-messages': 2,
  'part2/16-compaction': 2,
  'part2/17-resume-session': 2,
  'part2/18-system-prompt': 2,
  'part3/19-tool-registry': 2,
  'part3/20-capability-negotiation': 2,
  'part3/21-directory-as-plugin': 2,
  'part3/22-streaming-loop': 2,
  'part3/23-error-recovery': 2,
  'part3/24-context-budget': 2,
  'part3/25-real-compaction': 2,
  'part3/26-session-lifecycle': 2,
  'part3/27-real-api': 2,
}

async function listLessonDirs(): Promise<string[]> {
  const out: string[] = []
  for (const part of ['part1', 'part2', 'part3']) {
    const base = path.join(root, 'lessons', part)
    for (const entry of await readdir(base, { withFileTypes: true })) {
      if (!entry.isDirectory()) continue
      out.push(`${part}/${entry.name}`)
    }
  }
  return out.sort()
}

async function runLesson(rel: string): Promise<void> {
  const dir = path.join(root, 'lessons', rel)
  const count = passes[rel] ?? 1
  const log: string[] = []
  for (let pass = 1; pass <= count; pass += 1) {
    if (pass === 1) rmSync(path.join(dir, '.sessions'), { recursive: true, force: true })
    log.push(`===== 第 ${pass} 遍 =====`)
    try {
      const { stdout, stderr } = await execFileAsync(
        process.execPath,
        ['--import', 'tsx/esm', '../../../launcher.ts'],
        { cwd: dir, timeout: 120_000, env: { ...process.env, FORCE_COLOR: '0', NO_COLOR: '1' } },
      )
      if (stdout) log.push(stdout.trimEnd())
      if (stderr) log.push('[stderr] ' + stderr.trimEnd())
      log.push(`[exit] 0`)
    } catch (error) {
      const e = error as { stdout?: string; stderr?: string; code?: number; message?: string }
      if (e.stdout) log.push(e.stdout.trimEnd())
      if (e.stderr) log.push('[stderr] ' + e.stderr.trimEnd())
      log.push(`[exit] ${e.code ?? '?'} ${e.message ?? ''}`)
    }
  }
  const out = path.join(dir, '.run-output.txt')
  await import('node:fs/promises').then((fs) => fs.writeFile(out, log.join('\n') + '\n'))
  const bad = log.some((line) => line.startsWith('[exit]') && !line.startsWith('[exit] 0'))
  console.log(`${bad ? 'FAIL' : 'ok  '} ${rel} -> ${path.relative(root, out)}`)
}

const only = process.argv.slice(2).filter((a) => !a.startsWith('--'))
const all = await listLessonDirs()
for (const rel of only.length ? all.filter((d) => only.some((o) => d.includes(o))) : all) {
  if (!existsSync(path.join(root, 'lessons', rel, 'cordis.yml'))) {
    console.log(`skip ${rel} (无 cordis.yml)`)
    continue
  }
  await runLesson(rel)
}
