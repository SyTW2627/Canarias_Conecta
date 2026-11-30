import { render, screen, within } from '@testing-library/react'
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
})
