const { exec } = require('child_process');
const path = require('path');

function makeThumbnail(uploadDir, filename, cb) {
  const input = path.join(uploadDir, filename);
  exec(`convert "${input}" -resize 200x200 "${input}.thumb.png"`, cb);
}

module.exports = { makeThumbnail };
