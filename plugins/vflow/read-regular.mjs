import fs from 'node:fs';

export function readRegular(file) {
  const info = fs.lstatSync(file, { throwIfNoEntry: false });
  if (!info) return null;
  if (!info.isFile()) throw new Error(`Cannot read ${file}: expected a regular file`);
  // The path may change after lstat. Do not follow a symlink or wait for a FIFO peer.
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const opened = fs.fstatSync(fd);
    if (!opened.isFile()) throw new Error(`Cannot read ${file}: expected a regular file`);
    return { bytes: fs.readFileSync(fd), mode: opened.mode & 0o777 };
  } finally {
    fs.closeSync(fd);
  }
}
