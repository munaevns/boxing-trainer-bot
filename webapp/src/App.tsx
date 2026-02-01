import { useEffect, useState } from 'react'
import { StudentView } from './views/StudentView'
import { TrainerView } from './views/TrainerView'
import { LoadingScreen } from './components/LoadingScreen'

// Telegram WebApp types
declare global {
  interface Window {
    Telegram?: {
      WebApp?: {
        ready: () => void
        expand: () => void
        close: () => void
        initData: string
        initDataUnsafe: {
          user?: {
            id: number
            first_name: string
            last_name?: string
            username?: string
          }
        }
        themeParams: {
          bg_color?: string
          text_color?: string
          hint_color?: string
          link_color?: string
          button_color?: string
          button_text_color?: string
          secondary_bg_color?: string
        }
        MainButton: {
          show: () => void
          hide: () => void
          setText: (text: string) => void
          onClick: (callback: () => void) => void
        }
        BackButton: {
          show: () => void
          hide: () => void
          onClick: (callback: () => void) => void
        }
        openTelegramLink: (url: string) => void
      }
    }
  }
}

interface User {
  id: number
  telegram_id: number
  role: 'student' | 'trainer' | 'admin'
  first_name: string
  last_name: string
  rank: string
  total_trainings: number
  current_streak: number
  best_streak: number
  reputation_points: number
}

const API_URL = '/api'

function App() {
  const [user, setUser] = useState<User | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    // Инициализация Telegram WebApp
    const tg = window.Telegram?.WebApp
    if (tg) {
      tg.ready()
      tg.expand()

      // Применяем тему
      const theme = tg.themeParams
      if (theme.bg_color) {
        document.documentElement.style.setProperty('--tg-theme-bg-color', theme.bg_color)
      }
      if (theme.text_color) {
        document.documentElement.style.setProperty('--tg-theme-text-color', theme.text_color)
      }
      if (theme.secondary_bg_color) {
        document.documentElement.style.setProperty('--tg-theme-secondary-bg-color', theme.secondary_bg_color)
      }
      if (theme.button_color) {
        document.documentElement.style.setProperty('--tg-theme-button-color', theme.button_color)
      }
    }

    // Загружаем данные пользователя
    loadUser()
  }, [])

  async function loadUser() {
    try {
      const tg = window.Telegram?.WebApp
      const initData = tg?.initData || ''
      const telegramId = tg?.initDataUnsafe?.user?.id
      const photoUrl = (tg?.initDataUnsafe?.user as any)?.photo_url
      
      const res = await fetch(`${API_URL}/auth`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initData, telegramId, photoUrl })
      })

      if (!res.ok) {
        throw new Error('Не удалось авторизоваться')
      }

      const data = await res.json()
      setUser(data.user)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Ошибка загрузки')
      // Для тестирования без Telegram
      if (import.meta.env.DEV) {
        setUser({
          id: 1,
          telegram_id: 716098950,
          role: 'trainer',
          first_name: 'Николай',
          last_name: 'Тренер',
          rank: 'legend',
          total_trainings: 100,
          current_streak: 10,
          best_streak: 50,
          reputation_points: 100
        })
        setError(null)
      }
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return <LoadingScreen />
  }

  if (error) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <div className="text-4xl mb-4">😕</div>
          <div className="text-lg font-medium mb-2">Ошибка</div>
          <div className="text-gray-500">{error}</div>
        </div>
      </div>
    )
  }

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4">
        <div className="text-center">
          <div className="text-4xl mb-4">🥊</div>
          <div className="text-lg font-medium mb-2">Добро пожаловать!</div>
          <div className="text-gray-500">Напиши /start боту для регистрации</div>
        </div>
      </div>
    )
  }

  // Тренер видит панель тренера
  if (user.role === 'trainer' || user.role === 'admin') {
    return <TrainerView user={user} />
  }

  // Ученик видит свой профиль
  return <StudentView user={user} />
}

export default App
