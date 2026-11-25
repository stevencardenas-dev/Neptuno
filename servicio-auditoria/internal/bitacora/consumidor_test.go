package bitacora

import (
	"context"
	"encoding/json"
	"testing"
	"time"

	"neptuno/auditoria/internal/comun"
	"neptuno/auditoria/internal/config"
)

// HU-043: el consumidor convierte el sobre de RabbitMQ en un registro y confirma o
// descarta según el error. Se falsea el servicio para no depender de MySQL ni del broker.

type procesadorFalso struct {
	recibidos []Evento
	err       error
	insertado bool
}

func (p *procesadorFalso) Registrar(_ context.Context, evento Evento) (Registro, bool, error) {
	p.recibidos = append(p.recibidos, evento)
	return Registro{}, p.insertado, p.err
}

type confirmacionFalsa struct{ ack, nack int }

func (c *confirmacionFalsa) Ack(bool) error           { c.ack++; return nil }
func (c *confirmacionFalsa) Nack(bool, bool) error    { c.nack++; return nil }

func cuerpoDePrueba(t *testing.T, cuerpo any) []byte {
	t.Helper()
	if texto, ok := cuerpo.(string); ok {
		return []byte(texto)
	}
	bytes, err := json.Marshal(cuerpo)
	if err != nil {
		t.Fatalf("no se pudo serializar: %v", err)
	}
	return bytes
}

func TestConsumidorEncadenaEventoValido(t *testing.T) {
	procesador := &procesadorFalso{insertado: true}
	consumidor := NuevoConsumidor(configEventosPrueba(), procesador)
	confirmacion := &confirmacionFalsa{}
	evento := Evento{
		ID:          "evento-1",
		Tipo:        "tramite.aprobado",
		Entidad:     "tramite",
		EntidadID:   ptr("tramite-1"),
		ActorID:     ptr("actor-1"),
		Detalle:     json.RawMessage(`{"accion":"APROBAR"}`),
		OcurridoEn:  time.Date(2026, 11, 24, 12, 0, 0, 0, time.UTC),
		Servicio:    "servicio-workflow",
		EstadoNuevo: ptr("Aprobado"),
	}
	consumidor.procesar(context.Background(), cuerpoDePrueba(t, evento), confirmacion)

	if len(procesador.recibidos) != 1 || procesador.recibidos[0].ID != "evento-1" {
		t.Fatalf("el evento no llegó al servicio: %+v", procesador.recibidos)
	}
	recibido := procesador.recibidos[0]
	if recibido.EstadoNuevo == nil || *recibido.EstadoNuevo != "Aprobado" || recibido.Servicio != "servicio-workflow" {
		t.Errorf("se perdió información del sobre: %+v", recibido)
	}
	if confirmacion.ack != 1 || confirmacion.nack != 0 {
		t.Errorf("esperaba un ack y ningún nack: ack=%d nack=%d", confirmacion.ack, confirmacion.nack)
	}
}

func TestConsumidorDescartaMensajeInservible(t *testing.T) {
	procesador := &procesadorFalso{}
	consumidor := NuevoConsumidor(configEventosPrueba(), procesador)
	confirmacion := &confirmacionFalsa{}
	consumidor.procesar(context.Background(), cuerpoDePrueba(t, "{no es json"), confirmacion)
	if len(procesador.recibidos) != 0 || confirmacion.ack != 0 || confirmacion.nack != 1 {
		t.Fatalf("un mensaje inválido se descarta sin reencolar: eventos=%d ack=%d nack=%d",
			len(procesador.recibidos), confirmacion.ack, confirmacion.nack)
	}
}

func TestConsumidorDescartaEventoRechazadoPorRegla(t *testing.T) {
	procesador := &procesadorFalso{err: comun.ReglaInvalida("El evento no trae identificador.")}
	consumidor := NuevoConsumidor(configEventosPrueba(), procesador)
	confirmacion := &confirmacionFalsa{}
	consumidor.procesar(context.Background(), cuerpoDePrueba(t, map[string]any{"tipo": "radicado.creado"}), confirmacion)
	if confirmacion.ack != 0 || confirmacion.nack != 1 {
		t.Errorf("un error de regla no se reencola: ack=%d nack=%d", confirmacion.ack, confirmacion.nack)
	}
}

func configEventosPrueba() config.Eventos {
	return config.Eventos{
		URL: "amqp://localhost", Exchange: "neptuno.eventos", Cola: "audit.infrastructure",
		RoutingKey: "audit.evento",
	}
}

func ptr(texto string) *string { return &texto }
