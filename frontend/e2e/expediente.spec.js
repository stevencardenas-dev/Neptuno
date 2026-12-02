import { expect, test } from '@playwright/test'
import { CLAVE_PRUEBA, crearUsuario, iniciarSesion, tokenAdmin } from './apoyo.js'

test('el Radicador ve el archivo y navega los documentos sin descuadrar Expediente', async ({ page, request }) => {
  const radicador = await crearUsuario(request, await tokenAdmin(request), ['Radicador'])
  const carpeta = {
    id: 'visitas',
    nombre: 'Visitas técnicas',
    ruta: '/Compras y Proveedores/Visitas técnicas',
    nivel: 'CARGAR',
    tipoExpediente: 'Actas',
    carpetas: [],
    radicados: [{ id: 'acta', codigo: '2026120110002', asunto: 'Acta de visita', estado: 'RADICADO' }],
    documentos: Array.from({ length: 12 }, (_, indice) => ({
      id: `soporte-${indice}`,
      consecutivo: indice + 1,
      titulo: `Documento de apoyo ${indice + 1}`,
      cargadoEn: '2026-12-01T15:00:00Z',
    })),
  }
  await page.route('**/api/documentos/expediente/arbol', (route) => route.fulfill({
    json: [{
      id: 'compras',
      nombre: 'Compras y Proveedores',
      ruta: '/Compras y Proveedores',
      nivel: 'CARGAR',
      carpetas: [carpeta],
      documentos: [],
      radicados: [],
    }],
  }))
  await iniciarSesion(page, { correo: radicador.correo, clave: CLAVE_PRUEBA })
  await page.setViewportSize({ width: 1440, height: 960 })
  await page.goto('/app/expediente')
  const nodo = page.getByRole('button', { name: /^Visitas técnicas/ })
  await nodo.click()
  await expect(nodo).toHaveAttribute('aria-pressed', 'true')
  // El árbol y su resumen van en la primera pestaña; el contenido, en la segunda.
  const arbol = await page.locator('.expediente-arbol').boundingBox()
  const seleccion = await page.locator('.expediente-carpeta').boundingBox()
  expect(arbol.width).toBeLessThan(seleccion.width)
  expect(arbol.height).toBeCloseTo(seleccion.height, 0)

  await page.getByRole('tab', { name: 'Contenido' }).click()
  const archivados = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Radicados archivados', exact: true }) })
  await expect(archivados.getByRole('cell', { name: '2026120110002' })).toBeVisible()

  const tabla = await archivados.boundingBox()
  expect(tabla.width).toBeGreaterThan(seleccion.width)

  await page.getByRole('navigation', { name: 'Paginación de documentos de la carpeta' })
    .getByRole('button', { name: 'Siguiente' }).click()
  await expect(page.getByRole('cell', { name: 'Documento de apoyo 12' })).toBeVisible()

  await page.setViewportSize({ width: 390, height: 844 })
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth))
    .toBe(0)
  await expect(archivados.getByRole('cell', { name: '2026120110002' })).toBeVisible()
})
