// Run on demand, not during installation. Keep Blender and its cache outside Git.
import {spawnSync} from 'node:child_process'
import {existsSync, mkdirSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {dirname, join} from 'node:path'

const cwd = fileURLToPath(new URL('..', import.meta.url))
const portable = 'E:/Blender/blender-4.5.18-windows-x64/blender.exe'
const blender = process.env.BLENDER || (existsSync(portable) ? portable : 'blender')
const env = {...process.env}
if (blender === portable) {
  env.BLENDER_USER_RESOURCES = join(dirname(portable), 'portable')
  env.TEMP = env.TMP = 'E:/Blender/tmp'
  mkdirSync(env.TEMP, {recursive: true})
}
function run(command, args) {
  const result = spawnSync(command, args, {cwd, env, stdio:'inherit', windowsHide:true})
  if (result.error) throw result.error
  if (result.status !== 0) process.exit(result.status || 1)
}

const args = ['--disable-autoexec', '--python-exit-code', '1', '-P']
run(blender, ['-b', '--factory-startup', ...args, 'model/build.py'])
run(blender, ['-b', 'model/Atrium-Phase2.blend', ...args, 'scripts/export.py'])
for (const name of ['geometry','circulation','motion-check','paths','analysis']) {
  run(process.execPath, ['qa/'+name+'.mjs'])
}
