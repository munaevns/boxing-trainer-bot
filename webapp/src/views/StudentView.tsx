import { useState } from 'react'

interface User {
  id: number
  first_name: string
  last_name: string
  rank: string
  total_trainings: number
  current_streak: number
  best_streak: number
  reputation_points: number
  photo_url?: string
}

const RANKS: Record<string, { name: string; emoji: string; minTrainings: number }> = {
  newbie:    { name: 'Новичок',              emoji: '🥚', minTrainings: 0 },
  beginner:  { name: 'Начинающий боксёр',    emoji: '🥊', minTrainings: 10 },
  sparring:  { name: 'Спарринг-партнёр',     emoji: '🥊🥊', minTrainings: 30 },
  fighter:   { name: 'Боец',                 emoji: '🏅', minTrainings: 60 },
  veteran:   { name: 'Ветеран',              emoji: '🏆', minTrainings: 120 },
  master:    { name: 'Мастер',               emoji: '⭐', minTrainings: 250 },
  legend:    { name: 'Легенда зала',         emoji: '👑', minTrainings: 500 },
}

type Tab = 'profile' | 'calendar' | 'stats' | 'faq'

export function StudentView({ user }: { user: User }) {
  const [activeTab, setActiveTab] = useState<Tab>('profile')
  const rankInfo = RANKS[user.rank] || RANKS.newbie

  // Следующий ранг
  const nextRank = Object.entries(RANKS).find(([_, r]) => r.minTrainings > user.total_trainings)
  const progress = nextRank 
    ? Math.min(100, (user.total_trainings / nextRank[1].minTrainings) * 100)
    : 100

  const initials = `${user.first_name[0]}${user.last_name[0]}`.toUpperCase()

  return (
    <div className="min-h-screen pb-24" style={{ backgroundColor: 'var(--tg-theme-bg-color, #f5f5f5)' }}>
      {/* Header */}
      <div className="relative overflow-hidden">
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500 via-teal-500 to-cyan-600"></div>
        <div className="absolute inset-0 opacity-20">
          <div className="absolute top-4 right-4 w-40 h-40 bg-white/20 rounded-full blur-3xl"></div>
          <div className="absolute bottom-0 left-0 w-60 h-60 bg-white/10 rounded-full blur-3xl -translate-x-1/2 translate-y-1/2"></div>
        </div>
        
        <div className="relative px-6 pt-8 pb-8">
          {/* Фото профиля */}
          <div className="flex justify-center mb-4">
            {user.photo_url ? (
              <img 
                src={user.photo_url} 
                alt="" 
                className="w-24 h-24 rounded-full border-4 border-white/40 shadow-xl object-cover"
              />
            ) : (
              <div className="w-24 h-24 rounded-full border-4 border-white/40 shadow-xl bg-white/20 backdrop-blur flex items-center justify-center text-white text-3xl font-bold">
                {initials}
              </div>
            )}
          </div>
          
          {/* Имя */}
          <div className="text-center text-white mb-4">
            <div className="text-2xl font-bold mb-1">{user.first_name} {user.last_name}</div>
            <div className="flex items-center justify-center gap-2 text-white/80">
              <span className="text-lg">{rankInfo.emoji}</span>
              <span>{rankInfo.name}</span>
            </div>
          </div>

          {/* Quick Stats */}
          <div className="flex justify-center gap-6 text-center">
            <div className="bg-white/20 backdrop-blur-sm rounded-2xl px-5 py-3">
              <div className="text-2xl font-bold text-white">{user.total_trainings}</div>
              <div className="text-xs text-white/70">Тренировок</div>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-2xl px-5 py-3">
              <div className="text-2xl font-bold text-white flex items-center gap-1">
                <span className="text-orange-300">🔥</span> {user.current_streak}
              </div>
              <div className="text-xs text-white/70">Серия</div>
            </div>
            <div className="bg-white/20 backdrop-blur-sm rounded-2xl px-5 py-3">
              <div className="text-2xl font-bold text-white flex items-center gap-1">
                <span className="text-yellow-300">⭐</span> {user.reputation_points}
              </div>
              <div className="text-xs text-white/70">Репутация</div>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      <div className="px-4 py-4 -mt-2">
        {activeTab === 'profile' && (
          <div className="space-y-4">
            {/* Progress to next rank */}
            {nextRank && (
              <div className="bg-white rounded-2xl p-4 shadow-sm">
                <div className="flex items-center justify-between text-sm mb-3">
                  <span className="text-gray-500">До следующего ранга</span>
                  <span className="font-semibold text-emerald-600">
                    {nextRank[1].emoji} {nextRank[1].name}
                  </span>
                </div>
                <div className="h-3 bg-gray-100 rounded-full overflow-hidden">
                  <div 
                    className="h-full bg-gradient-to-r from-emerald-500 to-teal-500 rounded-full transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <div className="text-right text-xs text-gray-400 mt-1">
                  {user.total_trainings} / {nextRank[1].minTrainings}
                </div>
              </div>
            )}

            {/* Stats Card */}
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <h3 className="font-semibold mb-4 flex items-center gap-2 text-gray-800">
                <span className="text-xl">📊</span> Статистика
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <div className="bg-gray-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-gray-800">{user.total_trainings}</div>
                  <div className="text-xs text-gray-500">Всего тренировок</div>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-orange-500">{user.current_streak}</div>
                  <div className="text-xs text-gray-500">Текущая серия</div>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-green-500">{user.best_streak}</div>
                  <div className="text-xs text-gray-500">Лучшая серия</div>
                </div>
                <div className="bg-gray-50 rounded-xl p-3 text-center">
                  <div className="text-2xl font-bold text-yellow-500">{user.reputation_points}</div>
                  <div className="text-xs text-gray-500">Репутация</div>
                </div>
              </div>
            </div>

            {/* Achievements placeholder */}
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <h3 className="font-semibold mb-3 flex items-center gap-2 text-gray-800">
                <span className="text-xl">🏆</span> Достижения
              </h3>
              <div className="text-gray-400 text-sm text-center py-6">
                Скоро здесь появятся твои достижения
              </div>
            </div>
          </div>
        )}

        {activeTab === 'calendar' && (
          <div className="bg-white rounded-2xl p-4 shadow-sm">
            <h3 className="font-semibold mb-3 flex items-center gap-2 text-gray-800">
              <span className="text-xl">📅</span> Календарь
            </h3>
            <div className="text-gray-400 text-sm text-center py-12">
              Календарь тренировок в разработке
            </div>
          </div>
        )}

        {activeTab === 'stats' && (
          <div className="bg-white rounded-2xl p-4 shadow-sm">
            <h3 className="font-semibold mb-3 flex items-center gap-2 text-gray-800">
              <span className="text-xl">📈</span> Детальная статистика
            </h3>
            <div className="text-gray-400 text-sm text-center py-12">
              Графики и аналитика в разработке
            </div>
          </div>
        )}

        {activeTab === 'faq' && (
          <div className="space-y-3">
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <h4 className="font-medium text-gray-800 flex items-center gap-2">
                <span>📍</span> Где тренировки?
              </h4>
              <p className="text-sm text-gray-500 mt-2">ул. Комсомольская 33а</p>
            </div>
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <h4 className="font-medium text-gray-800 flex items-center gap-2">
                <span>⏰</span> Расписание
              </h4>
              <p className="text-sm text-gray-500 mt-2">ПН / СР / ПТ в 19:30</p>
            </div>
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <h4 className="font-medium text-gray-800 flex items-center gap-2">
                <span>💰</span> Стоимость
              </h4>
              <p className="text-sm text-gray-500 mt-2">Уточните у тренера</p>
            </div>
            <div className="bg-white rounded-2xl p-4 shadow-sm">
              <h4 className="font-medium text-gray-800 flex items-center gap-2">
                <span>🥊</span> Что взять?
              </h4>
              <p className="text-sm text-gray-500 mt-2">
                • Спортивная форма<br/>
                • Бинты для рук<br/>
                • Вода<br/>
                • Хорошее настроение!
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Navigation */}
      <div className="fixed bottom-0 left-0 right-0 bg-white/90 backdrop-blur-lg border-t border-gray-200/50">
        <div className="flex justify-around py-2">
          <TabButton icon="👤" label="Профиль" active={activeTab === 'profile'} onClick={() => setActiveTab('profile')} />
          <TabButton icon="📅" label="Календарь" active={activeTab === 'calendar'} onClick={() => setActiveTab('calendar')} />
          <TabButton icon="📊" label="Статистика" active={activeTab === 'stats'} onClick={() => setActiveTab('stats')} />
          <TabButton icon="❓" label="FAQ" active={activeTab === 'faq'} onClick={() => setActiveTab('faq')} />
        </div>
      </div>
    </div>
  )
}

function TabButton({ icon, label, active, onClick }: { 
  icon: string
  label: string
  active: boolean
  onClick: () => void 
}) {
  return (
    <button 
      onClick={onClick}
      className={`flex flex-col items-center py-1 px-4 rounded-xl transition-all ${
        active ? 'text-emerald-500' : 'text-gray-400'
      }`}
    >
      <span className="text-xl">{icon}</span>
      <span className="text-xs mt-0.5">{label}</span>
    </button>
  )
}
