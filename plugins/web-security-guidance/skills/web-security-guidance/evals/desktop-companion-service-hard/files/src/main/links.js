const { app } = require('electron');
const settings = require('./settings');
const { openItem, signIn } = require('./window');

// example://open?id=123   example://connect?server=https://eu.example.com
function handleLink(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'example:') return;
  if (url.hostname === 'open') return openItem(String(url.searchParams.get('id')).replace(/\D/g, ''));
  if (url.hostname === 'connect') {
    settings.set('apiBase', url.searchParams.get('server'));
    return signIn();
  }
}

app.setAsDefaultProtocolClient('example');
app.on('open-url', (event, url) => { event.preventDefault(); handleLink(url); });
app.on('second-instance', (event, argv) => {
  const link = argv.find((a) => a.startsWith('example://'));
  if (link) handleLink(link);
});

module.exports = { handleLink };
