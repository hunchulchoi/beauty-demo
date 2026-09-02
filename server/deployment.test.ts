import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('production composition', () => {
  it('keeps secrets out of images and routes API internally', () => {
    const dockerignore = readFileSync('.dockerignore', 'utf8')
    const compose = readFileSync('compose.yaml', 'utf8')
    const nginx = readFileSync('nginx.conf', 'utf8')
    expect(dockerignore).toContain('.env')
    expect(compose).toContain('env_file:')
    expect(compose).toContain('condition: service_healthy')
    expect(nginx).toContain('proxy_pass http://api:3000')
  })
})
