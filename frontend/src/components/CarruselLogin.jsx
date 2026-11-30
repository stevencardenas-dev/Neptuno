import { useEffect, useState } from 'react'

/**
 * Fondo del ingreso: fotos de La Mejor que se funden una en otra. Son decorativas, así que
 * no se anuncian a un lector de pantalla; sí se pueden pausar. Avanzan solas, de derecha a
 * izquierda, salvo que la persona haya pedido "reducir movimiento" en su sistema. Las imágenes se sirven desde este mismo origen (public/fotos-login).
 *
 * El contraste del formulario no depende de la foto: encima va un filtro azul de la marca
 * con un toque de rojo, y la tarjeta es opaca.
 */
const DIAPOSITIVAS = [
  { src: '/fotos-login/planta.jpg', pie: 'Planta de producción' },
  { src: '/fotos-login/equipo.jpg', pie: 'Nuestra gente' },
  { src: '/fotos-login/evento.jpg', pie: 'Una empresa familiar' },
]
const INTERVALO = 7000

export default function CarruselLogin() {
  // `actual` entra por la derecha y `previo` sale por la izquierda: el sentido es siempre el
  // mismo, también al volver de la última a la primera.
  const [pos, setPos] = useState({ actual: 0, previo: null })
  const reducido = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [pausado, setPausado] = useState(Boolean(reducido))

  const ir = (indice) => setPos((p) => (indice === p.actual ? p : { actual: indice, previo: p.actual }))
  const siguiente = () => ir((pos.actual + 1) % DIAPOSITIVAS.length)

  useEffect(() => {
    if (pausado) return undefined
    const id = setInterval(siguiente, INTERVALO)
    return () => clearInterval(id)
  }) // se reinicia en cada cambio: tras pulsar un punto, la siguiente foto espera el intervalo completo

  // Con la pestaña oculta el navegador frena los temporizadores; al volver no se acumulan saltos.
  const estado = (i) => (i === pos.actual ? 'entra' : i === pos.previo ? 'sale' : 'espera')

  return (
    <div className="login-carrusel" aria-label="Fotografías de La Mejor" role="group">
      {DIAPOSITIVAS.map((d, i) => (
        <div key={d.src} className={`login-diapositiva ${estado(i)}`} aria-hidden="true">
          <img src={d.src} alt="" decoding="async" />
        </div>
      ))}
      <div className="login-filtro" aria-hidden="true" />

      <div className="login-controles">
        <p className="login-pie" aria-live="off">{DIAPOSITIVAS[pos.actual].pie}</p>
        <div className="login-puntos">
          {DIAPOSITIVAS.map((d, i) => (
            <button key={d.src} type="button" className={i === pos.actual ? 'activo' : ''} aria-label={`Ver foto: ${d.pie}`}
              aria-current={i === pos.actual} onClick={() => ir(i)} />
          ))}
          <button type="button" className="login-pausa" aria-pressed={pausado} onClick={() => setPausado((p) => !p)}
            aria-label={pausado ? 'Reanudar las fotos' : 'Pausar las fotos'} title={pausado ? 'Reanudar' : 'Pausar'}>
            {pausado ? '▶' : '❚❚'}
          </button>
        </div>
      </div>
    </div>
  )
}
