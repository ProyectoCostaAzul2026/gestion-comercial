// Supabase local para grabar los tutoriales: un solo puerto (54321) con ingreso (/auth/v1), archivos (/storage/v1) y la
// base de prueba detrás de PostgREST (/rest/v1). Los usuarios viven en auth.users de esa base, así que restaurar la base
// restaura también las cuentas. Solo para la máquina que graba: las contraseñas son inventadas y van en claro.
const http = require('http'), crypto = require('crypto'), fs = require('fs'), path = require('path')

const PUERTO = Number(process.env.PUERTO || 54321)
const REST = process.env.REST || 'http://127.0.0.1:54322'
const SECRETO = process.env.JWT_SECRETO || 'solo-para-la-base-local-de-los-tutoriales-2026'
const ARCHIVOS = process.env.ARCHIVOS || path.join(__dirname, 'archivos')
const b64 = x => Buffer.from(x).toString('base64url')
const firmar = datos => {
  const c = `${b64('{"alg":"HS256","typ":"JWT"}')}.${b64(JSON.stringify(datos))}`
  return `${c}.${crypto.createHmac('sha256', SECRETO).update(c).digest('base64url')}`
}
const leer = token => {
  const [a, b, f] = String(token || '').split('.')
  if (!f || crypto.createHmac('sha256', SECRETO).update(`${a}.${b}`).digest('base64url') !== f) return null
  const d = JSON.parse(Buffer.from(b, 'base64url'))
  return d.exp && d.exp < Date.now() / 1000 ? null : d
}
const LEJOS = 4102444800
const ANON = firmar({ role: 'anon', exp: LEJOS }), SERVICIO = firmar({ role: 'service_role', exp: LEJOS })
if (process.argv[2] === 'claves') { console.log(JSON.stringify({ anon: ANON, servicio: SERVICIO, secreto: SECRETO })); process.exit() }

// Usuarios: se leen y se escriben en auth.users con la clave de servicio
async function usuarios(metodo, filtro, cuerpo) {
  const r = await fetch(`${REST}/users${filtro}`, {
    method: metodo, body: cuerpo && JSON.stringify(cuerpo),
    headers: { authorization: `Bearer ${SERVICIO}`, 'accept-profile': 'auth', 'content-profile': 'auth', 'content-type': 'application/json', prefer: 'return=representation' },
  })
  const d = await r.json()
  if (!r.ok) throw Object.assign(new Error(d.message), { codigo: d.code })
  return d
}
const porId = async id => (await usuarios('GET', `?id=eq.${id}`))[0]
const publico = u => ({
  id: u.id, aud: 'authenticated', role: 'authenticated', email: u.email, email_confirmed_at: u.creado, confirmed_at: u.creado, last_sign_in_at: u.ultimo_ingreso,
  app_metadata: { provider: 'email', providers: ['email'], ...u.app }, user_metadata: u.meta || {}, identities: [], created_at: u.creado, updated_at: u.creado,
  factors: (u.factores || []).map(({ secreto: _s, ...f }) => f),
})
const sesion = (u, aal = 'aal1') => {
  const ahora = Math.floor(Date.now() / 1000), dura = 30 * 86400
  return {
    access_token: firmar({ sub: u.id, role: 'authenticated', aud: 'authenticated', email: u.email, aal, session_id: crypto.randomUUID(), iat: ahora, exp: ahora + dura,
      amr: [{ method: 'password', timestamp: ahora }, ...(aal === 'aal2' ? [{ method: 'totp', timestamp: ahora }] : [])] }),
    token_type: 'bearer', expires_in: dura, expires_at: ahora + dura, refresh_token: `${u.id}.${aal}`, user: publico(u),
  }
}

// Código de 6 números (TOTP, RFC 6238), como el de Google Authenticator
const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
function totp(secreto, corrida = 0) {
  const bits = [...secreto].map(c => ABC.indexOf(c).toString(2).padStart(5, '0')).join('')
  const clave = Buffer.from(bits.match(/.{8}/g).map(x => parseInt(x, 2))), n = Buffer.alloc(8)
  n.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30000) + corrida))
  const h = crypto.createHmac('sha1', clave).update(n).digest(), i = h[19] & 15
  return String((h.readUInt32BE(i) & 0x7fffffff) % 1e6).padStart(6, '0')
}

const error = (codigo, msg, extra = 400) => ({ estado: extra, cuerpo: { code: codigo, error_code: codigo, msg, message: msg } })

async function auth(req, ruta, q, cuerpo) {
  const token = (req.headers.authorization || '').replace(/^Bearer /, ''), quien = leer(token)
  if (ruta === '/token' && q.get('grant_type') === 'password') {
    const u = (await usuarios('GET', `?email=eq.${encodeURIComponent(String(cuerpo.email).toLowerCase())}`))[0]
    if (!u || !u.clave || u.clave !== cuerpo.password) return error('invalid_credentials', 'Invalid login credentials')
    if (u.bloqueado) return error('user_banned', 'User is banned')
    return { cuerpo: sesion((await usuarios('PATCH', `?id=eq.${u.id}`, { ultimo_ingreso: new Date().toISOString() }))[0]) }
  }
  if (ruta === '/token') {
    const [id, aal] = String(cuerpo.refresh_token).split('.'), u = await porId(id)
    return u ? { cuerpo: sesion(u, aal) } : error('refresh_token_not_found', 'Invalid Refresh Token')
  }
  if (ruta === '/recover' || ruta === '/logout') return { cuerpo: {} }
  if (ruta === '/settings') return { cuerpo: { external: { email: true }, disable_signup: true } }
  if (ruta.startsWith('/admin/users')) {
    if (quien?.role !== 'service_role') return error('not_admin', 'User not allowed', 403)
    const id = ruta.split('/')[3]
    if (req.method === 'POST') {
      try {
        return { cuerpo: publico((await usuarios('POST', '', { id: crypto.randomUUID(), email: cuerpo.email, clave: cuerpo.password ?? null, meta: cuerpo.user_metadata || {}, app: cuerpo.app_metadata || {} }))[0]) }
      } catch (e) { if (e.codigo === '23505') return error('email_exists', 'A user with this email address has already been registered', 422); throw e }
    }
    const u = await porId(id)
    if (!u) return error('user_not_found', 'User not found', 404)
    if (req.method === 'GET') return { cuerpo: publico(u) }
    if (req.method === 'DELETE') { await usuarios('DELETE', `?id=eq.${id}`); return { cuerpo: {} } }
    const app = { ...u.app, ...cuerpo.app_metadata }
    for (const k of Object.keys(app)) if (app[k] === null) delete app[k]
    return { cuerpo: publico((await usuarios('PATCH', `?id=eq.${id}`, { app, ...(cuerpo.password && { clave: cuerpo.password }), ...(cuerpo.ban_duration && { bloqueado: cuerpo.ban_duration !== 'none' }) }))[0]) }
  }
  if (!quien?.sub) return error('bad_jwt', 'invalid JWT', 401)
  const u = await porId(quien.sub)
  if (!u) return error('user_not_found', 'User from sub claim in JWT does not exist', 403)
  if (ruta === '/user') {
    if (req.method === 'GET') return { cuerpo: publico(u) }
    return { cuerpo: publico((await usuarios('PATCH', `?id=eq.${u.id}`, { ...(cuerpo.password && { clave: cuerpo.password }), ...(cuerpo.data && { meta: { ...u.meta, ...cuerpo.data } }) }))[0]) }
  }
  const f = ruta.match(/^\/factors(?:\/([\w-]+)(?:\/(\w+))?)?$/)
  if (f) {
    const factores = u.factores || [], guardar = x => usuarios('PATCH', `?id=eq.${u.id}`, { factores: x })
    if (req.method === 'POST' && !f[1]) {
      const secreto = [...crypto.randomBytes(32)].map(x => ABC[x & 31]).join(''), ahora = new Date().toISOString()
      const nuevo = { id: crypto.randomUUID(), factor_type: 'totp', friendly_name: cuerpo.friendly_name || '', status: 'unverified', created_at: ahora, updated_at: ahora, secreto }
      await guardar([...factores, nuevo])
      const uri = `otpauth://totp/Costa%20Azul:${encodeURIComponent(u.email)}?secret=${secreto}&issuer=Costa%20Azul`
      let svg = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>'
      try { svg = (() => { const q = require(require.resolve('qrcode-generator', { paths: [path.join(__dirname, '../../..')] }))(0, 'M'); q.addData(uri); q.make(); return q.createSvgTag({ cellSize: 4, margin: 8 }) })() } catch {}
      return { cuerpo: { id: nuevo.id, type: 'totp', friendly_name: nuevo.friendly_name, totp: { qr_code: svg, secret: secreto, uri } } }
    }
    const factor = factores.find(x => x.id === f[1])
    if (!factor) return error('mfa_factor_not_found', 'Factor not found', 404)
    if (req.method === 'DELETE') { await guardar(factores.filter(x => x !== factor)); return { cuerpo: { id: factor.id } } }
    if (f[2] === 'challenge') return { cuerpo: { id: crypto.randomUUID(), type: 'totp', expires_at: Math.floor(Date.now() / 1000) + 300 } }
    if (f[2] === 'verify') {
      if (![-1, 0, 1].some(c => totp(factor.secreto, c) === cuerpo.code)) return error('mfa_verification_failed', 'Invalid TOTP code entered', 422)
      factor.status = 'verified'
      await guardar(factores)
      return { cuerpo: sesion({ ...u, factores }, 'aal2') }
    }
  }
  return error('not_found', `Sin atender: ${req.method} ${ruta}`, 404)
}

const seguro = p => { const f = path.join(ARCHIVOS, decodeURIComponent(p)); if (!f.startsWith(ARCHIVOS + path.sep)) throw new Error('ruta inválida'); return f }
const enviarArchivo = (res, p) => {
  const f = seguro(p)
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end('{}') }
  const tipo = fs.existsSync(f + '.tipo') ? fs.readFileSync(f + '.tipo', 'utf8') : { '.webp': 'image/webp', '.jpg': 'image/jpeg', '.png': 'image/png', '.pdf': 'application/pdf' }[path.extname(f)] || 'application/octet-stream'
  res.writeHead(200, { 'content-type': tipo, 'cache-control': 'max-age=3600', 'access-control-allow-origin': '*' })
  fs.createReadStream(f).pipe(res)
}
async function archivos(req, res, ruta, q, crudo) {
  let m
  if ((m = ruta.match(/^\/object\/public\/(.+)$/))) return enviarArchivo(res, m[1])
  if (req.method === 'GET' && (m = ruta.match(/^\/object\/sign\/(.+)$/))) return leer(q.get('token'))?.url === decodeURIComponent(m[1]) ? enviarArchivo(res, m[1]) : (res.writeHead(400), res.end('{}'))
  const responder = (cuerpo, estado = 200) => { res.writeHead(estado, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify(cuerpo)) }
  if (!leer((req.headers.authorization || '').replace(/^Bearer /, ''))?.role) return responder({ message: 'Sin permiso' }, 403)
  const firma = p => ({ signedURL: `/object/sign/${encodeURI(p)}?token=${firmar({ url: p, exp: LEJOS })}` })
  if ((m = ruta.match(/^\/object\/sign\/([^/]+)\/(.+)$/))) return responder(firma(decodeURIComponent(`${m[1]}/${m[2]}`)))
  if ((m = ruta.match(/^\/object\/sign\/([^/]+)$/))) return responder(JSON.parse(crudo).paths.map(p => ({ path: p, error: null, ...firma(`${m[1]}/${p}`) })))
  if (req.method === 'GET' && (m = ruta.match(/^\/object\/(?:authenticated\/)?(.+)$/))) return enviarArchivo(res, m[1])
  if (req.method === 'DELETE' && (m = ruta.match(/^\/object\/([^/]+)$/))) {
    const { prefixes } = JSON.parse(crudo)
    for (const p of prefixes) for (const s of ['', '.tipo']) fs.rmSync(seguro(`${m[1]}/${p}`) + s, { force: true })
    return responder(prefixes.map(name => ({ name })))
  }
  if ((m = ruta.match(/^\/object\/(.+)$/))) {
    const f = seguro(m[1]); let datos = crudo, tipo = req.headers['content-type'] || ''
    const lim = tipo.match(/boundary=(.+)$/)
    if (lim) {
      const forma = await new Response(crudo, { headers: { 'content-type': tipo } }).formData()
      const pieza = [...forma.values()].find(v => typeof v !== 'string')
      datos = Buffer.from(await pieza.arrayBuffer()); tipo = pieza.type
    }
    fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, datos); fs.writeFileSync(f + '.tipo', tipo)
    return responder({ Key: m[1], Id: crypto.randomUUID() })
  }
  responder({ message: 'Sin atender' }, 404)
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x'), trozos = []
  for await (const t of req) trozos.push(t)
  const crudo = Buffer.concat(trozos)
  if (req.method === 'OPTIONS') {
    res.writeHead(204, { 'access-control-allow-origin': '*', 'access-control-allow-headers': req.headers['access-control-request-headers'] || '*', 'access-control-allow-methods': '*', 'access-control-max-age': '86400' })
    return res.end()
  }
  try {
    if (url.pathname.startsWith('/rest/v1')) {
      const h = {}
      for (const k of ['authorization', 'accept', 'accept-profile', 'content-profile', 'content-type', 'prefer', 'range', 'range-unit']) if (req.headers[k]) h[k] = req.headers[k]
      // Una clave pública o de servicio nueva (sb_...) no es un JWT: se cambia por el rol que representa
      const t = (h.authorization || '').replace(/^Bearer /, '')
      if (!leer(t)) h.authorization = `Bearer ${ANON}`
      if (h['accept-profile'] === 'auth' || h['content-profile'] === 'auth') { res.writeHead(406); return res.end('{}') }
      const r = await fetch(REST + url.pathname.slice(8) + url.search, { method: req.method, headers: h, body: ['GET', 'HEAD'].includes(req.method) ? undefined : crudo })
      const salida = { 'access-control-allow-origin': '*', 'access-control-expose-headers': '*' }
      for (const k of ['content-type', 'content-range', 'preference-applied', 'location']) if (r.headers.get(k)) salida[k] = r.headers.get(k)
      if (r.status >= 400) console.log(r.status, req.method, url.pathname)
      res.writeHead(r.status, salida)
      return res.end([204, 304].includes(r.status) ? undefined : Buffer.from(await r.arrayBuffer()))
    }
    if (url.pathname.startsWith('/storage/v1')) return await archivos(req, res, url.pathname.slice(11), url.searchParams, crudo)
    if (url.pathname.startsWith('/auth/v1')) {
      const r = await auth(req, url.pathname.slice(8), url.searchParams, crudo.length ? JSON.parse(crudo) : {})
      res.writeHead(r.estado || 200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' })
      return res.end(JSON.stringify(r.cuerpo))
    }
    res.writeHead(404); res.end()
  } catch (e) {
    console.log('falla', req.method, url.pathname, e.message)
    res.writeHead(500, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); res.end(JSON.stringify({ message: e.message }))
  }
}).listen(PUERTO, '127.0.0.1', () => console.log('pasarela en', PUERTO))
