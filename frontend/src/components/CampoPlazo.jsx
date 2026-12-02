import { useId, useState } from 'react'

function ahoraLocal() {
  const ahora = new Date()
  return new Date(ahora.getTime() - ahora.getTimezoneOffset() * 60_000).toISOString().slice(0, 19)
}

export function leerPlazo(formulario) {
  const { plazoDesde, plazoHasta } = formulario.elements
  if (!plazoDesde) return undefined

  const desde = new Date(plazoDesde.value)
  const hasta = new Date(plazoHasta.value)
  if (!(hasta > desde)) {
    plazoHasta.setCustomValidity('El vencimiento debe ser posterior al inicio del plazo.')
  } else if (hasta.getTime() <= Date.now()) {
    plazoHasta.setCustomValidity('El vencimiento debe ser posterior a la hora actual.')
  }
  if (!plazoHasta.reportValidity()) return null
  return { desde: desde.toISOString(), hasta: hasta.toISOString() }
}

export default function CampoPlazo() {
  const id = useId()
  const [personalizado, setPersonalizado] = useState(false)

  return (
    <div className="campo-plazo">
      <label className="check">
        <input type="checkbox" checked={personalizado} onChange={(e) => setPersonalizado(e.target.checked)} />
        <span>Definir plazo del trámite</span>
      </label>
      {personalizado ? (
        <>
          <div className="field-row">
            <div className="field">
              <label htmlFor={`${id}-desde`}>Inicio del plazo</label>
              <input id={`${id}-desde`} name="plazoDesde" type="datetime-local" step="1" required
                defaultValue={ahoraLocal()} onChange={(e) => e.currentTarget.form.elements.plazoHasta.setCustomValidity('')} />
            </div>
            <div className="field">
              <label htmlFor={`${id}-hasta`}>Vencimiento</label>
              <input id={`${id}-hasta`} name="plazoHasta" type="datetime-local" step="1" required
                onChange={(e) => e.currentTarget.setCustomValidity('')} />
            </div>
          </div>
          <p className="hint">
            Las fechas se ingresan en hora local. El trámite empieza al enviarlo.
          </p>
        </>
      ) : <p className="hint">Se aplica el plazo configurado en el flujo, si tiene uno.</p>}
    </div>
  )
}
