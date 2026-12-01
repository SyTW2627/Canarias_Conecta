/**
 * Proyecto: Canarias Conecta
 * Integrantes: Estela Fernandez Trujillo, Airam Prieto Gonzalez, Sergio Gonzalez Sanchez
 * Funcion: Tests de los casos particulares del inicio del voluntario y de la asociacion.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import HomePage from '../pages/HomePage.tsx'
import type { MiOferta, Turno } from '../ofertas.ts'
import { OFERTANTE, VOLUNTARIO, dia, oferta, simularApi, turno } from './api.ts'

afterEach(() => {
  vi.useRealTimers()
  window.history.replaceState(null, '', '/')
})

// Turno a n dias de hoy con un horario concreto
function turnoHora(id: string, n: number, horaInicio: string, horaFin: string, plazas = 3, plazasLibres = 1): Turno {
  return { ...turno(id, n, plazasLibres, plazas), horaInicio, horaFin }
}

function inscripcion(datos: Record<string, unknown>) {
  return {
    id: 'i1',
    ofertaId: 'of1',
    titulo: 'Actividad',
    organizador: 'Asociación',
    fecha: null,
    estado: 'aceptada',
    inicio: null,
    posicionEspera: null,
    ...datos,
  }
}

function miOferta(turnos: Turno[], datos: Partial<MiOferta> = {}): MiOferta {
  return {
    ...oferta(turnos),
    estado: 'publicada',
    terminada: false,
    creadaEn: '2026-10-01T00:00:00.000Z',
    candidatosPendientes: 0,
    ...datos,
  }
}

// fetch que solo responde cuando se cancela la peticion
function fetchQueEspera() {
  vi.stubGlobal(
    'fetch',
    vi.fn(
      (_url: string, { signal }: RequestInit = {}) =>
        new Promise((_resolver, rechazar) => {
          signal?.addEventListener('abort', () => rechazar(new DOMException('Cancelada', 'AbortError')))
        }),
    ),
  )
}

const diaDe = (n: number) => dia(n).slice(0, 10)

function botonDia(n: number) {
  const numero = Number(diaDe(n).slice(8, 10))
  return within(screen.getByRole('region', { name: 'Días de la semana' }))
    .getAllByRole('button')
    .find((boton) => boton.querySelector('.inicio-dia-numero')?.textContent === String(numero))!
}

describe('Inicio del voluntario', () => {
  it('reconstruye los turnos de inscripciones antiguas y muestra cada estado', async () => {
    const online = oferta([turnoHora('on1', 0, '09:00', '23:59', 1, 1)], {
      id: 'of-online',
      titulo: 'Tutorías online',
      modalidad: 'online',
      ubicacion: undefined,
    })
    const rara = oferta([turnoHora('ra1', 0, '08:00', '23:59', 2, 0)], {
      id: 'of-rara',
      titulo: 'Sin lugar',
      modalidad: 'otra' as never,
      ubicacion: undefined,
    })
    const antigua = oferta(
      [turnoHora('an1', 1, '10:00', '12:00'), turnoHora('an3', 3, '10:00', '12:00')],
      { id: 'of-antigua', titulo: 'Huerto' },
    )
    simularApi({
      'GET /api/ofertas': { body: [online, rara, antigua] },
      'GET /api/inscripciones/mias': {
        body: [
          // Sin turnos: se deducen del inicio y de la fecha del ultimo dia
          inscripcion({
            id: 'ins-antigua',
            ofertaId: 'of-antigua',
            titulo: 'Huerto',
            estado: 'pendiente',
            inicio: `${diaDe(1)}T10:00:00.000Z`,
            fecha: dia(3),
          }),
          // Sin inicio ni turnos: no ocupa la agenda
          inscripcion({ id: 'ins-vacia', ofertaId: 'of-antigua', estado: 'pendiente' }),
          // De una oferta que ya no se publica: sin lugar y con la imagen por defecto
          inscripcion({
            id: 'ins-perdida',
            ofertaId: 'of-retirada',
            titulo: 'Recogida de alimentos',
            estado: 'aceptada',
            turnos: [
              { id: 'p2', fecha: dia(0), horaInicio: '20:00', horaFin: '23:59' },
              { id: 'p1', fecha: dia(0), horaInicio: '19:00', horaFin: '23:59' },
            ],
          }),
          inscripcion({
            id: 'ins-espera',
            ofertaId: 'of-otra',
            titulo: 'Paseo con mayores',
            estado: 'en_espera',
            turnos: [{ id: 'e1', fecha: dia(3), horaInicio: '09:00', horaFin: '10:00' }],
          }),
          inscripcion({ id: 'ins-cancelada', ofertaId: 'of-online', estado: 'cancelada' }),
        ],
      },
    })
    render(<HomePage usuario={{ ...VOLUNTARIO, nombre: 'Laura Pérez' }} onCerrarSesion={() => {}} />)

    // Hoy: la recogida es la proxima actividad, en un lugar desconocido
    expect(await screen.findByText('Recogida de alimentos', { selector: '.inicio-proxima-titulo' })).toBeInTheDocument()
    expect(screen.getByText(/de 19:00 a 23:59\. Es hoy\./)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: /Hola, Laura\./ })).toBeInTheDocument()
    expect(screen.getAllByText('Confirmada')).toHaveLength(2)
    expect(screen.getByText('1 plaza libre')).toBeInTheDocument()
    expect(screen.getByText('Completa')).toBeInTheDocument()
    expect(screen.getAllByText('Online').length).toBeGreaterThan(0)
    expect(screen.getByText(/\(Online\)$/)).toBeInTheDocument()

    // Manana: el primer turno de la inscripcion antigua
    await userEvent.click(botonDia(1))
    expect(screen.getByText('Pendiente de respuesta')).toBeInTheDocument()
    expect(screen.getByText('No hay más planes publicados para este día')).toBeInTheDocument()

    // Dentro de tres dias: su ultimo turno y la lista de espera sin puesto
    await userEvent.click(botonDia(3))
    expect(screen.getByText('En lista de espera')).toBeInTheDocument()
    expect(screen.getAllByText('Huerto')).not.toHaveLength(0)
  })

  it.each([
    [1, 'Es mañana.'],
    [4, 'Faltan 4 días.'],
  ])('cuenta los días que faltan para la próxima actividad (%i)', async (n, texto) => {
    simularApi({
      'GET /api/ofertas': { body: [] },
      'GET /api/inscripciones/mias': {
        body: [inscripcion({ turnos: [{ id: 't', fecha: dia(n), horaInicio: '10:00', horaFin: '11:00' }] })],
      },
    })
    render(<HomePage usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)

    expect(await screen.findByText(new RegExp(texto))).toBeInTheDocument()
  })

  it('ordena los planes que faltan por cubrir y cuenta las ofertas de cada isla', async () => {
    simularApi({
      'GET /api/ofertas': {
        body: [
          oferta([turnoHora('a', 2, '10:00', '12:00', 4, 2)], { id: 'a', titulo: 'Plan A' }),
          oferta([turnoHora('b', 1, '09:00', '12:00', 4, 2)], { id: 'b', titulo: 'Plan B' }),
          oferta([turnoHora('c', 1, '11:00', '12:00', 0, 0)], { id: 'c', titulo: 'Plan C' }),
          // Termina hoy antes de ahora: ya no cuenta
          oferta([turnoHora('d', 0, '00:00', '00:00')], { id: 'd', titulo: 'Plan D' }),
        ],
      },
      'GET /api/inscripciones/mias': { body: [] },
    })
    render(<HomePage usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)

    expect(await screen.findByRole('heading', { name: 'Les faltan manos' })).toBeInTheDocument()
    const titulos = [...document.querySelectorAll('.inicio-faltan-titulo')].map((p) => p.textContent)
    expect(titulos).toEqual(['Plan B', 'Plan A'])
    expect(screen.getByRole('link', { name: 'Tenerife: 4 oportunidades' })).toBeInTheDocument()
    expect(botonDia(1)).toHaveAccessibleName(/2 planes · |2 planes \(.*2 planes disponibles\)/)
    expect(botonDia(2)).toHaveAccessibleName(/1 plan \(.*1 plan disponible\)/)
  })

  it('abre la isla del mapa con un clic normal y respeta los clics con teclas', async () => {
    simularApi({ 'GET /api/ofertas': { body: [] }, 'GET /api/inscripciones/mias': { body: [] } })
    render(<HomePage usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)
    const isla = await screen.findByRole('link', { name: 'Tenerife: 0 oportunidades' })

    fireEvent.click(isla, { ctrlKey: true })
    expect(window.location.pathname).toBe('/')

    fireEvent.click(isla)
    expect(window.location.pathname).toBe('/oportunidades')
    expect(window.location.search).toBe('?isla=tenerife')
  })

  it('una búsqueda vacía abre todas las oportunidades', async () => {
    simularApi({ 'GET /api/ofertas': { body: [] }, 'GET /api/inscripciones/mias': { body: [] } })
    render(<HomePage usuario={{ ...VOLUNTARIO, nombre: '   ' }} onCerrarSesion={() => {}} />)

    await userEvent.click(await screen.findByRole('button', { name: 'Buscar' }))

    expect(window.location.pathname).toBe('/oportunidades')
    expect(window.location.search).toBe('')
  })

  it('muestra los errores del servidor al cargar ofertas e inscripciones', async () => {
    simularApi({
      'GET /api/ofertas': { status: 500, body: { message: 'Ofertas caídas' } },
      'GET /api/inscripciones/mias': { status: 500, body: {} },
    })
    render(<HomePage usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)

    expect(await screen.findByText('Ofertas caídas')).toBeInTheDocument()
    expect(await screen.findByText('No se pudieron cargar tus inscripciones')).toBeInTheDocument()
  })

  it('avisa si no hay conexión con el servidor', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    render(<HomePage usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)

    expect((await screen.findAllByText('No se pudo conectar con el servidor')).length).toBeGreaterThan(1)
  })

  it('cancela las peticiones al salir de la pantalla', async () => {
    fetchQueEspera()
    const { unmount } = render(<HomePage usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)
    expect(screen.getByText('Cargando tus inscripciones…')).toBeInTheDocument()

    unmount()
    await act(async () => {})
    expect(fetch).toHaveBeenCalled()
  })
})

describe('Inicio de la asociación', () => {
  it('sin solicitudes muestra su próximo turno, sus turnos del día y los que necesitan voluntarios', async () => {
    simularApi({
      'GET /api/ofertas/mias': {
        body: [
          miOferta([turnoHora('h2', 0, '09:00', '23:59', 2, 0), turnoHora('h1', 0, '08:00', '23:59', 0, 0)], {
            id: 'cerrada',
            titulo: 'Tutorías',
            estado: 'cerrada',
            modalidad: 'online',
            ubicacion: undefined,
          }),
          miOferta([turnoHora('m1', 1, '10:00', '12:00', 4, 1)], { id: 'llena', titulo: 'Casi llena' }),
          miOferta([turnoHora('m2', 2, '10:00', '12:00', 4, 3)], { id: 'floja', titulo: 'Floja' }),
          miOferta([turnoHora('m3', 1, '10:00', '12:00', 4, 3)], { id: 'floja2', titulo: 'Floja antes' }),
          miOferta([turnoHora('b1', 1, '10:00', '12:00')], { id: 'borrador', estado: 'borrador' }),
        ],
      },
    })
    render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)

    expect(await screen.findByText('Tutorías', { selector: '.inicio-proxima-titulo' })).toBeInTheDocument()
    expect(screen.getByText(/De 08:00 a 23:59, en Online\. Cubiertas 0 de 0 plazas\. Es hoy\./)).toBeInTheDocument()
    expect(screen.getAllByText('Inscripciones cerradas')).toHaveLength(2)
    expect(screen.getAllByText('Completo')).toHaveLength(2)
    expect(screen.getByRole('img', { name: 'Islas donde tienes actividades: Tenerife (3)' })).toBeInTheDocument()

    const titulos = [...document.querySelectorAll('.inicio-faltan-titulo')].map((p) => p.textContent)
    expect(titulos).toEqual(['Floja antes', 'Floja'])

    await userEvent.click(botonDia(1))
    expect(screen.getByText('1 plaza libre')).toBeInTheDocument()
    expect(screen.getByText('3 plazas libres')).toBeInTheDocument()

    await userEvent.click(botonDia(3))
    expect(document.querySelector('.inicio-titulo-dia')?.textContent).not.toMatch(/hoy|mañana/)
  })

  it('copia el enlace y deja de marcarlo como copiado pasado un rato', async () => {
    simularApi({
      'GET /api/ofertas/mias': {
        body: [
          miOferta([turnoHora('x', 1, '10:00', '12:00', 4, 4)], { id: 'x', titulo: 'Oferta X' }),
          miOferta([turnoHora('y', 2, '10:00', '12:00', 4, 4)], { id: 'y', titulo: 'Oferta Y' }),
        ],
      },
    })
    render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)
    const botones = await screen.findAllByRole('button', { name: 'Copiar enlace' })
    const escribir = vi.fn().mockResolvedValue(undefined)
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText: escribir } })
    vi.useFakeTimers({ toFake: ['setTimeout'] })

    await act(async () => fireEvent.click(botones[0]))
    await act(async () => fireEvent.click(botones[1]))
    expect(escribir).toHaveBeenLastCalledWith(`${window.location.origin}/ofertas/y`)
    expect(screen.getByRole('button', { name: 'Enlace copiado' })).toBeInTheDocument()

    act(() => vi.advanceTimersByTime(2500))
    expect(screen.queryByRole('button', { name: 'Enlace copiado' })).not.toBeInTheDocument()
  })

  it('resume más de tres ofertas con solicitudes y revisa las actividades pasadas', async () => {
    simularApi({
      'GET /api/ofertas/mias': {
        body: [
          miOferta([], { id: 'p1', titulo: 'Uno', candidatosPendientes: 1 }),
          miOferta([], { id: 'p2', titulo: 'Dos', candidatosPendientes: 4 }),
          miOferta([], { id: 'p3', titulo: 'Tres', candidatosPendientes: 2 }),
          miOferta([], { id: 'p4', titulo: 'Cuatro', candidatosPendientes: 3 }),
          miOferta([turno('pas1', -1, 0)], { id: 'pasada-error', titulo: 'Con error' }),
          miOferta([turno('pas2', -1, 0)], { id: 'pasada-valorar', titulo: 'Por valorar' }),
          miOferta([turno('pas3', -1, 0)], { id: 'pasada-caida', titulo: 'Sin respuesta' }),
        ],
      },
      'GET /api/inscripciones/oferta/pasada-error': { status: 500, body: {} },
      'GET /api/inscripciones/oferta/pasada-valorar': {
        body: [{ id: 'c', estado: 'completada', terminada: true, valoracion: null }],
      },
    })
    render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)

    expect(await screen.findByText('Tienes 10 solicitudes por revisar')).toBeInTheDocument()
    expect(screen.getByText('4 en Dos · 3 en Cuatro · 2 en Tres · y más')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Revisar candidatos' })).toHaveAttribute(
      'href',
      '/gestionar-ofertas/p2/candidatos',
    )
    expect(await screen.findByText('1 valoración pendiente')).toBeInTheDocument()
    expect(screen.queryByText('Con error')).not.toBeInTheDocument()
    expect(screen.queryByText('Sin respuesta')).not.toBeInTheDocument()
  })

  it('muestra un error genérico o de conexión al cargar sus ofertas', async () => {
    simularApi({ 'GET /api/ofertas/mias': { status: 500, body: {} } })
    const { unmount } = render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)
    expect(await screen.findAllByText('No se pudieron cargar tus ofertas')).toHaveLength(2)
    unmount()

    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)
    expect(await screen.findAllByText('No se pudo conectar con el servidor')).toHaveLength(2)
  })

  it('cancela la carga de sus ofertas y de las actividades pasadas al salir', async () => {
    fetchQueEspera()
    const primera = render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)
    expect(screen.getByText('Cargando tus ofertas…')).toBeInTheDocument()
    primera.unmount()
    await act(async () => {})

    const pendiente = fetch as unknown as (url: string, opciones: RequestInit) => Promise<Response>
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string, opciones: RequestInit) =>
        url === '/api/ofertas/mias'
          ? Promise.resolve(Response.json([miOferta([turno('pas', -1, 0)])]))
          : pendiente(url, opciones),
      ),
    )
    const segunda = render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)
    expect(await screen.findByText('No tienes actividades próximas')).toBeInTheDocument()
    segunda.unmount()
    await act(async () => {})
  })
})
