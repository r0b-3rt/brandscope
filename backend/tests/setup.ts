// Valori fixe pentru teste; nu depind de backend/.env.
process.env.NODE_ENV = "test";
process.env.MONGO_URI ??= "mongodb://127.0.0.1:27017/brandscope-test";
process.env.REDIS_URL ??= "redis://127.0.0.1:6379";
process.env.JWT_SECRET = "a".repeat(64);
process.env.TOKEN_ENCRYPTION_KEY = "b".repeat(64);
process.env.DATA_MODE = "mock";
