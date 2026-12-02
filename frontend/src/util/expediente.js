/** Indexa las carpetas que devuelve el árbol del expediente. */
export function indexarCarpetas(raices) {
  const indice = new Map()
  function recorrer(nodos) {
    for (const nodo of nodos) {
      indice.set(nodo.id, nodo)
      recorrer(nodo.carpetas ?? [])
    }
  }
  recorrer(raices)
  return indice
}
