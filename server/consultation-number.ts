import { createHmac } from 'node:crypto'

const CROCKFORD = '0123456789ABCDEFGHJKMNPQRSTVWXYZ'

export function deriveConsultationNumber(submissionKey: string, secret: string): string {
  const digest = createHmac('sha256', secret).update('consultation-number:v1\0').update(submissionKey).digest()
  let bits = 0
  let value = 0
  let encoded = ''
  for (const byte of digest) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5 && encoded.length < 6) {
      encoded += CROCKFORD[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
    if (encoded.length === 6) break
  }
  return `EC-${encoded}`
}
