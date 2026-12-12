/**
 * Feature `storage`: S3 genérico e URLs assinadas de anexos (spec `anexos.md`).
 * Contrato público: tudo o que outras partes do app precisarem sai SOMENTE por aqui.
 */
export {
  createPresignService,
  type PresignService,
  type PresignServiceDeps,
} from './presign-service';
export { type StorageRoutesOptions, storageRoutes } from './routes';
export {
  createStorageService,
  type StorageConfig,
  type StorageService,
  type StoredObject,
} from './storage-service';
export {
  createUploadRegistry,
  type UploadInfo,
  type UploadRegistry,
} from './upload-registry';
