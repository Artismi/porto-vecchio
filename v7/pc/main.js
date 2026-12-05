// Porto Vecchio — la versione da installare sul PC (Electron).
// Avvia il server del gioco (server.js: i file e il proxy della Mente) dentro l'app e apre il gioco in una finestra sua.
// I dati che il gioco scrive (la chiave dell'IA, le firme, i ritocchi) stanno nella cartella dell'utente, non in quella del programma:
//   Windows: %APPDATA%\Porto Vecchio\dati   (api_key.json va messo lì per accendere la Mente)
// F11: schermo intero · F5: ricarica · F12: strumenti di sviluppo
const { app, BrowserWindow, Menu, shell, globalShortcut } = require('electron');
const path = require('path'), net = require('net'), http = require('http');

if (!app.requestSingleInstanceLock()) { app.quit(); }
let win = null;
app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } });

// la porta fissa (le partite salvate dal browser stanno sotto l'indirizzo con la porta): 8643, diversa da AVVIA.bat (8642)
const libera = p => new Promise(r => { const s = net.createServer(); s.once('error', () => r(false)); s.listen(p, '127.0.0.1', () => s.close(() => r(true))); });
const pronto = (port, prove) => new Promise(r => { const tenta = n => { http.get({ host: '127.0.0.1', port, path: '/api/status' }, res => { res.resume(); r(true); }).on('error', () => n > 0 ? setTimeout(() => tenta(n - 1), 150) : r(false)); }; tenta(prove); });

app.whenReady().then(async () => {
  let port = 8643; for (let k = 0; k < 20 && !(await libera(port)); k++) port++;
  process.env.PV_PORT = String(port);
  process.env.PV_DATA = path.join(app.getPath('userData'), 'dati');
  require(path.join(__dirname, 'gioco', 'server.js'));
  await pronto(port, 100);
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({ width: 1600, height: 900, minWidth: 960, minHeight: 540, backgroundColor: '#0d0b1a', title: 'Porto Vecchio', autoHideMenuBar: true, show: false,
    webPreferences: { contextIsolation: true, nodeIntegration: false, backgroundThrottling: false } });
  win.once('ready-to-show', () => { win.maximize(); win.show(); });
  win.webContents.setWindowOpenHandler(({ url }) => { if (/^https?:\/\/(localhost|127\.0\.0\.1)/.test(url)) return { action: 'allow' }; shell.openExternal(url); return { action: 'deny' }; });
  win.webContents.on('before-input-event', (e, i) => {
    if (i.type !== 'keyDown') return;
    if (i.key === 'F11') { win.setFullScreen(!win.isFullScreen()); e.preventDefault(); }
    else if (i.key === 'F5') { win.webContents.reload(); e.preventDefault(); }
    else if (i.key === 'F12') { win.webContents.toggleDevTools(); e.preventDefault(); }
  });
  win.loadURL(`http://localhost:${port}/`);
});
app.on('window-all-closed', () => app.quit());
