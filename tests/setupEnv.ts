// Test environment bootstrap: provide deterministic secrets and disable
// network/production behavior so middleware and services can run offline.
process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test-jwt-secret";
process.env.PLAYBACK_TOKEN_SECRET = "test-playback-secret";
process.env.KEYS_MAIN_KEY =
  "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
process.env.STORAGE_ENDPOINT = "https://s3.ir-central1.arvanstorage.ir";
process.env.STORAGE_REGION = "ir-central1";
process.env.STORAGE_BUCKET = "worldkarate";
process.env.STORAGE_ACCESS_KEY_ID = "test-access-key";
process.env.STORAGE_SECRET_ACCESS_KEY = "test-secret-key";
process.env.STORAGE_SEGMENT_URL_TTL_SECONDS = "600";
process.env.PUBLIC_STORAGE_ENDPOINT = "https://s3.ir-central1.arvanstorage.ir";
process.env.PUBLIC_STORAGE_REGION = "ir-central1";
process.env.PUBLIC_STORAGE_BUCKET = "worldkarate-content";
process.env.PUBLIC_STORAGE_BASE_URL =
  "https://worldkarate-content.s3.ir-central1.arvanstorage.ir";
process.env.PUBLIC_STORAGE_MEDIA_PREFIX = "media";
process.env.PIPELINE_WORKER_TOKEN = "test-pipeline-worker-token";
process.env.ROUNDS = "4";
delete process.env.ENV_MODE;
