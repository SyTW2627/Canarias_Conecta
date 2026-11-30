import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import RecuperarPassword from '../pages/RecuperarPassword.tsx'
import { simularApi } from './api.ts'

function abrir() {
  const props = { onVolver: vi.fn(), onIrALogin: vi.fn() }
  render(<RecuperarPassword {...props} />)
  return props
}

describe('RecuperarPassword', () => {
  it('mantiene deshabilitado el envío sin email y ofrece volver a otras pantallas', async () => {
    simularApi({})
    const props = abrir()
    const user = userEvent.setup()

    expect(screen.getByRole('button', { name: 'Enviar enlace' })).toBeDisabled()
    await user.click(screen.getByRole('button', { name: /Logo de Canarias Conecta/ }))
    await user.click(screen.getByRole('button', { name: 'Volver a iniciar sesión' }))

    expect(props.onVolver).toHaveBeenCalledOnce()
    expect(props.onIrALogin).toHaveBeenCalledOnce()
  })

  it('solicita un enlace y muestra la confirmación devuelta por el servidor', async () => {
    const llamadas = simularApi({
      'POST /api/auth/recuperar-password': {
        body: { message: 'Si el correo existe, recibirás un enlace.' },
      },
    })
    abrir()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'laura@ejemplo.com')
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Si el correo existe, recibirás un enlace. Revisa también la carpeta de spam.',
    )
    expect(llamadas[0]).toMatchObject({
      metodo: 'POST',
      ruta: '/api/auth/recuperar-password',
      cuerpo: { email: 'laura@ejemplo.com' },
    })
    expect(screen.queryByLabelText('Email')).not.toBeInTheDocument()
  })

  it('muestra el error del servidor o el mensaje por defecto', async () => {
    simularApi({
      'POST /api/auth/recuperar-password': { status: 500, body: {} },
    })
    abrir()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'laura@ejemplo.com')
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo enviar el correo')
  })

  it('informa si no puede conectar con el servidor', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')))
    abrir()
    const user = userEvent.setup()
    await user.type(screen.getByLabelText('Email'), 'laura@ejemplo.com')
    await user.click(screen.getByRole('button', { name: 'Enviar enlace' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No se pudo conectar con el servidor')
  })
})
