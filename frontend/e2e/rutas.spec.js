import { readdirSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, test } from '@playwright/test'

// Una carpeta (o archivo) de public/ con el nombre de una ruta de la aplicación la tapa en
// nginx: pedir /login encuentra la carpeta, redirige a /login/ y responde un error en vez de
// abrir la aplicación. Ya pasó con las fotos del ingreso.
const RUTAS_DE_LA_APLICACION = ['login', 'app']

test('public/ no tapa ninguna ruta de la aplicación', () => {
  const publico = fileURLToPath(new URL('../public/', import.meta.url))
  const nombres = readdirSync(publico).map((nombre) => nombre.replace(/\.[^.]+$/, ''))
  for (const ruta of RUTAS_DE_LA_APLICACION) {
    expect(nombres, `public/${ruta} taparía la ruta /${ruta}`).not.toContain(ruta)
  }
})
