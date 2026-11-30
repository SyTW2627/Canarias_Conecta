import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import VolunteerProfile from '../pages/VolunteerProfile.tsx'
import { VOLUNTARIO, simularApi } from './api.ts'

const historial = [
  {
    id: 'i1',
    titulo: 'Limpieza de playa',
    organizador: 'Asociación Horizonte',
    fecha: '2026-11-10T00:00:00.000Z',
    horas: 2.5,
    estado: 'completada',
    valoracion: { puntuacion: 4, comentario: 'Muchas gracias' },
  },
  {
    id: 'i2',
    titulo: 'Actividad pendiente',
    organizador: 'Asociación Horizonte',
    fecha: '2026-11-12T00:00:00.000Z',
    horas: 8,
    estado: 'aceptada',
    valoracion: null,
  },
]

const perfil = {
  user: {
    avatarUrl: null,
    intereses: [{ id: 'cat1', nombre: 'Medio ambiente' }],
    acreditaciones: [{
      id: 'ac1',
      nombre: 'Primeros auxilios',
      identificador: 'PA-123',
      fechaObtencion: '2026-01-15',
    }],
  },
}

function cargarApi() {
  return simularApi({
    'GET /api/inscripciones/mias': { body: historial },
    'GET /api/categorias': { body: [{ id: 'cat1', nombre: 'Medio ambiente' }, { id: 'cat2', nombre: 'Animales' }] },
    'GET /api/auth/me': { body: perfil },
  })
}

function abrir(onUsuarioActualizado = vi.fn()) {
  render(
    <VolunteerProfile
      usuario={VOLUNTARIO}
      onCerrarSesion={vi.fn()}
      onUsuarioActualizado={onUsuarioActualizado}
    />,
  )
  return onUsuarioActualizado
}

describe('VolunteerProfile', () => {
  it('muestra datos del perfil, cuenta solo las colaboraciones completadas y presenta palmeras', async () => {
    cargarApi()
    abrir()

    expect(await screen.findByText('Medio ambiente')).toBeInTheDocument()
    expect(screen.getByText('Limpieza de playa')).toBeInTheDocument()
    expect(screen.getByLabelText('4 de 5 palmeras')).toBeInTheDocument()
    expect(screen.getByText('“Muchas gracias”')).toBeInTheDocument()
    expect(screen.getByText('Primeros auxilios')).toBeInTheDocument()

    const estadisticas = screen.getByRole('region', { name: 'Estadísticas de colaboración' })
    expect(within(estadisticas).getByText('1')).toBeInTheDocument()
    expect(within(estadisticas).getByText('2,5')).toBeInTheDocument()
    expect(within(estadisticas).getByText('4.0')).toBeInTheDocument()
  })

  it('añade y elimina acreditaciones guardándolas en el perfil', async () => {
    let acreditaciones: typeof perfil.user.acreditaciones = []
    const llamadas = simularApi({
      'GET /api/inscripciones/mias': { body: [] },
      'GET /api/categorias': { body: [] },
      'GET /api/auth/me': { body: { user: { intereses: [], acreditaciones } } },
      'PATCH /api/auth/me': () => {
        acreditaciones = acreditaciones.length
          ? []
          : [{ id: 'ac2', nombre: 'Carnet de conducir', identificador: '', fechaObtencion: '2026-05-01' }]
        return { body: { user: { acreditaciones } } }
      },
    })
    abrir()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Añadir' }))
    await user.type(screen.getByLabelText('Nombre de la acreditación'), 'Carnet de conducir')
    await user.type(screen.getByLabelText('ID o número (opcional)'), ' ')
    fireEvent.change(screen.getByLabelText('Fecha de obtención'), { target: { value: '2026-05-01' } })
    await user.click(screen.getByRole('button', { name: 'Guardar acreditación' }))

    expect(await screen.findByText('Carnet de conducir')).toBeInTheDocument()
    expect(llamadas.filter((llamada) => llamada.metodo === 'PATCH')).toHaveLength(1)

    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(await screen.findByText('Aquí aparecerán las acreditaciones que obtengas.')).toBeInTheDocument()
    expect(llamadas.filter((llamada) => llamada.metodo === 'PATCH')).toHaveLength(2)
  })

  it('permite editar nombre e intereses y propaga el perfil actualizado', async () => {
    cargarApi()
    const llamadas = simularApi({
      'GET /api/inscripciones/mias': { body: [] },
      'GET /api/categorias': { body: [{ id: 'cat1', nombre: 'Medio ambiente' }, { id: 'cat2', nombre: 'Animales' }] },
      'GET /api/auth/me': { body: perfil },
      'PATCH /api/auth/me': {
        body: { user: { ...VOLUNTARIO, nombre: 'Laura Actualizada', avatarUrl: null } },
      },
    })
    const onUsuarioActualizado = abrir()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    await user.clear(screen.getByLabelText('Nombre'))
    await user.type(screen.getByLabelText('Nombre'), 'Laura Actualizada')
    await user.click(screen.getByRole('checkbox', { name: 'Animales' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(onUsuarioActualizado).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Laura Actualizada' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('Animales')).toBeInTheDocument()
    expect(llamadas.some((llamada) => llamada.metodo === 'PATCH')).toBe(true)
  })

  it('muestra el error del servidor al cargar el historial', async () => {
    simularApi({
      'GET /api/inscripciones/mias': { status: 500, body: { message: 'No se pudo cargar el historial' } },
      'GET /api/categorias': { body: [] },
      'GET /api/auth/me': { body: { user: { intereses: [], acreditaciones: [] } } },
    })
    abrir()

    expect(await screen.findByText('No se pudo cargar el historial')).toBeInTheDocument()
  })

  it('valida el tamaño de la foto de perfil y muestra errores al guardar', async () => {
    simularApi({
      'GET /api/inscripciones/mias': { body: [] },
      'GET /api/categorias': { body: [] },
      'GET /api/auth/me': { body: perfil },
      'PATCH /api/auth/me': { status: 400, body: { message: 'La contraseña actual no es correcta' } },
    })
    abrir()
    const user = userEvent.setup({ applyAccept: false })
    await user.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    await user.upload(
      screen.getByLabelText('Foto de perfil'),
      new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'foto.png', { type: 'image/png' }),
    )
    expect(screen.getByRole('alert')).toHaveTextContent('La imagen no puede superar los 5 MB')

    await user.type(screen.getByLabelText('Contraseña actual'), 'clave-anterior')
    await user.type(screen.getByLabelText('Nueva contraseña'), 'clave-nueva-segura')
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('La contraseña actual no es correcta')
    expect(screen.getByRole('dialog')).toBeInTheDocument()
  })
})
