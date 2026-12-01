/**
 * Proyecto: Canarias Conecta
 * Integrantes: Estela Fernandez Trujillo, Airam Prieto Gonzalez, Sergio Gonzalez Sanchez
 * Funcion: Tests de la pantalla de voluntarios recomendados: afinidad, perfil e invitaciones.
 */
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import VoluntariosRecomendados from '../pages/VoluntariosRecomendados.tsx'
import { OFERTANTE, simularApi } from './api.ts'

const OFERTA_ID = 'of1'
const RUTA = `GET /api/ofertas/mias/${OFERTA_ID}/voluntarios-recomendados`
const INVITAR = `POST /api/ofertas/mias/${OFERTA_ID}/invitaciones`

function recomendado(id: string, nombre: string, afinidad: number, invitado = false) {
  return {
    voluntario: {
      id,
      nombre,
      avatarUrl: null,
      isla: 'tenerife',
      municipio: 'Adeje',
      edad: 25,
      biografia: 'Me encanta el mar',
      intereses: [{ id: 'c1', nombre: 'Medio ambiente' }],
      habilidades: ['Primeros auxilios'],
      idiomas: ['Inglés'],
      estadisticas: { horasTotales: 12, colaboraciones: 3, valoracionMedia: 4.5, numValoraciones: 2 },
    },
    afinidad,
    motivos: [
      { tipo: 'interes', texto: 'Le interesa Medio ambiente' },
      { tipo: 'isla', texto: 'Colabora en Tenerife' },
    ],
    invitado,
  }
}

function abrir() {
  render(<VoluntariosRecomendados ofertaId={OFERTA_ID} usuario={OFERTANTE} onCerrarSesion={() => {}} />)
}

describe('VoluntariosRecomendados', () => {
  it('muestra a los voluntarios con su compatibilidad, motivos y perfil', async () => {
    simularApi({
      [RUTA]: {
        body: {
          oferta: { id: OFERTA_ID, titulo: 'Limpieza de playa' },
          recomendaciones: [recomendado('v1', 'Ana', 90), recomendado('v2', 'Luis', 40, true)],
        },
      },
    })
    abrir()

    expect(await screen.findByRole('heading', { name: /Limpieza de playa/ })).toBeInTheDocument()
    expect(screen.getByText('90% compatible')).toBeInTheDocument()
    expect(screen.getAllByText('Le interesa Medio ambiente')).toHaveLength(2)
    // Luis ya estaba invitado
    expect(screen.getByText('✓ Invitación enviada')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Invitar' })).toHaveLength(1)

    await userEvent.click(screen.getAllByRole('button', { name: 'Ver perfil' })[0])
    expect(screen.getByText('Me encanta el mar')).toBeInTheDocument()
    expect(screen.getByText('4.5 / 5 (2)')).toBeInTheDocument()
  })

  it('envía la invitación con el mensaje y la marca como enviada', async () => {
    const llamadas = simularApi({
      [RUTA]: {
        body: {
          oferta: { id: OFERTA_ID, titulo: 'Limpieza de playa' },
          recomendaciones: [recomendado('v1', 'Ana', 90)],
        },
      },
      [INVITAR]: { status: 201, body: { voluntarioId: 'v1', invitado: true } },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Invitar' }))
    await userEvent.type(screen.getByLabelText(/Mensaje para Ana/), 'Te esperamos')
    await userEvent.click(screen.getByRole('button', { name: 'Enviar invitación' }))

    expect(await screen.findByText('✓ Invitación enviada')).toBeInTheDocument()
    expect(llamadas.find((l) => l.metodo === 'POST')?.cuerpo).toEqual({
      voluntarioId: 'v1',
      mensaje: 'Te esperamos',
    })
  })

  it('muestra el error del servidor si la oferta no admite recomendaciones', async () => {
    simularApi({
      [RUTA]: { status: 409, body: { message: 'Solo se pueden buscar voluntarios para ofertas publicadas' } },
    })
    abrir()

    expect(await screen.findByRole('alert')).toHaveTextContent('Solo se pueden buscar voluntarios')
  })

  it('avisa cuando no hay voluntarios compatibles', async () => {
    simularApi({
      [RUTA]: { body: { oferta: { id: OFERTA_ID, titulo: 'Limpieza de playa' }, recomendaciones: [] } },
    })
    abrir()

    expect(await screen.findByText(/no hay voluntarios cuyo perfil encaje/)).toBeInTheDocument()
  })

  it('muestra un error genérico, o de conexión, si no se pueden cargar', async () => {
    simularApi({ [RUTA]: { status: 500, body: {} } })
    const { unmount } = render(<VoluntariosRecomendados ofertaId={OFERTA_ID} usuario={OFERTANTE} onCerrarSesion={() => {}} />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron cargar los voluntarios recomendados')
    unmount()

    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    abrir()
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor')
  })

  it('no muestra errores si se sale antes de que respondan', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit = {}) =>
      new Promise((_resolver, rechazar) => {
        signal?.addEventListener('abort', () => rechazar(new DOMException('Cancelada', 'AbortError')))
      }),
    ))
    const { unmount } = render(<VoluntariosRecomendados ofertaId={OFERTA_ID} usuario={OFERTANTE} onCerrarSesion={() => {}} />)
    expect(screen.getByText('Buscando voluntarios compatibles...')).toBeInTheDocument()
    unmount()
    await act(async () => {})
  })

  it('gestiona los fallos al invitar y refleja las invitaciones hechas desde otra pestaña', async () => {
    const sinDatos = {
      ...recomendado('v3', 'Eva', 50),
      voluntario: { ...recomendado('v3', 'Eva', 50).voluntario, edad: null, municipio: null, isla: null },
    }
    let respuesta: { status: number; body: unknown } = { status: 500, body: {} }
    const llamadas = simularApi({
      [RUTA]: {
        body: {
          oferta: { id: OFERTA_ID, titulo: 'Limpieza de playa' },
          recomendaciones: [recomendado('v1', 'Ana', 90), sinDatos],
        },
      },
      [INVITAR]: () => respuesta,
    })
    abrir()
    const user = userEvent.setup()

    expect(await screen.findByText('Sin datos de ubicación')).toBeInTheDocument()

    // Abrir y cerrar el perfil; empezar y cancelar una invitacion
    await user.click(screen.getAllByRole('button', { name: 'Ver perfil' })[0])
    await user.click(screen.getByRole('button', { name: 'Ocultar perfil' }))
    expect(screen.queryByText('Me encanta el mar')).not.toBeInTheDocument()
    await user.click(screen.getAllByRole('button', { name: 'Invitar' })[0])
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByLabelText(/Mensaje para Ana/)).not.toBeInTheDocument()

    // Error sin mensaje, sin texto escrito
    await user.click(screen.getAllByRole('button', { name: 'Invitar' })[0])
    await user.click(screen.getByRole('button', { name: 'Enviar invitación' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo enviar la invitación')
    expect(llamadas.at(-1)?.cuerpo).toEqual({ voluntarioId: 'v1' })

    // Otro conflicto que no es una invitacion repetida
    respuesta = { status: 409, body: { message: 'Este voluntario ya se ha inscrito en la oferta' } }
    await user.click(screen.getByRole('button', { name: 'Enviar invitación' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('ya se ha inscrito')
    expect(screen.queryByText('✓ Invitación enviada')).not.toBeInTheDocument()

    // Ya invitado desde otra pestaña: se marca igualmente
    respuesta = { status: 409, body: { message: 'Ya has invitado a este voluntario a esta oferta' } }
    await user.click(screen.getByRole('button', { name: 'Enviar invitación' }))
    expect(await screen.findByText('✓ Invitación enviada')).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: 'Invitar' })).toHaveLength(1)
  })

  it('avisa si la respuesta no se puede leer o no hay conexión al invitar', async () => {
    simularApi({
      [RUTA]: {
        body: { oferta: { id: OFERTA_ID, titulo: 'Limpieza de playa' }, recomendaciones: [recomendado('v1', 'Ana', 90)] },
      },
    })
    const simulado = fetch as unknown as (url: string, opciones?: RequestInit) => Promise<Response>
    let fallo: 'texto' | 'red' = 'texto'
    vi.stubGlobal('fetch', vi.fn((url: string, opciones: RequestInit = {}) => {
      if (opciones.method !== 'POST') return simulado(url, opciones)
      return fallo === 'texto'
        ? Promise.resolve(new Response('no es json', { status: 502 }))
        : Promise.reject(new TypeError('Failed to fetch'))
    }))
    abrir()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Invitar' }))
    await user.click(screen.getByRole('button', { name: 'Enviar invitación' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo enviar la invitación')

    fallo = 'red'
    await user.click(screen.getByRole('button', { name: 'Enviar invitación' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor')
  })
})
