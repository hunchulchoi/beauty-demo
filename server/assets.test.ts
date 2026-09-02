import { describe, expect, it, vi } from 'vitest'
import { uploadImage } from './assets'

const file = (overrides = {}) => ({ buffer: Buffer.from('image'), mimetype: 'image/webp', originalname: 'clinic image.webp', size: 5, ...overrides })

describe('MinIO image upload', () => {
  it('uploads with a randomized safe key and persists metadata', async () => {
    const store = { put: vi.fn().mockResolvedValue(undefined) }
    const repository = { saveAsset: vi.fn().mockResolvedValue(undefined) }
    const asset = await uploadImage(file(), { store, repository, bucket: 'eclat', publicUrl: 'https://s3.example/eclat', createId: () => 'fixed-uuid' })
    expect(asset.objectKey).toBe('treatments/fixed-uuid.webp')
    expect(asset.publicUrl).toBe('https://s3.example/eclat/treatments/fixed-uuid.webp')
    expect(store.put).toHaveBeenCalledWith(asset.objectKey, expect.any(Buffer), 'image/webp')
    expect(repository.saveAsset).toHaveBeenCalledWith(asset)
  })

  it.each([
    ['unsupported type', file({ mimetype: 'image/svg+xml' })],
    ['oversized file', file({ size: 10 * 1024 * 1024 + 1 })],
  ])('rejects %s before upload', async (_name, invalid) => {
    const store = { put: vi.fn() }
    await expect(uploadImage(invalid, { store, repository: { saveAsset: vi.fn() }, bucket: 'eclat', publicUrl: 'https://s3.example/eclat' })).rejects.toThrow()
    expect(store.put).not.toHaveBeenCalled()
  })
})
