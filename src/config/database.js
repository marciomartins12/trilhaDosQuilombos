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

const sequelize = new Sequelize(dbName, dbUser, dbPass, {
  host: dbHost,
  port: dbPort,
  dialect: 'mysql',
  logging: false,
  pool: { max: 10, min: 0, idle: 10000, acquire: 30000 },
  dialectOptions: {
    ssl: false,
  },
});

module.exports = sequelize;
