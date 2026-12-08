
type Fields = Record<string, unknown>
type NocoRecord = { id: number; fields: Fields }

export class NocoDbDao {
  private readonly base: string
  private readonly token: string
  private readonly upstream: string
  private readonly tableId: string

  constructor(tableId: string) {
    this.tableId = tableId
    this.base = Netlify.env.get('NOCODB_BASE_ID') || ''
    this.token = Netlify.env.get('NOCODB_API_TOKEN') || ''
    this.upstream = (
      Netlify.env.get('NOCODB_UPSTREAM_URL') || 'https://app.nocodb.com'
    ).replace(/\/$/, '')

    if (!this.base || !this.token || !tableId) {
      throw new Error('Configuración de base de datos incompleta.')
    }
  }

  private get endpoint() {
    return `${this.upstream}/api/v3/data/${encodeURIComponent(this.base)}/${encodeURIComponent(this.tableId)}/records`
  }

  private async request(path = '', init: RequestInit = {}) {
    // Reintentar las peticiones cuando NocoDB responde con error 429.
    for (let attempt = 0; ; attempt++) {
      const response = await fetch(`${this.endpoint}${path}`, {
        ...init,
        headers: {
          'xc-token': this.token,
          accept: 'application/json',
          'content-type': 'application/json',
          ...(init.headers || {})
        }
      })

      if (response.status === 429 && attempt < 5) {
        const wait =
          Number(response.headers.get('retry-after')) * 1000 ||
          600 * (attempt + 1)

        await new Promise(resolve =>
          setTimeout(resolve, Math.min(wait, 4000))
        )

        continue
      }

      const text = await response.text()
      let body: any = {}

      try {
        body = text ? JSON.parse(text) : {}
      } catch {
        body = { message: text }
      }

      if (!response.ok) {
        throw new Error(
          `NocoDB ${response.status}: ${
            body.msg || body.message || 'Error de base de datos'
          } [${init.method || 'GET'} tabla ${this.tableId}${
            path ? ' ' + path : ''
          }]`
        )
      }

      return body
    }
  }

  async list(): Promise<NocoRecord[]> {
    const out: NocoRecord[] = []
    let offset = 0

    for (let page = 0; page < 20; page++) {
      const data = await this.request(
        `?pageSize=100&offset=${offset}`
      )

      const records = data.records || []
      out.push(...records)

      if (records.length < 100) break

      offset += records.length
    }

    return out
  }

  async get(id: number): Promise<NocoRecord | null> {
    // Buscar directamente por ID.
    try {
      const data = await this.request(
        `/${encodeURIComponent(String(id))}`
      )

      const record = Array.isArray(data.records)
        ? data.records[0]
        : data.records || data

      if (record && Number(record.id) === id) {
        return record as NocoRecord
      }
    } catch {
      // Si falla la búsqueda directa, se busca en el listado.
    }

    return (
      (await this.list()).find(r => Number(r.id) === id) || null
    )
  }

  async create(fields: Fields): Promise<NocoRecord> {
    const data = await this.request('', {
      method: 'POST',
      body: JSON.stringify({ fields })
    })

    const record = Array.isArray(data.records)
      ? data.records[0]
      : data.records || data

    if (!record?.id) {
      throw new Error('NocoDB no devolvió el identificador creado.')
    }

    return record
  }

  async update(id: number, fields: Fields): Promise<void> {
    await this.request('', {
      method: 'PATCH',
      body: JSON.stringify({ id, fields })
    })
  }

  // Eliminar un registro usando el parámetro records.
  async delete(id: number): Promise<void> {
    await this.request(
      `?records=${encodeURIComponent(String(id))}`,
      {
        method: 'DELETE'
      }
    )
  }
}
