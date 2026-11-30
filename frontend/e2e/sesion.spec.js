import { expect, test } from '@playwright/test'
import { ADMIN, enlacesDelMenu, iniciarSesion } from './apoyo.js'

test.describe('Autenticación (HU-001, HU-002)', () => {
  test('la raíz lleva al login y no quedan restos del demo de mockups', async ({ page }) => {
    await page.goto('/')
    await expect(page).toHaveURL(/\/login$/)
    await expect(page.getByRole('heading', { name: 'Iniciar sesión' })).toBeVisible()

    // Sin correo precargado, sin credenciales a la vista y sin enlace al índice de mockups.
    await expect(page.getByLabel('Correo institucional')).toHaveValue('')
    await expect(page.getByText(/mockup/i)).toHaveCount(0)
    await expect(page.getByText(ADMIN.clave)).toHaveCount(0)
    // El login sobrio no ofrece recuperación de contraseña, pero sí deja ver la que se escribe.
    await expect(page.getByText('¿Olvidaste tu contraseña?')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Mostrar la contraseña' })).toBeVisible()
  })

  test('las credenciales inválidas muestran el mensaje del servicio', async ({ page }) => {
    await page.goto('/login')
    await page.getByLabel('Correo institucional').fill(ADMIN.correo)
    await page.getByRole('textbox', { name: 'Contraseña' }).fill('clave-equivocada')
    await page.getByRole('button', { name: 'Ingresar' }).click()

    await expect(page.getByText('El correo o la contraseña no son correctos.')).toBeVisible()
    await expect(page).toHaveURL(/\/login$/)
  })

  test('el administrador entra al panel con sus datos reales', async ({ page }) => {
    await iniciarSesion(page)

    await expect(page.getByRole('heading', { name: `Buen día, ${ADMIN.nombre}` })).toBeVisible()
    // El rol se dice una sola vez, en la barra superior; el subtítulo ya no lo repite.
    await expect(page.locator('.topbar .badge', { hasText: 'Administrador' })).toBeVisible()
    await expect(page.getByText('Rol Administrador')).toHaveCount(0)
    await expect(page.getByRole('link', { name: 'Mi perfil' })).toBeVisible()
    // Cifras reales del API: los 6 roles sembrados (ninguna prueba crea roles) y un
    // conteo de áreas, que otras pruebas pueden aumentar.
    await expect(page.getByRole('link', { name: /Roles definidos\s*6/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /Áreas activas\s*\d+/ })).toBeVisible()
    await expect(page.getByRole('link', { name: /\d+\s*usuarios activos/ })).toBeVisible()

    // El menú cambió con el rediseño: además de administración aparecen radicación,
    // flujo de trabajo y auditoría, y solo se ofrece lo que el rol puede hacer.
    await expect(enlacesDelMenu(page)).toHaveText([
      'Panel', 'Radicados', 'Expediente', 'Plantillas', 'Copias recibidas',
      'Bandeja', 'Flujos', 'Grupos', 'Bitácora', 'Operación',
      'Usuarios', 'Roles y permisos', 'Parámetros',
    ])

    // Cada acción frecuente del panel trae su tecla y la tecla funciona.
    await expect(page.getByRole('link', { name: /Nuevo usuario/ }).locator('kbd')).toHaveText('U')
    await page.keyboard.press('u')
    await expect(page).toHaveURL(/\/app\/usuarios$/)
    await expect(page.getByRole('dialog', { name: 'Nuevo usuario' })).toBeVisible()
  })

  test('las rutas que no existen vuelven al panel', async ({ page }) => {
    await iniciarSesion(page)
    for (const ruta of ['/app/ruta-inventada', '/no-existe']) {
      await page.goto(ruta)
      await expect(page).toHaveURL(/\/app$/)
    }
  })

  test('el administrador abre las vistas nuevas de radicación y de flujos', async ({ page }) => {
    await iniciarSesion(page)
    for (const [ruta, titulo] of [['/app/radicacion', 'Radicación'], ['/app/bandeja', 'Bandeja de entrada'], ['/app/flujos', 'Flujos']]) {
      await page.goto(ruta)
      await expect(page).toHaveURL(new RegExp(`${ruta}$`))
      await expect(page.getByRole('heading', { name: titulo }).first()).toBeVisible()
    }
  })

  test('la paleta de órdenes lleva a una sección con el teclado', async ({ page }) => {
    await iniciarSesion(page)
    await page.getByRole('button', { name: 'Buscar una sección' }).click()
    const buscar = page.getByRole('searchbox', { name: 'Buscar una sección' })
    await expect(buscar).toBeFocused()
    await buscar.fill('bitácora')
    await page.getByRole('option', { name: /Bitácora/ }).click()
    await expect(page).toHaveURL(/\/app\/bitacora$/)
  })

  test('cerrar sesión vuelve al login y protege las páginas privadas', async ({ page }) => {
    await iniciarSesion(page)
    await page.getByRole('button', { name: 'Cerrar sesión' }).click()
    await expect(page).toHaveURL(/\/login$/)

    await page.goto('/app/usuarios')
    await expect(page).toHaveURL(/\/login$/)
  })
})
