import { expect, test } from '@playwright/test'
import { ADMIN, enlacesDelMenu, iniciarSesion } from './apoyo.js'

// PNG de 1×1: basta para que el servicio reconozca la firma del formato.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

test.describe('Perfil y menú', () => {
  test.beforeEach(async ({ page }) => {
    await iniciarSesion(page)
  })

  test('el menú tiene un solo tope de Tab y se recorre con las flechas', async ({ page }) => {
    const topes = page.locator('aside a[data-nav][tabindex="0"]')
    await expect(topes).toHaveCount(1)
    await expect(topes).toHaveText('Panel')

    await topes.focus()
    await page.keyboard.press('ArrowDown')
    await expect(page.locator('aside a[data-nav]:focus')).not.toHaveText('Panel')
    await page.keyboard.press('Home')
    await expect(page.locator('aside a[data-nav]:focus')).toHaveText('Panel')

    // Tab sale del menú en vez de recorrer cada opción.
    await page.keyboard.press('Tab')
    await expect(page.locator('aside :focus')).toHaveCount(0)
  })

  test('la persona cambia y quita su foto, y se valida el formato', async ({ page }) => {
    await page.getByRole('link', { name: 'Mi perfil' }).click()
    await expect(page.getByRole('heading', { name: 'Mi perfil' })).toBeVisible()

    const selector = page.getByLabel('Elegir foto')
    await selector.setInputFiles({ name: 'nota.txt', mimeType: 'text/plain', buffer: Buffer.from('no soy una imagen') })
    await expect(page.getByText('La foto debe ser una imagen JPEG, PNG o WebP.')).toBeVisible()

    await selector.setInputFiles({ name: 'grande.png', mimeType: 'image/png', buffer: Buffer.alloc(2 * 1024 * 1024 + 1) })
    await expect(page.getByText('La foto no puede superar los 2 MB.')).toBeVisible()

    await selector.setInputFiles({ name: 'yo.png', mimeType: 'image/png', buffer: PNG })
    // Antes de subirla se encuadra: el círculo de recorte y el control de acercamiento.
    const encuadre = page.getByRole('dialog', { name: 'Encuadra tu foto' })
    await expect(encuadre.getByLabel('Acercamiento', { exact: true })).toBeVisible()
    await encuadre.getByRole('button', { name: 'Acercar' }).click()
    await encuadre.getByRole('button', { name: 'Guardar foto' }).click()
    await expect(encuadre).toBeHidden()
    await expect(page.getByText('Tu foto se actualizó.')).toBeVisible()
    await expect(page.locator('.perfil-foto .avatar.foto img')).toBeVisible()

    // Los demás la ven en el bloque del usuario.
    await enlacesDelMenu(page).filter({ hasText: 'Usuarios' }).click()
    await page.getByPlaceholder('Buscar por nombre o correo…').fill(ADMIN.correo)
    await expect(page.locator('article.usuario-bloque', { hasText: ADMIN.correo }).locator('.avatar.foto img')).toBeVisible()

    await page.getByRole('link', { name: 'Mi perfil' }).click()
    await page.getByRole('button', { name: 'Quitar foto' }).click()
    await expect(page.getByText('Quitaste tu foto.')).toBeVisible()
    await expect(page.locator('.perfil-foto .avatar.foto img')).toHaveCount(0)
  })

  test('la contraseña se cambia desde un formulario lateral que se cierra con Esc', async ({ page }) => {
    await page.getByRole('link', { name: 'Mi perfil' }).click()
    // Cerrado no ocupa lugar: solo el botón.
    await expect(page.getByLabel('Contraseña actual')).toHaveCount(0)

    await page.getByRole('button', { name: 'Cambiar contraseña' }).click()
    const panel = page.getByRole('dialog', { name: 'Cambiar contraseña' })
    await expect(panel).toBeVisible()
    await expect(panel.getByLabel('Contraseña actual')).toBeFocused()

    await panel.getByLabel('Contraseña actual').fill(ADMIN.clave)
    await panel.getByLabel('Contraseña nueva', { exact: true }).fill('Otra*Clave2026')
    await panel.getByLabel('Repetir contraseña nueva').fill('Distinta*Clave2026')
    await panel.getByRole('button', { name: 'Cambiar contraseña' }).click()
    await expect(panel.getByText('no coinciden')).toBeVisible()

    await page.keyboard.press('Escape')
    await expect(panel).toBeHidden()
  })
})
