#!/usr/bin/env python3
"""Crea la demo «Trámite de una solicitud de viáticos» en Neptuno.

    python3 scripts/demo-viaticos.py --credenciales cuentas.txt

Deja listo, contra la API del aplicativo:

- Tres grupos de trabajo: «Comité de viáticos», «Tesorería» y «Secretaría de despacho».
- El flujo «Solicitud de viáticos» con cinco pasos y sus responsables por rol, grupo,
  usuario y área, sus transiciones (aprobar, devolver y cancelar) y publicado.
- Una plantilla DOCX con nueve metadatos del radicado, el logo de La Mejor arriba a la
  derecha y los datos de la entidad abajo.

Es idempotente: si el flujo ya existe lo deja como está y solo informa. El archivo de
credenciales lleva el correo del administrador en una línea y «clave: …» en otra.
"""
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
NS = 'http://schemas.openxmlformats.org'

FLUJO = 'Solicitud de viáticos'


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
        request = urllib.request.Request(f'{self.base}/api/{path}', data=body, method=method, headers=headers)
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                if response.status == 204:
                    return None
                if response.headers.get_content_type() == 'application/json':
                    return json.load(response)
                return response.read()
        except urllib.error.HTTPError as error:
            try:
                detalles = json.load(error)
            except ValueError:
                detalles = {}
            mensaje = detalles.get('mensaje', '') if isinstance(detalles, dict) else ''
            extra = ' '.join(detalles.get('detalles', [])) if isinstance(detalles, dict) else ''
            raise RuntimeError(f'{method} {path}: HTTP {error.code}. {mensaje} {extra}'.strip()) from None


def credenciales(ruta):
    if not ruta:
        return input('Correo del administrador: '), getpass.getpass('Clave del administrador: ')
    texto = ruta.read_text(encoding='utf-8')
    correos = re.findall(r'[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}', texto)
    clave = re.search(r'^clave:\s*(.+)$', texto, re.MULTILINE | re.IGNORECASE)
    if not correos or not clave:
        raise RuntimeError('El archivo debe incluir un correo por línea y una línea «clave: …».')
    return correos[0], clave[1].strip()


# --- Plantilla DOCX -------------------------------------------------------------

def _parrafo(texto='', negrita=False, alineacion=None, tamano=None):
    props = ''
    if negrita:
        props += '<w:b/>'
    if tamano:
        props += f'<w:sz w:val="{int(tamano) * 2}"/>'
    run = f'<w:rPr>{props}</w:rPr>' if props else ''
    ppr = f'<w:pPr><w:jc w:val="{alineacion}"/></w:pPr>' if alineacion else ''
    return f'<w:p>{ppr}<w:r>{run}<w:t xml:space="preserve">{xml.sax.saxutils.escape(texto)}</w:t></w:r></w:p>'


def _logo(ancho=1143000, alto=381000):
    return (
        '<w:p><w:pPr><w:jc w:val="right"/></w:pPr><w:r><w:drawing>'
        '<wp:inline distT="0" distB="0" distL="0" distR="0" '
        'xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing">'
        f'<wp:extent cx="{ancho}" cy="{alto}"/><wp:docPr id="1" name="Logo La Mejor"/>'
        f'<a:graphic xmlns:a="{NS}/drawingml/2006/main">'
        '<a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
        f'<pic:pic xmlns:pic="{NS}/drawingml/2006/picture">'
        '<pic:nvPicPr><pic:cNvPr id="1" name="logo-la-mejor.png"/><pic:cNvPicPr/></pic:nvPicPr>'
        '<pic:blipFill><a:blip r:embed="rIdLogo" '
        f'xmlns:r="{NS}/officeDocument/2006/relationships"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'
        f'<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="{ancho}" cy="{alto}"/></a:xfrm>'
        '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'
        '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>'
    )


# Metadatos del radicado que la plantilla usa como marcadores. Cada uno se precarga solo
# al generar desde un documento: antes había únicamente asunto, código y remitente.
MARCADORES = (
    ('Asunto', 'asunto'),
    ('Radicado N.º', 'codigo'),
    ('Remitente', 'remitente'),
    ('Destinatario', 'destinatario'),
    ('Fecha del documento', 'fechaDocumento'),
    ('Origen', 'origen'),
    ('Clase', 'clase'),
    ('Folios', 'folios'),
    ('Observaciones', 'comentarios'),
)

PIE = (
    'La Mejor · NIT 900.123.456-7',
    'Carrera 7 # 12-34, Bogotá D.C. · (+57) 601 000 0000 · contacto@lamejor.gov.co',
    'Documento generado en Neptuno · gestión documental',
)


def crear_docx(titulo, logo):
    cuerpo = [_logo() if logo else '']
    cuerpo.append(_parrafo(titulo, negrita=True, tamano=16, alineacion='center'))
    cuerpo.append(_parrafo('SOLICITUD DE VIÁTICOS', negrita=True, tamano=12, alineacion='center'))
    cuerpo.append(_parrafo())
    for etiqueta, campo in MARCADORES:
        cuerpo.append(_parrafo(f'{etiqueta}: {{{{{campo}}}}}'))
    cuerpo.append(_parrafo())
    cuerpo.append(_parrafo('Firma del solicitante: ______________________________'))
    cuerpo.append(_parrafo())
    for linea in PIE:
        cuerpo.append(_parrafo(linea, tamano=8))

    contenido = (
        f'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/>'
        '<w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" '
        'w:header="720" w:footer="720" w:gutter="0"/></w:sectPr>'
    )
    archivo = io.BytesIO()
    with zipfile.ZipFile(archivo, 'w', zipfile.ZIP_DEFLATED) as docx:
        tipos = (
            f'<Types xmlns="{NS}/package/2006/content-types">'
            '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
            '<Default Extension="png" ContentType="image/png"/>'
            '<Override PartName="/word/document.xml" '
            'ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
            '</Types>'
        )
        docx.writestr('[Content_Types].xml', tipos)
        docx.writestr(
            '_rels/.rels',
            f'<Relationships xmlns="{NS}/package/2006/relationships">'
            f'<Relationship Id="rId1" Type="{NS}/officeDocument/2006/relationships/officeDocument" '
            'Target="word/document.xml"/></Relationships>',
        )
        if logo:
            docx.writestr(
                'word/_rels/document.xml.rels',
                f'<Relationships xmlns="{NS}/package/2006/relationships">'
                f'<Relationship Id="rIdLogo" Type="{NS}/officeDocument/2006/relationships/image" '
                'Target="media/image1.png"/></Relationships>',
            )
            docx.writestr('word/media/image1.png', logo)
        docx.writestr(
            'word/document.xml',
            f'<w:document xmlns:w="{NS}/wordprocessingml/2006/main"><w:body>'
            f'{"".join(cuerpo)}{contenido}</w:body></w:document>',
        )
    return archivo.getvalue()


# --- Datos de la demo -----------------------------------------------------------

PASOS = [
    {
        'clave': 'radicacion', 'nombre': 'Radicación de la solicitud', 'tipo': 'INICIAL',
        'descripcion': 'Quien viaja radica la solicitud con la orden de servicio y los soportes.',
        'x': 60, 'y': 90, 'responsable': ('ROL', 'Radicador'),
    },
    {
        'clave': 'jefe', 'nombre': 'VoBo del jefe de área', 'tipo': 'INTERMEDIO',
        'descripcion': 'El jefe confirma que el desplazamiento está justificado y tiene respaldo.',
        'x': 330, 'y': 90, 'responsable': ('GRUPO', 'Comité de viáticos'),
    },
    {
        'clave': 'presupuesto', 'nombre': 'Revisión presupuestal', 'tipo': 'INTERMEDIO',
        'descripcion': 'Se comprueba el rubro y el monto antes de comprometer el gasto.',
        'x': 600, 'y': 90, 'responsable': ('USUARIO', 'tesorero'),
    },
    {
        'clave': 'aprobacion', 'nombre': 'Aprobación de viáticos', 'tipo': 'INTERMEDIO',
        'descripcion': 'Aprobación final del gasto; sin ella no se gira el anticipo.',
        'x': 870, 'y': 90, 'responsable': ('USUARIO', 'aprobador'),
    },
    {
        'clave': 'pago', 'nombre': 'Pago y legalización', 'tipo': 'FINAL',
        'descripcion': 'Se gira el anticipo y se archiva la legalización del viaje.',
        'x': 1140, 'y': 90, 'responsable': ('USUARIO', 'tesorero'),
    },
    {
        'clave': 'rechazo', 'nombre': 'Solicitud rechazada', 'tipo': 'FINAL',
        'descripcion': 'Cierre del trámite cuando la solicitud se cancela.',
        'x': 600, 'y': 270,
    },
]

TRANSICIONES = [
    ('radicacion', 'jefe', 'ENVIAR', 'Enviar al jefe'),
    ('jefe', 'presupuesto', 'APROBAR', 'Dar VoBo'),
    ('presupuesto', 'aprobacion', 'APROBAR', 'Confirmar rubro'),
    ('aprobacion', 'pago', 'APROBAR', 'Aprobar viático'),
    ('jefe', 'radicacion', 'DEVOLVER', 'Devolver al solicitante'),
    ('presupuesto', 'jefe', 'DEVOLVER', 'Devolver al jefe'),
    ('aprobacion', 'presupuesto', 'DEVOLVER', 'Devolver a presupuesto'),
    ('radicacion', 'rechazo', 'CANCELAR', 'Cancelar la solicitud'),
    ('jefe', 'rechazo', 'CANCELAR', 'Cancelar la solicitud'),
    ('presupuesto', 'rechazo', 'CANCELAR', 'Cancelar la solicitud'),
    ('aprobacion', 'rechazo', 'CANCELAR', 'Cancelar la solicitud'),
]

GRUPOS = [
    ('Comité de viáticos', 'Jefes de área que dan el visto bueno a los desplazamientos.', ('jefe',)),
    ('Tesorería', 'Equipo que revisa el rubro, gira el anticipo y archiva la legalización.', ('tesorero',)),
    ('Secretaría de despacho', 'Quienes reciben y radican las solicitudes del despacho.', ('radicador',)),
]


def buscar(lista, nombre, campo='nombre'):
    return next((item for item in lista if (item.get(campo) or '').lower() == nombre.lower()), None)


def elegir_usuarios(usuarios, roles, areas, opciones):
    def por_correo(correo):
        if not correo:
            return None
        return next((u for u in usuarios if u['correo'].lower() == correo.lower()), None)

    def con_rol(nombre_rol):
        rol = buscar(roles, nombre_rol)
        return next((u for u in usuarios if rol and rol['id'] in (u.get('rolesIds') or u.get('roles') or [])), None)

    radicador = por_correo(opciones.radicador) or con_rol('Radicador') or usuarios[0]
    area_radicador = radicador.get('areaId')
    jefe = por_correo(opciones.jefe) or next(
        (u for u in usuarios if u['id'] != radicador['id'] and u.get('areaId') == area_radicador),
        None,
    ) or next((u for u in usuarios if u['id'] != radicador['id']), radicador)
    tesorero = por_correo(opciones.tesorero) or next(
        (u for u in usuarios if any(
            palabra in (u.get('areaNombre') or '').lower() for palabra in ('tesorer', 'financi', 'presupuest')
        )),
        None,
    ) or con_rol('Aprobador') or jefe
    aprobador = por_correo(opciones.aprobador) or con_rol('Aprobador') or next(
        (u for u in usuarios if u['id'] not in (radicador['id'], jefe['id'])), jefe,
    )
    return {'radicador': radicador, 'jefe': jefe, 'tesorero': tesorero, 'aprobador': aprobador}


def crear_grupo(api, token, nombre, descripcion, miembros):
    existentes = api.request('workflow/grupos', token)
    grupo = buscar(existentes, nombre)
    if grupo:
        print(f'Grupo ya existente: {nombre}', flush=True)
        return grupo
    grupo = api.request('workflow/grupos', token, 'POST', {
        'nombre': nombre, 'descripcion': descripcion, 'miembros': [m['id'] for m in miembros],
    })
    print(f'Grupo creado: {nombre}', flush=True)
    return grupo


def crear_flujo(api, token):
    existentes = api.request(f'workflow/flujos?q={urllib.parse.quote(FLUJO)}&tamanio=50', token)['contenido']
    flujo = next((f for f in existentes if f['nombre'] == FLUJO), None)
    if flujo:
        grafo = api.request(f'workflow/flujos/{flujo["id"]}/grafo', token)
        print(f'El flujo «{FLUJO}» ya existe ({grafo["estadoFlujo"]}, {len(grafo["pasos"])} pasos).', flush=True)
        if grafo['estadoFlujo'] != 'ACTIVO':
            print('  Está sin publicar: publícalo desde el diseñador para que reciba trámites.', flush=True)
        return flujo['id'], False
    flujo = api.request('workflow/flujos', token, 'POST', {
        'nombre': FLUJO,
        'descripcion': 'Solicitud, aprobación y pago de viáticos con visto bueno del jefe de área.',
    })
    return flujo['id'], True


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--url', default='http://localhost:8080')
    parser.add_argument('--credenciales', type=Path)
    parser.add_argument('--tipo-documental', help='Nombre del tipo documental que atiende el flujo.')
    parser.add_argument('--radicador', help='Correo de quien radica la solicitud.')
    parser.add_argument('--jefe', help='Correo del jefe de área que da el VoBo.')
    parser.add_argument('--tesorero', help='Correo de quien revisa el rubro y paga.')
    parser.add_argument('--aprobador', help='Correo de quien aprueba el gasto.')
    parser.add_argument('--sin-plantilla', action='store_true', help='No sube la plantilla de viáticos.')
    args = parser.parse_args()

    api = API(args.url)
    correo, clave = credenciales(args.credenciales)
    login = api.request('usuarios/auth/login', method='POST', body={'correo': correo, 'clave': clave})
    token = login['acceso']['token']

    usuarios = api.request('usuarios/usuarios?estado=ACTIVO&tamanio=100', token)['contenido']
    roles = api.request('usuarios/roles', token)
    areas = api.request('usuarios/areas', token)
    tipos = api.request('usuarios/tipos-documentales', token)
    for usuario in usuarios:
        area = next((a for a in areas if a['id'] == usuario.get('areaId')), None)
        usuario['areaNombre'] = area['nombre'] if area else ''
    if not usuarios:
        raise RuntimeError('No hay usuarios activos para asignar los pasos.')

    equipo = elegir_usuarios(usuarios, roles, areas, args)
    grupos = {}
    for nombre, descripcion, claves in GRUPOS:
        miembros = [equipo[clave] for clave in claves]
        grupos[nombre] = crear_grupo(api, token, nombre, descripcion, miembros)

    flujo_id, nuevo = crear_flujo(api, token)
    if nuevo:
        ids = {}
        for paso in PASOS:
            creado = api.request(f'workflow/flujos/{flujo_id}/estados', token, 'POST', {
                'nombre': paso['nombre'], 'descripcion': paso['descripcion'], 'tipo': paso['tipo'],
                'posicionX': paso['x'], 'posicionY': paso['y'],
            })
            ids[paso['clave']] = next(
                estado['id'] for estado in creado['pasos'] if estado['nombre'] == paso['nombre']
            )
        for paso in PASOS:
            responsable = paso.get('responsable')
            if not responsable:
                continue
            tipo_sujeto, referencia = responsable
            if tipo_sujeto == 'ROL':
                sujeto = buscar(roles, referencia)
            elif tipo_sujeto == 'GRUPO':
                sujeto = grupos[referencia]
            else:
                sujeto = equipo[referencia]
            if not sujeto:
                raise RuntimeError(f'No se encontró {tipo_sujeto} «{referencia}» para el paso {paso["nombre"]}.')
            api.request(f'workflow/flujos/{flujo_id}/estados/{ids[paso["clave"]]}/responsables', token, 'POST', {
                'tipoSujeto': tipo_sujeto, 'sujetoId': sujeto['id'],
            })
        for origen, destino, accion, etiqueta in TRANSICIONES:
            api.request(f'workflow/flujos/{flujo_id}/transiciones', token, 'POST', {
                'estadoOrigenId': ids[origen], 'estadoDestinoId': ids[destino],
                'accion': accion, 'etiqueta': etiqueta,
            })

    tipo = buscar(tipos, args.tipo_documental) if args.tipo_documental else None
    tipo = tipo or next((t for t in tipos if t['estado'] == 'ACTIVO' and 'INTERNO' in t['origenes']), None)
    if tipo:
        api.request(f'workflow/flujos/{flujo_id}/tipos-documentales', token, 'PUT', {'tipoDocumentalId': [tipo['id']]})

    if nuevo:
        try:
            api.request(f'workflow/flujos/{flujo_id}/publicar', token, 'POST')
            print(f'Flujo publicado: {FLUJO}', flush=True)
        except RuntimeError as error:
            print(f'No se pudo publicar el flujo: {error}', file=sys.stderr)

    if not args.sin_plantilla:
        logo = (Path(__file__).resolve().parent.parent / 'frontend/public/logo-la-mejor.png')
        existentes = api.request('documentos/plantillas', token)
        nombre_plantilla = 'Demo · Solicitud de viáticos'
        if not buscar(existentes, nombre_plantilla):
            api.request('documentos/plantillas', token, 'POST', crear_docx(nombre_plantilla, logo.read_bytes() if logo.exists() else None), {
                'Content-Type': DOCX,
                'X-Nombre-Archivo': 'solicitud-viaticos.docx',
                'X-Nombre-Plantilla': urllib.parse.quote(nombre_plantilla),
                'X-Descripcion-Plantilla': urllib.parse.quote('Solicitud con el logo de La Mejor y los datos del radicado.'),
                'X-Origenes': 'INTERNO,EXTERNO',
            })
            print(f'Plantilla creada: {nombre_plantilla}', flush=True)
        else:
            print(f'Plantilla ya existente: {nombre_plantilla}', flush=True)

    print('\nEquipo de la demo')
    for clave, etiqueta in (('radicador', 'Radica'), ('jefe', 'Da el VoBo'), ('tesorero', 'Revisa el rubro y paga'), ('aprobador', 'Aprueba el gasto')):
        persona = equipo[clave]
        print(f'  {etiqueta:<22} {persona["nombre"]} · {persona["correo"]}')
    print(f'\nTipo documental: {tipo["nombre"] if tipo else "sin asignar"}')
    print(f'Fecha sugerida: {datetime.date.today().isoformat()}')


if __name__ == '__main__':
    main()
