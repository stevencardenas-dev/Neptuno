#!/usr/bin/env python3
"""Carga datos identificables de demostración por la API de Neptuno."""
import argparse
import datetime
import getpass
import io
import json
from pathlib import Path
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
import xml.sax.saxutils
import zipfile


DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'


class API:
    def __init__(self, base):
        self.base = base.rstrip('/')

    def request(self, path, token=None, method='GET', body=None, headers=None):
        headers = dict(headers or {})
        if token:
            headers['Authorization'] = f'Bearer {token}'
        if isinstance(body, dict):
            body = json.dumps(body).encode()
            headers['Content-Type'] = 'application/json'
        request = urllib.request.Request(
            f'{self.base}/api/{path}', data=body, method=method, headers=headers,
        )
        try:
            with urllib.request.urlopen(request, timeout=90) as response:
                if response.status == 204:
                    return None
                if response.headers.get_content_type() == 'application/json':
                    return json.load(response)
                return response.read()
        except urllib.error.HTTPError as error:
            try:
                details = json.load(error)
            except ValueError:
                details = {}
            message = details.get('mensaje', '') if isinstance(details, dict) else ''
            extra = ' '.join(details.get('detalles', [])) if isinstance(details, dict) else ''
            raise RuntimeError(f'{method} {path}: HTTP {error.code}. {message} {extra}'.strip()) from None

    def login(self, email, password):
        return self.request('usuarios/auth/login', method='POST', body={'correo': email, 'clave': password})


def obtener_cuentas(api, credenciales, sin_radicador):
    if credenciales:
        texto = credenciales.read_text(encoding='utf-8')
        correos = re.findall(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', texto)
        clave = re.search(r'^clave:\s*(.+)$', texto, re.MULTILINE | re.IGNORECASE)
        if not correos or not clave:
            raise RuntimeError('El archivo debe incluir un correo por línea y una línea «clave: …».')
        candidatos = [(correo, clave[1].strip()) for correo in correos]
    else:
        roles = ['Administrador'] if sin_radicador else ['Administrador', 'Radicador']
        candidatos = [(input(f'Correo de {rol}: '), getpass.getpass(f'Clave de {rol}: ')) for rol in roles]

    sesiones = {}
    requeridos = {'Administrador'} if sin_radicador else {'Administrador', 'Radicador'}
    for correo, clave in candidatos:
        login = api.login(correo, clave)
        sesion = login['sesion']
        for rol in requeridos.intersection(sesion['roles']):
            sesiones[rol] = login['acceso']['token'], sesion
        if requeridos <= sesiones.keys():
            return sesiones
    raise RuntimeError(f'Faltan cuentas con rol {", ".join(sorted(requeridos - sesiones.keys()))}.')


def crear_docx(titulo, detalle=()):
    ns = 'http://schemas.openxmlformats.org'
    parrafos = ''.join(
        f'<w:p><w:r><w:t>{xml.sax.saxutils.escape(linea)}</w:t></w:r></w:p>'
        for linea in (titulo, 'Documento de demostración de Neptuno.',
                      'Radicado: {{codigo}}', 'Asunto: {{asunto}}', 'Remitente: {{remitente}}', *detalle)
    )
    archivo = io.BytesIO()
    with zipfile.ZipFile(archivo, 'w', zipfile.ZIP_DEFLATED) as docx:
        docx.writestr('[Content_Types].xml', f'<Types xmlns="{ns}/package/2006/content-types">'
                      '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
                      '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
                      '</Types>')
        docx.writestr('_rels/.rels', f'<Relationships xmlns="{ns}/package/2006/relationships">'
                      f'<Relationship Id="rId1" Type="{ns}/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
                      '</Relationships>')
        docx.writestr('word/document.xml', f'<w:document xmlns:w="{ns}/wordprocessingml/2006/main">'
                      f'<w:body>{parrafos}<w:sectPr/></w:body></w:document>')
    return archivo.getvalue()


def crear_plantillas(api, admin):
    ruta = 'documentos/plantillas'
    existentes = {fila['nombre']: fila for fila in api.request(ruta, admin)}
    tipos = {fila['nombre']: fila['id'] for fila in api.request('usuarios/tipos-documentales', admin)
             if fila['estado'] == 'ACTIVO'}
    plantillas = {
        'Constancia de recepción': None,
        'Acta de visita técnica': 'Acta',
        'Oficio de respuesta': None,
        'Informe de visita de dos páginas': 'Acta',
    }
    for tipo, tipo_documental in plantillas.items():
        nombre = f'Demo · {tipo}'
        plantilla = existentes.get(nombre)
        if plantilla is None:
            detalle = [f'Punto {n:02}. Evidencia revisada durante la visita.' for n in range(1, 61)] if tipo.startswith('Informe') else []
            plantilla = api.request(ruta, admin, 'POST', crear_docx(nombre, detalle), {
                'Content-Type': DOCX,
                'X-Nombre-Archivo': 'plantilla-demo.docx',
                'X-Nombre-Plantilla': urllib.parse.quote(nombre),
                'X-Origenes': 'INTERNO,EXTERNO',
            })
        tipo_id = tipos.get(tipo_documental)
        vinculados = plantilla.get('tipoDocumentalIds', [])
        if tipo_id and tipo_id not in vinculados:
            api.request(f'{ruta}/{plantilla["id"]}/tipos-documentales', admin, 'PUT',
                        {'tipoDocumentalIds': [*vinculados, tipo_id]})
        print(f'Plantilla disponible en catálogo: {nombre}', flush=True)


def crear_expediente(api, admin, area):
    carpetas = 'documentos/expediente/carpetas'
    arbol = api.request('documentos/expediente/arbol', admin)
    raiz = next((n for n in arbol if n['areaId'] == area['id']), None)
    if raiz is None:
        raiz = api.request(carpetas, admin, 'POST', {'nombre': area['nombre'], 'areaId': area['id']})
    for nombre in ('Demo · Visitas técnicas', 'Demo · Correspondencia'):
        carpeta = next((n for n in raiz.get('carpetas', []) if n['nombre'] == nombre), None)
        if carpeta is None:
            carpeta = api.request(carpetas, admin, 'POST', {
                'nombre': nombre, 'padreId': raiz['id'], 'tipoExpediente': 'Demostración',
            })
        ruta = f'{carpetas}/{carpeta["id"]}/documentos'
        existentes = {fila['titulo'] for fila in api.request(ruta, admin)}
        cantidad = 12 if nombre.endswith('Visitas técnicas') else 3
        for numero in range(1, cantidad + 1):
            titulo = f'{nombre} {numero:02}'
            if titulo not in existentes:
                api.request(ruta, admin, 'POST', {
                    'titulo': titulo, 'descripcion': 'Documento ficticio para el ejercicio de gestión documental.',
                })
        print(f'Expediente disponible: {nombre} ({cantidad} documentos de demo)', flush=True)


def crear_radicado(api, radicador, area):
    ruta = 'documentos/radicados'
    asunto = 'Demo · Soportes de visita técnica'
    query = urllib.parse.urlencode({'q': asunto, 'tamanio': 10})
    coincidencias = api.request(f'{ruta}?{query}', radicador)['contenido']
    radicado = next((r for r in coincidencias if r['asunto'] == asunto), None)
    if radicado is None:
        tipos = api.request('usuarios/tipos-documentales', radicador)
        compatibles = [t for t in tipos if t['estado'] == 'ACTIVO' and 'INTERNO' in t['origenes']]
        if not compatibles:
            raise RuntimeError('Se requiere un tipo documental activo de origen Interno.')
        tipo = next((t for t in compatibles if t['nombre'] == 'Acta'), compatibles[0])
        radicado = api.request(ruta, radicador, 'POST', {
            'origen': 'INTERNO', 'clase': 'ORIGINAL', 'asunto': asunto,
            'tipoDocumentalId': tipo['id'], 'areaId': area['id'],
            'remitente': 'Equipo de demostración', 'destinatario': 'Archivo de demostración',
            'fechaDocumento': datetime.date.today().isoformat(),
        })
    anexos_ruta = f'{ruta}/{radicado["id"]}/anexos'
    anexos = api.request(anexos_ruta, radicador)
    nombre = 'soporte-visita-demo.docx'
    anexo = next((a for a in anexos if a['nombreOriginal'] == nombre), None)
    if anexo is None:
        anexo = api.request(anexos_ruta, radicador, 'POST', crear_docx('Soporte ficticio'), {
            'Content-Type': DOCX, 'X-Nombre-Archivo': nombre,
        })
    descarga = api.request(f'documentos/anexos/{anexo["id"]}/descarga', radicador)
    if not isinstance(descarga, bytes) or not descarga.startswith(b'PK'):
        raise RuntimeError('La descarga del anexo no devolvió el DOCX esperado.')
    print(f'Radicado {radicado["codigo"]}: anexo DOCX cargado y descargado por el Radicador', flush=True)


def registrar_operacion(api, admin):
    capturas = 'auditoria/rendimiento/capturas'
    if api.request(capturas, admin)['total'] < 11:
        api.request('auditoria/rendimiento', admin)
        api.request(capturas, admin, 'POST')
    print(f'Capturas de rendimiento registradas: {api.request(capturas, admin)["total"]}', flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://localhost:8080')
    parser.add_argument('--credenciales', type=Path, help='Archivo local con correos y una clave compartida.')
    parser.add_argument('--sin-radicador', action='store_true', help='Carga solo plantillas, expedientes y capturas con una cuenta administradora.')
    args = parser.parse_args()
    api = API(args.url)
    cuentas = obtener_cuentas(api, args.credenciales, args.sin_radicador)
    admin, _ = cuentas['Administrador']
    radicador, datos = cuentas.get('Radicador', cuentas['Administrador'])
    activas = [a for a in api.request('usuarios/areas', admin) if a['estado'] == 'ACTIVO']
    if not activas:
        raise RuntimeError('Se requiere al menos un área activa.')
    area = next((a for a in activas if a['codigo'] == datos.get('areaCodigo')), activas[0])
    fallos = []
    tareas = [('expediente', lambda: crear_expediente(api, admin, area)),
              ('plantillas', lambda: crear_plantillas(api, admin)),
              ('operación', lambda: registrar_operacion(api, admin))]
    if not args.sin_radicador:
        tareas.insert(0, ('radicación', lambda: crear_radicado(api, radicador, area)))
    for nombre, tarea in tareas:
        try:
            tarea()
        except RuntimeError as error:
            fallos.append(nombre)
            print(error, file=sys.stderr, flush=True)
    return bool(fallos)


if __name__ == '__main__':
    try:
        sys.exit(main())
    except (RuntimeError, urllib.error.URLError) as error:
        sys.exit(str(error))
