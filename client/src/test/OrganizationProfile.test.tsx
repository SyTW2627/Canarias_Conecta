import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import OrganizationProfile from '../pages/OrganizationProfile.tsx'
import { OFERTANTE, simularApi } from './api.ts'

const userProfile = {
  ...OFERTANTE,
  telefono: '600123456',
  isla: 'tenerife',
  municipio: 'La Laguna',
  ofertante: {
    tipoEntidad: 'asociacion',
    descripcion: 'Apoyamos a nuestra comunidad.',
    personaContacto: 'María',
    direccion: 'Calle Mayor, 1',
    cif: 'G12345678',
    web: 'https://ejemplo.org',
    verificada: true,
    estadisticas: { valoracionMedia: 4.5, numValoraciones: 2, ofertasPublicadas: 3 },
  },
}

function cargarApi() {
  return simularApi({
    'GET /api/auth/me': { body: { user: userProfile } },
    'GET /api/ofertas/mias': { body: [] },
  })
}

function abrir(onUsuarioActualizado = vi.fn()) {
  render(
    <OrganizationProfile
      usuario={OFERTANTE}
      onCerrarSesion={vi.fn()}
      onUsuarioActualizado={onUsuarioActualizado}
    />,
  )
  return onUsuarioActualizado
}

describe('OrganizationProfile', () => {
  it('muestra la información, verificación, estadísticas y enlaces de navegación', async () => {
    cargarApi()
    abrir()

    expect(await screen.findByRole('heading', { name: 'Asociación' })).toBeInTheDocument()
    expect(screen.getByText('Entidad verificada')).toBeInTheDocument()
    expect(screen.getByText('La Laguna, Tenerife')).toBeInTheDocument()
    expect(screen.getByText('Apoyamos a nuestra comunidad.')).toBeInTheDocument()
    expect(screen.getByText('600123456')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'https://ejemplo.org' })).toHaveAttribute('target', '_blank')
    expect(screen.getByText('Aún no has publicado ninguna oferta.')).toBeInTheDocument()

    const estadisticas = screen.getByRole('region', { name: 'Resumen de la organización' })
    expect(within(estadisticas).getAllByText('0')).toHaveLength(2)
    expect(within(estadisticas).getByText('4.5')).toBeInTheDocument()

    const navegacion = screen.getByRole('navigation', { name: 'Navegación principal' })
    expect(within(navegacion).getAllByRole('link').map((link) => link.textContent)).toEqual([
      'Inicio',
      'Empleo',
      'Mi perfil',
      'Gestionar ofertas',
    ])
  })

  it('edita los datos y comunica el perfil actualizado', async () => {
    const llamadas = simularApi({
      'GET /api/auth/me': { body: { user: userProfile } },
      'GET /api/ofertas/mias': { body: [] },
      'PATCH /api/auth/me': {
        body: {
          user: {
            ...OFERTANTE,
            nombre: 'Asociación renovada',
            avatarUrl: null,
          },
        },
      },
    })
    const onUsuarioActualizado = abrir()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    await user.clear(screen.getByLabelText('Nombre'))
    await user.type(screen.getByLabelText('Nombre'), 'Asociación renovada')
    await user.clear(screen.getByLabelText('Municipio'))
    await user.type(screen.getByLabelText('Municipio'), 'Tacoronte')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('heading', { name: 'Asociación renovada' })).toBeInTheDocument()
    expect(screen.getByText('Tacoronte, Tenerife')).toBeInTheDocument()
    expect(onUsuarioActualizado).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Asociación renovada' }))
    expect(llamadas.some((llamada) => llamada.metodo === 'PATCH')).toBe(true)
  })

  it('muestra errores devueltos al cargar perfil u ofertas', async () => {
    simularApi({
      'GET /api/auth/me': { status: 500, body: { message: 'No se pudo cargar el perfil' } },
      'GET /api/ofertas/mias': { body: [] },
    })
    abrir()

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cargar el perfil')
  })

  it('muestra valores por defecto y cuenta ofertas publicadas y borradores', async () => {
    simularApi({
      'GET /api/auth/me': { body: { user: { ...OFERTANTE, ofertante: {} } } },
      'GET /api/ofertas/mias': {
        body: [
          { id: 'of1', titulo: 'Oferta publicada', estado: 'publicada', ubicacion: null },
          { id: 'of2', titulo: 'Borrador', estado: 'borrador', ubicacion: { municipio: 'Telde' } },
          { id: 'of3', titulo: 'Oferta cerrada', estado: 'cerrada', ubicacion: null },
        ],
      },
    })
    abrir()

    expect(await screen.findByText('Organización')).toBeInTheDocument()
    expect(screen.getByText('Ubicación no indicada')).toBeInTheDocument()
    expect(screen.getByText('Todavía no has añadido una descripción.')).toBeInTheDocument()
    expect(screen.getByText('Oferta publicada')).toBeInTheDocument()
    expect(screen.getByText('Borrador')).toBeInTheDocument()

    const estadisticas = screen.getByRole('region', { name: 'Resumen de la organización' })
    expect(within(estadisticas).getByText('1')).toBeInTheDocument()
    expect(within(estadisticas).getByText('2')).toBeInTheDocument()
    expect(within(estadisticas).getByText('—')).toBeInTheDocument()
  })

  it('mantiene el editor abierto e informa si falla el guardado del perfil', async () => {
    simularApi({
      'GET /api/auth/me': { body: { user: userProfile } },
      'GET /api/ofertas/mias': { body: [] },
      'PATCH /api/auth/me': { status: 400, body: { message: 'El CIF no es válido' } },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('El CIF no es válido')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })

  it('valida la imagen, guarda el avatar y limpia la vista previa al cerrar el editor', async () => {
    const archivoValido = new File(['imagen'], 'logo.png', { type: 'image/png' })
    const crearUrl = vi.fn(() => 'blob:logo')
    const revocarUrl = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: revocarUrl }))
    const onUsuarioActualizado = vi.fn()
    simularApi({
      'GET /api/auth/me': { body: { user: userProfile } },
      'GET /api/ofertas/mias': { body: [] },
      'PATCH /api/auth/me': {
        body: { user: { ...OFERTANTE, avatarUrl: '/uploads/logo.png' } },
      },
    })
    abrir(onUsuarioActualizado)
    const user = userEvent.setup({ applyAccept: false })

    await user.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    const entradaImagen = screen.getByLabelText('Imagen de perfil')
    await user.upload(
      entradaImagen,
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'demasiado-grande.png', { type: 'image/png' }),
    )
    expect(screen.getByRole('alert')).toHaveTextContent('La imagen no puede superar los 5 MB')

    await user.upload(entradaImagen, archivoValido)
    expect(screen.getByRole('img', { name: 'Vista previa de la imagen de perfil' })).toHaveAttribute(
      'src',
      'blob:logo',
    )
    await user.type(screen.getByLabelText('Contraseña actual'), 'clave-anterior')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'clave-nueva-segura')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(onUsuarioActualizado).toHaveBeenCalledOnce()
    expect(await screen.findByRole('img', { name: 'Logo de Asociación' })).toHaveAttribute(
      'src',
      '/uploads/logo.png',
    )
    expect(crearUrl).toHaveBeenCalledWith(archivoValido)
    expect(revocarUrl).toHaveBeenCalledWith('blob:logo')
  })

  it('edita todos los campos de la entidad y permite cerrar o cancelar el editor', async () => {
    const llamadas = simularApi({
      'GET /api/auth/me': { body: { user: { ...OFERTANTE } } },
      'GET /api/ofertas/mias': { body: [] },
      'PATCH /api/auth/me': { body: { user: { ...OFERTANTE, email: 'nuevo@ejemplo.com' } } },
    })
    abrir()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Editar perfil' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar perfil' }))
    fireEvent.change(screen.getByLabelText('Imagen de perfil'), { target: { files: [] } })
    await user.clear(screen.getByLabelText('Email'))
    await user.type(screen.getByLabelText('Email'), 'nuevo@ejemplo.com')
    await user.selectOptions(screen.getByLabelText('Tipo de entidad'), 'fundacion')
    await user.selectOptions(screen.getByLabelText('Isla'), 'gran_canaria')
    await user.type(screen.getByLabelText('Municipio'), 'Telde')
    await user.type(screen.getByLabelText('Teléfono'), '928000000')
    await user.type(screen.getByLabelText('Persona de contacto'), 'Pedro')
    await user.type(screen.getByLabelText('Página web'), 'https://fundacion.org')
    await user.type(screen.getByLabelText('CIF'), 'G87654321')
    await user.type(screen.getByLabelText('Dirección'), 'Calle Real, 2')
    await user.type(screen.getByLabelText('Descripción'), 'Ayudamos a quien lo necesita.')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByText('Fundación')).toBeInTheDocument()
    expect(screen.getByText('Telde, Gran Canaria')).toBeInTheDocument()
    expect(screen.getByText('Pedro')).toBeInTheDocument()
    expect(screen.getByText('Calle Real, 2')).toBeInTheDocument()
    expect(screen.getByText('G87654321')).toBeInTheDocument()
    expect(screen.getByText('928000000')).toBeInTheDocument()
    expect(screen.getByText('Ayudamos a quien lo necesita.')).toBeInTheDocument()
    expect(llamadas.filter((llamada) => llamada.metodo === 'PATCH')).toHaveLength(1)
  })

  it('muestra la isla tal cual si no la conoce y el estado por defecto de las ofertas', async () => {
    simularApi({
      'GET /api/auth/me': { body: { user: { ...OFERTANTE, isla: 'atlantida', municipio: 'Capital' } } },
      'GET /api/ofertas/mias': { body: [{ id: 'of1', titulo: 'Sin estado' }] },
    })
    abrir()

    expect(await screen.findByText('Capital, atlantida')).toBeInTheDocument()
    expect(screen.getByText('publicada')).toBeInTheDocument()
    expect(screen.getByText('Online')).toBeInTheDocument()
  })

  it.each([
    ['el perfil sin mensaje', { status: 500, body: {} }, { body: [] }, 'No se pudo cargar el perfil'],
    ['las ofertas con mensaje', { body: { user: OFERTANTE } }, { status: 500, body: { message: 'Ofertas caídas' } }, 'Ofertas caídas'],
    ['las ofertas sin mensaje', { body: { user: OFERTANTE } }, { status: 500, body: {} }, 'No se pudieron cargar las ofertas'],
  ])('muestra el error al cargar %s', async (_caso, perfil, ofertas, mensaje) => {
    simularApi({ 'GET /api/auth/me': perfil, 'GET /api/ofertas/mias': ofertas })
    abrir()

    expect(await screen.findByRole('alert')).toHaveTextContent(mensaje)
  })

  it('usa un mensaje genérico si el guardado falla sin explicación', async () => {
    simularApi({
      'GET /api/auth/me': { body: { user: userProfile } },
      'GET /api/ofertas/mias': { body: [] },
      'PATCH /api/auth/me': { status: 500, body: {} },
    })
    abrir()

    await userEvent.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar el perfil')

    const simulado = fetch as unknown as (url: string, opciones?: RequestInit) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn((url: string, opciones: RequestInit = {}) =>
      opciones.method === 'PATCH' ? Promise.reject('sin red') : simulado(url, opciones),
    ))
    await userEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar el perfil')
    expect(fetch).toHaveBeenCalled()
  })
})
