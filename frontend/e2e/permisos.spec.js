import { expect, test } from '@playwright/test'
import {
  CLAVE_PRUEBA, asignarRoles, crearUsuario, enlacesDelMenu, iniciarSesion, tokenAdmin,
} from './apoyo.js'

test.describe('Permisos y sesión (HU-013)', () => {
  test('un usuario sin permisos administrativos no ve ni abre esas vistas', async ({ page, request }) => {
    const admin = await tokenAdmin(request)
    const auditor = await crearUsuario(request, admin, ['Auditor'])

    await iniciarSesion(page, { correo: auditor.correo, clave: CLAVE_PRUEBA })
    // El Auditor consulta el expediente, la bitácora y las copias que recibe; no
    // administra usuarios ni diseña flujos.
    await expect(enlacesDelMenu(page)).toHaveText(['Panel', 'Expediente', 'Copias recibidas', 'Bitácora', 'Operación'])
    // Su panel es el de jornada: ofrece solo lo que puede hacer (bitácora, copias, expediente)
    // y ninguna acción de administración.
    await expect(page.getByRole('link', { name: /Bitácora/ }).locator('kbd').first()).toHaveText('G')
    await expect(page.getByRole('link', { name: /Copias recibidas/ }).locator('kbd').first()).toHaveText('C')
    await expect(page.getByRole('link', { name: /Nuevo usuario/ })).toHaveCount(0)
    await expect(page.getByRole('link', { name: /Radicar un documento/ })).toHaveCount(0)

    // Escribir la URL a mano tampoco muestra la vista.
    await page.goto('/app/usuarios')
    await expect(page).toHaveURL(/\/app$/)
  })

  test('renueva un token de acceso vencido sin sacar al usuario', async ({ page }) => {
    await iniciarSesion(page)

    // Simula un token vencido: el cliente debe renovarlo con el refresco y repetir la petición.
    const refrescoAntes = await page.evaluate(() => {
      const sesion = JSON.parse(localStorage.getItem('neptuno.sesion'))
      sesion.acceso.token = 'token-vencido'
      localStorage.setItem('neptuno.sesion', JSON.stringify(sesion))
      return sesion.refresco.token
    })

    await enlacesDelMenu(page).filter({ hasText: 'Roles y permisos' }).click()
    await expect(page).toHaveURL(/\/app\/roles$/)
    await expect(page.locator('.list-row', { hasText: 'Administrador' })).toBeVisible()

    const sesion = await page.evaluate(() => JSON.parse(localStorage.getItem('neptuno.sesion')))
    expect(sesion.acceso.token).not.toBe('token-vencido')
    expect(sesion.refresco.token).not.toBe(refrescoAntes)
  })

  test('al cambiar los roles de un usuario conectado, su menú se actualiza', async ({ page, request }) => {
    const admin = await tokenAdmin(request)
    const usuario = await crearUsuario(request, admin, ['Radicador'])

    await iniciarSesion(page, { correo: usuario.correo, clave: CLAVE_PRUEBA })
    await expect(enlacesDelMenu(page)).toHaveText([
      'Panel', 'Radicados', 'Expediente', 'Plantillas', 'Copias recibidas', 'Parámetros',
    ])

    // El iat del JWT tiene precisión de segundos: el cambio debe ser posterior al login.
    await page.waitForTimeout(1100)
    await asignarRoles(request, admin, usuario.id, ['Auditor'])

    // La siguiente petición recibe 401, el cliente renueva y recarga la sesión.
    await page.reload()
    await expect(enlacesDelMenu(page)).toHaveText(['Panel', 'Expediente', 'Copias recibidas', 'Bitácora', 'Operación'])
    await expect(page).toHaveURL(/\/app$/)
  })
})
