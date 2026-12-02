import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { ErrorApi } from '../errores.js';

const ejecutar = promisify(execFile);

export async function convertirDocxAPdf(docx) {
  const directorio = await mkdtemp(path.join(tmpdir(), 'neptuno-documento-'));
  try {
    const entrada = path.join(directorio, 'documento.docx');
    await writeFile(entrada, docx);
    await ejecutar(process.env.LIBREOFFICE_BIN || 'libreoffice', [
      '-env:UserInstallation=' + pathToFileURL(path.join(directorio, 'perfil')).href,
      '--headless', '--convert-to', 'pdf:writer_pdf_Export', '--outdir', directorio, entrada,
    ], { timeout: 60000, maxBuffer: 1024 * 1024 });
    const pdf = await readFile(path.join(directorio, 'documento.pdf'));
    if (!pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error('PDF inválido');
    return pdf;
  } catch (error) {
    console.error('Conversión DOCX a PDF:', error.message);
    throw new ErrorApi(503, 'CONVERSION_NO_DISPONIBLE', 'No se pudo convertir el Word a PDF. Intenta generar el documento de nuevo.');
  } finally {
    await rm(directorio, { recursive: true, force: true });
  }
}
