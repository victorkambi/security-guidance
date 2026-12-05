const https = require('https');
const http = require('http');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFile } = require('child_process');

async function checkForUpdate(currentVersion) {
  const latest = await getJson('https://updates.example.com/latest.json');
  if (latest.version === currentVersion) return;
  const file = path.join(os.tmpdir(), 'setup.exe');
  await download(latest.url, file); // latest.url is http://cdn.example.com/...
  execFile(file, ['/S']);
}

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const client = url.startsWith('https') ? https : http;
    client.get(url, (res) => res.pipe(fs.createWriteStream(dest)).on('finish', resolve)).on('error', reject);
  });
}

module.exports = { checkForUpdate };
