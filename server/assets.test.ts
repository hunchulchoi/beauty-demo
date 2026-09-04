import { describe, expect, it, vi } from 'vitest'
import { uploadImage } from './assets'

const file = (overrides = {}) => ({ buffer: Buffer.from('image'), mimetype: 'image/webp', originalname: 'clinic image.webp', size: 5, ...overrides })

describe('MinIO image upload', () => {
  it.each(['cover', 'gallery', 'before', 'after'] as const)('stores an allowed %s image purpose in its own folder', async purpose => {
    const store = { put: vi.fn().mockResolvedValue(undefined) }
    const repository = { saveAsset: vi.fn().mockResolvedValue(undefined) }
    const asset = await uploadImage(file(), { store, repository, bucket: 'eclat', publicUrl: 'https://s3.example/eclat', purpose, createId: () => 'fixed-uuid' })
    expect(asset.objectKey).toBe(`treatments/${purpose}/fixed-uuid.webp`)
    expect(asset.publicUrl).toBe(`https://s3.example/eclat/treatments/${purpose}/fixed-uuid.webp`)
    expect(store.put).toHaveBeenCalledWith(asset.objectKey, expect.any(Buffer), 'image/webp')
    expect(repository.saveAsset).toHaveBeenCalledWith(asset)
  })

  it.each([
    ['unsupported type', file({ mimetype: 'image/svg+xml' })],
    ['oversized file', file({ size: 10 * 1024 * 1024 + 1 })],
  ])('rejects %s before upload', async (_name, invalid) => {
    const store = { put: vi.fn() }
    await expect(uploadImage(invalid, { store, repository: { saveAsset: vi.fn() }, bucket: 'eclat', publicUrl: 'https://s3.example/eclat', purpose: 'cover' })).rejects.toThrow()
    expect(store.put).not.toHaveBeenCalled()
  })

  it('propagates metadata persistence failure after object storage without reporting a successful asset', async () => {
    const store = { put: vi.fn().mockResolvedValue(undefined) }
    const repository = { saveAsset: vi.fn().mockRejectedValue(new Error('database_unavailable')) }

    await expect(uploadImage(file(), { store, repository, bucket: 'eclat', publicUrl: 'https://s3.example/eclat', purpose: 'gallery', createId: () => 'fixed-uuid' })).rejects.toThrow('database_unavailable')

    expect(store.put).toHaveBeenCalledOnce()
    expect(repository.saveAsset).toHaveBeenCalledOnce()
  })
})
