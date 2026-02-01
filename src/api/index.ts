import express from 'express'
import cors from 'cors'
import crypto from 'crypto'
import multer from 'multer'
import path from 'path'
import fs from 'fs'
import { users, trainings, signups, events, achievements, titles, settings } from '../db'

const app = express()
app.use(cors())
app.use(express.json())

// Настройка загрузки фото
const UPLOADS_DIR = '/var/www/boxing-app/uploads'
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true })
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOADS_DIR),
  filename: (req, file, cb) => {
    const uniqueName = `${Date.now()}-${Math.random().toString(36).substr(2, 9)}${path.extname(file.originalname)}`
    cb(null, uniqueName)
  }
})
const upload = multer({ 
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB
  fileFilter: (req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp']
    cb(null, allowed.includes(file.mimetype))
  }
})

const BOT_TOKEN = process.env.BOT_TOKEN || ''

// Валидация Telegram WebApp initData
function validateInitData(initData: string): { valid: boolean; user?: any } {
  if (!initData) {
    return { valid: false }
  }

  try {
    const params = new URLSearchParams(initData)
    const hash = params.get('hash')
    params.delete('hash')

    // Сортируем параметры
    const dataCheckString = Array.from(params.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}=${v}`)
      .join('\n')

    // Вычисляем секретный ключ
    const secretKey = crypto
      .createHmac('sha256', 'WebAppData')
      .update(BOT_TOKEN)
      .digest()

    // Вычисляем хеш
    const calculatedHash = crypto
      .createHmac('sha256', secretKey)
      .update(dataCheckString)
      .digest('hex')

    if (calculatedHash !== hash) {
      return { valid: false }
    }

    const userStr = params.get('user')
    const user = userStr ? JSON.parse(userStr) : null

    return { valid: true, user }
  } catch (e) {
    console.error('Init data validation error:', e)
    return { valid: false }
  }
}

// =============================================
// AUTH
// =============================================

app.post('/api/auth', (req, res) => {
  const { initData, telegramId, photoUrl } = req.body
  
  console.log('[AUTH] Request:', { hasInitData: !!initData, telegramId })

  // Попробуем валидировать initData
  if (initData) {
    const validation = validateInitData(initData)
    console.log('[AUTH] Validation:', { valid: validation.valid, userId: validation.user?.id })
    
    if (validation.valid && validation.user) {
      let user = users.findByTelegramId(validation.user.id)
      
      if (!user) {
        return res.status(401).json({ error: 'User not registered' })
      }
      
      if (user.status !== 'active') {
        return res.status(403).json({ error: 'User not active', status: user.status })
      }
      
      // Обновляем фото профиля если есть
      if (validation.user.photo_url && validation.user.photo_url !== user.photo_url) {
        users.updatePhoto(user.id, validation.user.photo_url)
        user = { ...user, photo_url: validation.user.photo_url }
      }
      
      return res.json({ user })
    }
  }

  // Fallback: авторизация по telegram ID (для тестирования)
  if (telegramId) {
    let user = users.findByTelegramId(telegramId)
    if (user && user.status === 'active') {
      // Обновляем фото если передано
      if (photoUrl && photoUrl !== user.photo_url) {
        users.updatePhoto(user.id, photoUrl)
        user = { ...user, photo_url: photoUrl }
      }
      return res.json({ user })
    }
  }

  return res.status(401).json({ error: 'Auth failed' })
})

// =============================================
// USERS
// =============================================

app.get('/api/users', (req, res) => {
  const allUsers = users.getAll()
  res.json(allUsers)
})

app.get('/api/users/:id', (req, res) => {
  const user = users.findById(parseInt(req.params.id))
  if (!user) {
    return res.status(404).json({ error: 'User not found' })
  }
  res.json(user)
})

// Валидация телефона
function validatePhone(phone: string): string | null {
  if (!phone) return '' // Телефон необязателен
  const cleaned = phone.replace(/\D/g, '')
  if (cleaned.length === 11 && (cleaned[0] === '7' || cleaned[0] === '8')) {
    return '7' + cleaned.slice(1)
  }
  if (cleaned.length === 10) {
    return '7' + cleaned
  }
  return null // Невалидный
}

app.post('/api/users', (req, res) => {
  try {
    const { first_name, last_name, patronymic, phone, birth_date } = req.body
    
    // Валидация телефона
    const validPhone = validatePhone(phone || '')
    if (validPhone === null) {
      return res.status(400).json({ error: 'Неверный формат телефона. Введите 11 цифр (например: 89991234567)' })
    }
    
    const newUser = users.create({
      first_name,
      last_name,
      patronymic,
      phone: validPhone,
      birth_date,
      status: 'active'
    })
    res.json(newUser)
  } catch (e) {
    console.error('Failed to create user:', e)
    res.status(500).json({ error: 'Failed to create user' })
  }
})

app.post('/api/users/:id/reputation', (req, res) => {
  const { points, reason, givenBy } = req.body
  const userId = parseInt(req.params.id)
  
  try {
    users.addReputation(userId, points, reason, givenBy)
    res.json({ success: true })
  } catch (e) {
    console.error('Failed to add reputation:', e)
    res.status(500).json({ error: 'Failed' })
  }
})

app.get('/api/students', (req, res) => {
  const students = users.getAllStudents()
  res.json(students)
})

// =============================================
// TRAININGS
// =============================================

app.get('/api/trainings', (req, res) => {
  const { start, end, withStats } = req.query
  if (start && end) {
    const list = trainings.getByPeriod(start as string, end as string)
    return res.json(list)
  }
  // Для журнала — со статистикой (увеличен лимит)
  if (withStats === 'true') {
    const list = trainings.getWithStats(200)
    return res.json(list)
  }
  // Для календаря — все тренировки текущего года
  const upcoming = trainings.getUpcoming(200)
  res.json(upcoming)
})

app.get('/api/trainings/:id', (req, res) => {
  const training = trainings.findById(parseInt(req.params.id))
  if (!training) {
    return res.status(404).json({ error: 'Training not found' })
  }
  
  const trainingSignups = signups.getByTraining(training.id)
  const photos = trainings.getPhotos(training.id)
  
  res.json({ ...training, signups: trainingSignups, photos })
})

app.post('/api/trainings/:id/signup', (req, res) => {
  const { userId } = req.body
  const trainingId = parseInt(req.params.id)
  
  signups.signup(trainingId, userId)
  res.json({ success: true })
})

app.post('/api/trainings/:id/cancel', (req, res) => {
  const { userId, reason } = req.body
  const trainingId = parseInt(req.params.id)
  
  // Если есть reason - отменяем тренировку целиком
  if (reason) {
    trainings.cancel(trainingId, reason)
    return res.json({ success: true })
  }
  
  // Иначе отменяем запись пользователя
  signups.cancel(trainingId, userId)
  res.json({ success: true })
})

app.post('/api/trainings/:id/attend', (req, res) => {
  const { userId } = req.body
  const trainingId = parseInt(req.params.id)
  
  signups.markAttended(trainingId, userId)
  res.json({ success: true })
})

app.post('/api/trainings/:id/miss', (req, res) => {
  const { userId } = req.body
  const trainingId = parseInt(req.params.id)
  
  signups.markMissed(trainingId, userId)
  res.json({ success: true })
})

// Удалить запись/снять отметку посещения
app.delete('/api/trainings/:id/signup/:userId', (req, res) => {
  const trainingId = parseInt(req.params.id)
  const userId = parseInt(req.params.userId)
  
  signups.removeSignup(trainingId, userId)
  res.json({ success: true })
})

app.post('/api/trainings', (req, res) => {
  const { date, time, location } = req.body
  try {
    const training = trainings.create(date, time || '19:30', location)
    res.json(training)
  } catch (e) {
    console.error('Failed to create training:', e)
    res.status(500).json({ error: 'Failed' })
  }
})

app.put('/api/trainings/:id', (req, res) => {
  const { date, time, location } = req.body
  const trainingId = parseInt(req.params.id)
  try {
    trainings.reschedule(trainingId, date, time, location)
    res.json({ success: true })
  } catch (e) {
    console.error('Failed to update training:', e)
    res.status(500).json({ error: 'Failed' })
  }
})

app.post('/api/trainings/generate', (req, res) => {
  const { year, month } = req.body
  const created = trainings.generateForMonth(year, month)
  res.json({ created })
})

// =============================================
// TRAINING PHOTOS
// =============================================

// Загрузить фото тренировки
app.post('/api/trainings/:id/photos', upload.single('photo'), (req, res) => {
  console.log('[PHOTO UPLOAD] Request received for training:', req.params.id)
  const trainingId = parseInt(req.params.id)
  const file = req.file
  
  console.log('[PHOTO UPLOAD] File:', file ? file.filename : 'NO FILE')
  
  if (!file) {
    return res.status(400).json({ error: 'No file uploaded' })
  }
  
  try {
    const photoUrl = `/uploads/${file.filename}`
    trainings.addPhoto(trainingId, photoUrl)
    res.json({ success: true, url: photoUrl })
  } catch (e) {
    console.error('Failed to save photo:', e)
    res.status(500).json({ error: 'Failed to save photo' })
  }
})

// Получить фото тренировки
app.get('/api/trainings/:id/photos', (req, res) => {
  const trainingId = parseInt(req.params.id)
  try {
    const photos = trainings.getPhotos(trainingId)
    res.json(photos)
  } catch (e) {
    res.status(500).json({ error: 'Failed to get photos' })
  }
})

// Удалить фото
app.delete('/api/trainings/:id/photos/:photoId', (req, res) => {
  const photoId = parseInt(req.params.photoId)
  try {
    trainings.deletePhoto(photoId)
    res.json({ success: true })
  } catch (e) {
    res.status(500).json({ error: 'Failed to delete photo' })
  }
})

// =============================================
// EVENTS
// =============================================

app.get('/api/events', (req, res) => {
  const upcoming = events.getUpcoming()
  res.json(upcoming)
})

app.post('/api/events', (req, res) => {
  const event = events.create(req.body)
  res.json(event)
})

app.get('/api/events/:id', (req, res) => {
  const event = events.findById(parseInt(req.params.id))
  if (!event) {
    return res.status(404).json({ error: 'Event not found' })
  }
  
  const eventSignups = events.getSignups(event.id)
  res.json({ ...event, signups: eventSignups })
})

// =============================================
// ACHIEVEMENTS & TITLES
// =============================================

app.get('/api/users/:id/achievements', (req, res) => {
  const userAchievements = achievements.getUserAchievements(parseInt(req.params.id))
  res.json(userAchievements)
})

app.get('/api/users/:id/titles', (req, res) => {
  const userTitles = titles.getUserTitles(parseInt(req.params.id))
  res.json(userTitles)
})

app.get('/api/users/:id/reputation-history', (req, res) => {
  const history = users.getReputationHistory(parseInt(req.params.id))
  res.json(history)
})

// Перегенерировать код привязки
app.post('/api/users/:id/regenerate-code', (req, res) => {
  const userId = parseInt(req.params.id)
  try {
    const newCode = users.regenerateCode(userId)
    const user = users.findById(userId)
    res.json({ success: true, invite_code: newCode, user })
  } catch (e) {
    console.error('Failed to regenerate code:', e)
    res.status(500).json({ error: 'Failed to regenerate code' })
  }
})

// =============================================
// SETTINGS
// =============================================

app.get('/api/settings', (req, res) => {
  res.json({
    default_location: settings.get('default_location'),
    default_time: settings.get('default_time'),
    schedule_days: settings.get('schedule_days'),
  })
})

// =============================================
// START SERVER
// =============================================

const PORT = process.env.API_PORT || 3001

// Автогенерация расписания на текущий и следующий месяц
function autoGenerateSchedule() {
  const now = new Date()
  const currentMonth = now.getMonth() + 1
  const currentYear = now.getFullYear()
  
  // Текущий месяц
  const created1 = trainings.generateForMonth(currentYear, currentMonth)
  
  // Следующий месяц
  const nextMonth = currentMonth === 12 ? 1 : currentMonth + 1
  const nextYear = currentMonth === 12 ? currentYear + 1 : currentYear
  const created2 = trainings.generateForMonth(nextYear, nextMonth)
  
  if (created1 + created2 > 0) {
    console.log(`📅 Автогенерация: создано ${created1 + created2} тренировок`)
  }
}

app.listen(PORT, () => {
  console.log(`🚀 API сервер запущен на порту ${PORT}`)
  autoGenerateSchedule()
})

export default app
