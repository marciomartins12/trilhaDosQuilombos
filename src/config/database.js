const { Sequelize } = require('sequelize');

function requireEnv(key) {
  const v = process.env[key];
  if (v === undefined || v === null || String(v).trim() === '') {
    throw new Error(`Variável de ambiente obrigatória ausente: ${key}`);
  }
  return v;
}

const dbName = requireEnv('DB_NAME');
const dbUser = requireEnv('DB_USER');
// Permitir senha vazia (ambientes locais podem usar sem senha)
const dbPass = process.env.DB_PASSWORD ?? '';
const dbHost = requireEnv('DB_HOST');
const dbPort = Number(requireEnv('DB_PORT'));

// SSL opcional para bancos gerenciados (KingHost Managed DB, etc.)
const dbSslRaw = String(process.env.DB_SSL || '').toLowerCase();
const dbSsl = dbSslRaw === 'true' || dbSslRaw === '1';

const dialectOptions = {};
if (dbSsl) {
  dialectOptions.ssl = { require: true, rejectUnauthorized: false };
}

const sequelize = new Sequelize(dbName, dbUser, dbPass, {
  host: dbHost,
  port: dbPort,
  dialect: 'mysql',
  logging: String(process.env.NODE_ENV || '').toLowerCase().startsWith('prod') ? false : console.log,
  pool: { max: 10, min: 0, idle: 10000, acquire: 30000 },
  timezone: process.env.TIMEZONE || '-03:00',
  dialectOptions,
});

module.exports = sequelize;
