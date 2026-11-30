import { useEffect, useRef, useState } from 'react'
import { Modal } from './ui.jsx'

/**
 * Ventana para encuadrar la foto de perfil (misma idea que el encuadre de fotos de Gramalote):
 * se ve el marco real, circular como se verá la foto, y la imagen debajo. Se arrastra, se
 * acerca con la rueda, el control o las teclas, y lo que queda dentro del círculo es lo que
 * se guarda. A diferencia de las fotos del sitio, aquí la imagen siempre cubre el marco: un
 * avatar no admite huecos.
 *
 * El encuadre es {w, l, t}: ancho de la imagen y posición de su esquina, en % del marco
 * (el marco es cuadrado, así que un % de ancho y de alto miden lo mismo).
 *
 * archivo: File ya validado · onCancelar() · onGuardar(blob) → Promise
 */
const LADO = 512
const ZOOM_MAXIMO = 4
const PASO_TECLA = 2
const limitar = (valor, min, max) => Math.min(max, Math.max(min, valor))

export default function RecortarFoto({ archivo, onCancelar, onGuardar }) {
  const [url, setUrl] = useState(null)
  const [natural, setNatural] = useState(null)
  const [encuadre, setEncuadre] = useState(null)
  const [caja, setCaja] = useState(0)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const marco = useRef(null)
  const arrastre = useRef(null)
  const vivo = useRef({})

  useEffect(() => {
    const objeto = URL.createObjectURL(archivo)
    setUrl(objeto)
    return () => URL.revokeObjectURL(objeto)
  }, [archivo])

  const proporcion = natural ? natural.w / natural.h : 1
  const cubrir = Math.max(100, 100 * proporcion) // ancho que llena el marco
  const alto = (ancho) => ancho / proporcion
  const zoom = encuadre ? encuadre.w / cubrir : 1

  // Mantiene la imagen cubriendo todo el marco.
  const ajustar = (e) => ({
    w: e.w,
    l: limitar(e.l, 100 - e.w, 0),
    t: limitar(e.t, 100 - alto(e.w), 0),
  })
  const centrada = (ancho) => ({ w: ancho, l: (100 - ancho) / 2, t: (100 - alto(ancho)) / 2 })

  useEffect(() => {
    if (natural) setEncuadre(centrada(cubrir))
  }, [natural]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { vivo.current = { encuadre, proporcion, cubrir } })

  useEffect(() => {
    const el = marco.current
    if (!el) return undefined
    const leer = () => setCaja(el.getBoundingClientRect().width)
    leer()
    const observador = new ResizeObserver(leer)
    observador.observe(el)
    return () => observador.disconnect()
  }, [url])

  function acercar(siguiente) {
    const { encuadre: actual, proporcion: q, cubrir: c } = vivo.current
    if (!actual) return
    const ancho = c * limitar(siguiente, 1, ZOOM_MAXIMO)
    const fx = (50 - actual.l) / actual.w
    const fy = (50 - actual.t) / (actual.w / q)
    setEncuadre({ w: ancho, ...((e) => ({ l: limitar(e.l, 100 - ancho, 0), t: limitar(e.t, 100 - ancho / q, 0) }))({ l: 50 - fx * ancho, t: 50 - fy * (ancho / q) }) })
  }

  // La rueda acerca o aleja; se registra no pasiva para frenar el scroll de la página.
  useEffect(() => {
    const el = marco.current
    if (!el) return undefined
    const alRodar = (evento) => {
      evento.preventDefault()
      const { encuadre: actual, cubrir: c } = vivo.current
      if (actual) acercar((actual.w / c) * (evento.deltaY < 0 ? 1.08 : 1 / 1.08))
    }
    el.addEventListener('wheel', alRodar, { passive: false })
    return () => el.removeEventListener('wheel', alRodar)
  }, [url])

  function iniciarArrastre(evento) {
    if (!encuadre || !caja) return
    arrastre.current = { x: evento.clientX, y: evento.clientY, l: encuadre.l, t: encuadre.t }
    evento.currentTarget.setPointerCapture(evento.pointerId)
  }

  function arrastrar(evento) {
    const inicio = arrastre.current
    if (!inicio || !encuadre || !caja) return
    setEncuadre(ajustar({
      ...encuadre,
      l: inicio.l + ((evento.clientX - inicio.x) / caja) * 100,
      t: inicio.t + ((evento.clientY - inicio.y) / caja) * 100,
    }))
  }

  function alTeclear(evento) {
    if (!encuadre) return
    const mover = { ArrowLeft: [PASO_TECLA, 0], ArrowRight: [-PASO_TECLA, 0], ArrowUp: [0, PASO_TECLA], ArrowDown: [0, -PASO_TECLA] }[evento.key]
    if (mover) {
      evento.preventDefault()
      setEncuadre(ajustar({ ...encuadre, l: encuadre.l + mover[0], t: encuadre.t + mover[1] }))
    } else if (evento.key === '+' || evento.key === '=') {
      evento.preventDefault()
      acercar(zoom * 1.1)
    } else if (evento.key === '-') {
      evento.preventDefault()
      acercar(zoom / 1.1)
    }
  }

  async function guardar() {
    if (!encuadre || !natural) return
    setGuardando(true)
    setError('')
    try {
      const imagen = marco.current.querySelector('img')
      const altoPct = alto(encuadre.w)
      // Lo que se ve dentro del marco, llevado a píxeles de la imagen original.
      const sx = (-encuadre.l / encuadre.w) * natural.w
      const sy = (-encuadre.t / altoPct) * natural.h
      const sw = (100 / encuadre.w) * natural.w
      const sh = (100 / altoPct) * natural.h
      const lienzo = document.createElement('canvas')
      lienzo.width = LADO
      lienzo.height = LADO
      const contexto = lienzo.getContext('2d')
      contexto.fillStyle = '#fff' // los PNG con transparencia quedan sobre blanco
      contexto.fillRect(0, 0, LADO, LADO)
      contexto.drawImage(imagen, sx, sy, sw, sh, 0, 0, LADO, LADO)
      const blob = await new Promise((resolver) => lienzo.toBlob(resolver, 'image/jpeg', 0.9))
      if (!blob) throw new Error('No se pudo preparar la foto.')
      await onGuardar(blob)
    } catch (fallo) {
      setError(fallo.message)
      setGuardando(false)
    }
  }

  return (
    <Modal
      open
      title="Encuadra tu foto"
      sub="Mueve y acerca la foto: lo que queda dentro del círculo es lo que se verá."
      onClose={guardando ? undefined : onCancelar}
      ancho={440}
      footer={[
        <button key="c" className="btn secondary" type="button" disabled={guardando} onClick={onCancelar}>Cancelar</button>,
        <button key="g" className="btn" type="button" disabled={guardando || !encuadre} onClick={guardar}>
          {guardando ? 'Guardando…' : 'Guardar foto'}
        </button>,
      ]}
    >
      <div className="recorte">
        <div
          ref={marco}
          className="recorte-marco"
          tabIndex={0}
          role="group"
          aria-label="Área de recorte. Arrastra la foto o usa las flechas para moverla, y más o menos para acercarla."
          onPointerDown={iniciarArrastre}
          onPointerMove={arrastrar}
          onPointerUp={() => { arrastre.current = null }}
          onPointerCancel={() => { arrastre.current = null }}
          onKeyDown={alTeclear}
        >
          {url ? (
            <img
              src={url}
              alt=""
              draggable="false"
              onLoad={(e) => setNatural({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
              onError={() => setError('No se pudo leer la imagen. Prueba con otra.')}
              style={encuadre
                ? { left: `${encuadre.l}%`, top: `${encuadre.t}%`, width: `${encuadre.w}%` }
                : { visibility: 'hidden', width: '100%' }}
            />
          ) : null}
          <span className="recorte-mascara" aria-hidden="true" />
        </div>

        <label className="recorte-zoom">
          <span>Acercamiento: {zoom.toFixed(2).replace('.', ',')}×</span>
          <span className="recorte-zoom-fila">
            <button type="button" className="icon-btn" disabled={!encuadre || zoom <= 1} aria-label="Alejar" onClick={() => acercar(zoom / 1.1)}>–</button>
            <input type="range" min="1" max={ZOOM_MAXIMO} step="0.01" value={zoom} disabled={!encuadre}
              onChange={(e) => acercar(Number(e.target.value))} aria-label="Acercamiento" />
            <button type="button" className="icon-btn" disabled={!encuadre || zoom >= ZOOM_MAXIMO} aria-label="Acercar" onClick={() => acercar(zoom * 1.1)}>+</button>
          </span>
        </label>

        <div className="recorte-atajos">
          <button type="button" className="btn ghost sm" disabled={!encuadre} onClick={() => setEncuadre(centrada(cubrir))}>Centrar</button>
          {natural ? <span className="muted small">Original: {natural.w} × {natural.h} px</span> : null}
        </div>

        {error ? <div className="error-message" role="alert">{error}</div> : null}
      </div>
    </Modal>
  )
}
