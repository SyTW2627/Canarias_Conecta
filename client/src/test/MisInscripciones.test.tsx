/**
 * Proyecto: Canarias Conecta
 * Integrantes: Estela Fernandez Trujillo, Airam Prieto Gonzalez, Sergio Gonzalez Sanchez
 * Funcion: Tests de la pantalla Mis inscripciones: estados, lista de espera y cancelacion.
 */
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import MisInscripciones from '../pages/MisInscripciones.tsx'
import { VOLUNTARIO, dia, simularApi } from './api.ts'

type Datos = Record<string, unknown>

function inscripcion(datos: Datos = {}) {
  return {
    id: 'i1',
    ofertaId: 'of1',
    titulo: 'Limpieza de playa',
    organizador: 'Asociación',
    fecha: dia(10),
    horas: 3,
    estado: 'aceptada',
    inicio: dia(10),
    puedeCancelar: true,
    cancelacionTardia: false,
    posicionEspera: null,
    motivoRechazo: null,
    valoracion: null,
    ...datos,
  }
}

function abrir() {
  render(<MisInscripciones usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)
}

describe('MisInscripciones', () => {
  it('muestra la valoración recibida con palmeras', async () => {
    simularApi({
      'GET /api/inscripciones/mias': {
        body: [inscripcion({
          estado: 'completada',
          valoracion: { puntuacion: 4, comentario: 'Gran voluntario' },
        })],
      },
    })
    abrir()

    expect(await screen.findByLabelText('4 de 5 palmeras')).toBeInTheDocument()
    expect(screen.getByText('“Gran voluntario”')).toBeInTheDocument()
  })

  it('invita a buscar oportunidades si no hay inscripciones', async () => {
    simularApi({ 'GET /api/inscripciones/mias': { body: [] } })
    abrir()
    expect(await screen.findByText('Aún no tienes inscripciones')).toBeInTheDocument()
  })

  it('muestra el puesto en la lista de espera', async () => {
    simularApi({
      'GET /api/inscripciones/mias': { body: [inscripcion({ estado: 'en_espera', posicionEspera: 2 })] },
    })
    abrir()
    expect(await screen.findByText('En lista de espera')).toBeInTheDocument()
    expect(screen.getByText(/Puesto 2 en la lista de espera/)).toBeInTheDocument()
  })

  it('marca las cancelaciones tardías y no deja volver a cancelarlas', async () => {
    simularApi({
      'GET /api/inscripciones/mias': {
        body: [inscripcion({ estado: 'cancelada', cancelacionTardia: true, puedeCancelar: false })],
      },
    })
    abrir()
    expect(await screen.findByText('Cancelada (tardía)')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar inscripción' })).not.toBeInTheDocument()
  })

  it('pide confirmación y cancela con tiempo de sobra', async () => {
    let cancelada = false
    const llamadas = simularApi({
      'GET /api/inscripciones/mias': () => ({
        body: [inscripcion(cancelada ? { estado: 'cancelada', puedeCancelar: false } : {})],
      }),
      'PATCH /api/inscripciones/i1/cancelar': () => {
        cancelada = true
        return { body: { id: 'i1', estado: 'cancelada', cancelacionTardia: false } }
      },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar inscripción' }))
    expect(screen.getByText(/Tu plaza quedará libre para otra persona/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Sí, cancelar' }))

    expect(await screen.findByText('Cancelada')).toBeInTheDocument()
    expect(llamadas.some((l) => l.metodo === 'PATCH' && l.ruta === '/api/inscripciones/i1/cancelar')).toBe(true)
  })

  it('avisa de cancelación tardía si quedan menos de 48 h', async () => {
    const enUnDia = new Date(Date.now() + 24 * 3600 * 1000).toISOString()
    simularApi({ 'GET /api/inscripciones/mias': { body: [inscripcion({ inicio: enUnDia })] } })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar inscripción' }))
    expect(screen.getByText(/Quedan menos de 48 h/)).toBeInTheDocument()
  })

  it('"Volver" cierra la confirmación sin cancelar', async () => {
    const llamadas = simularApi({ 'GET /api/inscripciones/mias': { body: [inscripcion()] } })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar inscripción' }))
    await userEvent.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.queryByRole('button', { name: 'Sí, cancelar' })).not.toBeInTheDocument()
    expect(llamadas.some((l) => l.metodo === 'PATCH')).toBe(false)
  })

  it('agrupa las inscripciones sin fecha y muestra el motivo del rechazo', async () => {
    simularApi({
      'GET /api/inscripciones/mias': {
        body: [inscripcion({
          fecha: null,
          estado: 'rechazada',
          motivoRechazo: 'Se cubrieron todas las plazas',
          puedeCancelar: false,
        })],
      },
    })
    abrir()

    expect(await screen.findByRole('heading', { name: 'Fecha pendiente' })).toBeInTheDocument()
    expect(screen.getByLabelText('Fecha pendiente')).toBeInTheDocument()
    expect(screen.getByText('Motivo del rechazo: Se cubrieron todas las plazas')).toBeInTheDocument()
  })

  it('muestra el error devuelto si no se puede cancelar una inscripción', async () => {
    simularApi({
      'GET /api/inscripciones/mias': { body: [inscripcion()] },
      'PATCH /api/inscripciones/i1/cancelar': { status: 409, body: {} },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar inscripción' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, cancelar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cancelar la inscripción')
  })

  it('muestra el error por defecto si no se pueden cargar las inscripciones', async () => {
    simularApi({ 'GET /api/inscripciones/mias': { status: 500, body: {} } })
    render(<MisInscripciones usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las inscripciones')
  })
})

describe('MisInscripciones: casos particulares', () => {
  it('ordena los meses del más reciente al más antiguo con las inscripciones sin fecha al final', async () => {
    simularApi({
      'GET /api/inscripciones/mias': {
        body: [
          inscripcion({ id: 'a', titulo: 'Sin fecha A', fecha: null, inicio: null }),
          inscripcion({ id: 'b', titulo: 'Antigua', fecha: '2026-01-10T00:00:00.000Z' }),
          inscripcion({ id: 'c', titulo: 'Sin fecha B', fecha: null, inicio: null }),
          inscripcion({ id: 'd', titulo: 'Reciente', fecha: '2026-06-10T00:00:00.000Z' }),
        ],
      },
    })
    abrir()

    await screen.findByText('Reciente')
    const titulos = screen.getAllByRole('heading', { level: 3 }).map((h) => h.textContent)
    expect(titulos.indexOf('Reciente')).toBeLessThan(titulos.indexOf('Antigua'))
    expect(titulos.indexOf('Antigua')).toBeLessThan(titulos.indexOf('Sin fecha A'))
  })

  it('pide confirmación para salir de la lista de espera y avisa sin conexión', async () => {
    simularApi({
      'GET /api/inscripciones/mias': { body: [inscripcion({ estado: 'en_espera', posicionEspera: 2 })] },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: /Salir de la lista|Cancelar inscripción/ }))
    expect(screen.getByText('¿Seguro que quieres salir de la lista de espera?')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /^Sí/ }))
    expect(await screen.findByText('No se pudo conectar con el servidor')).toBeInTheDocument()
  })

  it('usa el mensaje por defecto si cancelar falla sin explicación', async () => {
    simularApi({
      'GET /api/inscripciones/mias': { body: [inscripcion()] },
      'PATCH /api/inscripciones/i1/cancelar': { status: 500, body: {} },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar inscripción' }))
    await userEvent.click(screen.getByRole('button', { name: 'Sí, cancelar' }))
    expect(await screen.findByText('No se pudo cancelar la inscripción')).toBeInTheDocument()
  })

  it('usa el mensaje por defecto si la carga falla con algo que no es un error', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject('sin red')))
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar las inscripciones')
  })

  it('no muestra errores si se sale antes de que responda', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit = {}) =>
      new Promise((_resolver, rechazar) => {
        signal?.addEventListener('abort', () => rechazar(new DOMException('Cancelada', 'AbortError')))
      }),
    ))
    const { unmount } = render(<MisInscripciones usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)
    unmount()
    await act(async () => {})
    expect(fetch).toHaveBeenCalled()
  })
})
