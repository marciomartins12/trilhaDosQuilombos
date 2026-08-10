const path = require('path');
const express = require('express');
const exphbs = require('express-handlebars');
// Carregar .env explicitamente da raiz do projeto para funcionar quando startado de src/
const dotenvPath = path.join(__dirname, '..', '.env');
require('dotenv').config({ path: dotenvPath });
// Validação mínima de variáveis obrigatórias
const requiredEnv = ['PORT','SESSION_SECRET','DB_NAME','DB_USER','DB_HOST','DB_PORT'];
const missing = requiredEnv.filter(k => !process.env[k] || String(process.env[k]).trim() === '');
if (missing.length) {
  throw new Error(`Variáveis de ambiente obrigatórias ausentes: ${missing.join(', ')}`);
}

const routes = require('./routes');
const { initDb, sequelize } = require('./models');
const session = require('express-session');
const SequelizeStore = require('connect-session-sequelize')(session.Store);

// Initialize Express
const app = express();

// Static files
app.use('/public', express.static(path.join(__dirname, '..', 'public')));

// Handlebars setup
app.engine(
  'handlebars',
  exphbs.engine({
    defaultLayout: 'main',
    layoutsDir: path.join(__dirname, '..', 'views', 'layouts'),
    partialsDir: path.join(__dirname, '..', 'views', 'partials'),
    helpers: {
      eq: (a, b) => a === b,
      isImage: (type, filePath, mimeType, originalName) => {
        const t = (type || '').toString().toLowerCase();
        if (t === 'image') return true;
        if (mimeType && mimeType.startsWith('image/')) return true;
        const extPath = (filePath || '').split('.').pop()?.toLowerCase() || '';
        const extName = (originalName || '').split('.').pop()?.toLowerCase() || '';
        const ext = extPath || extName;
        return ['png', 'jpg', 'jpeg', 'gif', 'webp', 'heic', 'svg', 'bmp', 'tif', 'tiff', 'jfif'].includes(ext);
      },
      isVideo: (type, filePath, mimeType, originalName) => {
        const t = (type || '').toString().toLowerCase();
        if (t === 'video') return true;
        if (mimeType && mimeType.startsWith('video/')) return true;
        const extPath = (filePath || '').split('.').pop()?.toLowerCase() || '';
        const extName = (originalName || '').split('.').pop()?.toLowerCase() || '';
        const ext = extPath || extName;
        return ['mp4', 'webm', 'mov', 'm4v', 'avi', 'mkv', '3gp', 'wmv', 'mpeg', 'mpg', 'ogv'].includes(ext);
      },
      mediaUrl: (filePath, id) => {
        if (filePath) {
          const safePath = filePath.replace(/\\\\/g, '/');
          return `/public/${safePath}`;
        }
        return `/media/gallery/${id}`;
      },
    },
  })
);
app.set('view engine', 'handlebars');
app.set('views', path.join(__dirname, '..', 'views'));

// Body parsing
app.use(express.urlencoded({ extended: true, limit: '20mb' }));
app.use(express.json({ limit: '20mb' }));
// Trust proxy e cookies configuráveis por ambiente
const trustProxy = String(process.env.TRUST_PROXY || '').toLowerCase();
if (trustProxy === '1' || trustProxy === 'true') app.set('trust proxy', 1);
// Session (deve vir antes de qualquer uso de req.session)
// Auto-detecção: Secure=true SOMENTE se NODE_ENV for production E variável explícita SESSION_COOKIE_SECURE='true'
const envSecureRaw = String(process.env.SESSION_COOKIE_SECURE || '').toLowerCase();
const forceSecure = envSecureRaw === 'true' || envSecureRaw === '1';
const isProd = String(process.env.NODE_ENV || '').toLowerCase().startsWith('prod');
const cookieSecure = isProd && forceSecure;
// Mesmo se SESSION_COOKIE_SAMESITE='true' (bool) é inválido. Deve ser 'lax|strict|none'.
const sameSiteRaw = String(process.env.SESSION_COOKIE_SAMESITE || '').trim();
let cookieSameSite;
if (/^(lax|strict|none)$/i.test(sameSiteRaw)) {
  cookieSameSite = sameSiteRaw.toLowerCase();
} else if (sameSiteRaw === '' || sameSiteRaw === 'true' || sameSiteRaw === 'false') {
  cookieSameSite = cookieSecure ? 'none' : 'lax';
} else {
  cookieSameSite = cookieSecure ? 'none' : 'lax';
}
console.log('[Sessão] cookie.secure =', cookieSecure, '| cookie.sameSite =', cookieSameSite, '| NODE_ENV =', process.env.NODE_ENV);
// Store de sessão persistente via Sequelize
const sessionStore = new SequelizeStore({ db: sequelize, checkExpirationInterval: 15 * 60 * 1000, expiration: 24 * 60 * 60 * 1000, disableTouch: true });
// Sincroniza tabela de sessões, se necessário
try { sessionStore.sync(); } catch (_) {}
app.use(session({
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  store: sessionStore,
  cookie: {
    secure: cookieSecure,
    httpOnly: true,
    maxAge: 24 * 60 * 60 * 1000,
    ...(cookieSameSite ? { sameSite: cookieSameSite } : {}),
  },
  rolling: false,
}));

// Logar o store de sessão ativo para diagnosticar ambiente de produção
try {
  // SequelizeStore.name geralmente é 'SequelizeStore'
  // Isso ajuda a confirmar se não estamos caindo no MemoryStore
  const storeName = sessionStore?.constructor?.name || 'unknown';
  console.log('Session store ativo:', storeName);
} catch (_) {}

// Active nav para header + caminho atual para lógica de menu
app.use((req, res, next) => {
  res.locals.activeNav = req.path.startsWith('/admin')
    ? 'admin'
    : req.path.startsWith('/inscricao')
      ? 'inscricao'
      : 'home';
  res.locals.currentPath = req.path;
  next();
});

// Expor admin no template (agora após sessão)
app.use((req, res, next) => {
  res.locals.admin = req.session?.admin || null;
  const flash = req.session?.flash || null;
  res.locals.flash = flash;
  if (flash && req.session) req.session.flash = null;
  next();
});

// Locals
app.use((req, res, next) => {
  res.locals.year = new Date().getFullYear();
  res.locals.footer = {
    brandTitle: process.env.SITE_TITLE,
    tagline: process.env.FOOTER_TAGLINE,
    contactEmail: process.env.CONTACT_EMAIL,
    contactPhone: process.env.CONTACT_PHONE,
    contactPhones: String(process.env.CONTACT_PHONES || process.env.CONTACT_PHONE || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean),
    contactPhonesMeta: String(process.env.CONTACT_PHONES || process.env.CONTACT_PHONE || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean)
      .map(s => {
        const digits = s.replace(/\D/g, '');
        const wa = digits.startsWith('55') ? digits : ('55' + digits);
        return { display: s, wa };
      }),
    whatsappText: process.env.WHATSAPP_TEXT,
    whatsappTextEncoded: encodeURIComponent(process.env.WHATSAPP_TEXT ),
    socialFacebook: process.env.SOCIAL_FACEBOOK,
    socialInstagram: process.env.SOCIAL_INSTAGRAM,
    socialTwitter: process.env.SOCIAL_TWITTER,
  };
  next();
});

app.use('/', routes);

app.use((req, res) => {
  res.status(404).render('not_found', { pageTitle: 'Página não encontrada' });
});
const PORT = Number(process.env.PORT);

initDb().then(() => {
  app.listen(PORT, () => {
    console.log(`Servidor rodando em http://localhost:${PORT}`);
  });
});
