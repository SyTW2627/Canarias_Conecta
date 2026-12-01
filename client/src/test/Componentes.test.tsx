/**
 * Proyecto: Canarias Conecta
 * Integrantes: Estela Fernandez Trujillo, Airam Prieto Gonzalez, Sergio Gonzalez Sanchez
 * Funcion: Tests de los casos particulares de los componentes y utilidades compartidos.
 */
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import MarcoAutenticado from '../components/MarcoAutenticado.tsx'
import { AvatarVoluntario } from '../components/PerfilVoluntario.tsx'
import TarjetaOferta from '../components/TarjetaOferta.tsx'
import { lugarDeEmpleo } from '../empleo.ts'
import { VOLUNTARIO, oferta, simularApi, turno } from './api.ts'

describe('lugarDeEmpleo', () => {
  it('usa los nombres conocidos y deja tal cual los desconocidos', () => {
    expect(lugarDeEmpleo({ modalidad: 'presencial', ubicacion: { isla: 'tenerife', municipio: 'Adeje' } })).toBe(
      'Adeje, Tenerife',
    )
    expect(lugarDeEmpleo({ modalidad: 'mixta', ubicacion: { isla: 'atlantida', municipio: 'Capital' } })).toBe(
      'Capital, atlantida · Mixta',
    )
    expect(lugarDeEmpleo({ modalidad: 'online', ubicacion: undefined })).toBe('Online')
    expect(lugarDeEmpleo({ modalidad: 'teletrabajo' as never, ubicacion: undefined })).toBe('teletrabajo')
  })
})

describe('MarcoAutenticado', () => {
  it('sin clase extra el main solo lleva la clase común', () => {
    simularApi({})
    render(
      <MarcoAutenticado usuario={VOLUNTARIO} onCerrarSesion={() => {}} activa="empleo">
        <p>Contenido</p>
      </MarcoAutenticado>,
    )

    expect(screen.getByRole('main')).toHaveAttribute('class', 'authenticated-main')
  })
})

describe('AvatarVoluntario', () => {
  it('muestra la foto si el voluntario tiene una', () => {
    const { container } = render(
      <AvatarVoluntario
        voluntario={{
          id: 'v1', nombre: 'Ana Pérez', avatarUrl: '/ana.png', isla: null, municipio: null, edad: null,
          biografia: null, intereses: [], habilidades: [], idiomas: [],
          estadisticas: { horasTotales: 0, colaboraciones: 0, valoracionMedia: 0, numValoraciones: 0 },
        }}
      />,
    )

    expect(container.querySelector('img')).toHaveAttribute('src', '/ana.png')
  })
})

describe('TarjetaOferta', () => {
  it('en una oferta sin ubicación muestra la modalidad', () => {
    render(<TarjetaOferta oferta={oferta([turno('t1', 2, 1)], { modalidad: 'online', ubicacion: undefined })} />)

    expect(screen.getByText('Online')).toBeInTheDocument()
  })
})
