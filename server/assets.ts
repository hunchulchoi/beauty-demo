import { randomUUID } from 'node:crypto'
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3'

export type ImageFile = { buffer: Buffer; mimetype: string; originalname: string; size: number }
export type AssetRecord = { id: string; objectKey: string; publicUrl: string; mimeType: string; byteSize: number; originalName: string }
export type ObjectStore = { put(key: string, body: Buffer, contentType: string): Promise<void> }
export type AssetRepository = { saveAsset(asset: AssetRecord): Promise<void> }
export type AssetPurpose = 'cover' | 'gallery' | 'before' | 'after'

const extensions: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' }
const assetPurposes = ['cover', 'gallery', 'before', 'after'] as const

export function isAssetPurpose(value: unknown): value is AssetPurpose {
  return typeof value === 'string' && assetPurposes.includes(value as AssetPurpose)
}

export class S3ObjectStore implements ObjectStore {
  constructor(private readonly client: S3Client, private readonly bucket: string) {}
  async put(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }))
  }
}

export async function uploadImage(file: ImageFile, dependencies: { store: ObjectStore; repository: AssetRepository; bucket: string; publicUrl: string; purpose: AssetPurpose; createId?: () => string }): Promise<AssetRecord> {
  const extension = extensions[file.mimetype]
  if (!extension) throw new Error('unsupported_image_type')
  if (file.size > 10 * 1024 * 1024) throw new Error('image_too_large')
  if (!isAssetPurpose(dependencies.purpose)) throw new Error('invalid_asset_purpose')
  const id = (dependencies.createId ?? randomUUID)()
  const objectKey = `treatments/${dependencies.purpose}/${id}.${extension}`
  const asset = { id, objectKey, publicUrl: `${dependencies.publicUrl.replace(/\/$/, '')}/${objectKey}`, mimeType: file.mimetype, byteSize: file.size, originalName: file.originalname }
  await dependencies.store.put(objectKey, file.buffer, file.mimetype)
  await dependencies.repository.saveAsset(asset)
  return asset
}

export function createS3Client(options: { endpoint: string; region: string; accessKeyId: string; secretAccessKey: string; forcePathStyle: boolean }): S3Client {
  return new S3Client({ endpoint: options.endpoint, region: options.region, forcePathStyle: options.forcePathStyle, credentials: { accessKeyId: options.accessKeyId, secretAccessKey: options.secretAccessKey } })
}
