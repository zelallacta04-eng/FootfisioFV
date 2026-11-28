const enc = new TextEncoder()
const decode = (v: string) => Uint8Array.from(atob(v.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0))
const equalBytes = (a: Uint8Array, b: Uint8Array) => { if (a.length !== b.length) return false; let diff = 0; for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i]; return diff === 0 }
export async function getSession(request: Request, secret: string) {
  const cookie = request.headers.get('cookie') || ''
  const token = cookie.split(';').map(x => x.trim()).find(x => x.startsWith('footfisio_session='))?.slice('footfisio_session='.length)
  if (!token) return null
  const [payload, signature, extra] = token.split('.')
  if (!payload || !signature || extra) return null
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const expected = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(payload)))
  let actual: Uint8Array
  try { actual = decode(signature) } catch { return null }
  if (!equalBytes(actual, expected)) return null
  try { const d = JSON.parse(new TextDecoder().decode(decode(payload))); return d.exp > Date.now()/1000 ? d : null } catch { return null }
}
