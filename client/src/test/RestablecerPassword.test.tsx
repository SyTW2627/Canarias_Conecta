import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import RestablecerPassword from '../pages/RestablecerPassword.tsx'
import { simularApi } from './api.ts'

function abrir(token: string | null = 'token-valido') {
  const props = {
    onVolver: vi.fn(),
    onIrALogin: vi.fn(),
    onRecuperarPassword: vi.fn(),
    onPasswordCambiada: vi.fn(),
  }
  render(<RestablecerPassword token={token} {...props} />)
  return props
}

describe('RestablecerPassword', () => {
  it('informa si el enlace no contiene token y ofrece solicitar otro', async () => {
    const props = abrir(null)

    expect(screen.getByRole('alert')).toHaveTextContent('El enlace no es válido')
    expect(screen.queryByLabelText('Contraseña nueva')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Pedir otro enlace' }))
    expect(props.onRecuperarPassword).toHaveBeenCalledOnce()
  })

  it('valida la longitud mínima y la coincidencia antes de llamar a la API', async () => {
    const llamadas = simularApi({})
    abrir()
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Contraseña nueva'), 'corta')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'corta')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('alert')).toHaveTextContent('al menos 8 caracteres')
    expect(llamadas).toHaveLength(0)

    await user.clear(screen.getByLabelText('Contraseña nueva'))
    await user.type(screen.getByLabelText('Contraseña nueva'), 'ClaveSegura1')
    await user.clear(screen.getByLabelText('Repite la contraseña'))
    await user.type(screen.getByLabelText('Repite la contraseña'), 'ClaveSegura2')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Las contraseñas no coinciden')
    expect(llamadas).toHaveLength(0)
  })

  it('envía la nueva contraseña, invalida la sesión y confirma el éxito', async () => {
    const llamadas = simularApi({
      'POST /api/auth/restablecer-password': {
        body: { message: 'Contraseña actualizada correctamente' },
      },
    })
    const props = abrir()
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Contraseña nueva'), 'ClaveSegura1')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'ClaveSegura1')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))

    expect(await screen.findByRole('status')).toHaveTextContent('Contraseña actualizada correctamente')
    expect(llamadas[0].cuerpo).toEqual({ token: 'token-valido', password: 'ClaveSegura1' })
    expect(props.onPasswordCambiada).toHaveBeenCalledOnce()
    expect(screen.queryByRole('button', { name: 'Pedir otro enlace' })).not.toBeInTheDocument()
  })

  it('muestra errores del servidor y no invalida sesión cuando la petición falla', async () => {
    simularApi({
      'POST /api/auth/restablecer-password': {
        status: 400,
        body: { message: 'El enlace ha caducado' },
      },
    })
    const props = abrir()
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Contraseña nueva'), 'ClaveSegura1')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'ClaveSegura1')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('El enlace ha caducado')
    expect(props.onPasswordCambiada).not.toHaveBeenCalled()
  })

  it('muestra un error de conexión y permite mostrar u ocultar la contraseña', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    abrir()
    const user = userEvent.setup()
    const password = screen.getByLabelText('Contraseña nueva')

    await user.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(password).toHaveAttribute('type', 'text')
    await user.click(screen.getByRole('button', { name: 'Ocultar contraseña' }))
    expect(password).toHaveAttribute('type', 'password')

    await user.type(password, 'ClaveSegura1')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'ClaveSegura1')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor')
  })
})

describe('RestablecerPassword: errores sin explicación', () => {
  it('usa un mensaje por defecto', async () => {
    simularApi({ 'POST /api/auth/restablecer-password': { status: 500, body: {} } })
    abrir()
    const user = userEvent.setup()

    await user.type(screen.getByLabelText('Contraseña nueva'), 'ClaveSegura1')
    await user.type(screen.getByLabelText('Repite la contraseña'), 'ClaveSegura1')
    await user.click(screen.getByRole('button', { name: 'Cambiar contraseña' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo cambiar la contraseña')
  })
})
