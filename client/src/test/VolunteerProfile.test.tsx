import { act, fireEvent, render, screen, within } from '@testing-library/react'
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

  it('sube una foto nueva, la previsualiza y la libera al guardar; también quita intereses', async () => {
    localStorage.setItem('token', 'tok')
    const crearUrl = vi.fn(() => 'blob:foto')
    const liberarUrl = vi.fn()
    vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: crearUrl, revokeObjectURL: liberarUrl }))
    const llamadas = simularApi({
      'GET /api/inscripciones/mias': { body: [] },
      'GET /api/categorias': { body: [{ id: 'cat1', nombre: 'Medio ambiente' }] },
      'GET /api/auth/me': { body: perfil },
      'PATCH /api/auth/me': { body: { user: { ...VOLUNTARIO, avatarUrl: '/avatar.png' } } },
    })
    render(
      <VolunteerProfile
        usuario={{ ...VOLUNTARIO, nombre: 'Laura Pérez' }}
        onCerrarSesion={vi.fn()}
        onUsuarioActualizado={vi.fn()}
      />,
    )
    const user = userEvent.setup()
    expect(await screen.findByText('LP')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    const archivo = screen.getByLabelText('Foto de perfil')
    fireEvent.change(archivo, { target: { files: [] } })
    expect(screen.queryByAltText('Vista previa de la foto de perfil')).not.toBeInTheDocument()
    await user.upload(archivo, new File(['foto'], 'foto.png', { type: 'image/png' }))
    expect(screen.getByAltText('Vista previa de la foto de perfil')).toHaveAttribute('src', 'blob:foto')

    await user.click(screen.getByRole('checkbox', { name: 'Medio ambiente' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))

    expect(await screen.findByAltText('Foto de perfil de Laura Pérez')).toHaveAttribute('src', '/avatar.png')
    expect(liberarUrl).toHaveBeenCalledWith('blob:foto')
    expect(screen.getByText('Aún no has añadido intereses')).toBeInTheDocument()
    expect(llamadas.find((llamada) => llamada.metodo === 'PATCH')).toBeDefined()
  })

  it('muestra todos los estados del historial, fechas pendientes y valoraciones sin comentario', async () => {
    const estados = ['pendiente', 'en_espera', 'aceptada', 'rechazada', 'cancelada', 'completada', 'no_presentado']
    simularApi({
      'GET /api/inscripciones/mias': {
        body: estados.map((estado, indice) => ({
          id: `h${indice}`,
          titulo: `Actividad ${estado}`,
          organizador: 'Org',
          fecha: null,
          horas: 1,
          estado,
          valoracion: estado === 'completada' ? { puntuacion: 3, comentario: null } : null,
        })),
      },
      'GET /api/categorias': { body: { no: 'es una lista' } },
      'GET /api/auth/me': { body: { user: { acreditaciones: [{ id: 'a', nombre: 'Socorrismo', identificador: null, fechaObtencion: '2026-02-01' }] } } },
    })
    abrir()

    for (const etiqueta of ['Pendiente', 'En lista de espera', 'Aceptada', 'Rechazada', 'Cancelada', 'Completada', 'No presentado']) {
      expect(await screen.findByText(etiqueta)).toBeInTheDocument()
    }
    expect(screen.getAllByText('Fecha pendiente')).toHaveLength(estados.length)
    expect(screen.getByLabelText('3 de 5 palmeras')).toBeInTheDocument()
    expect(await screen.findByText('Socorrismo')).toBeInTheDocument()
    expect(screen.queryByText(/^ID:/)).not.toBeInTheDocument()
  })

  it('tolera que fallen las categorías o que el perfil llegue vacío', async () => {
    simularApi({
      'GET /api/inscripciones/mias': { body: [] },
      'GET /api/categorias': { body: [] },
      'GET /api/auth/me': { body: {} },
    })
    abrir()
    expect(await screen.findByText('Todavía no tienes voluntariados en tu historial.')).toBeInTheDocument()
    expect(screen.getByText('Aún no has añadido intereses')).toBeInTheDocument()
  })

  it('si no se pueden cargar categorías ni perfil, deja la lista de intereses vacía', async () => {
    simularApi({ 'GET /api/inscripciones/mias': { body: [] } })
    abrir()
    await user_abrirEditor()
    expect(screen.queryAllByRole('checkbox')).toHaveLength(0)
  })

  it('abre y cierra el editor y el formulario de acreditaciones', async () => {
    cargarApi()
    abrir()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Editar perfil' }))
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Editar perfil' }))
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Añadir' }))
    expect(screen.getByLabelText('Nombre de la acreditación')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByLabelText('Nombre de la acreditación')).not.toBeInTheDocument()
  })

  it('usa mensajes por defecto cuando el servidor falla sin explicar el motivo', async () => {
    simularApi({
      'GET /api/inscripciones/mias': { status: 500, body: {} },
      'GET /api/categorias': { body: [] },
      'GET /api/auth/me': { body: perfil },
      'PATCH /api/auth/me': { status: 500, body: {} },
    })
    abrir()
    const user = userEvent.setup()

    expect(await screen.findByText('No se pudo cargar el historial')).toBeInTheDocument()

    await user.click(await screen.findByRole('button', { name: 'Eliminar' }))
    await user.click(screen.getByRole('button', { name: 'Editar perfil' }))
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar el perfil')
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    await user.click(screen.getByRole('button', { name: 'Añadir' }))
    await user.type(screen.getByLabelText('Nombre de la acreditación'), 'Curso')
    fireEvent.change(screen.getByLabelText('Fecha de obtención'), { target: { value: '2026-05-01' } })
    await user.click(screen.getByRole('button', { name: 'Guardar acreditación' }))
    expect(await screen.findByRole('button', { name: 'Guardar acreditación' })).toBeEnabled()
    expect(screen.getByLabelText('Nombre de la acreditación')).toHaveValue('Curso')
  })

  it('muestra los errores al guardar o eliminar acreditaciones', async () => {
    let respuesta: { status: number; body: unknown } = { status: 400, body: { message: 'Fecha no válida' } }
    simularApi({
      'GET /api/inscripciones/mias': { body: [] },
      'GET /api/categorias': { body: [] },
      'GET /api/auth/me': { body: perfil },
      'PATCH /api/auth/me': () => respuesta,
    })
    abrir()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Eliminar' }))
    expect(await screen.findByRole('button', { name: 'Eliminar' })).toBeEnabled()
    expect(screen.getByText('Primeros auxilios')).toBeInTheDocument()

    respuesta = { status: 500, body: {} }
    await user.click(screen.getByRole('button', { name: 'Añadir' }))
    await user.type(screen.getByLabelText('Nombre de la acreditación'), 'Curso')
    fireEvent.change(screen.getByLabelText('Fecha de obtención'), { target: { value: '2026-05-01' } })
    await user.click(screen.getByRole('button', { name: 'Guardar acreditación' }))
    expect(await screen.findByRole('button', { name: 'Guardar acreditación' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Cancelar' }))

    // Respuestas sin la lista de acreditaciones: se queda vacia
    respuesta = { status: 200, body: { user: {} } }
    await user.click(screen.getByRole('button', { name: 'Eliminar' }))
    expect(await screen.findByText('Aquí aparecerán las acreditaciones que obtengas.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Añadir' }))
    await user.type(screen.getByLabelText('Nombre de la acreditación'), 'Curso')
    fireEvent.change(screen.getByLabelText('Fecha de obtención'), { target: { value: '2026-05-01' } })
    await user.click(screen.getByRole('button', { name: 'Guardar acreditación' }))
    expect(await screen.findByText('Aquí aparecerán las acreditaciones que obtengas.')).toBeInTheDocument()
  })

  it('usa mensajes genéricos si la petición falla con algo que no es un error', async () => {
    cargarApi()
    const simulado = fetch as unknown as (url: string, opciones?: RequestInit) => Promise<Response>
    vi.stubGlobal('fetch', vi.fn((url: string, opciones: RequestInit = {}) =>
      opciones.method === 'PATCH' ? Promise.reject('sin red') : simulado(url, opciones),
    ))
    abrir()
    const user = userEvent.setup()

    await user.click(await screen.findByRole('button', { name: 'Eliminar' }))
    expect(await screen.findByRole('button', { name: 'Eliminar' })).toBeEnabled()
    await user.click(screen.getByRole('button', { name: 'Editar perfil' }))
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo actualizar el perfil')
    await user.click(screen.getByRole('button', { name: 'Cerrar' }))

    await user.click(screen.getByRole('button', { name: 'Añadir' }))
    await user.type(screen.getByLabelText('Nombre de la acreditación'), 'Curso')
    fireEvent.change(screen.getByLabelText('Fecha de obtención'), { target: { value: '2026-05-01' } })
    await user.click(screen.getByRole('button', { name: 'Guardar acreditación' }))
    expect(await screen.findByRole('button', { name: 'Guardar acreditación' })).toBeEnabled()
    expect(screen.getByLabelText('Nombre de la acreditación')).toHaveValue('Curso')
  })

  it('no muestra errores del historial si se sale antes de que responda', async () => {
    vi.stubGlobal('fetch', vi.fn((_url: string, { signal }: RequestInit = {}) =>
      new Promise((_resolver, rechazar) => {
        signal?.addEventListener('abort', () => rechazar(new DOMException('Cancelada', 'AbortError')))
      }),
    ))
    const { unmount } = render(
      <VolunteerProfile usuario={VOLUNTARIO} onCerrarSesion={vi.fn()} onUsuarioActualizado={vi.fn()} />,
    )
    unmount()
    await act(async () => {})
    expect(fetch).toHaveBeenCalled()
  })
})

async function user_abrirEditor() {
  await userEvent.click(await screen.findByRole('button', { name: 'Editar perfil' }))
}
