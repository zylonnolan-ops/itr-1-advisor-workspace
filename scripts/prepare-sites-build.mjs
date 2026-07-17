import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const distDir = join(process.cwd(), 'dist')
const serverDir = join(process.cwd(), 'dist', 'server')

const contentTypes = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.pdf': 'application/pdf',
}

function contentType(path) {
  const extension = Object.keys(contentTypes).find((candidate) => path.endsWith(candidate))
  return extension ? contentTypes[extension] : 'application/octet-stream'
}

async function collectFiles(dir, prefix = '') {
  const entries = await readdir(dir, { withFileTypes: true })
  const files = []
  for (const entry of entries) {
    if (entry.name === 'server' || entry.name === '.openai') continue
    const absolute = join(dir, entry.name)
    const relative = `${prefix}/${entry.name}`
    if (entry.isDirectory()) {
      files.push(...await collectFiles(absolute, relative))
    } else {
      files.push({
        path: relative,
        type: contentType(relative),
        body: await readFile(absolute, 'utf8'),
      })
    }
  }
  return files
}

const files = await collectFiles(distDir)

const worker = `const FILES = new Map(${JSON.stringify(files.map((file) => [file.path, { type: file.type, body: file.body }]))})

function serve(path) {
  const file = FILES.get(path)
  if (!file) return null
  return new Response(file.body, {
    headers: {
      'content-type': file.type,
      'cache-control': path === '/index.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    },
  })
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url)
    const methodAllowed = request.method === 'GET' || request.method === 'HEAD'
    if (!methodAllowed) return new Response('Method not allowed', { status: 405 })

    const direct = serve(url.pathname)
    if (direct) return direct

    const hasExtension = /\\.[a-z0-9]+$/i.test(url.pathname)
    if (!hasExtension) return serve('/index.html')

    return new Response('Not found', { status: 404 })
  },
}
`

await mkdir(serverDir, { recursive: true })
await writeFile(join(serverDir, 'index.js'), worker)
