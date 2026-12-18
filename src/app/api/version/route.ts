// Marca de la versión publicada del sistema. La app abierta la compara con la suya para ofrecer actualizar.
// No dice nada del negocio ni de quien pregunta.
export const dynamic = 'force-dynamic'

export function GET() {
  return Response.json({ version: process.env.VERSION_APP ?? '' }, { headers: { 'Cache-Control': 'no-store' } })
}
