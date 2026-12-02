const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const env = require('../config/env');
const AppError = require('../utils/AppError');
const { uuid } = require('../utils/crypto');

// Amazon S3 (bucket privado). Las credenciales las toma el SDK de las variables AWS_ACCESS_KEY_ID / AWS_SECRET_ACCESS_KEY.
let client;
function getClient() {
  if (!env.aws.bucket) throw new AppError(503, 'STORAGE_NOT_CONFIGURED', 'El almacenamiento (S3) no está configurado');
  if (!client) {
    client = new S3Client({
      region: env.aws.region,
      // Sin esto el SDK agrega cabeceras de checksum a las URLs firmadas y el navegador no puede usarlas.
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED',
    });
  }
  return client;
}

const ALLOWED_IMAGES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

// El navegador sube la imagen DIRECTO a S3 con una URL firmada de corta duración (el archivo no pasa por el servidor).
async function createImageUploadUrl(userId, contentType) {
  const ext = ALLOWED_IMAGES[contentType];
  if (!ext) throw AppError.badRequest('Formato de imagen no permitido (JPG, PNG o WEBP)', 'INVALID_IMAGE_TYPE');
  const key = `events/${userId}/${uuid()}.${ext}`;
  const command = new PutObjectCommand({ Bucket: env.aws.bucket, Key: key, ContentType: contentType });
  const uploadUrl = await getSignedUrl(getClient(), command, { expiresIn: 300 });
  return { key, uploadUrl, expiresIn: 300, maxBytes: MAX_IMAGE_BYTES };
}

// URL firmada de lectura: los objetos del bucket son privados.
async function getDownloadUrl(key, { expiresIn = 3600, filename } = {}) {
  if (!key) return null;
  try {
    const command = new GetObjectCommand({
      Bucket: env.aws.bucket,
      Key: key,
      ...(filename ? { ResponseContentDisposition: `attachment; filename="${filename}"` } : {}),
    });
    return await getSignedUrl(getClient(), command, { expiresIn });
  } catch (err) {
    if (err instanceof AppError) return null; // sin S3 configurado, el evento simplemente no muestra imagen
    throw err;
  }
}

module.exports = { createImageUploadUrl, getDownloadUrl };
