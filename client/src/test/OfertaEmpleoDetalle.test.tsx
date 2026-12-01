/**
 * Proyecto: Canarias Conecta
 * Integrantes: Estela Fernandez Trujillo, Airam Prieto Gonzalez, Sergio Gonzalez Sanchez
 * Funcion: Tests del detalle de una oferta de empleo: postularse (voluntario) y revisar candidaturas (entidad).
 */
import { act, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import OfertaEmpleoDetalle from '../pages/OfertaEmpleoDetalle.tsx'
import type { CandidaturaRecibida, OfertaEmpleo } from '../empleo.ts'
import { OFERTANTE, VOLUNTARIO, dia, simularApi } from './api.ts'

const OFERTA: OfertaEmpleo = {
  id: 'e1',
  titulo: 'Educador/a social',
  descripcion: 'Apoyo a familias',
  organizacion: 'Asociación',
  categorias: [{ id: 'c1', nombre: 'Educación', slug: 'educacion' }],
  tipoContrato: 'indefinido',
  jornada: 'completa',
  modalidad: 'presencial',
  ubicacion: { isla: 'gran_canaria', municipio: 'Telde' },
  salario: null,
  requisitos: 'Grado en Educación Social',
  vacantes: 1,
  fechaLimite: '2026-12-15T00:00:00.000Z',
  fechaPublicacion: dia(-1),
  abierta: true,
}

const sinSesion = () => {}

function renderDetalle(usuario = VOLUNTARIO) {
  render(<OfertaEmpleoDetalle ofertaId="e1" usuario={usuario} onCerrarSesion={sinSesion} />)
}

describe('OfertaEmpleoDetalle (voluntario)', () => {
  it('muestra la oferta y envia la candidatura con el mensaje', async () => {
    const llamadas = simularApi({
      'GET /api/empleo/e1': { body: OFERTA },
      'GET /api/empleo/candidaturas/mias': { body: [] },
      'POST /api/empleo/e1/candidaturas': { status: 201, body: { id: 'c1', estado: 'pendiente' } },
    })
    renderDetalle()

    expect(await screen.findByRole('heading', { name: 'Educador/a social' })).toBeInTheDocument()
    expect(screen.getByText('Indefinido')).toBeInTheDocument()
    expect(screen.getByText('Telde, Gran Canaria')).toBeInTheDocument()
    expect(screen.getByText('Hasta el 15 de diciembre de 2026')).toBeInTheDocument()
    expect(screen.getByText('Grado en Educación Social')).toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Mensaje para la entidad (opcional)'), 'Me encanta')
    await userEvent.click(screen.getByRole('button', { name: 'Postularme' }))

    expect(await screen.findByText(/Candidatura enviada/)).toBeInTheDocument()
    expect(screen.getByText('En revisión')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Postularme' })).not.toBeInTheDocument()
    expect(llamadas).toContainEqual({
      metodo: 'POST',
      ruta: '/api/empleo/e1/candidaturas',
      cuerpo: { mensaje: 'Me encanta' },
    })
  })

  it('si ya se postulo muestra el estado en lugar del formulario', async () => {
    simularApi({
      'GET /api/empleo/e1': { body: OFERTA },
      'GET /api/empleo/candidaturas/mias': {
        body: [{ id: 'c1', ofertaId: 'e1', estado: 'preseleccionada', fechaCandidatura: '2026-11-20T10:00:00.000Z' }],
      },
    })
    renderDetalle()

    expect(await screen.findByText('Preseleccionada')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Postularme' })).not.toBeInTheDocument()
  })

  it('una candidatura retirada permite volver a postularse', async () => {
    simularApi({
      'GET /api/empleo/e1': { body: OFERTA },
      'GET /api/empleo/candidaturas/mias': {
        body: [{ id: 'c1', ofertaId: 'e1', estado: 'retirada', fechaCandidatura: '2026-11-20T10:00:00.000Z' }],
      },
    })
    renderDetalle()

    expect(await screen.findByRole('button', { name: 'Postularme' })).toBeInTheDocument()
  })

  it('fuera de plazo no deja postularse', async () => {
    simularApi({
      'GET /api/empleo/e1': { body: { ...OFERTA, abierta: false } },
      'GET /api/empleo/candidaturas/mias': { body: [] },
    })
    renderDetalle()

    expect(await screen.findByText('El plazo para presentar candidaturas ha terminado.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Postularme' })).not.toBeInTheDocument()
  })

  it('muestra el error del servidor si la oferta no existe', async () => {
    simularApi({
      'GET /api/empleo/e1': { status: 404, body: { message: 'La oferta de empleo no existe o ya no está disponible' } },
      'GET /api/empleo/candidaturas/mias': { body: [] },
    })
    renderDetalle()

    expect(
      await screen.findByText('La oferta de empleo no existe o ya no está disponible'),
    ).toBeInTheDocument()
  })
})

describe('OfertaEmpleoDetalle (entidad)', () => {
  function recibida(datos: Partial<CandidaturaRecibida> = {}): CandidaturaRecibida {
    return {
      id: 'c1',
      estado: 'pendiente',
      mensaje: 'Llevo dos años de voluntaria',
      fechaCandidatura: '2026-11-20T10:00:00.000Z',
      fechaResolucion: null,
      candidato: {
        id: 'v1',
        nombre: 'Laura',
        avatarUrl: null,
        isla: 'tenerife',
        municipio: 'La Laguna',
        biografia: null,
        intereses: [],
        habilidades: ['Primeros auxilios'],
        idiomas: ['Inglés'],
        acreditaciones: [{ nombre: 'Monitor de ocio', fechaObtencion: '2025-01-01T00:00:00.000Z' }],
        estadisticas: { horasTotales: 42, colaboraciones: 9, valoracionMedia: 4.75, numValoraciones: 4 },
        email: null,
        telefono: null,
      },
      ...datos,
    }
  }

  const propia = (candidaturas: CandidaturaRecibida[]) => ({
    'GET /api/empleo/e1/candidaturas': {
      body: { oferta: { ...OFERTA, estado: 'publicada', candidaturas: 1, candidaturasPendientes: 1 }, candidaturas },
    },
  })

  it('muestra cada candidato con su trayectoria de voluntariado y preselecciona', async () => {
    const llamadas = simularApi({
      ...propia([recibida()]),
      'PATCH /api/empleo/candidaturas/c1': { body: { id: 'c1', estado: 'preseleccionada' } },
    })
    renderDetalle(OFERTANTE)

    const tarjeta = (await screen.findByRole('heading', { name: 'Laura' })).closest('li')!
    const trayectoria = within(tarjeta).getByRole('list', { name: 'Trayectoria de voluntariado' })
    expect(trayectoria).toHaveTextContent('42 h de voluntariado')
    expect(trayectoria).toHaveTextContent('9 colaboraciones')
    expect(trayectoria).toHaveTextContent('4,8 / 5 en 4 valoraciones')
    expect(within(tarjeta).getByText('Llevo dos años de voluntaria')).toBeInTheDocument()
    expect(within(tarjeta).getByText('Monitor de ocio')).toBeInTheDocument()
    // Sin preseleccionar no se ve el contacto
    expect(within(tarjeta).queryByText('Email')).not.toBeInTheDocument()

    await userEvent.click(within(tarjeta).getByRole('button', { name: 'Preseleccionar' }))

    expect(llamadas).toContainEqual({
      metodo: 'PATCH',
      ruta: '/api/empleo/candidaturas/c1',
      cuerpo: { estado: 'preseleccionada' },
    })
  })

  it('una preseleccionada muestra el contacto y solo se puede descartar', async () => {
    simularApi(
      propia([
        recibida({
          estado: 'preseleccionada',
          candidato: { ...recibida().candidato, email: 'laura@ejemplo.com', telefono: '600000000' },
        }),
      ]),
    )
    renderDetalle(OFERTANTE)

    const tarjeta = (await screen.findByRole('heading', { name: 'Laura' })).closest('li')!
    expect(within(tarjeta).getByRole('link', { name: 'laura@ejemplo.com' })).toHaveAttribute(
      'href',
      'mailto:laura@ejemplo.com',
    )
    expect(within(tarjeta).getByText('600000000')).toBeInTheDocument()
    expect(within(tarjeta).queryByRole('button', { name: 'Preseleccionar' })).not.toBeInTheDocument()
    expect(within(tarjeta).getByRole('button', { name: 'Descartar' })).toBeInTheDocument()
  })

  it('sin candidaturas lo indica', async () => {
    simularApi(propia([]))
    renderDetalle(OFERTANTE)

    expect(await screen.findByText('Todavía no ha llegado ninguna candidatura.')).toBeInTheDocument()
  })

  it('si la oferta es de otra entidad la muestra sin candidaturas', async () => {
    simularApi({
      'GET /api/empleo/e1/candidaturas': { status: 404, body: { message: 'La oferta de empleo no existe o no es tuya' } },
      'GET /api/empleo/e1': { body: OFERTA },
    })
    renderDetalle(OFERTANTE)

    expect(await screen.findByRole('heading', { name: 'Educador/a social' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: /Candidaturas/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Postularme' })).not.toBeInTheDocument()
  })
})

describe('OfertaEmpleoDetalle: casos limite', () => {
  function recibida(datos: Partial<CandidaturaRecibida> = {}): CandidaturaRecibida {
    return {
      id: 'c1',
      estado: 'pendiente',
      mensaje: null,
      fechaCandidatura: '2026-11-20T10:00:00.000Z',
      fechaResolucion: null,
      candidato: {
        id: 'v1',
        nombre: 'Laura',
        avatarUrl: null,
        isla: null,
        municipio: null,
        biografia: null,
        intereses: [],
        habilidades: [],
        idiomas: [],
        acreditaciones: [],
        estadisticas: { horasTotales: 0, colaboraciones: 0, valoracionMedia: 0, numValoraciones: 0 },
        email: null,
        telefono: null,
      },
      ...datos,
    }
  }

  const propia = (candidaturas: CandidaturaRecibida[], estado = 'publicada') => ({
    'GET /api/empleo/e1/candidaturas': {
      body: { oferta: { ...OFERTA, estado, candidaturas: 1, candidaturasPendientes: 1 }, candidaturas },
    },
  })

  it('una oferta online sin categorias, plazo ni requisitos; sin mensaje no lo envia', async () => {
    const llamadas = simularApi({
      'GET /api/empleo/e1': {
        body: {
          ...OFERTA,
          categorias: [],
          modalidad: 'online',
          ubicacion: null,
          salario: '20.000 € brutos/año',
          requisitos: null,
          fechaLimite: null,
        },
      },
      // Si fallan sus candidaturas, se trata como si no tuviera ninguna
      'GET /api/empleo/candidaturas/mias': { status: 500, body: {} },
      'POST /api/empleo/e1/candidaturas': { status: 201, body: { id: 'c1', estado: 'pendiente' } },
    })
    renderDetalle()

    expect(await screen.findByText('Online')).toBeInTheDocument()
    expect(screen.getByText('Abierto')).toBeInTheDocument()
    expect(screen.getByText('20.000 € brutos/año')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Requisitos' })).not.toBeInTheDocument()
    expect(screen.queryByText('Educación')).not.toBeInTheDocument()

    await userEvent.type(screen.getByLabelText('Mensaje para la entidad (opcional)'), '   ')
    await userEvent.click(screen.getByRole('button', { name: 'Postularme' }))

    expect(await screen.findByText(/Candidatura enviada/)).toBeInTheDocument()
    expect(llamadas).toContainEqual({ metodo: 'POST', ruta: '/api/empleo/e1/candidaturas', cuerpo: {} })
  })

  it('avisa si no se puede enviar la candidatura', async () => {
    simularApi({
      'GET /api/empleo/e1': { body: OFERTA },
      'GET /api/empleo/candidaturas/mias': { body: [] },
      'POST /api/empleo/e1/candidaturas': { status: 409, body: { message: 'Ya te has postulado a esta oferta' } },
    })
    renderDetalle()

    await userEvent.click(await screen.findByRole('button', { name: 'Postularme' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Ya te has postulado a esta oferta')
    expect(screen.getByRole('button', { name: 'Postularme' })).toBeEnabled()
  })

  it('la entidad ve el error si falla la carga de su oferta', async () => {
    simularApi({ 'GET /api/empleo/e1/candidaturas': { status: 500, body: { message: 'No se pudieron cargar las candidaturas' } } })
    renderDetalle(OFERTANTE)

    expect(await screen.findByText('No se pudieron cargar las candidaturas')).toBeInTheDocument()
  })

  it('si no es suya y tampoco esta publicada muestra el error', async () => {
    simularApi({
      'GET /api/empleo/e1/candidaturas': { status: 404, body: { message: 'La oferta de empleo no existe o no es tuya' } },
      'GET /api/empleo/e1': { status: 404, body: { message: 'La oferta de empleo no existe o ya no está disponible' } },
    })
    renderDetalle(OFERTANTE)

    expect(await screen.findByText('La oferta de empleo no existe o ya no está disponible')).toBeInTheDocument()
  })

  it('un perfil sin ubicacion ni valoraciones, con biografia e intereses, en una oferta cerrada', async () => {
    simularApi(
      propia(
        [
          recibida({
            candidato: {
              ...recibida().candidato,
              biografia: 'Me gusta ayudar',
              intereses: [{ id: 'c1', nombre: 'Educación' }],
            },
          }),
          recibida({
            id: 'c2',
            estado: 'descartada',
            candidato: { ...recibida().candidato, id: 'v2', nombre: 'Pedro', isla: 'lanzarote' },
          }),
        ],
        'cerrada',
      ),
    )
    renderDetalle(OFERTANTE)

    const laura = (await screen.findByRole('heading', { name: 'Laura' })).closest('li')!
    expect(screen.getByText('Esta oferta está cerrada: ya no admite candidaturas.')).toBeInTheDocument()
    expect(within(laura).getByText(/Sin ubicación/)).toBeInTheDocument()
    expect(within(laura).getByText('Sin valoraciones')).toBeInTheDocument()
    expect(within(laura).getByText('Me gusta ayudar')).toBeInTheDocument()
    expect(within(laura).getByText('Educación')).toBeInTheDocument()
    expect(within(laura).queryByText('Habilidades')).not.toBeInTheDocument()

    const pedro = screen.getByRole('heading', { name: 'Pedro' }).closest('li')!
    expect(within(pedro).getByText(/^Lanzarote/)).toBeInTheDocument()
    // Una descartada ya no tiene acciones
    expect(within(pedro).queryByRole('button')).not.toBeInTheDocument()
  })

  it('no descarta sin confirmar y avisa si falla la decision', async () => {
    const llamadas = simularApi({
      ...propia([recibida()]),
      'PATCH /api/empleo/candidaturas/c1': {
        status: 409,
        body: { message: 'Esta candidatura ya no se puede cambiar a ese estado' },
      },
    })
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true)
    renderDetalle(OFERTANTE)

    await userEvent.click(await screen.findByRole('button', { name: 'Descartar' }))
    expect(llamadas.some((llamada) => llamada.metodo === 'PATCH')).toBe(false)

    await userEvent.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(confirmar).toHaveBeenCalledWith('¿Descartar esta candidatura?')
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta candidatura ya no se puede cambiar a ese estado')
  })
})

// fetch cuyas respuestas se dan a mano, en el orden en que se piden
function fetchManual() {
  const pendientes: Array<{ url: string; responder: (status: number, body: unknown) => void }> = []
  vi.stubGlobal('fetch', vi.fn((url: string) => new Promise<Response>((resolver) => {
    pendientes.push({
      url,
      responder: (status, body) => resolver(Response.json(body, { status })),
    })
  })))
  return pendientes
}

describe('OfertaEmpleoDetalle: respuestas tardías y datos desconocidos', () => {
  it('muestra el contrato y la jornada tal cual si no los conoce y avisa sin conexión', async () => {
    simularApi({
      'GET /api/empleo/e1': { body: { ...OFERTA, tipoContrato: 'beca', jornada: 'flexible' } },
      'GET /api/empleo/candidaturas/mias': { body: [] },
    })
    const { unmount } = render(<OfertaEmpleoDetalle ofertaId="e1" usuario={VOLUNTARIO} onCerrarSesion={sinSesion} />)
    expect(await screen.findByText('beca')).toBeInTheDocument()
    expect(screen.getByText('flexible')).toBeInTheDocument()
    unmount()

    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    renderDetalle()
    expect(await screen.findByText('No se pudo conectar con el servidor')).toBeInTheDocument()
  })

  it.each([
    ['responde', 200],
    ['falla', 500],
  ])('el voluntario ignora la oferta si sale antes de que %s', async (_caso, status) => {
    const pendientes = fetchManual()
    const { unmount } = render(<OfertaEmpleoDetalle ofertaId="e1" usuario={VOLUNTARIO} onCerrarSesion={sinSesion} />)
    unmount()

    await act(async () => {
      for (const { url, responder } of pendientes) responder(status, url.endsWith('mias') ? [] : OFERTA)
    })
    expect(pendientes).toHaveLength(2)
  })

  it.each([
    ['su oferta responde', [[200, { oferta: OFERTA, candidaturas: [] }]]],
    ['su oferta falla', [[500, {}]]],
    ['la oferta publica responde', [[404, {}], [200, OFERTA]]],
    ['la oferta publica falla', [[404, {}], [500, {}]]],
  ] as const)('la entidad ignora la respuesta si sale antes de que %s', async (_caso, respuestas) => {
    const pendientes = fetchManual()
    const { unmount } = render(<OfertaEmpleoDetalle ofertaId="e1" usuario={OFERTANTE} onCerrarSesion={sinSesion} />)

    const delEmpleo = () => pendientes.filter(({ url }) => url.startsWith('/api/empleo'))
    for (const [indice, [status, body]] of respuestas.entries()) {
      if (indice === respuestas.length - 1) unmount()
      await act(async () => delEmpleo()[indice].responder(status, body))
    }
    expect(delEmpleo()).toHaveLength(respuestas.length)
    expect(screen.queryByRole('heading', { name: 'Educador/a social' })).not.toBeInTheDocument()
  })

  it('muestra la isla del candidato tal cual si no la conoce', async () => {
    simularApi({
      'GET /api/empleo/e1/candidaturas': {
        body: {
          oferta: { ...OFERTA, estado: 'publicada', candidaturas: 1, candidaturasPendientes: 1 },
          candidaturas: [{
            id: 'c1',
            estado: 'pendiente',
            mensaje: null,
            fechaCandidatura: '2026-11-20T10:00:00.000Z',
            fechaResolucion: null,
            candidato: {
              id: 'v1', nombre: 'Laura', avatarUrl: null, isla: 'atlantida', municipio: null, biografia: null,
              intereses: [], habilidades: [], idiomas: [], acreditaciones: [],
              estadisticas: { horasTotales: 0, colaboraciones: 0, valoracionMedia: 0, numValoraciones: 0 },
              email: null, telefono: null,
            },
          }],
        },
      },
    })
    renderDetalle(OFERTANTE)

    expect(await screen.findByText(/^atlantida · Se postuló/)).toBeInTheDocument()
  })
})
