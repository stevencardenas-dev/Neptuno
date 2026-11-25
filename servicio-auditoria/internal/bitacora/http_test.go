package bitacora

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/golang-jwt/jwt/v5"

	"neptuno/auditoria/internal/comun"
)

// Las Rutas de bitácora se prueban con un servicio falso: aquí lo que importa es el
// contrato HTTP —permisos (HU-046/HU-047), validación y forma de la respuesta—, no SQL.

const pruebaClave = "secreto-de-pruebas-con-mas-de-32-caracteres"
const pruebaEmisor = "neptuno-ms-auth-catalogs"

type servicioFalso struct {
	filtros    Filtros
	listar     int
	historial  string
	verificar  int
	fallaSalud error
}

func (s *servicioFalso) Comprobar(context.Context) error {
	return s.fallaSalud
}
func (s *servicioFalso) Listar(_ context.Context, filtros Filtros) (Pagina, error) {
	s.listar++
	s.filtros = filtros
	return Pagina{Contenido: []Registro{}, Total: 0, Pagina: filtros.Pagina, Tamanio: filtros.Tamanio}, nil
}
func (s *servicioFalso) Verificar(context.Context) (Verificacion, error) {
	s.verificar++
	return Verificacion{Integra: true, Registros: 3}, nil
}
func (s *servicioFalso) Historial(_ context.Context, radicado string) ([]Registro, error) {
	s.historial = radicado
	return []Registro{}, nil
}
func (s *servicioFalso) Obtener(_ context.Context, secuencia int64) (Registro, error) {
	return Registro{Secuencia: secuencia}, nil
}
func (s *servicioFalso) Facetas(context.Context) (Facetas, error) {
	return Facetas{Servicios: []string{"servicio-workflow"}}, nil
}

func manejadorDePrueba(servicio *servicioFalso) http.Handler {
	mux := http.NewServeMux()
	NuevoManejadores(servicio).Registrar(mux)
	return comun.Autenticar(pruebaClave, pruebaEmisor)(mux)
}

func tokenDePrueba(t *testing.T, permisos ...string) string {
	t.Helper()
	claims := jwt.MapClaims{
		"typ": "ACCESO", "sub": "actor-1", "correo": "ana@neptuno.gov.co",
		"iss": pruebaEmisor, "permisos": permisos,
	}
	firmado, err := jwt.NewWithClaims(jwt.SigningMethodHS256, claims).SignedString([]byte(pruebaClave))
	if err != nil {
		t.Fatalf("no se pudo firmar el token: %v", err)
	}
	return "Bearer " + firmado
}

func pedir(t *testing.T, manejador http.Handler, ruta, token string) *httptest.ResponseRecorder {
	t.Helper()
	req := httptest.NewRequest(http.MethodGet, ruta, nil)
	if token != "" {
		req.Header.Set("Authorization", token)
	}
	res := httptest.NewRecorder()
	manejador.ServeHTTP(res, req)
	return res
}

func TestRutasBitacoraExigenConsultar(t *testing.T) {
	servicio := &servicioFalso{}
	res := pedir(t, manejadorDePrueba(servicio), "/api/auditoria/bitacora", tokenDePrueba(t))
	if res.Code != http.StatusForbidden || servicio.listar != 0 {
		t.Fatalf("sin bitacora:consultar debe responder 403 sin consultar: %d, llamadas %d", res.Code, servicio.listar)
	}
}

func TestListarBitacoraSinFiltros(t *testing.T) {
	servicio := &servicioFalso{}
	res := pedir(t, manejadorDePrueba(servicio), "/api/auditoria/bitacora", tokenDePrueba(t, PermisoConsultar))
	if res.Code != http.StatusOK {
		t.Fatalf("esperaba 200, obtuvo %d: %s", res.Code, res.Body.String())
	}
	if servicio.listar != 1 || servicio.filtros.Tamanio != tamanioPagina {
		t.Errorf("no se usaron los filtros por defecto: %+v", servicio.filtros)
	}
	var pagina Pagina
	if err := json.Unmarshal(res.Body.Bytes(), &pagina); err != nil || pagina.Tamanio != tamanioPagina {
		t.Errorf("respuesta inesperada: %s (%v)", res.Body.String(), err)
	}
}

func TestFiltrarBitacoraEsPermisoAparte(t *testing.T) {
	servicio := &servicioFalso{}
	manejador := manejadorDePrueba(servicio)
	res := pedir(t, manejador, "/api/auditoria/bitacora?actor=ana", tokenDePrueba(t, PermisoConsultar))
	if res.Code != http.StatusForbidden || servicio.listar != 0 {
		t.Fatalf("filtrar sin permiso debe responder 403: %d, llamadas %d", res.Code, servicio.listar)
	}

	res = pedir(t, manejador, "/api/auditoria/bitacora?actor=ana&pagina=2&tamanio=999",
		tokenDePrueba(t, PermisoConsultar, PermisoFiltrar))
	if res.Code != http.StatusOK {
		t.Fatalf("esperaba 200, obtuvo %d: %s", res.Code, res.Body.String())
	}
	if servicio.filtros.Actor != "ana" || servicio.filtros.Pagina != 2 || servicio.filtros.Tamanio != tamanioMaximo {
		t.Errorf("los filtros no llegaron al servicio: %+v", servicio.filtros)
	}
}

func TestListarBitacoraRechazaPaginacionInvalida(t *testing.T) {
	servicio := &servicioFalso{}
	res := pedir(t, manejadorDePrueba(servicio), "/api/auditoria/bitacora?pagina=abc",
		tokenDePrueba(t, PermisoConsultar, PermisoFiltrar))
	if res.Code != http.StatusBadRequest || servicio.listar != 0 {
		t.Fatalf("esperaba 400 sin consultar: %d, llamadas %d", res.Code, servicio.listar)
	}
}

func TestVerificacionHistorialYDetalle(t *testing.T) {
	servicio := &servicioFalso{}
	manejador := manejadorDePrueba(servicio)
	token := tokenDePrueba(t, PermisoConsultar)

	if res := pedir(t, manejador, "/api/auditoria/bitacora/verificacion", token); res.Code != http.StatusOK {
		t.Errorf("verificación: %d %s", res.Code, res.Body.String())
	} else if servicio.verificar != 1 {
		t.Error("no se verificó la cadena")
	}
	if res := pedir(t, manejador, "/api/auditoria/bitacora/radicado/rad-1", token); res.Code != http.StatusOK {
		t.Errorf("historial: %d %s", res.Code, res.Body.String())
	} else if servicio.historial != "rad-1" {
		t.Errorf("historial del radicado equivocado: %s", servicio.historial)
	}
	if res := pedir(t, manejador, "/api/auditoria/bitacora/no-es-numero", token); res.Code != http.StatusBadRequest {
		t.Errorf("secuencia inválida: %d %s", res.Code, res.Body.String())
	}
}

func TestSaludDegradaSinBase(t *testing.T) {
	servicio := &servicioFalso{fallaSalud: context.DeadlineExceeded}
	manejador := http.HandlerFunc(NuevoManejadores(servicio).Salud)
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	res := httptest.NewRecorder()
	manejador.ServeHTTP(res, req)
	if res.Code != http.StatusServiceUnavailable {
		t.Errorf("esperaba 503, obtuvo %d: %s", res.Code, res.Body.String())
	}
}
