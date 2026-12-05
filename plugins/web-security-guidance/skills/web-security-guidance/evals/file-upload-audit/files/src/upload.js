const express = require('express');
const multer = require('multer');
const path = require('path');

const storage = multer.diskStorage({
  destination: path.join(__dirname, '..', 'public', 'avatars'),
  filename: (req, file, cb) => cb(null, file.originalname),
});
const upload = multer({ storage });

const router = express.Router();
router.post('/me/avatar', upload.single('avatar'), (req, res) => {
  res.json({ url: '/avatars/' + req.file.originalname });
});

module.exports = router;
