/*
 * HU-085: prueba de carga con k6, además del generador Go incluido en
 * servicio-auditoria/cmd/carga. No añade dependencias al proyecto: se ejecuta con
 * `k6 run -e URL=... -e TOKEN=... docs/prueba-carga-k6.js`.
 */
import http from 'k6/http';
import { check } from 'k6';
import { Trend } from 'k6/metrics';

const latencia = new Trend('tiempo_respuesta', true);

export const options = {
  scenarios: {
    operacion: {
      executor: 'ramping-vus',
      startVUs: 1,
      stages: [
        { duration: '10s', target: 10 },
        { duration: '20s', target: 20 },
        { duration: '10s', target: 0 },
      ],
    },
  },
  thresholds: {
    // El requerimiento no funcional es 2 s en el percentil 95.
    http_req_duration: ['p(95)<2000'],
  },
};

export default function () {
  const url = __ENV.URL || 'http://localhost:8080/api/auditoria/bitacora';
  const respuesta = http.get(url, {
    headers: { Authorization: `Bearer ${__ENV.TOKEN}` },
    tags: { nombre: 'bitacora' },
  });
  latencia.add(respuesta.timings.duration);
  check(respuesta, {
    'la bitácora responde 200': (r) => r.status === 200,
    'el cuerpo es JSON': (r) => r.headers['Content-Type']?.includes('application/json'),
  });
}
