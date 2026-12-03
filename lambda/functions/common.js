import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';

export const json = (statusCode, data) => ({
  statusCode,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(data),
});

// Comparación en tiempo constante del secreto compartido con el backend.
export function secretMatches(given = '', expected = '') {
  if (!expected || given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < given.length; i += 1) diff |= given.charCodeAt(i) ^ expected.charCodeAt(i);
  return diff === 0;
}

// Llamadas HTTP al backend Express (endpoints /internal/*), autenticadas con el secreto compartido.
export function makeBackend({ url, secret, fetchFn = fetch }) {
  return async function backend(path, init = {}) {
    const res = await fetchFn(`${url}/api/v1${path}`, {
      ...init,
      headers: { 'Content-Type': 'application/json', 'x-internal-secret': secret, ...(init.headers || {}) },
    });
    if (!res.ok) throw new Error(`Backend ${path} respondió ${res.status}`);
    return (await res.json()).data;
  };
}

let s3;
// Guarda un objeto en S3. Las credenciales llegan solas por el rol IAM de la Lambda.
export async function putObject(bucket, key, body, contentType) {
  s3 ||= new S3Client({});
  await s3.send(new PutObjectCommand({ Bucket: bucket, Key: key, Body: body, ContentType: contentType }));
}

const slug = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '').slice(0, 40) || 'reporte';
export { slug };
