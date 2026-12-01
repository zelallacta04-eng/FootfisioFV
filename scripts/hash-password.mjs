import { pbkdf2Sync, randomBytes } from 'node:crypto'
import { stdin, stdout } from 'node:process'
import { emitKeypressEvents } from 'node:readline'

if (!stdin.isTTY || typeof stdin.setRawMode !== 'function') {
  console.error('Ejecuta este script desde una terminal interactiva para ocultar la contraseña.')
  process.exit(1)
}

stdout.write('Contraseña nueva (mínimo 12 caracteres, no se mostrará): ')
stdin.setRawMode(true)
stdin.resume()
emitKeypressEvents(stdin)
let password = ''
const finish = () => { stdin.setRawMode(false); stdin.pause(); stdout.write('\n') }
stdin.on('keypress', (char, key) => {
  if (key?.ctrl && key.name === 'c') { finish(); process.exit(130) }
  if (key?.name === 'return') {
    finish()
    if (password.length < 12 || password.length > 200) {
      console.error('La contraseña debe tener entre 12 y 200 caracteres.')
      process.exit(1)
    }
    const salt = randomBytes(16).toString('base64url')
    const hash = pbkdf2Sync(password, Buffer.from(salt, 'base64url'), 310000, 32, 'sha256').toString('base64url')
    password = ''
    console.log(`Hash para la columna PasswordHash:\npbkdf2$310000$${salt}$${hash}`)
    process.exit(0)
  }
  if (key?.name === 'backspace') password = password.slice(0, -1)
  else if (!key?.ctrl && !key?.meta && char) password += char
})
