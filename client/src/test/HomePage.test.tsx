import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it } from 'vitest'
import HomePage from '../pages/HomePage.tsx'
import { OFERTANTE, VOLUNTARIO, oferta, simularApi, turno } from './api.ts'

function renderizarVoluntario() {
  render(<HomePage usuario={VOLUNTARIO} onCerrarSesion={() => {}} />)
}

afterEach(() => {
  window.history.replaceState(null, '', '/')
})

describe('HomePage', () => {
  it('muestra la agenda vacía del voluntario y permite buscar oportunidades', async () => {
    simularApi({
      'GET /api/ofertas': { body: [] },
      'GET /api/inscripciones/mias': { body: [] },
      'GET /api/notificaciones': { body: { notificaciones: [], noLeidas: 0 } },
    })
    renderizarVoluntario()

    expect(await screen.findByRole('heading', { name: /Hola, Laura/ })).toBeInTheDocument()
    expect(await screen.findByText('Todavía no tienes actividades próximas')).toBeInTheDocument()
    expect(screen.getByText('No hay planes publicados para este día')).toBeInTheDocument()

    await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar oportunidades' }), '  limpieza de playa  ')
    await userEvent.click(screen.getByRole('button', { name: 'Buscar' }))

    expect(window.location.pathname).toBe('/oportunidades')
    expect(new URLSearchParams(window.location.search).get('q')).toBe('limpieza de playa')
  })

  it('permite cambiar el día de la agenda del voluntario', async () => {
    simularApi({
      'GET /api/ofertas': { body: [] },
      'GET /api/inscripciones/mias': { body: [] },
      'GET /api/notificaciones': { body: { notificaciones: [], noLeidas: 0 } },
    })
    renderizarVoluntario()

    const dias = screen.getByRole('region', { name: 'Días de la semana' })
    const manana = screen.getAllByRole('button', { name: /planes disponibles/ })[1]
    await userEvent.click(manana)

    expect(manana).toHaveAttribute('aria-pressed', 'true')
    expect(dias).toBeInTheDocument()
    expect(screen.getByText(/, mañana$/)).toBeInTheDocument()
    expect(screen.getByText('No hay planes publicados para este día')).toBeInTheDocument()
  })

  it('muestra la actividad inscrita, planes disponibles y un aviso de solapamiento', async () => {
    const turnoPropio = turno('propio', 2, 1)
    const turnoDisponible = turno('disponible', 2, 2)
    simularApi({
      'GET /api/ofertas': {
        body: [
          oferta([turnoPropio], { id: 'of-propia', titulo: 'Huerto comunitario' }),
          oferta([turnoDisponible], { id: 'of-disponible', titulo: 'Limpieza de playa' }),
        ],
      },
      'GET /api/inscripciones/mias': {
        body: [{
          id: 'inscripcion-propia',
          ofertaId: 'of-propia',
          titulo: 'Huerto comunitario',
          organizador: 'Asociación',
          fecha: turnoPropio.fecha,
          estado: 'en_espera',
          inicio: turnoPropio.fecha,
          posicionEspera: 1,
          turnos: [{
            id: turnoPropio.id,
            fecha: turnoPropio.fecha,
            horaInicio: turnoPropio.horaInicio,
            horaFin: turnoPropio.horaFin,
          }],
        }],
      },
    })
    renderizarVoluntario()

    await screen.findByText('Huerto comunitario')
    await userEvent.click(screen.getByRole('button', { name: /tienes un plan/ }))

    expect(screen.getByText('En lista de espera (puesto 1)')).toBeInTheDocument()
    expect(screen.getByText('Coincide con Huerto comunitario (10:00 - 13:00)')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Limpieza de playa' })).toBeInTheDocument()
    expect(screen.getByText('2 plazas libres')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver inscripción' })).toHaveAttribute('href', '/mis_inscripciones')
  })

  it('muestra el panel de agenda de la organización sin ofertas publicadas', async () => {
    simularApi({
      'GET /api/ofertas/mias': { body: [] },
      'GET /api/notificaciones': { body: { notificaciones: [], noLeidas: 0 } },
    })
    render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)

    expect(await screen.findByRole('heading', { name: /Hola, Asociación/ })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: 'Mapa de las ocho islas Canarias' })).toBeInTheDocument()
    expect(screen.getByText('No tienes actividades próximas')).toBeInTheDocument()
    expect(screen.getByText('No tienes turnos este día')).toBeInTheDocument()
  })

  it('muestra el error de carga de ofertas de la organización', async () => {
    simularApi({
      'GET /api/ofertas/mias': { status: 500, body: { message: 'No se pudieron cargar tus ofertas' } },
      'GET /api/notificaciones': { body: { notificaciones: [], noLeidas: 0 } },
    })
    render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)

    expect(await screen.findAllByText('No se pudieron cargar tus ofertas')).toHaveLength(2)
  })

  it('resume solicitudes y turnos, muestra actividades por cerrar y permite copiar el enlace', async () => {
    const miOferta = {
      ...oferta([turno('pasado', -2, 1), turno('proximo', 2, 2)]),
      estado: 'publicada',
      terminada: false,
      creadaEn: '2026-10-01T00:00:00.000Z',
      candidatosPendientes: 2,
    }
    simularApi({
      'GET /api/ofertas/mias': { body: [miOferta] },
      'GET /api/inscripciones/oferta/of1': {
        body: [
          { estado: 'aceptada', terminada: true, valoracion: null },
          { estado: 'completada', terminada: true, valoracion: null },
          { estado: 'pendiente', terminada: false, valoracion: null },
          { estado: 'completada', terminada: true, valoracion: { puntuacion: 5 } },
        ],
      },
    })
    render(<HomePage usuario={OFERTANTE} onCerrarSesion={() => {}} />)

    expect(await screen.findByText('Tienes 2 solicitudes por revisar')).toBeInTheDocument()
    expect(screen.getByRole('img', { name: /Islas donde tienes actividades: Tenerife \(1\)/ })).toBeInTheDocument()
    expect(await screen.findByText('1 asistencia por confirmar · 1 valoración pendiente')).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /con solicitudes por revisar/ }))
    expect(screen.getByText('Tus turnos')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver candidatos' })).toHaveAttribute(
      'href',
      '/gestionar-ofertas/of1/candidatos',
    )
    expect(screen.getAllByText('Cubiertas 1 de 3 plazas')).toHaveLength(2)

    await userEvent.click(screen.getByRole('button', { name: 'Copiar enlace' }))
    expect(window.location.pathname).toBe('/ofertas/of1')
  })
})
