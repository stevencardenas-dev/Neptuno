import { useEffect, useState } from 'react'

/**
 * Fondo del ingreso: fotos de La Mejor que se funden una en otra. Son decorativas, así que
 * no se anuncian a un lector de pantalla; sí se pueden pausar, y con "reducir movimiento"
 * activado no avanzan solas. Las imágenes se sirven desde este mismo origen (public/login).
 *
 * El contraste del formulario no depende de la foto: encima va un filtro azul de la marca
 * con un toque de rojo, y la tarjeta es opaca.
 */
const DIAPOSITIVAS = [
  { src: '/login/planta.jpg', pie: 'Planta de producción' },
  { src: '/login/equipo.jpg', pie: 'Nuestra gente' },
  { src: '/login/evento.jpg', pie: 'Una empresa familiar' },
]
const INTERVALO = 7000

export default function CarruselLogin() {
  const [indice, setIndice] = useState(0)
  const reducido = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  const [pausado, setPausado] = useState(Boolean(reducido))

  useEffect(() => {
    if (pausado) return undefined
    const id = setInterval(() => setIndice((actual) => (actual + 1) % DIAPOSITIVAS.length), INTERVALO)
    return () => clearInterval(id)
  }, [pausado, indice])

  return (
    <div className="login-carrusel" aria-label="Fotografías de La Mejor" role="group">
      {DIAPOSITIVAS.map((d, i) => (
        <img key={d.src} className={`login-diapositiva${i === indice ? ' activa' : ''}`} src={d.src} alt="" aria-hidden="true"
          decoding="async" />
      ))}
      <div className="login-filtro" aria-hidden="true" />

      <div className="login-controles">
        <p className="login-pie" aria-live="off">{DIAPOSITIVAS[indice].pie}</p>
        <div className="login-puntos">
          {DIAPOSITIVAS.map((d, i) => (
            <button key={d.src} type="button" className={i === indice ? 'activo' : ''} aria-label={`Ver foto: ${d.pie}`}
              aria-current={i === indice} onClick={() => setIndice(i)} />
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
