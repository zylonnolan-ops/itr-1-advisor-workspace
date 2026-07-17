import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const serverDir = join(process.cwd(), 'dist', 'server')

const worker = `export default {
  async fetch(request, env) {
    const response = await env.ASSETS.fetch(request)
    if (response.status !== 404) return response

    const url = new URL(request.url)
    const acceptsHtml = request.headers.get('accept')?.includes('text/html')
    const hasExtension = /\\.[a-z0-9]+$/i.test(url.pathname)
    if (request.method === 'GET' && acceptsHtml && !hasExtension) {
      return env.ASSETS.fetch(new Request(new URL('/index.html', request.url), request))
    }

    return response
  },
}
`

await mkdir(serverDir, { recursive: true })
await writeFile(join(serverDir, 'index.js'), worker)
