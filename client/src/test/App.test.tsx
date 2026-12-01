/**
 * Pruebas de integración de la navegación, sesión y pantalla pública de App.
 */
import { fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import App from '../App.tsx'

vi.mock('../pages/Login.tsx', () => ({
  default: (props: {
    onLogin: (user: { id: string; nombre: string; email: string; rol: 'voluntario' }) => void
    onVolver: () => void
    onRecuperarPassword: () => void
    onRegistro: () => void
  }) => (
    <section data-testid="login-page">
      <button onClick={() => {
        const user = {
          id: 'v1',
          nombre: 'Laura',
          email: 'laura@example.com',
          rol: 'voluntario' as const,
        }
        localStorage.setItem('token', 'token-de-prueba')
        localStorage.setItem('usuario', JSON.stringify(user))
        props.onLogin(user)
      }}>Entrar de prueba</button>
      <button onClick={props.onVolver}>Volver</button>
      <button onClick={props.onRecuperarPassword}>Recuperar</button>
      <button onClick={props.onRegistro}>Crear cuenta</button>
    </section>
  ),
}))

vi.mock('../pages/Register.tsx', () => ({
  default: (props: {
    onRegistro: (user: { id: string; nombre: string; email: string; rol: 'ofertante' }) => void
    onVolver: () => void
    onIrALogin: () => void
  }) => (
    <section data-testid="register-page">
      <button onClick={() => {
        const user = {
          id: 'o1',
          nombre: 'Asociación',
          email: 'asociacion@example.com',
          rol: 'ofertante' as const,
        }
        localStorage.setItem('token', 'token-de-prueba')
        localStorage.setItem('usuario', JSON.stringify(user))
        props.onRegistro(user)
      }}>Registrarme de prueba</button>
      <button onClick={props.onVolver}>Volver</button>
      <button onClick={props.onIrALogin}>Ir a iniciar sesión</button>
    </section>
  ),
}))

vi.mock('../pages/RecuperarPassword.tsx', () => ({
  default: (props: { onVolver: () => void; onIrALogin: () => void }) => (
    <section data-testid="recover-page">
      <button onClick={props.onVolver}>Volver recuperación</button>
      <button onClick={props.onIrALogin}>Iniciar sesión recuperación</button>
    </section>
  ),
}))

vi.mock('../pages/RestablecerPassword.tsx', () => ({
  default: (props: {
    token: string | null
    onVolver: () => void
    onIrALogin: () => void
    onRecuperarPassword: () => void
    onPasswordCambiada: () => void
  }) => (
    <section data-testid="reset-page">
      <span>{props.token ?? 'sin token'}</span>
      <button onClick={props.onVolver}>Volver restablecer</button>
      <button onClick={props.onIrALogin}>Login restablecer</button>
      <button onClick={props.onRecuperarPassword}>Recuperación restablecer</button>
      <button onClick={props.onPasswordCambiada}>Contraseña cambiada</button>
    </section>
  ),
}))

vi.mock('../pages/HomePage.tsx', () => ({
  default: (props: { usuario: { nombre: string }; onCerrarSesion: () => void }) => (
    <section data-testid="authenticated-home">
      <span>{props.usuario.nombre}</span>
      <a href="/oportunidades">Abrir oportunidades</a>
      <button onClick={props.onCerrarSesion}>Cerrar sesión de prueba</button>
    </section>
  ),
}))

vi.mock('../pages/OfertaDetalle.tsx', () => ({
  default: (props: { ofertaId: string }) => <div data-testid="oferta-page">{props.ofertaId}</div>,
}))
vi.mock('../pages/GestionarOfertas.tsx', () => ({
  default: () => <div data-testid="gestion-page" />,
}))
vi.mock('../pages/VolunteerProfile.tsx', () => ({
  default: () => <div data-testid="volunteer-profile-page" />,
}))
vi.mock('../pages/OrganizationProfile.tsx', () => ({
  default: (props: { onUsuarioActualizado: (user: { id: string; nombre: string; email: string; rol: 'ofertante' }) => void }) => (
    <section data-testid="organization-profile-page">
      <button onClick={() => props.onUsuarioActualizado({
        id: 'o1',
        nombre: 'Entidad actualizada',
        email: 'asociacion@example.com',
        rol: 'ofertante',
      })}>Actualizar usuario</button>
    </section>
  ),
}))
vi.mock('../pages/Oportunidades.tsx', () => ({
  default: () => <div data-testid="oportunidades-page" />,
}))
vi.mock('../pages/MisInscripciones.tsx', () => ({
  default: () => <div data-testid="inscripciones-page" />,
}))
vi.mock('../pages/EditarOferta.tsx', () => ({
  default: (props: { ofertaId: string }) => <div data-testid="editar-page">{props.ofertaId}</div>,
}))
vi.mock('../pages/PublicarOferta.tsx', () => ({
  default: () => <div data-testid="publicar-page" />,
}))
vi.mock('../pages/Candidatos.tsx', () => ({
  default: (props: { ofertaId: string }) => <div data-testid="candidatos-page">{props.ofertaId}</div>,
}))
vi.mock('../pages/Empleo.tsx', () => ({
  default: () => <div data-testid="empleo-page" />,
}))
vi.mock('../pages/OfertaEmpleoDetalle.tsx', () => ({
  default: (props: { ofertaId: string }) => <div data-testid="empleo-detalle-page">{props.ofertaId}</div>,
}))
vi.mock('../pages/VoluntariosRecomendados.tsx', () => ({
  default: (props: { ofertaId: string }) => <div data-testid="recomendados-page">{props.ofertaId}</div>,
}))
vi.mock('../pages/Retos.tsx', () => ({
  default: () => <div data-testid="retos-page" />,
}))

function irA(path: string) {
  window.history.replaceState(null, '', path)
}

function guardarSesion(rol: 'voluntario' | 'ofertante' = 'voluntario') {
  localStorage.setItem('usuario', JSON.stringify({
    id: 'u1',
    nombre: 'Laura',
    email: 'laura@example.com',
    rol,
  }))
  localStorage.setItem('token', 'token-de-prueba')
}

afterEach(() => {
  irA('/')
})

beforeEach(() => {
  vi.stubGlobal('scrollTo', vi.fn())
})

describe('App', () => {
  it('muestra la página pública y abre y cierra el banner de ayuda', async () => {
    irA('/')
    render(<App />)

    expect(screen.getByRole('heading', { name: 'El voluntariado se adapta a tu tiempo, no al revés' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Necesito ayuda' }))
    expect(screen.getByRole('dialog', { name: '¿Necesitas ayuda?' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar ayuda' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('el banner de ayuda dirige al registro y permite iniciar sesión', async () => {
    irA('/')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Necesito ayuda' }))
    await user.click(screen.getByRole('button', { name: 'Crear una cuenta' }))
    expect(screen.getByTestId('register-page')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ir a iniciar sesión' }))
    expect(screen.getByTestId('login-page')).toBeInTheDocument()
  })

  it('permite abrir acceso, recuperar contraseña y volver al inicio', async () => {
    irA('/')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('link', { name: 'Iniciar sesión' }))
    expect(screen.getByTestId('login-page')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Recuperar' }))
    expect(screen.getByTestId('recover-page')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Iniciar sesión recuperación' }))
    expect(screen.getByTestId('login-page')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.getByRole('heading', { name: 'El voluntariado se adapta a tu tiempo, no al revés' })).toBeInTheDocument()
  })

  it('guarda una sesión iniciada y la elimina al cerrar sesión', async () => {
    irA('/')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('link', { name: 'Iniciar sesión' }))
    await user.click(screen.getByRole('button', { name: 'Entrar de prueba' }))
    expect(screen.getByTestId('authenticated-home')).toHaveTextContent('Laura')
    expect(JSON.parse(localStorage.getItem('usuario')!)).toMatchObject({ rol: 'voluntario' })

    await user.click(screen.getByRole('button', { name: 'Cerrar sesión de prueba' }))
    expect(screen.getByRole('heading', { name: 'El voluntariado se adapta a tu tiempo, no al revés' })).toBeInTheDocument()
    expect(localStorage.getItem('usuario')).toBeNull()
    expect(localStorage.getItem('token')).toBeNull()
  })

  it('recupera sesión válida y tolera datos de sesión JSON inválidos', () => {
    irA('/')
    guardarSesion()
    const { unmount } = render(<App />)
    expect(screen.getByTestId('authenticated-home')).toHaveTextContent('Laura')
    unmount()

    localStorage.setItem('usuario', '{')
    render(<App />)
    expect(screen.getByRole('heading', { name: 'El voluntariado se adapta a tu tiempo, no al revés' })).toBeInTheDocument()
  })

  it('navega a una ruta interna sin recargar la aplicación y responde a popstate', async () => {
    irA('/')
    guardarSesion()
    render(<App />)

    await userEvent.click(screen.getByRole('link', { name: 'Abrir oportunidades' }))
    expect(screen.getByTestId('oportunidades-page')).toBeInTheDocument()
    expect(window.location.pathname).toBe('/oportunidades')

    irA('/')
    fireEvent.popState(window)
    expect(await screen.findByTestId('authenticated-home')).toBeInTheDocument()
  })

  it.each([
    ['/ofertas/oferta-1', 'voluntario', 'oferta-page', 'oferta-1'],
    ['/oportunidades', 'voluntario', 'oportunidades-page', null],
    ['/retos', 'voluntario', 'retos-page', null],
    ['/empleo', 'voluntario', 'empleo-page', null],
    ['/empleo/empleo-1', 'voluntario', 'empleo-detalle-page', 'empleo-1'],
    ['/mis_inscripciones', 'voluntario', 'inscripciones-page', null],
    ['/perfil', 'voluntario', 'volunteer-profile-page', null],
    ['/gestionar-ofertas', 'ofertante', 'gestion-page', null],
    ['/gestionar-ofertas/nueva', 'ofertante', 'publicar-page', null],
    ['/gestionar-ofertas/oferta-2/editar', 'ofertante', 'editar-page', 'oferta-2'],
    ['/gestionar-ofertas/oferta-3/candidatos', 'ofertante', 'candidatos-page', 'oferta-3'],
    ['/perfil', 'ofertante', 'organization-profile-page', null],
    ['/gestionar-ofertas/oferta-4/recomendados', 'ofertante', 'recomendados-page', 'oferta-4'],
  ] as const)('muestra la ruta %s para el rol %s', (path, rol, testId, contenido) => {
    irA(path)
    guardarSesion(rol)
    render(<App />)

    const page = screen.getByTestId(testId)
    expect(page).toBeInTheDocument()
    if (contenido) expect(page).toHaveTextContent(contenido)
  })

  it('redirige las rutas protegidas a la página de inicio si el rol no corresponde', () => {
    irA('/retos')
    guardarSesion('ofertante')
    const { unmount } = render(<App />)
    expect(screen.getByTestId('authenticated-home')).toBeInTheDocument()
    unmount()

    irA('/gestionar-ofertas')
    guardarSesion('voluntario')
    render(<App />)
    expect(screen.getByTestId('authenticated-home')).toBeInTheDocument()
  })

  it('entrega el token del enlace de restablecimiento y permite volver a login', async () => {
    irA('/restablecer-password?token=abc123')
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByTestId('reset-page')).toHaveTextContent('abc123')
    await user.click(screen.getByRole('button', { name: 'Login restablecer' }))
    expect(screen.getByTestId('login-page')).toBeInTheDocument()
  })

  it('limpia la sesión cuando se completa el cambio de contraseña', async () => {
    irA('/restablecer-password?token=abc123')
    guardarSesion()
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Contraseña cambiada' }))
    expect(localStorage.getItem('token')).toBeNull()
    expect(localStorage.getItem('usuario')).toBeNull()
  })

  it('recorre las experiencias desde las flechas y los indicadores', async () => {
    irA('/')
    const user = userEvent.setup()
    render(<App />)

    expect(screen.getByAltText('Ayuda en tu comunidad')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Experiencia anterior' }))
    expect(screen.getByAltText('Cada acción cuenta')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ver experiencia 2' }))
    expect(screen.getByAltText('Comparte tu tiempo')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Experiencia siguiente' }))
    expect(screen.getByAltText('Cada acción cuenta')).toBeInTheDocument()
  })

  it('permite actualizar los datos de sesión desde el perfil de organización', async () => {
    irA('/perfil')
    guardarSesion('ofertante')
    render(<App />)

    await userEvent.click(screen.getByRole('button', { name: 'Actualizar usuario' }))
    expect(JSON.parse(localStorage.getItem('usuario')!)).toMatchObject({ nombre: 'Entidad actualizada' })
  })

  it('recorre los botones de volver de acceso, registro y recuperación', async () => {
    irA('/')
    const user = userEvent.setup()
    render(<App />)

    await user.click(screen.getByRole('button', { name: 'Registrarse' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    await user.click(screen.getByRole('link', { name: 'Iniciar sesión' }))
    await user.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    expect(screen.getByTestId('register-page')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ir a iniciar sesión' }))
    await user.click(screen.getByRole('button', { name: 'Recuperar' }))
    await user.click(screen.getByRole('button', { name: 'Volver recuperación' }))
    expect(screen.getByRole('button', { name: 'Necesito ayuda' })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Necesito ayuda' }))
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Iniciar sesión' }))
    expect(screen.getByTestId('login-page')).toBeInTheDocument()
  })

  it('desde el enlace de restablecer vuelve al inicio o a recuperar la contraseña', async () => {
    const user = userEvent.setup()
    irA('/restablecer-password?token=abc')
    const sinSesion = render(<App />)
    await user.click(screen.getByRole('button', { name: 'Recuperación restablecer' }))
    expect(screen.getByTestId('recover-page')).toBeInTheDocument()
    sinSesion.unmount()

    irA('/restablecer-password?token=abc')
    const otraVez = render(<App />)
    await user.click(screen.getByRole('button', { name: 'Volver restablecer' }))
    expect(screen.getByRole('button', { name: 'Necesito ayuda' })).toBeInTheDocument()
    otraVez.unmount()

    // Con sesion, volver lleva a la zona autenticada
    irA('/restablecer-password?token=abc')
    guardarSesion()
    const conSesion = render(<App />)
    await user.click(screen.getByRole('button', { name: 'Volver restablecer' }))
    expect(screen.getByTestId('authenticated-home')).toBeInTheDocument()
    conSesion.unmount()

    // Con sesion, ir a login y volver muestra la portada con el saludo
    irA('/restablecer-password?token=abc')
    render(<App />)
    await user.click(screen.getByRole('button', { name: 'Login restablecer' }))
    await user.click(screen.getByRole('button', { name: 'Volver' }))
    expect(screen.getByText('Hola, Laura')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cerrar sesión' }))
    expect(screen.getByRole('button', { name: 'Registrarse' })).toBeInTheDocument()
  })

  it('solo intercepta los clics en enlaces internos que cambian de pantalla', () => {
    irA('/oportunidades')
    guardarSesion()
    render(<App />)
    const enlaces = document.createElement('div')
    enlaces.innerHTML = `
      <a href="/empleo" id="interno">Empleo</a>
      <a href="/empleo" target="_blank" id="nueva-pestana">Empleo</a>
      <a href="https://externo.example/empleo" id="externo">Externo</a>
      <a href="/oportunidades#filtros" id="seccion">Filtros</a>
      <a href="/contacto" id="sin-pantalla">Contacto</a>
      <a href="/" id="inicio">Inicio</a>
      <span id="texto">Texto</span>`
    document.body.appendChild(enlaces)
    const clic = (id: string, opciones: MouseEventInit = {}) =>
      fireEvent.click(document.getElementById(id)!, opciones)

    try {
      for (const opciones of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
        expect(clic('interno', opciones)).toBe(true)
      }
      const prevenido = document.getElementById('interno')!
      prevenido.addEventListener('click', (evento) => evento.preventDefault(), { once: true })
      clic('interno')
      expect(screen.getByTestId('oportunidades-page')).toBeInTheDocument()

      expect(clic('texto')).toBe(true)
      expect(clic('nueva-pestana')).toBe(true)
      expect(clic('externo')).toBe(true)
      expect(clic('seccion')).toBe(true)
      expect(clic('sin-pantalla')).toBe(true)
      expect(window.location.pathname).toBe('/oportunidades')

      // Desde otra pantalla, "/" vuelve al inicio sin recargar
      expect(clic('inicio')).toBe(false)
      expect(screen.getByTestId('authenticated-home')).toBeInTheDocument()
      // Ya en el inicio, "/" no se intercepta
      expect(clic('inicio')).toBe(true)

      expect(clic('interno')).toBe(false)
      expect(screen.getByTestId('empleo-page')).toBeInTheDocument()
    } finally {
      enlaces.remove()
    }
  })

  it('al abrir una pantalla con una sección en la URL se desplaza hasta ella', () => {
    const seccion = document.createElement('section')
    seccion.id = 'destino'
    const desplazar = vi.fn()
    seccion.scrollIntoView = desplazar
    document.body.appendChild(seccion)
    irA('/empleo#destino')
    guardarSesion()

    try {
      render(<App />)
      expect(desplazar).toHaveBeenCalled()
      expect(window.scrollTo).not.toHaveBeenCalled()
    } finally {
      seccion.remove()
    }
  })

  it('en el inicio con una sección que no existe no se desplaza', () => {
    irA('/#no-existe')
    render(<App />)
    expect(window.scrollTo).not.toHaveBeenCalled()
  })
})
