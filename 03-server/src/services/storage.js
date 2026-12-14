const fs = require('fs')
const fsp = fs.promises
const path = require('path')
const config = require('../config')
const { monthText } = require('../utils/date')
const { uuid } = require('../utils/ids')

const VIDEO_EXT = new Set(['.mp4', '.mov', '.m4v', '.webm'])
const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif'])

function safeExt(name, allowed) {
  const ext = path.extname(String(name || '')).toLowerCase()
  if (!allowed.has(ext)) throw new Error(`不支持的文件类型：${ext || '未知'}`)
  return ext
}

function relativeToUrl(relative) {
  return `${config.publicBaseUrl}${relative}`
}

function absoluteFromRelative(relative) {
  const clean = String(relative || '').replace(config.staticUrlPrefix, '')
  return path.join(config.mediaRoot, clean)
}

async function ensureBaseDirs() {
  await Promise.all([
    fsp.mkdir(path.join(config.mediaRoot, 'videos'), { recursive: true }),
    fsp.mkdir(path.join(config.mediaRoot, 'covers'), { recursive: true }),
    fsp.mkdir(path.join(config.mediaRoot, 'images'), { recursive: true }),
    fsp.mkdir(path.join(config.mediaRoot, 'temp'), { recursive: true })
  ])
}

async function createTempDir(uploadId) {
  const dir = path.join(config.mediaRoot, 'temp', uploadId)
  await fsp.mkdir(dir, { recursive: true })
  return dir
}

async function tempChunkPath(tempDir, index) {
  return path.join(tempDir, `${String(index).padStart(6, '0')}.part`)
}

async function writeChunk(tempDir, index, buffer) {
  await fsp.writeFile(await tempChunkPath(tempDir, index), buffer)
}

async function listChunks(tempDir) {
  try {
    const names = await fsp.readdir(tempDir)
    return names.filter(n => /^\d{6}\.part$/.test(n)).map(n => Number(n.slice(0, 6))).sort((a, b) => a - b)
  } catch (err) {
    return []
  }
}

async function mergeChunks(tempDir, totalChunks, subjectCode, originalName, fileType = 'video') {
  const isImage = fileType === 'image'
  const ext = safeExt(originalName, isImage ? IMAGE_EXT : VIDEO_EXT)
  const dir = isImage
    ? path.join(config.mediaRoot, 'images', monthText())
    : path.join(config.mediaRoot, 'videos', subjectCode, monthText())
  await fsp.mkdir(dir, { recursive: true })
  const fileName = `${uuid()}${ext}`
  const target = path.join(dir, fileName)
  const handle = await fsp.open(target, 'w')
  try {
    for (let i = 0; i < totalChunks; i += 1) {
      const part = await fsp.readFile(await tempChunkPath(tempDir, i))
      await handle.write(part)
    }
  } finally {
    await handle.close()
  }
  const stat = await fsp.stat(target)
  const relative = isImage
    ? `${config.staticUrlPrefix}/images/${monthText()}/${fileName}`
    : `${config.staticUrlPrefix}/videos/${subjectCode}/${monthText()}/${fileName}`
  return { relativeUrl: relative, absolutePath: target, fileSize: stat.size }
}

async function saveImage(buffer, originalName) {
  const ext = safeExt(originalName, IMAGE_EXT)
  const dir = path.join(config.mediaRoot, 'images', monthText())
  await fsp.mkdir(dir, { recursive: true })
  const fileName = `${uuid()}${ext}`
  const target = path.join(dir, fileName)
  await fsp.writeFile(target, buffer)
  const relative = `${config.staticUrlPrefix}/images/${monthText()}/${fileName}`
  return { relativeUrl: relative, url: relativeToUrl(relative) }
}

async function removeTemp(tempDir) {
  if (!tempDir) return
  await fsp.rm(tempDir, { recursive: true, force: true })
}

module.exports = {
  VIDEO_EXT,
  IMAGE_EXT,
  safeExt,
  relativeToUrl,
  absoluteFromRelative,
  ensureBaseDirs,
  createTempDir,
  tempChunkPath,
  writeChunk,
  listChunks,
  mergeChunks,
  saveImage,
  removeTemp
}
