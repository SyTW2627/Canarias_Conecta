/**
 * Proyecto: Canarias Conecta
 * Integrantes: Estela Fernandez Trujillo, Airam Prieto Gonzalez, Sergio Gonzalez Sanchez
 * Funcion: Tests de la inscripcion y la lista de espera desde el detalle de una oferta.
 */
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import OfertaDetalle from '../pages/OfertaDetalle.tsx'
import { OFERTANTE, VOLUNTARIO, oferta, simularApi, turno } from './api.ts'

function abrir(datos: ReturnType<typeof oferta>, usuario = VOLUNTARIO) {
  render(<OfertaDetalle ofertaId={datos.id} usuario={usuario} onCerrarSesion={() => {}} />)
}

describe('OfertaDetalle', () => {
  it('preselecciona solo los turnos con plaza', async () => {
    const datos = oferta([turno('lleno', 2, 0), turno('libre', 4, 1)])
    simularApi({ [`GET /api/ofertas/${datos.id}`]: { body: datos } })
    abrir(datos)

    const casillas = await screen.findAllByRole('checkbox', { name: 'Seleccionar' })
    expect(casillas[0]).not.toBeChecked()
    expect(casillas[1]).toBeChecked()
    expect(screen.getByRole('button', { name: 'Inscribirme' })).toBeInTheDocument()
  })

  it('envía la inscripción con los turnos elegidos', async () => {
    const datos = oferta([turno('t1', 2, 2)])
    const llamadas = simularApi({
      [`GET /api/ofertas/${datos.id}`]: { body: datos },
      'POST /api/inscripciones': { status: 201, body: { id: 'i1', estado: 'pendiente' } },
    })
    abrir(datos)

    await userEvent.click(await screen.findByRole('button', { name: 'Inscribirme' }))

    expect(await screen.findByText('Solicitud enviada correctamente')).toBeInTheDocument()
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
      ofertaId: datos.id,
      turnoIds: ['t1'],
      listaEspera: false,
    })
  })

  it('en una oferta completa ofrece la lista de espera y la pide al servidor', async () => {
    const datos = oferta([turno('t1', 2, 0)])
    const llamadas = simularApi({
      [`GET /api/ofertas/${datos.id}`]: { body: datos },
      'POST /api/inscripciones': { status: 201, body: { id: 'i1', estado: 'en_espera' } },
    })
    abrir(datos)

    expect(await screen.findByText(/Esta oferta está completa/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Apuntarme a la lista de espera' }))

    expect(await screen.findByText(/Te has apuntado a la lista de espera/)).toBeInTheDocument()
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({ listaEspera: true })
  })

  it('muestra el mensaje del servidor si la inscripción falla', async () => {
    const datos = oferta([turno('t1', 2, 1)])
    simularApi({
      [`GET /api/ofertas/${datos.id}`]: { body: datos },
      'POST /api/inscripciones': { status: 409, body: { message: 'Ya estás inscrito en esta oferta' } },
    })
    abrir(datos)

    await userEvent.click(await screen.findByRole('button', { name: 'Inscribirme' }))
    expect(await screen.findByText('Ya estás inscrito en esta oferta')).toBeInTheDocument()
  })

  it('un ofertante ve la oferta pero no puede inscribirse', async () => {
    const datos = oferta([turno('t1', 2, 1)])
    simularApi({ [`GET /api/ofertas/${datos.id}`]: { body: datos } })
    abrir(datos, OFERTANTE)

    expect(await screen.findByRole('heading', { name: datos.titulo })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Inscribirme' })).not.toBeInTheDocument()
  })

  it('muestra el error del servidor si la oferta no se puede cargar', async () => {
    simularApi({ 'GET /api/ofertas/no-existe': { status: 404, body: { message: 'Oferta no encontrada' } } })
    render(<OfertaDetalle ofertaId="no-existe" usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)

    expect(await screen.findByText('Oferta no encontrada')).toBeInTheDocument()
  })

  it('usa un mensaje por defecto si la carga falla sin explicación', async () => {
    simularApi({ 'GET /api/ofertas/rota': { status: 500, body: {} } })
    render(<OfertaDetalle ofertaId="rota" usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)

    expect(await screen.findByText('No se pudo cargar la oferta')).toBeInTheDocument()
  })

  it('avisa si no hay conexión con el servidor', async () => {
    simularApi({
      'GET /api/ofertas/sin-red': () => {
        throw new Error('sin red')
      },
    })
    render(<OfertaDetalle ofertaId="sin-red" usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)

    expect(await screen.findByText('No se pudo conectar con el servidor')).toBeInTheDocument()
  })

  it('permite marcar y desmarcar turnos antes de inscribirse', async () => {
    const datos = oferta([turno('t1', 2, 1), turno('t2', 4, 1)])
    const llamadas = simularApi({
      [`GET /api/ofertas/${datos.id}`]: { body: datos },
      'POST /api/inscripciones': { status: 201, body: { id: 'i1', estado: 'pendiente' } },
    })
    abrir(datos)

    const casillas = await screen.findAllByRole('checkbox', { name: 'Seleccionar' })
    await userEvent.click(casillas[0])
    expect(casillas[0]).not.toBeChecked()
    await userEvent.click(casillas[0])
    expect(casillas[0]).toBeChecked()
    await userEvent.click(casillas[1])
    await userEvent.click(screen.getByRole('button', { name: 'Inscribirme' }))

    expect(await screen.findByText('Solicitud enviada correctamente')).toBeInTheDocument()
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toMatchObject({ turnoIds: ['t1'] })
  })
})

describe('OfertaDetalle: casos particulares', () => {
  it('muestra imagen, edad mínima y requisitos de una oferta online', async () => {
    const datos = oferta([turno('t1', 2, 2)], {
      imagenes: ['/uploads/playa.png'],
      edadMinima: 16,
      requisitos: 'Traer guantes',
      modalidad: 'online',
      ubicacion: undefined,
    })
    simularApi({ [`GET /api/ofertas/${datos.id}`]: { body: datos } })
    abrir(datos)

    expect(await screen.findByRole('img', { name: datos.titulo })).toHaveAttribute('src', '/uploads/playa.png')
    expect(screen.getByText('16 años')).toBeInTheDocument()
    expect(screen.getByText('Traer guantes')).toBeInTheDocument()
    expect(screen.queryByText('Ubicación')).not.toBeInTheDocument()
  })

  it('sin turnos próximos no ofrece inscribirse', async () => {
    const datos = oferta([turno('pasado', -3, 2)])
    simularApi({ [`GET /api/ofertas/${datos.id}`]: { body: datos } })
    abrir(datos)

    expect(await screen.findByRole('heading', { name: datos.titulo })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Inscribirme' })).not.toBeInTheDocument()
  })

  it('muestra el motivo, o un mensaje por defecto, si la inscripción falla', async () => {
    const datos = oferta([turno('t1', 2, 2)])
    let respuesta: { status: number; body: unknown } = { status: 409, body: { message: 'Ya estás inscrito' } }
    simularApi({
      [`GET /api/ofertas/${datos.id}`]: { body: datos },
      'POST /api/inscripciones': () => respuesta,
    })
    abrir(datos)

    await userEvent.click(await screen.findByRole('button', { name: 'Inscribirme' }))
    expect(await screen.findByText('Ya estás inscrito')).toBeInTheDocument()

    respuesta = { status: 500, body: {} }
    await userEvent.click(screen.getByRole('button', { name: 'Inscribirme' }))
    expect(await screen.findByText('No se pudo completar la inscripción')).toBeInTheDocument()
  })

  it('usa el mensaje por defecto si la inscripción falla con algo que no es un error', async () => {
    const datos = oferta([turno('t1', 2, 2)])
    simularApi({ [`GET /api/ofertas/${datos.id}`]: { body: datos } })
    const simulado = fetch as unknown as (url: string, opciones?: RequestInit) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn((url: string, opciones: RequestInit = {}) =>
      opciones.method === 'POST' ? Promise.reject('sin red') : simulado(url, opciones),
    ))
    localStorage.setItem('token', 'tok')
    abrir(datos)

    await userEvent.click(await screen.findByRole('button', { name: 'Inscribirme' }))
    expect(await screen.findByText('No se pudo completar la inscripción')).toBeInTheDocument()
  })

  it('no muestra errores si se sale antes de que responda', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit = {}) =>
      new Promise((_resolver, rechazar) => {
        signal?.addEventListener('abort', () => rechazar(new DOMException('Cancelada', 'AbortError')))
      }),
    ))
    const { unmount } = render(<OfertaDetalle ofertaId="of1" usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)
    expect(screen.getByText('Cargando la oferta...')).toBeInTheDocument()
    unmount()
    await act(async () => {})
  })
})
