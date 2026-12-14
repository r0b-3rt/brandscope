// Valori fixe pentru teste; nu depind de backend/.env.
process.env.NODE_ENV = "test";
process.env.MONGO_URI ??= "mongodb://127.0.0.1:27017/brandscope-test";
process.env.REDIS_URL ??= "redis://127.0.0.1:6379";
process.env.JWT_SECRET = "a".repeat(64);
process.env.TOKEN_ENCRYPTION_KEY = "b".repeat(64);
process.env.DATA_MODE = "mock";
// Testele nu apelează niciodată servicii reale (Gemini, Claude, Gmail), chiar dacă backend/.env are chei.
// dotenv nu suprascrie variabilele deja definite, deci valorile goale de aici câștigă.
process.env.GEMINI_API_KEY = "";
process.env.GEMINI_MODEL = "";
process.env.GEMINI_TEXT_MODEL = "";
process.env.ANTHROPIC_API_KEY = "";
process.env.SMTP_HOST = "";
process.env.SMTP_USER = "";
process.env.SMTP_PASS = "";
process.env.PASSWORD_BREACH_CHECK = "false";
