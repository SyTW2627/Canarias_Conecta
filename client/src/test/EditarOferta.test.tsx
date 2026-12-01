import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import EditarOferta from '../pages/EditarOferta.tsx'
import type { MiOferta } from '../ofertas.ts'
import { OFERTANTE, oferta, simularApi, turno } from './api.ts'

function miOferta(datos: Partial<MiOferta> = {}): MiOferta {
  return {
    ...oferta([turno('proximo', 30, 2)]),
    estado: 'publicada',
    terminada: false,
    creadaEn: '2026-10-01T00:00:00.000Z',
    candidatosPendientes: 0,
    ...datos,
  }
}

function abrir() {
  render(
    <EditarOferta
      ofertaId="of1"
      usuario={OFERTANTE}
      onCerrarSesion={vi.fn()}
    />,
  )
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('EditarOferta', () => {
  it('carga una oferta activa y muestra el formulario con sus datos', async () => {
    simularApi({ 'GET /api/ofertas/mias/of1': { body: miOferta() } })
    abrir()

    expect(await screen.findByRole('heading', { name: 'Editar oferta' })).toBeInTheDocument()
    expect(screen.getByLabelText('Título *')).toHaveValue('Limpieza de playa')
    expect(screen.getByRole('button', { name: 'Guardar cambios' })).toBeInTheDocument()
  })

  it('avisa cuando la oferta ya no es editable', async () => {
    simularApi({
      'GET /api/ofertas/mias/of1': {
        body: miOferta({
          turnos: [turno('pasado', -5, 0)],
          terminada: true,
        }),
      },
    })
    abrir()

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Solo se pueden editar las ofertas publicadas que no han terminado.',
    )
    expect(screen.queryByRole('button', { name: 'Guardar cambios' })).not.toBeInTheDocument()
  })

  it('muestra el error devuelto si no se puede cargar la oferta', async () => {
    simularApi({
      'GET /api/ofertas/mias/of1': {
        status: 404,
        body: { message: 'La oferta no existe o no es tuya' },
      },
    })
    abrir()

    expect(await screen.findByRole('alert')).toHaveTextContent('La oferta no existe o no es tuya')
  })

  it('muestra un error de conexión al fallar la carga', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    abrir()

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor')
  })

  it('guarda los cambios y vuelve a gestionar ofertas cuando el servidor responde correctamente', async () => {
    const llamadas = simularApi({
      'GET /api/ofertas/mias/of1': { body: miOferta() },
      'GET /api/categorias': { body: [{ id: 'c1', nombre: 'Medio ambiente', slug: 'medio-ambiente' }] },
      'PUT /api/ofertas/of1': { body: { message: 'Oferta actualizada' } },
    })
    abrir()

    await screen.findByRole('button', { name: 'Guardar cambios' })
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(llamadas.some((llamada) => llamada.metodo === 'PUT' && llamada.ruta === '/api/ofertas/of1')).toBe(true)
    expect(window.location.pathname).toBe('/gestionar-ofertas')
  })

  it('muestra el error del servidor al guardar sin salir del formulario', async () => {
    simularApi({
      'GET /api/ofertas/mias/of1': { body: miOferta() },
      'GET /api/categorias': { body: [{ id: 'c1', nombre: 'Medio ambiente', slug: 'medio-ambiente' }] },
      'PUT /api/ofertas/of1': { status: 400, body: { message: 'No se pudo actualizar la oferta' } },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar la oferta')
    expect(window.location.pathname).not.toBe('/gestionar-ofertas')
  })

  it('muestra el error de conexión si falla la petición de guardado', async () => {
    simularApi({
      'GET /api/ofertas/mias/of1': { body: miOferta() },
      'GET /api/categorias': { body: [{ id: 'c1', nombre: 'Medio ambiente', slug: 'medio-ambiente' }] },
      'PUT /api/ofertas/of1': () => {
        throw new TypeError('Failed to fetch')
      },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor')
  })

  it('lista los turnos pasados sin incluirlos como campos editables', async () => {
    simularApi({
      'GET /api/ofertas/mias/of1': {
        body: miOferta({ turnos: [turno('pasado', -5, 0), turno('proximo', 5, 2)] }),
      },
      'GET /api/categorias': { body: [{ id: 'c1', nombre: 'Medio ambiente', slug: 'medio-ambiente' }] },
    })
    abrir()

    expect(await screen.findByText('Turnos ya realizados')).toBeInTheDocument()
    expect(screen.getAllByLabelText('Fecha')).toHaveLength(1)
  })
})

describe('EditarOferta: mensajes por defecto y foto nueva', () => {
  it('usa mensajes por defecto si la carga o el guardado fallan sin explicación', async () => {
    simularApi({ 'GET /api/ofertas/mias/of1': { status: 500, body: {} }, 'GET /api/categorias': { body: [] } })
    const { unmount } = render(<EditarOferta ofertaId="of1" usuario={OFERTANTE} onCerrarSesion={vi.fn()} />)
    expect(await screen.findByText('No se pudo cargar la oferta')).toBeInTheDocument()
    unmount()

    simularApi({
      'GET /api/ofertas/mias/of1': { body: miOferta() },
      'GET /api/categorias': { body: [{ id: 'c1', nombre: 'Medio ambiente', slug: 'medio-ambiente' }] },
      'PUT /api/ofertas/of1': { status: 500, body: {} },
    })
    abrir()
    await userEvent.click(await screen.findByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudieron guardar los cambios')
  })

  it('envía la foto nueva con los cambios', async () => {
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: vi.fn() }))
    simularApi({
      'GET /api/ofertas/mias/of1': { body: miOferta() },
      'GET /api/categorias': { body: [{ id: 'c1', nombre: 'Medio ambiente', slug: 'medio-ambiente' }] },
      'PUT /api/ofertas/of1': { body: {} },
    })
    abrir()
    const foto = new File(['png'], 'foto.png', { type: 'image/png' })

    await userEvent.upload(await screen.findByLabelText('Foto de presentación'), foto)
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    const put = vi.mocked(fetch).mock.calls.find(([, opciones]) => opciones?.method === 'PUT')!
    expect((put[1]!.body as FormData).get('imagen')).toBeInstanceOf(File)
  })

  it('no muestra errores si se sale antes de que responda', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit = {}) =>
      new Promise((_resolver, rechazar) => {
        signal?.addEventListener('abort', () => rechazar(new DOMException('Cancelada', 'AbortError')))
      }),
    ))
    const { unmount } = render(<EditarOferta ofertaId="of1" usuario={OFERTANTE} onCerrarSesion={vi.fn()} />)
    unmount()
    await act(async () => {})
    expect(fetch).toHaveBeenCalled()
  })
})
