import { useState, useEffect } from 'react'

// v2.0 - Journal UI rebuild

interface User {
  id: number
  first_name: string
  last_name: string
  role: string
  photo_url?: string
}

interface Student {
  id: number
  first_name: string
  last_name: string
  patronymic?: string
  phone: string
  rank: string
  total_trainings: number
  current_streak: number
  reputation_points: number
  fouls: number
  status: string
  telegram_id?: number
  invite_code?: string
  photo_url?: string
}

interface Training {
  id: number
  date: string
  time: string
  location: string
  status: string
  description?: string
}

interface TrainingSignup {
  user_id: number
  first_name: string
  last_name: string
  rank: string
  status: string
}

const RANKS: Record<string, { name: string; emoji: string }> = {
  newbie:    { name: 'Новичок',              emoji: '🥚' },
  beginner:  { name: 'Начинающий боксёр',    emoji: '🥊' },
  sparring:  { name: 'Спарринг-партнёр',     emoji: '🥊🥊' },
  fighter:   { name: 'Боец',                 emoji: '🏅' },
  veteran:   { name: 'Ветеран',              emoji: '🏆' },
  master:    { name: 'Мастер',               emoji: '⭐' },
  legend:    { name: 'Легенда зала',         emoji: '👑' },
}

type Tab = 'journal' | 'students' | 'schedule' | 'events' | 'gallery'
type Modal = null | 'attendance' | 'student-add' | 'student-view' | 'training-add' | 'training-edit' | 'event-add' | 'album-add' | 'photos' | 'signups-view'

export function TrainerView({ user }: { user: User }) {
  const [activeTab, setActiveTab] = useState<Tab>('journal')
  const [students, setStudents] = useState<Student[]>([])
  const [trainings, setTrainings] = useState<Training[]>([])
  const [loading, setLoading] = useState(false)
  
  const [modal, setModal] = useState<Modal>(null)
  const [selectedTraining, setSelectedTraining] = useState<Training | null>(null)
  const [selectedStudent, setSelectedStudent] = useState<Student | null>(null)
  const [attendanceList, setAttendanceList] = useState<TrainingSignup[]>([])
  const [attendance, setAttendance] = useState<Record<number, boolean>>({})
  const [initialAttendance, setInitialAttendance] = useState<Record<number, boolean>>({})

  const [newStudent, setNewStudent] = useState({ first_name: '', last_name: '', patronymic: '', phone: '', birth_date: '2000-01-01' })
  const [reputationForm, setReputationForm] = useState({ points: 0, reason: '' })
  const [reputationHistory, setReputationHistory] = useState<any[]>([])
  const [trainingPhotos, setTrainingPhotos] = useState<any[]>([])
  const [uploading, setUploading] = useState(false)
  const [trainingForm, setTrainingForm] = useState({ date: '', time: '19:30', location: 'ул. Комсомольская 33а' })
  const [cancelReason, setCancelReason] = useState('')
  const [eventForm, setEventForm] = useState({ name: '', description: '', date: '', time: '', location: '', signup_type: 'all', min_rank: '', max_participants: '' })
  const [events, setEvents] = useState<any[]>([])
  const [calendarMonth, setCalendarMonth] = useState(new Date())
  const [showAllPast, setShowAllPast] = useState(false)
  const [expandedMonths, setExpandedMonths] = useState<Set<string>>(new Set()) // развёрнутые месяцы

  useEffect(() => {
    if (activeTab === 'students') loadStudents()
    else if (activeTab === 'schedule' || activeTab === 'journal') loadTrainings()
    else if (activeTab === 'events') loadEvents()
  }, [activeTab])

  async function loadEvents() {
    setLoading(true)
    try {
      const res = await fetch('/api/events')
      setEvents(await res.json())
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function createEvent() {
    if (!eventForm.name || !eventForm.date) { alert('Заполните название и дату'); return }
    try {
      await fetch('/api/events', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...eventForm,
          max_participants: eventForm.max_participants ? parseInt(eventForm.max_participants) : null
        })
      })
      setModal(null)
      setEventForm({ name: '', description: '', date: '', time: '', location: '', signup_type: 'all', min_rank: '', max_participants: '' })
      loadEvents()
    } catch (e) { alert('Ошибка') }
  }

  async function loadStudents() {
    setLoading(true)
    try {
      const res = await fetch('/api/students')
      setStudents(await res.json())
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function loadTrainings() {
    setLoading(true)
    try {
      const res = await fetch('/api/trainings?withStats=true')
      setTrainings(await res.json())
    } catch (e) { console.error(e) }
    finally { setLoading(false) }
  }

  async function openAttendance(training: Training) {
    setSelectedTraining(training)
    setModal('attendance')
    try {
      // Загружаем и записи на тренировку, и всех учеников
      const [trainingRes, studentsRes] = await Promise.all([
        fetch(`/api/trainings/${training.id}`),
        fetch('/api/students')
      ])
      const trainingData = await trainingRes.json()
      const allStudents = await studentsRes.json()
      
      // Создаём Map записей для быстрого поиска
      const signupsMap = new Map<number, TrainingSignup>()
      trainingData.signups?.forEach((s: TrainingSignup) => signupsMap.set(s.user_id, s))
      
      // Объединяем: все ученики + статус из записей
      const combined = allStudents.map((student: any) => {
        const signup = signupsMap.get(student.id)
        return {
          user_id: student.id,
          first_name: student.first_name,
          last_name: student.last_name,
          rank: student.rank,
          status: signup?.status || 'not_signed',
          // "Записался заранее" = статус 'registered' (записался сам, ждёт отметки)
          signed: signup?.status === 'registered'
        }
      })
      
      setAttendanceList(combined)
      const initial: Record<number, boolean> = {}
      combined.forEach((s: any) => { initial[s.user_id] = s.status === 'attended' })
      setAttendance(initial)
      setInitialAttendance({...initial}) // Сохраняем начальное состояние для сравнения
    } catch (e) { console.error(e) }
  }

  async function saveAttendance() {
    if (!selectedTraining) return
    try {
      for (const [userIdStr, attended] of Object.entries(attendance)) {
        const userId = parseInt(userIdStr)
        const wasAttended = initialAttendance[userId] || false
        
        if (attended && !wasAttended) {
          // Новая отметка: записываем + отмечаем присутствие
          await fetch(`/api/trainings/${selectedTraining.id}/signup`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId })
          })
          await fetch(`/api/trainings/${selectedTraining.id}/attend`, {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ userId })
          })
        } else if (!attended && wasAttended) {
          // Снятие отметки: удаляем запись
          await fetch(`/api/trainings/${selectedTraining.id}/signup/${userId}`, {
            method: 'DELETE'
          })
        }
      }
      setModal(null)
      loadTrainings() // Обновить статистику в карточках
      alert('✅ Сохранено!')
    } catch (e) { alert('Ошибка') }
  }

  function validatePhone(phone: string): boolean {
    const cleaned = phone.replace(/\D/g, '')
    // Российский номер: 11 цифр, начинается с 7 или 8
    if (cleaned.length === 11 && (cleaned[0] === '7' || cleaned[0] === '8')) return true
    // Или 10 цифр без кода страны
    if (cleaned.length === 10) return true
    return false
  }

  async function addStudent() {
    // Валидация ФИО
    if (!newStudent.first_name.trim() || !newStudent.last_name.trim()) {
      alert('⚠️ Заполните фамилию и имя'); return
    }
    // Валидация телефона
    if (!newStudent.phone.trim()) {
      alert('⚠️ Введите номер телефона'); return
    }
    if (!validatePhone(newStudent.phone)) {
      alert('⚠️ Неверный формат телефона\n\nВведите 11 цифр: 89991234567'); return
    }
    // Валидация даты рождения
    if (!newStudent.birth_date) {
      alert('⚠️ Укажите дату рождения'); return
    }
    
    try {
      const res = await fetch('/api/users', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newStudent)
      })
      const data = await res.json()
      
      if (!res.ok) {
        alert(`❌ ${data.error || 'Ошибка при добавлении'}`); return
      }
      
      setNewStudent({ first_name: '', last_name: '', patronymic: '', phone: '', birth_date: '2000-01-01' })
      loadStudents()
      
      // Показываем ссылку для привязки
      const link = `https://t.me/boxtrenertestbot?start=${data.invite_code}`
      alert(`✅ Ученик добавлен!\n\nСсылка для привязки:\n${link}`)
      
      // Открываем карточку ученика
      setSelectedStudent(data)
      setReputationHistory([])
      setModal('student-view')
    } catch (e) { 
      alert('❌ Ошибка сети') 
    }
  }

  async function cancelTraining(training: Training) {
    if (!confirm(`Отменить тренировку ${formatDate(training.date)}?`)) return
    try {
      await fetch(`/api/trainings/${training.id}/cancel`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Отменена тренером' })
      })
      loadTrainings()
    } catch (e) { console.error(e) }
  }

  async function cancelTrainingWithReason(training: Training, reason: string) {
    try {
      await fetch(`/api/trainings/${training.id}/cancel`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason })
      })
      loadTrainings()
    } catch (e) { console.error(e) }
  }

  async function addTraining() {
    if (!trainingForm.date) { alert('Выберите дату'); return }
    try {
      await fetch('/api/trainings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trainingForm)
      })
      setModal(null)
      setTrainingForm({ date: '', time: '19:30', location: 'ул. Комсомольская 33а' })
      loadTrainings()
    } catch (e) { alert('Ошибка') }
  }

  async function updateTraining() {
    if (!selectedTraining) return
    try {
      await fetch(`/api/trainings/${selectedTraining.id}`, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(trainingForm)
      })
      setModal(null)
      loadTrainings()
    } catch (e) { alert('Ошибка') }
  }

  async function loadReputationHistory(userId: number) {
    try {
      const res = await fetch(`/api/users/${userId}/reputation-history`)
      setReputationHistory(await res.json())
    } catch (e) { console.error(e) }
  }

  async function addReputation() {
    if (!selectedStudent || !reputationForm.reason || reputationForm.points === 0) {
      alert('Заполните поля'); return
    }
    try {
      await fetch(`/api/users/${selectedStudent.id}/reputation`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ points: reputationForm.points, reason: reputationForm.reason, givenBy: user.id })
      })
      setReputationForm({ points: 0, reason: '' })
      const res = await fetch(`/api/users/${selectedStudent.id}`)
      setSelectedStudent(await res.json())
      loadReputationHistory(selectedStudent.id)
      loadStudents()
    } catch (e) { console.error(e) }
  }

  async function loadTrainingPhotos(trainingId: number) {
    try {
      const res = await fetch(`/api/trainings/${trainingId}/photos`)
      setTrainingPhotos(await res.json())
    } catch (e) { console.error(e) }
  }

  async function uploadPhoto(e: React.ChangeEvent<HTMLInputElement>) {
    if (!selectedTraining || !e.target.files?.length) return
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('photo', e.target.files[0])
      const res = await fetch(`/api/trainings/${selectedTraining.id}/photos`, {
        method: 'POST',
        body: formData
      })
      if (res.ok) {
        loadTrainingPhotos(selectedTraining.id)
        loadTrainings()
      } else {
        const err = await res.text()
        alert('Ошибка: ' + err)
      }
    } catch (e: any) { alert('Ошибка загрузки: ' + e.message) }
    finally { setUploading(false) }
  }

  async function deletePhoto(photoId: number) {
    if (!selectedTraining || !confirm('Удалить фото?')) return
    try {
      await fetch(`/api/trainings/${selectedTraining.id}/photos/${photoId}`, { method: 'DELETE' })
      loadTrainingPhotos(selectedTraining.id)
      loadTrainings()
    } catch (e) { alert('Ошибка') }
  }

  function formatDate(dateStr: string): string {
    const [year, month, day] = dateStr.split('-').map(Number)
    const date = new Date(year, month - 1, day)
    const days = ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
    const months = ['янв', 'фев', 'мар', 'апр', 'май', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек']
    return `${days[date.getDay()]}, ${date.getDate()} ${months[date.getMonth()]}`
  }

  return (
    <div className="min-h-screen pb-24" style={{ backgroundColor: 'var(--tg-theme-bg-color)' }}>
      {/* Header */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500 via-green-500 to-teal-600"></div>
        <div className="absolute inset-0 opacity-30">
          <div className="absolute top-4 right-4 w-32 h-32 bg-white/10 rounded-full blur-2xl"></div>
          <div className="absolute bottom-0 left-0 w-48 h-48 bg-white/10 rounded-full blur-3xl -translate-x-1/2 translate-y-1/2"></div>
        </div>
        <div className="relative px-6 pt-8 pb-6">
          <div className="flex items-center gap-4">
            {user.photo_url ? (
              <img src={user.photo_url} alt="" className="w-16 h-16 rounded-2xl object-cover border-2 border-white/30" />
            ) : (
              <div className="w-16 h-16 bg-white/20 backdrop-blur rounded-2xl flex items-center justify-center text-3xl">
                🥊
              </div>
            )}
            <div className="text-white">
              <div className="text-sm opacity-80">Панель тренера</div>
              <div className="text-2xl font-bold">{user.first_name}</div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 py-4 space-y-4">
        
        {/* ЖУРНАЛ */}
        {activeTab === 'journal' && (
          <>
            <div className="flex items-center gap-2 mb-4">
              <span className="text-xl">📋</span>
              <h3 className="font-semibold text-lg">Журнал</h3>
            </div>
            {loading ? <LoadingState /> : trainings.length === 0 ? <EmptyState text="Нет тренировок" /> : (
              <>
                {(() => {
                  const today = new Date().toISOString().split('T')[0]
                  
                  // Прошедшие (включая сегодня) и предстоящие
                  const pastTrainings = trainings
                    .filter(t => t.status !== 'cancelled' && t.date <= today)
                    .sort((a, b) => b.date.localeCompare(a.date))
                  const upcomingTrainings = trainings
                    .filter(t => t.status !== 'cancelled' && t.date > today)
                    .sort((a, b) => a.date.localeCompare(b.date))
                  
                  // Группируем прошедшие по месяцам
                  const pastByMonth = pastTrainings.reduce((acc, t) => {
                    const month = t.date.substring(0, 7)
                    if (!acc[month]) acc[month] = []
                    acc[month].push(t)
                    return acc
                  }, {} as Record<string, typeof pastTrainings>)
                  
                  const months = Object.keys(pastByMonth).sort((a, b) => b.localeCompare(a))
                  const monthNames: Record<string, string> = {
                    '01': 'Январь', '02': 'Февраль', '03': 'Март', '04': 'Апрель',
                    '05': 'Май', '06': 'Июнь', '07': 'Июль', '08': 'Август',
                    '09': 'Сентябрь', '10': 'Октябрь', '11': 'Ноябрь', '12': 'Декабрь'
                  }
                  
                  const toggleMonth = (m: string) => {
                    const newSet = new Set(expandedMonths)
                    if (newSet.has(m)) newSet.delete(m)
                    else newSet.add(m)
                    setExpandedMonths(newSet)
                  }
                  
                  // Рендер карточки тренировки
                  const renderTrainingCard = (t: Training) => {
                    const isToday = t.date === today
                    const isUnmarked = (t as any).attended_count === 0
                    return (
                      <div key={t.id} className={`card relative ${isToday ? 'ring-2 ring-emerald-500' : ''}`}>
                        {isUnmarked && <div className="absolute -top-1 -right-1 w-3 h-3 bg-red-500 rounded-full"></div>}
                        {isToday && <div className="text-xs text-emerald-600 font-medium mb-1">Сегодня</div>}
                        <div className="font-semibold text-lg mb-1">{formatDate(t.date)}</div>
                        <div className="text-sm opacity-60 mb-2">🕐 {t.time} • 📍 {t.location}</div>
                        <div className="flex gap-4 text-sm text-gray-500 mb-3">
                          <span>👥 {(t as any).signups_count || 0} зап.</span>
                          <span>✅ {(t as any).attended_count || 0} пришли</span>
                          <span>📷 {(t as any).photos_count || 0} фото</span>
                        </div>
                        <div className="flex gap-2">
                          <button onClick={() => openAttendance(t)} className={`flex-1 py-3 rounded-xl font-medium ${isUnmarked ? 'bg-red-500 text-white' : 'bg-emerald-500 text-white'}`}>
                            ✓ Отметить
                          </button>
                          <button onClick={() => { setSelectedTraining(t); setTrainingPhotos([]); loadTrainingPhotos(t.id); setModal('photos') }} className="bg-gray-200 text-gray-700 px-4 py-3 rounded-xl">
                            📷
                          </button>
                        </div>
                      </div>
                    )
                  }
                  
                  return (
                    <div className="space-y-4">
                      {/* ⏪ ПРОШЕДШИЕ */}
                      {pastTrainings.length > 0 && (
                        <div>
                          <div className="text-sm font-medium text-gray-500 mb-3">⏪ Прошедшие:</div>
                          
                          {!showAllPast ? (
                            <>
                              <div className="space-y-3">
                                {pastTrainings.slice(0, 3).map(renderTrainingCard)}
                              </div>
                              {pastTrainings.length > 3 && (
                                <button onClick={() => { setShowAllPast(true); setExpandedMonths(new Set([months[0]])) }} className="w-full mt-3 text-emerald-600 text-sm font-medium py-2">
                                  Показать все ({pastTrainings.length}) →
                                </button>
                              )}
                            </>
                          ) : (
                            <>
                              {/* Accordion по месяцам */}
                              <div className="space-y-2">
                                {months.map(m => {
                                  const monthTrainings = pastByMonth[m]
                                  const isExpanded = expandedMonths.has(m)
                                  const unmarkedCount = monthTrainings.filter((t: any) => t.attended_count === 0).length
                                  return (
                                    <div key={m} className={`rounded-2xl overflow-hidden ${isExpanded ? 'bg-gradient-to-br from-emerald-500/10 to-teal-500/10 ring-1 ring-emerald-500/30' : 'bg-gray-800/50 backdrop-blur-sm'}`}>
                                      <button 
                                        onClick={() => toggleMonth(m)}
                                        className="w-full flex items-center justify-between p-4 text-left"
                                      >
                                        <div className="flex items-center gap-3">
                                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center ${isExpanded ? 'bg-emerald-500' : 'bg-gray-700'}`}>
                                            <span className="text-white text-sm font-bold">{monthTrainings.length}</span>
                                          </div>
                                          <div>
                                            <div className="font-semibold">{monthNames[m.split('-')[1]]}</div>
                                            <div className="text-xs text-gray-400">{m.split('-')[0]}</div>
                                          </div>
                                        </div>
                                        <div className="flex items-center gap-2">
                                          {unmarkedCount > 0 && (
                                            <span className="bg-red-500/20 text-red-400 text-xs px-2 py-1 rounded-lg">{unmarkedCount} ⚠️</span>
                                          )}
                                          <span className={`text-lg ${isExpanded ? 'text-emerald-400' : 'text-gray-500'}`}>{isExpanded ? '▼' : '▶'}</span>
                                        </div>
                                      </button>
                                      {isExpanded && (
                                        <div className="px-3 pb-3 space-y-3">
                                          {monthTrainings.map(renderTrainingCard)}
                                        </div>
                                      )}
                                    </div>
                                  )
                                })}
                              </div>
                              <button onClick={() => setShowAllPast(false)} className="w-full mt-3 text-gray-500 text-sm py-2">
                                Свернуть ↑
                              </button>
                            </>
                          )}
                        </div>
                      )}
                      
                      {/* ⏭ ПРЕДСТОЯЩИЕ */}
                      {upcomingTrainings.length > 0 && (
                        <div className={pastTrainings.length > 0 ? "mt-4 pt-4 border-t border-gray-200" : ""}>
                          <div className="text-sm font-medium text-gray-500 mb-3">⏭ Предстоящие:</div>
                          <div className="space-y-3">
                            {upcomingTrainings.slice(0, 3).map(t => (
                              <div 
                                key={t.id} 
                                className="card cursor-pointer active:scale-[0.98] transition-transform"
                                onClick={() => { setSelectedTraining(t); setModal('signups-view') }}
                              >
                                <div className="font-semibold text-lg mb-1">{formatDate(t.date)}</div>
                                <div className="text-sm opacity-60 mb-3">🕐 {t.time} • 📍 {t.location}</div>
                                <div className="flex items-center justify-between bg-gray-800/30 -mx-4 -mb-4 px-4 py-3 rounded-b-xl">
                                  <span className="text-sm text-gray-400">👥 Записались</span>
                                  <span className="text-lg font-bold text-emerald-400">{(t as any).signups_count || 0}</span>
                                </div>
                              </div>
                            ))}
                          </div>
                          {upcomingTrainings.length > 3 && (
                            <div className="text-center mt-3 text-gray-400 text-sm">
                              и ещё {upcomingTrainings.length - 3} тренировок...
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  )
                })()}
              </>
            )}
          </>
        )}

        {/* УЧЕНИКИ */}
        {activeTab === 'students' && (
          <>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xl">👥</span>
                <h3 className="font-semibold text-lg">Ученики</h3>
                <span className="bg-emerald-500/20 text-emerald-600 px-2 py-0.5 rounded-full text-sm">{students.length}</span>
              </div>
              <button onClick={() => setModal('student-add')} className="bg-emerald-500 text-white px-4 py-2 rounded-xl text-sm font-medium">
                + Добавить
              </button>
            </div>
            {loading ? <LoadingState /> : students.length === 0 ? <EmptyState text="Добавьте первого ученика" /> : (
              <div className="space-y-3">
                {students.map(s => {
                  const rank = RANKS[s.rank] || RANKS.newbie
                  const initials = `${s.first_name[0]}${s.last_name[0]}`.toUpperCase()
                  return (
                    <div key={s.id} onClick={() => { setSelectedStudent(s); setReputationHistory([]); loadReputationHistory(s.id); setModal('student-view') }}
                      className="card flex items-center gap-3 cursor-pointer active:scale-[0.98] transition-transform">
                      {s.photo_url ? (
                        <img src={s.photo_url} alt="" className="w-12 h-12 rounded-xl object-cover" />
                      ) : (
                        <div className="w-12 h-12 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-xl flex items-center justify-center text-white font-bold text-lg">
                          {initials}
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <div className="font-semibold truncate">{s.last_name} {s.first_name}</div>
                        <div className="text-sm opacity-60">{rank.emoji} {rank.name} • {s.total_trainings} тренировок</div>
                      </div>
                      {s.fouls > 0 && <span className="text-red-500 text-sm flex-shrink-0">⚠️{s.fouls}</span>}
                      {s.telegram_id ? (
                        <button 
                          onClick={(e) => {
                            e.stopPropagation()
                            const url = `https://t.me/@id${s.telegram_id}`
                            if (window.Telegram?.WebApp?.openTelegramLink) {
                              window.Telegram.WebApp.openTelegramLink(url)
                            } else {
                              window.open(url, '_blank')
                            }
                          }}
                          className="bg-blue-500 text-white w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0 text-lg"
                        >
                          💬
                        </button>
                      ) : (
                        <span className="opacity-40 flex-shrink-0">›</span>
                      )}
                    </div>
                  )
                })}
              </div>
            )}
          </>
        )}

        {/* РАСПИСАНИЕ */}
        {activeTab === 'schedule' && (
          <>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <span className="text-xl">📅</span>
                <h3 className="font-semibold text-lg">Расписание</h3>
              </div>
              <button onClick={() => { setTrainingForm({ date: '', time: '19:30', location: 'ул. Комсомольская 33а' }); setModal('training-add') }}
                className="bg-emerald-500 text-white px-4 py-2 rounded-xl text-sm font-medium">
                + Добавить
              </button>
            </div>
            
            {/* Calendar */}
            <div className="card mb-4">
              <div className="flex items-center justify-between mb-4">
                <button onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() - 1))}
                  className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 text-lg">‹</button>
                <div className="font-semibold text-lg">
                  {['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'][calendarMonth.getMonth()]} {calendarMonth.getFullYear()}
                </div>
                <button onClick={() => setCalendarMonth(new Date(calendarMonth.getFullYear(), calendarMonth.getMonth() + 1))}
                  className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-gray-100 text-lg">›</button>
              </div>
              
              <div className="grid grid-cols-7 gap-1 mb-2">
                {['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'].map(d => (
                  <div key={d} className="text-center text-xs text-gray-400 py-1">{d}</div>
                ))}
              </div>
              
              <div className="grid grid-cols-7 gap-1">
                {(() => {
                  const year = calendarMonth.getFullYear()
                  const month = calendarMonth.getMonth()
                  const firstDay = new Date(year, month, 1)
                  const lastDay = new Date(year, month + 1, 0)
                  const startPad = (firstDay.getDay() + 6) % 7
                  const days = []
                  
                  // Пустые ячейки
                  for (let i = 0; i < startPad; i++) {
                    days.push(<div key={`empty-${i}`} className="h-10"></div>)
                  }
                  
                  // Находим последнюю прошедшую тренировку (можно редактировать до следующей)
                  const today = new Date().toISOString().split('T')[0]
                  const lastPastTraining = trainings
                    .filter(t => t.date <= today && t.status !== 'cancelled')
                    .sort((a, b) => b.date.localeCompare(a.date))[0]
                  
                  // Дни месяца
                  for (let d = 1; d <= lastDay.getDate(); d++) {
                    const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
                    const training = trainings.find(t => t.date === dateStr)
                    const isToday = today === dateStr
                    const hasTraining = training && training.status !== 'cancelled'
                    const isCancelled = training?.status === 'cancelled'
                    
                    const isPast = dateStr < today
                    const isLastPast = lastPastTraining && training?.id === lastPastTraining.id
                    const canEdit = !isPast || isLastPast // Будущие + последняя прошедшая
                    
                    days.push(
                      <button key={d}
                        onClick={() => {
                          // Прошедшие тренировки нельзя редактировать (кроме последней)
                          if (isPast && !isLastPast) return
                          
                          if (training && training.status !== 'cancelled') {
                            setSelectedTraining(training)
                            setTrainingForm({ date: training.date, time: training.time, location: training.location })
                            setModal('training-edit')
                          } else if (!training) {
                            setTrainingForm({ date: dateStr, time: '19:30', location: 'ул. Комсомольская 33а' })
                            setModal('training-add')
                          }
                        }}
                        className={`h-10 rounded-xl flex items-center justify-center text-sm font-medium transition-all
                          ${isToday ? 'ring-2 ring-offset-2 ring-emerald-500 z-10' : ''}
                          ${hasTraining && isToday ? 'bg-amber-500 text-white' : ''}
                          ${hasTraining && !isToday && canEdit ? 'bg-emerald-500 text-white' : ''}
                          ${hasTraining && isPast && !isLastPast ? 'bg-emerald-500/50 text-white/70' : ''}
                          ${isCancelled ? 'bg-red-100 text-red-400 line-through' : ''}
                          ${!training && !isToday && !isPast ? 'hover:bg-gray-100' : ''}
                          ${isPast && !isToday && !hasTraining ? 'opacity-40' : ''}
                        `}
                      >
                        {d}
                      </button>
                    )
                  }
                  
                  return days
                })()}
              </div>
              
              <div className="flex flex-wrap gap-3 mt-4 text-xs justify-center">
                <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-emerald-500"></div> Тренировка</div>
                <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-amber-500"></div> Сегодня</div>
                <div className="flex items-center gap-1"><div className="w-3 h-3 rounded bg-red-100"></div> Отменена</div>
              </div>
            </div>
            
            {/* Upcoming list */}
            {(() => {
              const today = new Date().toISOString().split('T')[0]
              const upcoming = trainings
                .filter(t => t.status !== 'cancelled' && t.date >= today)
                .sort((a, b) => a.date.localeCompare(b.date))
              
              return upcoming.length > 0 && (
                <div className="space-y-2">
                  <div className="text-sm font-medium opacity-60 mb-2">Ближайшие:</div>
                  {upcoming.slice(0, 5).map(t => (
                    <div key={t.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-xl text-black"
                      onClick={() => { setSelectedTraining(t); setTrainingForm({ date: t.date, time: t.time, location: t.location }); setModal('training-edit') }}>
                      <div className="text-sm">
                        <span className="font-medium">{formatDate(t.date)}</span>
                        <span className="opacity-60 ml-2">{t.time}</span>
                      </div>
                      <button onClick={(e) => { e.stopPropagation(); cancelTraining(t) }} className="text-red-400 text-sm px-2">✕</button>
                    </div>
                  ))}
                </div>
              )
            })()}
          </>
        )}

        {/* СОБЫТИЯ */}
        {activeTab === 'events' && (
          <>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xl">🎭</span>
                <h3 className="font-semibold text-lg">События</h3>
                {events.length > 0 && <span className="bg-purple-500/20 text-purple-600 px-2 py-0.5 rounded-full text-sm">{events.length}</span>}
              </div>
              <button onClick={() => setModal('event-add')} className="bg-emerald-500 text-white px-4 py-2 rounded-xl text-sm font-medium">
                + Создать
              </button>
            </div>
            {loading ? <LoadingState /> : events.length === 0 ? <EmptyState text="Создайте первое событие" icon="🎭" /> : (
              <div className="space-y-3">
                {events.map(e => (
                  <div key={e.id} className="card">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 bg-gradient-to-br from-purple-400 to-pink-500 rounded-xl flex items-center justify-center text-xl">
                        🎭
                      </div>
                      <div className="flex-1">
                        <div className="font-semibold">{e.name}</div>
                        <div className="text-sm opacity-60">{formatDate(e.date)}{e.time && ` в ${e.time}`}</div>
                        {e.location && <div className="text-sm opacity-60">📍 {e.location}</div>}
                        {e.description && <div className="text-sm mt-1 opacity-80">{e.description}</div>}
                        <div className="flex gap-2 mt-2">
                          {e.signup_type === 'all' && <span className="text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">Для всех</span>}
                          {e.signup_type === 'rank' && <span className="text-xs bg-yellow-100 text-yellow-700 px-2 py-0.5 rounded-full">От {RANKS[e.min_rank]?.name}</span>}
                          {e.max_participants && <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">Мест: {e.max_participants}</span>}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {/* ФОТО */}
        {activeTab === 'gallery' && (
          <>
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-xl">📸</span>
                <h3 className="font-semibold text-lg">Фотогалерея</h3>
              </div>
              <button onClick={() => setModal('album-add')} className="bg-emerald-500 text-white px-4 py-2 rounded-xl text-sm font-medium">
                + Альбом
              </button>
            </div>
            <EmptyState text="Нет альбомов" icon="📷" />
          </>
        )}
      </div>

      {/* MODALS */}
      <Modal isOpen={modal === 'attendance'} onClose={() => setModal(null)} title={`✓ ${selectedTraining ? formatDate(selectedTraining.date) : ''}`}>
        {attendanceList.length === 0 ? (
          <div className="text-center py-8">
            <div className="opacity-60 mb-4">Нет учеников</div>
            <button onClick={() => setModal(null)} className="bg-emerald-500 text-white px-8 py-3 rounded-xl font-medium">Закрыть</button>
          </div>
        ) : (
          <>
            {/* Записавшиеся */}
            {attendanceList.filter((s: any) => s.signed).length > 0 && (
              <>
                <div className="text-sm font-medium text-gray-500 mb-2">📝 Записались заранее:</div>
                <div className="space-y-2 mb-4">
                  {attendanceList.filter((s: any) => s.signed).map((s: any) => (
                    <label key={s.user_id} className="flex items-center justify-between p-3 bg-emerald-50 border border-emerald-200 rounded-xl cursor-pointer">
                      <span className="text-black font-medium">{s.last_name} {s.first_name}</span>
                      <input type="checkbox" checked={attendance[s.user_id] || false}
                        onChange={(e) => setAttendance(prev => ({ ...prev, [s.user_id]: e.target.checked }))}
                        className="w-6 h-6 accent-emerald-500" />
                    </label>
                  ))}
                </div>
              </>
            )}
            
            {/* Не записавшиеся */}
            {attendanceList.filter((s: any) => !s.signed).length > 0 && (
              <>
                <div className="text-sm font-medium text-gray-500 mb-2">👥 Остальные ученики:</div>
                <div className="space-y-2 mb-4">
                  {attendanceList.filter((s: any) => !s.signed).map((s: any) => (
                    <label key={s.user_id} className="flex items-center justify-between p-3 bg-gray-100 rounded-xl cursor-pointer">
                      <span className="text-black font-medium">{s.last_name} {s.first_name}</span>
                      <input type="checkbox" checked={attendance[s.user_id] || false}
                        onChange={(e) => setAttendance(prev => ({ ...prev, [s.user_id]: e.target.checked }))}
                        className="w-6 h-6 accent-emerald-500" />
                    </label>
                  ))}
                </div>
              </>
            )}
            
            <button onClick={saveAttendance} className="w-full bg-emerald-500 text-white py-3 rounded-xl font-medium">Сохранить</button>
          </>
        )}
      </Modal>

      <Modal isOpen={modal === 'student-add'} onClose={() => setModal(null)} title="+ Новый ученик">
        <div className="space-y-3">
          <Input label="Фамилия *" value={newStudent.last_name} onChange={v => setNewStudent(p => ({ ...p, last_name: v }))} />
          <Input label="Имя *" value={newStudent.first_name} onChange={v => setNewStudent(p => ({ ...p, first_name: v }))} />
          <Input label="Отчество" value={newStudent.patronymic} onChange={v => setNewStudent(p => ({ ...p, patronymic: v }))} />
          <Input label="Телефон *" value={newStudent.phone} onChange={v => setNewStudent(p => ({ ...p, phone: v }))} placeholder="89991234567" />
          <Input label="Дата рождения" type="date" value={newStudent.birth_date} onChange={v => setNewStudent(p => ({ ...p, birth_date: v }))} />
        </div>
        <button onClick={addStudent} className="w-full bg-emerald-500 text-white py-3 rounded-xl font-medium mt-4">Добавить</button>
      </Modal>

      <Modal isOpen={modal === 'student-view'} onClose={() => setModal(null)} title="👤 Ученик">
        {selectedStudent && (
          <>
            <div className="text-center mb-6">
              {selectedStudent.photo_url ? (
                <img src={selectedStudent.photo_url} alt="" className="w-20 h-20 mx-auto rounded-2xl object-cover mb-3" />
              ) : (
                <div className="w-20 h-20 mx-auto bg-gradient-to-br from-emerald-400 to-teal-500 rounded-2xl flex items-center justify-center text-white text-2xl font-bold mb-3">
                  {`${selectedStudent.first_name[0]}${selectedStudent.last_name[0]}`.toUpperCase()}
                </div>
              )}
              <div className="text-xl font-bold text-black">{selectedStudent.last_name} {selectedStudent.first_name}</div>
              <div className="text-gray-500">{RANKS[selectedStudent.rank]?.emoji} {RANKS[selectedStudent.rank]?.name || 'Новичок'}</div>
              {selectedStudent.phone && <div className="text-sm text-gray-400 mt-1">📞 {selectedStudent.phone}</div>}
            </div>
            <div className="grid grid-cols-2 gap-3 mb-6">
              <StatCard icon="🥊" label="Тренировок" value={selectedStudent.total_trainings} />
              <StatCard icon="🔥" label="Текущая серия" value={selectedStudent.current_streak} />
              <StatCard icon="⭐" label="Репутация" value={selectedStudent.reputation_points} />
              <StatCard icon="⚠️" label="Фолов" value={selectedStudent.fouls} danger={selectedStudent.fouls > 0} />
            </div>
            {/* Код приглашения если не привязан */}
            {!selectedStudent.telegram_id && selectedStudent.invite_code && (
              <div className="mb-4 space-y-3">
                <div className="bg-yellow-50 border border-yellow-200 rounded-xl p-4">
                  <div className="text-sm text-yellow-700 mb-2">⏳ Telegram не привязан</div>
                  <div className="text-sm text-gray-600 mb-3">Отправь ученику ссылку:</div>
                  <button
                    onClick={() => {
                      const link = `https://t.me/boxtrenertestbot?start=${selectedStudent.invite_code}`
                      if (navigator.clipboard && navigator.clipboard.writeText) {
                        navigator.clipboard.writeText(link).then(() => {
                          alert('✅ Ссылка скопирована!')
                        }).catch(() => {
                          prompt('Скопируй:', link)
                        })
                      } else {
                        prompt('Скопируй:', link)
                      }
                    }}
                    className="w-full bg-gray-900 text-green-400 font-mono text-sm py-3 px-4 rounded-xl text-center break-all"
                  >
                    t.me/boxtrenertestbot?start={selectedStudent.invite_code}
                  </button>
                  <div className="text-xs text-gray-500 mt-2 text-center">👆 Нажми чтобы скопировать</div>
                </div>
                <button 
                  onClick={() => {
                    const link = `https://t.me/boxtrenertestbot?start=${selectedStudent.invite_code}`
                    const text = encodeURIComponent(`Привет! Привяжи Telegram к боту бокса:\n${link}`)
                    window.location.href = `https://t.me/share/url?url=&text=${text}`
                  }}
                  className="w-full bg-blue-500 text-white py-3 rounded-xl font-medium"
                >
                  📤 Поделиться в Telegram
                </button>
                <button 
                  onClick={async () => {
                    if (!confirm('Сгенерировать новый код?\n\nСтарый код перестанет работать.')) return
                    try {
                      const res = await fetch(`/api/users/${selectedStudent.id}/regenerate-code`, { method: 'POST' })
                      const data = await res.json()
                      if (data.success) {
                        setSelectedStudent({ ...selectedStudent, invite_code: data.invite_code, telegram_id: undefined })
                        loadStudents()
                        alert(`✅ Новый код сгенерирован!\n\nhttps://t.me/boxtrenertestbot?start=${data.invite_code}`)
                      }
                    } catch (e) { alert('Ошибка') }
                  }}
                  className="w-full bg-gray-200 text-gray-700 py-2 rounded-xl font-medium text-sm"
                >
                  🔄 Сгенерировать новый код
                </button>
              </div>
            )}
            {selectedStudent.telegram_id && (
              <div className="bg-green-50 border border-green-200 rounded-xl p-3 mb-4">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-sm text-green-700">✅ Telegram привязан</div>
                  <button 
                    onClick={() => {
                      const url = `https://t.me/@id${selectedStudent.telegram_id}`
                      if (window.Telegram?.WebApp?.openTelegramLink) {
                        window.Telegram.WebApp.openTelegramLink(url)
                      } else {
                        window.open(url, '_blank')
                      }
                    }}
                    className="bg-green-500 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1"
                  >
                    💬 Написать
                  </button>
                </div>
                <button 
                  onClick={async () => {
                    if (!confirm('Отвязать Telegram?\n\nБудет сгенерирован новый код привязки.')) return
                    try {
                      const res = await fetch(`/api/users/${selectedStudent.id}/regenerate-code`, { method: 'POST' })
                      const data = await res.json()
                      if (data.success) {
                        setSelectedStudent({ ...selectedStudent, invite_code: data.invite_code, telegram_id: undefined })
                        loadStudents()
                        alert(`✅ Telegram отвязан!\n\nНовая ссылка:\nhttps://t.me/boxtrenertestbot?start=${data.invite_code}`)
                      }
                    } catch (e) { alert('Ошибка') }
                  }}
                  className="w-full text-red-500 text-sm py-1"
                >
                  🔓 Отвязать Telegram
                </button>
              </div>
            )}
            <div className="border-t pt-4">
              <div className="text-sm font-medium mb-2 text-black">⭐ Изменить репутацию</div>
              <div className="flex gap-2">
                <input type="number" placeholder="±" value={reputationForm.points || ''}
                  onChange={(e) => setReputationForm(p => ({ ...p, points: parseInt(e.target.value) || 0 }))}
                  className="w-20 p-2 border rounded-xl text-black bg-white" />
                <input type="text" placeholder="За что" value={reputationForm.reason}
                  onChange={(e) => setReputationForm(p => ({ ...p, reason: e.target.value }))}
                  className="flex-1 p-2 border rounded-xl text-black bg-white" />
              </div>
              <button onClick={addReputation} className="w-full bg-emerald-500 text-white py-2 rounded-xl font-medium mt-2 text-sm">
                Применить
              </button>
              
              {/* История репутации */}
              {reputationHistory.length > 0 && (
                <div className="mt-4">
                  <div className="text-sm font-medium mb-2 text-black">📜 История</div>
                  <div className="space-y-2 max-h-40 overflow-y-auto">
                    {reputationHistory.map((h, i) => (
                      <div key={i} className="flex items-center justify-between text-sm bg-gray-50 rounded-lg p-2">
                        <div className="flex-1 min-w-0">
                          <div className="text-gray-600 truncate">{h.reason}</div>
                          <div className="text-xs text-gray-400">{new Date(h.created_at).toLocaleDateString('ru')}</div>
                        </div>
                        <div className={`font-bold ml-2 ${h.points > 0 ? 'text-green-500' : 'text-red-500'}`}>
                          {h.points > 0 ? '+' : ''}{h.points}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </>
        )}
      </Modal>

      <Modal isOpen={modal === 'training-add'} onClose={() => setModal(null)} title="+ Новая тренировка">
        <div className="space-y-3">
          <Input label="Дата *" type="date" value={trainingForm.date} onChange={v => setTrainingForm(p => ({ ...p, date: v }))} />
          <Input label="Время" type="time" value={trainingForm.time} onChange={v => setTrainingForm(p => ({ ...p, time: v }))} />
          <Input label="Место" value={trainingForm.location} onChange={v => setTrainingForm(p => ({ ...p, location: v }))} />
        </div>
        <button onClick={addTraining} className="w-full bg-emerald-500 text-white py-3 rounded-xl font-medium mt-4">Создать</button>
      </Modal>

      <Modal isOpen={modal === 'training-edit'} onClose={() => { setModal(null); setCancelReason('') }} title="✏️ Редактировать">
        <div className="space-y-3">
          <Input label="Дата" type="date" value={trainingForm.date} onChange={v => setTrainingForm(p => ({ ...p, date: v }))} />
          <Input label="Время" type="time" value={trainingForm.time} onChange={v => setTrainingForm(p => ({ ...p, time: v }))} />
          <Input label="Место" value={trainingForm.location} onChange={v => setTrainingForm(p => ({ ...p, location: v }))} />
        </div>
        <button onClick={updateTraining} className="w-full bg-emerald-500 text-white py-3 rounded-xl font-medium mt-4">Сохранить</button>
        
        <div className="border-t border-gray-200 mt-4 pt-4">
          <div className="text-sm text-gray-500 mb-2">Отмена тренировки</div>
          <Input label="Причина отмены" value={cancelReason} onChange={setCancelReason} placeholder="Например: болезнь тренера" />
          <button 
            onClick={async () => {
              if (!selectedTraining) return
              if (!cancelReason.trim()) {
                alert('Укажите причину отмены')
                return
              }
              await cancelTrainingWithReason(selectedTraining, cancelReason)
              setCancelReason('')
              setModal(null)
            }} 
            className="w-full bg-red-100 text-red-600 py-3 rounded-xl font-medium mt-2"
          >
            ❌ Отменить тренировку
          </button>
        </div>
      </Modal>

      <Modal isOpen={modal === 'event-add'} onClose={() => setModal(null)} title="🎭 Новое событие">
        <div className="space-y-3">
          <Input label="Название *" value={eventForm.name} onChange={v => setEventForm(p => ({ ...p, name: v }))} placeholder="Показательные выступления" />
          <Input label="Описание" value={eventForm.description} onChange={v => setEventForm(p => ({ ...p, description: v }))} placeholder="Описание события" />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Дата *" type="date" value={eventForm.date} onChange={v => setEventForm(p => ({ ...p, date: v }))} />
            <Input label="Время" type="time" value={eventForm.time} onChange={v => setEventForm(p => ({ ...p, time: v }))} />
          </div>
          <Input label="Место" value={eventForm.location} onChange={v => setEventForm(p => ({ ...p, location: v }))} placeholder="ул. Комсомольская 33а" />
          
          <div>
            <label className="text-sm text-gray-500 mb-1 block">Кто может записаться</label>
            <select value={eventForm.signup_type} onChange={e => setEventForm(p => ({ ...p, signup_type: e.target.value }))}
              className="w-full p-3 border border-gray-200 rounded-xl bg-white text-black">
              <option value="all">Все ученики</option>
              <option value="rank">От определённого ранга</option>
              <option value="manual">Только по приглашению</option>
            </select>
          </div>
          
          {eventForm.signup_type === 'rank' && (
            <div>
              <label className="text-sm text-gray-500 mb-1 block">Минимальный ранг</label>
              <select value={eventForm.min_rank} onChange={e => setEventForm(p => ({ ...p, min_rank: e.target.value }))}
                className="w-full p-3 border border-gray-200 rounded-xl bg-white text-black">
                <option value="">Выберите ранг</option>
                {Object.entries(RANKS).map(([key, r]) => (
                  <option key={key} value={key}>{r.emoji} {r.name}</option>
                ))}
              </select>
            </div>
          )}
          
          <Input label="Макс. участников (0 = без лимита)" type="number" value={eventForm.max_participants} 
            onChange={v => setEventForm(p => ({ ...p, max_participants: v }))} placeholder="0" />
        </div>
        <button onClick={createEvent} className="w-full bg-emerald-500 text-white py-3 rounded-xl font-medium mt-4">Создать событие</button>
      </Modal>

      <Modal isOpen={modal === 'photos'} onClose={() => setModal(null)} title={`📷 Фото: ${selectedTraining ? formatDate(selectedTraining.date) : ''}`}>
        {selectedTraining && (
          <>
            {/* Загрузка */}
            <div className="mb-4">
              <label className="block w-full bg-emerald-500 text-white py-3 rounded-xl font-medium text-center cursor-pointer">
                {uploading ? '⏳ Загрузка...' : '+ Добавить фото'}
                <input 
                  type="file" 
                  accept="image/*" 
                  onChange={uploadPhoto} 
                  className="hidden" 
                  disabled={uploading}
                />
              </label>
            </div>
            
            {/* Галерея */}
            {trainingPhotos.length === 0 ? (
              <div className="text-center py-8 text-gray-400">
                Нет фото. Добавьте первое!
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {trainingPhotos.map(p => (
                  <div key={p.id} className="relative aspect-square rounded-xl overflow-hidden bg-gray-100">
                    <img src={p.file_id} alt="" className="w-full h-full object-cover" />
                    <button 
                      onClick={() => deletePhoto(p.id)}
                      className="absolute top-1 right-1 w-6 h-6 bg-red-500 text-white rounded-full text-xs"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </Modal>

      <Modal isOpen={modal === 'album-add'} onClose={() => setModal(null)} title="📸 Новый альбом">
        <div className="text-center py-8 text-gray-500">Скоро</div>
      </Modal>

      <Modal isOpen={modal === 'signups-view'} onClose={() => setModal(null)} title={`👥 ${selectedTraining ? formatDate(selectedTraining.date) : ''}`}>
        {selectedTraining && (
          <SignupsView trainingId={selectedTraining.id} />
        )}
      </Modal>

      {/* Bottom Nav */}
      <div className="fixed bottom-0 left-0 right-0 bg-white/80 backdrop-blur-lg border-t border-gray-200/50">
        <div className="flex justify-around py-2">
          <NavItem icon="📋" label="Журнал" active={activeTab === 'journal'} onClick={() => setActiveTab('journal')} />
          <NavItem icon="👥" label="Ученики" active={activeTab === 'students'} onClick={() => setActiveTab('students')} />
          <NavItem icon="📅" label="Расписание" active={activeTab === 'schedule'} onClick={() => setActiveTab('schedule')} />
          <NavItem icon="🎭" label="События" active={activeTab === 'events'} onClick={() => setActiveTab('events')} />
          <NavItem icon="📸" label="Фото" active={activeTab === 'gallery'} onClick={() => setActiveTab('gallery')} />
        </div>
      </div>
    </div>
  )
}

// Components
function NavItem({ icon, label, active, onClick }: { icon: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex flex-col items-center py-1 px-3 rounded-xl transition-all ${active ? 'text-emerald-500' : 'text-gray-400'}`}>
      <span className="text-xl">{icon}</span>
      <span className="text-xs mt-0.5">{label}</span>
    </button>
  )
}

function Modal({ isOpen, onClose, title, children }: { isOpen: boolean; onClose: () => void; title: string; children: React.ReactNode }) {
  if (!isOpen) return null
  return (
    <div className="fixed inset-0 z-50 flex flex-col justify-end">
      <div className="absolute inset-0 bg-black/50" onClick={onClose}></div>
      <div className="relative bg-white rounded-t-3xl p-5 pb-8 max-h-[85vh] overflow-auto">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-black">{title}</h3>
          <button onClick={onClose} className="w-8 h-8 flex items-center justify-center text-gray-400 text-xl">×</button>
        </div>
        {children}
      </div>
    </div>
  )
}

function Input({ label, value, onChange, type = 'text', placeholder }: { label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string }) {
  return (
    <div>
      <label className="text-sm text-gray-500 mb-1 block">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}
        className="w-full p-3 border border-gray-200 rounded-xl bg-white text-black focus:border-emerald-500 focus:outline-none transition-colors" />
    </div>
  )
}

function StatCard({ icon, label, value, danger }: { icon: string; label: string; value: number; danger?: boolean }) {
  return (
    <div className="bg-gray-100 rounded-xl p-3 text-center">
      <div className="text-lg">{icon}</div>
      <div className={`text-xl font-bold ${danger ? 'text-red-500' : 'text-black'}`}>{value}</div>
      <div className="text-xs text-gray-500">{label}</div>
    </div>
  )
}

function SignupsView({ trainingId }: { trainingId: number }) {
  const [signups, setSignups] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch(`/api/trainings/${trainingId}`)
      .then(res => res.json())
      .then(data => {
        setSignups(data.signups || [])
        setLoading(false)
      })
      .catch(() => setLoading(false))
  }, [trainingId])

  if (loading) return <div className="text-center py-8 opacity-60">Загрузка...</div>

  if (signups.length === 0) {
    return (
      <div className="text-center py-8">
        <div className="text-4xl mb-3">😔</div>
        <div className="text-gray-500">Пока никто не записался</div>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="text-sm text-gray-500 mb-3">Записались: {signups.length}</div>
      {signups.map((s: any) => (
        <div key={s.user_id} className="flex items-center gap-3 p-3 bg-gray-50 rounded-xl">
          <div className="w-10 h-10 bg-gradient-to-br from-emerald-400 to-teal-500 rounded-xl flex items-center justify-center text-white font-bold">
            {s.first_name?.[0]}{s.last_name?.[0]}
          </div>
          <div className="flex-1">
            <div className="font-medium text-black">{s.last_name} {s.first_name}</div>
            <div className="text-xs text-gray-400">{s.rank}</div>
          </div>
        </div>
      ))}
    </div>
  )
}

function LoadingState() {
  return <div className="text-center py-12 opacity-60">Загрузка...</div>
}

function EmptyState({ text, icon }: { text: string; icon?: string }) {
  return (
    <div className="text-center py-12">
      <div className="text-4xl mb-3 opacity-30">{icon || '📭'}</div>
      <div className="opacity-60">{text}</div>
    </div>
  )
}
