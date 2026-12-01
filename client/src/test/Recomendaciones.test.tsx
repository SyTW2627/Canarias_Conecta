/**
 * Proyecto: Canarias Conecta
 * Integrantes: Estela Fernandez Trujillo, Airam Prieto Gonzalez, Sergio Gonzalez Sanchez
 * Funcion: Tests de la seccion "Recomendado para ti": tarjetas con afinidad y motivos, y avisos sin intereses o sin ofertas.
 */
import { act, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import Recomendaciones from '../components/Recomendaciones.tsx'
import { VOLUNTARIO, oferta, simularApi, turno } from './api.ts'

const MEDIO_AMBIENTE = { id: 'c1', nombre: 'Medio ambiente' }

const recomendacion = {
  oferta: oferta([turno('t1', 2, 3)]),
  afinidad: 80,
  motivos: [
    { tipo: 'interes', texto: 'Te interesa Medio ambiente' },
    { tipo: 'isla', texto: 'En tu isla: Tenerife' },
  ],
}

function simular(intereses: typeof MEDIO_AMBIENTE[], recomendaciones: unknown[]) {
  return simularApi({ 'GET /api/ofertas/recomendadas': { body: { intereses, recomendaciones } } })
}

describe('Recomendaciones', () => {
  it('muestra las ofertas recomendadas con su afinidad, sus motivos y los intereses del perfil', async () => {
    simular([MEDIO_AMBIENTE], [recomendacion])
    render(<Recomendaciones usuario={VOLUNTARIO} />)

    expect(await screen.findByText('Limpieza de playa')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Recomendado para ti, Laura' })).toBeInTheDocument()
    expect(screen.getByText('80% afín')).toBeInTheDocument()
    expect(screen.getByText(/Te interesa Medio ambiente/)).toBeInTheDocument()
    expect(screen.getByText(/En tu isla: Tenerife/)).toBeInTheDocument()
    expect(screen.getByText('Medio ambiente', { selector: '.reco-interes' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver detalles' })).toHaveAttribute('href', '/ofertas/of1')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('sin intereses en el perfil invita a añadirlos desde el perfil', async () => {
    simular([], [])
    render(<Recomendaciones usuario={VOLUNTARIO} />)

    expect(await screen.findByText('Aún no sabemos qué te gusta')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'tu perfil' })).toHaveAttribute('href', '/perfil')
  })

  it('avisa si no hay ninguna oferta que encaje', async () => {
    simular([MEDIO_AMBIENTE], [])
    render(<Recomendaciones usuario={VOLUNTARIO} />)
    expect(await screen.findByText('Ahora mismo no hay voluntariados que encajen contigo')).toBeInTheDocument()
  })
})

describe('Recomendaciones: casos particulares', () => {
  it('una oferta online sin turnos próximos y con poca afinidad', async () => {
    simular([MEDIO_AMBIENTE], [{
      ...recomendacion,
      afinidad: 40,
      oferta: oferta([turno('pasado', -2, 1), turno('t3', 5, 1), turno('t2', 3, 1)], { modalidad: 'online', ubicacion: undefined }),
    }, {
      ...recomendacion,
      afinidad: 30,
      oferta: oferta([turno('pasado', -2, 1)], { id: 'of2', titulo: 'Sin fecha' }),
    }])
    render(<Recomendaciones usuario={{ ...VOLUNTARIO, nombre: '  ' }} />)

    expect(await screen.findByText('40% afín')).not.toHaveClass('reco-afinidad-alta')
    expect(screen.getByText(/^Online · /)).toBeInTheDocument()
    expect(screen.getByText('La Laguna')).toBeInTheDocument()
  })

  it.each([
    ['el servidor responde con un error', () => simularApi({ 'GET /api/ofertas/recomendadas': { status: 500, body: { message: 'Fallo' } } }), 'Fallo'],
    ['el servidor no explica el error', () => simularApi({ 'GET /api/ofertas/recomendadas': { status: 500, body: {} } }), 'No se pudieron cargar las recomendaciones'],
    ['no hay conexión', () => vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('x')))), 'No se pudo conectar con el servidor'],
    ['falla con algo que no es un error', () => vi.stubGlobal('fetch', vi.fn(() => Promise.reject('x'))), 'No se pudieron cargar las recomendaciones'],
  ])('avisa cuando %s', async (_caso, preparar, mensaje) => {
    preparar()
    render(<Recomendaciones usuario={VOLUNTARIO} />)

    expect(await screen.findByText(mensaje)).toBeInTheDocument()
  })

  it('no muestra errores si se sale antes de que responda', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit = {}) =>
      new Promise((_resolver, rechazar) => {
        signal?.addEventListener('abort', () => rechazar(new DOMException('Cancelada', 'AbortError')))
      }),
    ))
    const { unmount } = render(<Recomendaciones usuario={VOLUNTARIO} />)
    unmount()
    await act(async () => {})
    expect(fetch).toHaveBeenCalled()
  })
})
