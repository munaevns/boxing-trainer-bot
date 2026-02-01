import Database from 'better-sqlite3';
import { readFileSync } from 'fs';
import { join } from 'path';

// =============================================
// 🥊 DATABASE CONNECTION
// =============================================

const db = new Database(join(process.cwd(), 'boxing.db'));
db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

// Инициализация схемы
const schema = readFileSync(join(__dirname, 'schema.sql'), 'utf-8');
db.exec(schema);

// =============================================
// ТИПЫ
// =============================================

export type UserRole = 'student' | 'trainer' | 'admin';
export type UserStatus = 'pending' | 'active' | 'inactive';
export type TrainingStatus = 'scheduled' | 'completed' | 'cancelled';
export type SignupStatus = 'signed' | 'attended' | 'missed' | 'cancelled';
export type EventSignupType = 'all' | 'rank' | 'manual';

export type Rank = 'newbie' | 'beginner' | 'sparring' | 'fighter' | 'veteran' | 'master' | 'legend';

export const RANKS: Record<Rank, { name: string; emoji: string; minTrainings: number }> = {
  newbie:    { name: 'Новичок',              emoji: '🥚', minTrainings: 0 },
  beginner:  { name: 'Начинающий боксёр',    emoji: '🥊', minTrainings: 10 },
  sparring:  { name: 'Спарринг-партнёр',     emoji: '🥊🥊', minTrainings: 30 },
  fighter:   { name: 'Боец',                 emoji: '🏅', minTrainings: 60 },
  veteran:   { name: 'Ветеран',              emoji: '🏆', minTrainings: 120 },
  master:    { name: 'Мастер',               emoji: '⭐', minTrainings: 250 },
  legend:    { name: 'Легенда зала',         emoji: '👑', minTrainings: 500 },
};

export interface User {
  id: number;
  telegram_id: number | null;
  invite_code: string | null;
  role: UserRole;
  first_name: string;
  last_name: string;
  patronymic: string | null;
  phone: string;
  birth_date: string;
  rank: Rank;
  reputation_points: number;
  total_trainings: number;
  current_streak: number;
  best_streak: number;
  fouls: number;
  status: UserStatus;
  created_at: string;
  updated_at: string;
}

export interface Training {
  id: number;
  date: string;
  time: string;
  location: string | null;
  status: TrainingStatus;
  cancel_reason: string | null;
  description: string | null;
  created_at: string;
  updated_at: string;
}

export interface Event {
  id: number;
  name: string;
  description: string | null;
  date: string;
  time: string | null;
  location: string | null;
  signup_type: EventSignupType;
  min_rank: Rank | null;
  max_participants: number | null;
  status: string;
  created_at: string;
  updated_at: string;
}

// =============================================
// USERS
// =============================================

function generateInviteCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += chars[Math.floor(Math.random() * chars.length)];
  }
  return code;
}

export function calculateRank(totalTrainings: number): Rank {
  const ranks: Rank[] = ['legend', 'master', 'veteran', 'fighter', 'sparring', 'beginner', 'newbie'];
  for (const rank of ranks) {
    if (totalTrainings >= RANKS[rank].minTrainings) {
      return rank;
    }
  }
  return 'newbie';
}

export const users = {
  // Найти по Telegram ID
  findByTelegramId(telegramId: number): User | undefined {
    return db.prepare('SELECT * FROM users WHERE telegram_id = ?').get(telegramId) as User | undefined;
  },

  // Найти по коду приглашения
  findByInviteCode(code: string): User | undefined {
    return db.prepare('SELECT * FROM users WHERE invite_code = ? AND telegram_id IS NULL').get(code.toUpperCase()) as User | undefined;
  },

  // Найти по ID
  findById(id: number): User | undefined {
    return db.prepare('SELECT * FROM users WHERE id = ?').get(id) as User | undefined;
  },

  // Получить всех активных учеников
  getAllStudents(): User[] {
    return db.prepare("SELECT * FROM users WHERE role = 'student' AND status = 'active' ORDER BY last_name, first_name").all() as User[];
  },

  // Получить всех (для тренера)
  getAll(): User[] {
    return db.prepare('SELECT * FROM users ORDER BY status, last_name, first_name').all() as User[];
  },

  // Создать пользователя (тренером или заявка)
  create(data: {
    first_name: string;
    last_name: string;
    patronymic?: string;
    phone: string;
    birth_date: string;
    role?: UserRole;
    status?: UserStatus;
    telegram_id?: number;
  }): User {
    const inviteCode = generateInviteCode();
    const stmt = db.prepare(`
      INSERT INTO users (first_name, last_name, patronymic, phone, birth_date, role, status, telegram_id, invite_code)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      data.first_name,
      data.last_name,
      data.patronymic || null,
      data.phone,
      data.birth_date,
      data.role || 'student',
      data.status || 'pending',
      data.telegram_id || null,
      data.telegram_id ? null : inviteCode
    );
    return this.findById(result.lastInsertRowid as number)!;
  },

  // Привязать Telegram
  linkTelegram(userId: number, telegramId: number): void {
    db.prepare('UPDATE users SET telegram_id = ?, invite_code = NULL, status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(telegramId, 'active', userId);
  },

  // Перегенерировать код привязки (старый становится недействительным)
  regenerateCode(userId: number): string {
    const newCode = generateInviteCode();
    db.prepare('UPDATE users SET invite_code = ?, telegram_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(newCode, userId);
    return newCode;
  },

  // Обновить фото профиля
  updatePhoto(userId: number, photoUrl: string): void {
    db.prepare('UPDATE users SET photo_url = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(photoUrl, userId);
  },

  // Одобрить заявку
  approve(userId: number): void {
    db.prepare("UPDATE users SET status = 'active', updated_at = CURRENT_TIMESTAMP WHERE id = ?").run(userId);
  },

  // Отклонить заявку
  reject(userId: number): void {
    db.prepare('DELETE FROM users WHERE id = ? AND status = ?').run(userId, 'pending');
  },

  // Обновить статистику после тренировки
  updateStats(userId: number, attended: boolean): void {
    const user = this.findById(userId);
    if (!user) return;

    let newTotal = user.total_trainings;
    let newStreak = user.current_streak;
    let newBestStreak = user.best_streak;

    if (attended) {
      newTotal++;
      newStreak++;
      if (newStreak > newBestStreak) newBestStreak = newStreak;
    } else {
      newStreak = 0;
    }

    const newRank = calculateRank(newTotal);

    db.prepare(`
      UPDATE users SET 
        total_trainings = ?,
        current_streak = ?,
        best_streak = ?,
        rank = ?,
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?
    `).run(newTotal, newStreak, newBestStreak, newRank, userId);
  },

  // Добавить/снять очки репутации
  addReputation(userId: number, points: number, reason: string, givenBy: number): void {
    db.prepare('INSERT INTO reputation_history (user_id, points, reason, given_by) VALUES (?, ?, ?, ?)')
      .run(userId, points, reason, givenBy);
    db.prepare('UPDATE users SET reputation_points = reputation_points + ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(points, userId);
  },

  // История репутации
  getReputationHistory(userId: number): any[] {
    return db.prepare(`
      SELECT rh.*, u.first_name || ' ' || u.last_name as given_by_name
      FROM reputation_history rh
      JOIN users u ON rh.given_by = u.id
      WHERE rh.user_id = ?
      ORDER BY rh.created_at DESC
    `).all(userId);
  },

  // Добавить фол
  addFoul(userId: number, trainingId: number | null, reason: string): void {
    db.prepare('INSERT INTO foul_history (user_id, training_id, action, reason) VALUES (?, ?, ?, ?)')
      .run(userId, trainingId, 'add', reason);
    db.prepare('UPDATE users SET fouls = fouls + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(userId);
  },

  // Снять фол
  removeFoul(userId: number, reason: string, givenBy: number): void {
    const user = this.findById(userId);
    if (!user || user.fouls <= 0) return;
    
    db.prepare('INSERT INTO foul_history (user_id, action, reason, given_by) VALUES (?, ?, ?, ?)')
      .run(userId, 'remove', reason, givenBy);
    db.prepare('UPDATE users SET fouls = fouls - 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?')
      .run(userId);
  },

  // Сбросить фолы (раз в месяц)
  resetAllFouls(): void {
    db.prepare('UPDATE users SET fouls = 0, updated_at = CURRENT_TIMESTAMP WHERE fouls > 0').run();
  },

  // Проверить тренер ли
  isTrainer(telegramId: number): boolean {
    const user = this.findByTelegramId(telegramId);
    return user?.role === 'trainer' || user?.role === 'admin';
  },
};

// =============================================
// TRAININGS
// =============================================

export const trainings = {
  // Получить тренировку по дате
  findByDate(date: string): Training | undefined {
    return db.prepare('SELECT * FROM trainings WHERE date = ?').get(date) as Training | undefined;
  },

  // Получить по ID
  findById(id: number): Training | undefined {
    return db.prepare('SELECT * FROM trainings WHERE id = ?').get(id) as Training | undefined;
  },

  // Получить предстоящие
  getUpcoming(limit = 10): Training[] {
    return db.prepare(`
      SELECT * FROM trainings 
      WHERE date >= date('now') AND status != 'cancelled'
      ORDER BY date ASC
      LIMIT ?
    `).all(limit) as Training[];
  },

  // Получить за период
  getByPeriod(startDate: string, endDate: string): Training[] {
    return db.prepare(`
      SELECT * FROM trainings 
      WHERE date BETWEEN ? AND ?
      ORDER BY date ASC
    `).all(startDate, endDate) as Training[];
  },

  // Создать тренировку
  create(date: string, time = '19:30', location?: string): Training {
    const defaultLocation = settings.get('default_location');
    
    // Проверяем есть ли тренировка на эту дату
    const existing = this.findByDate(date);
    if (existing) {
      if (existing.status === 'cancelled') {
        // Восстанавливаем отменённую
        db.prepare("UPDATE trainings SET status = 'scheduled', time = ?, location = ?, cancel_reason = NULL WHERE id = ?")
          .run(time, location || defaultLocation, existing.id);
        return this.findById(existing.id)!;
      }
      throw new Error('Тренировка на эту дату уже существует');
    }
    
    const stmt = db.prepare('INSERT INTO trainings (date, time, location) VALUES (?, ?, ?)');
    const result = stmt.run(date, time, location || defaultLocation);
    return this.findById(result.lastInsertRowid as number)!;
  },

  // Генерация тренировок на месяц
  generateForMonth(year: number, month: number): number {
    const scheduleDays = settings.get('schedule_days')?.split(',') || ['mon', 'wed', 'fri'];
    const dayMap: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };
    const targetDays = scheduleDays.map(d => dayMap[d]);

    let created = 0;
    const date = new Date(year, month - 1, 1);
    
    while (date.getMonth() === month - 1) {
      if (targetDays.includes(date.getDay())) {
        const dateStr = date.toISOString().split('T')[0];
        const existing = this.findByDate(dateStr);
        if (!existing) {
          this.create(dateStr);
          created++;
        }
      }
      date.setDate(date.getDate() + 1);
    }
    
    return created;
  },

  // Отменить тренировку
  cancel(id: number, reason: string): void {
    db.prepare("UPDATE trainings SET status = 'cancelled', cancel_reason = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(reason, id);
  },

  // Перенести тренировку
  reschedule(id: number, newDate?: string, newTime?: string, newLocation?: string): void {
    const updates: string[] = [];
    const values: any[] = [];
    
    if (newDate) { updates.push('date = ?'); values.push(newDate); }
    if (newTime) { updates.push('time = ?'); values.push(newTime); }
    if (newLocation) { updates.push('location = ?'); values.push(newLocation); }
    
    if (updates.length > 0) {
      updates.push('updated_at = CURRENT_TIMESTAMP');
      values.push(id);
      db.prepare(`UPDATE trainings SET ${updates.join(', ')} WHERE id = ?`).run(...values);
    }
  },

  // Завершить тренировку (с описанием)
  complete(id: number, description?: string): void {
    db.prepare("UPDATE trainings SET status = 'completed', description = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?")
      .run(description || null, id);
  },

  // Добавить фото
  addPhoto(trainingId: number, fileId: string, caption?: string): void {
    db.prepare('INSERT INTO training_photos (training_id, file_id, caption) VALUES (?, ?, ?)')
      .run(trainingId, fileId, caption || null);
  },

  // Получить фото
  getPhotos(trainingId: number): any[] {
    return db.prepare('SELECT * FROM training_photos WHERE training_id = ? ORDER BY uploaded_at').all(trainingId);
  },

  deletePhoto(photoId: number): void {
    db.prepare('DELETE FROM training_photos WHERE id = ?').run(photoId);
  },

  // Получить тренировки со статистикой (прошедшие + ближайшие)
  getWithStats(limit = 200): any[] {
    return db.prepare(`
      SELECT t.*,
        (SELECT COUNT(*) FROM training_signups WHERE training_id = t.id) as signups_count,
        (SELECT COUNT(*) FROM training_signups WHERE training_id = t.id AND status = 'attended') as attended_count,
        (SELECT COUNT(*) FROM training_photos WHERE training_id = t.id) as photos_count
      FROM trainings t
      WHERE t.status != 'cancelled'
      ORDER BY t.date ASC
      LIMIT ?
    `).all(limit);
  },

  // Сегодняшняя тренировка
  getToday(): Training | undefined {
    const today = new Date().toISOString().split('T')[0];
    return this.findByDate(today);
  },
};

// =============================================
// SIGNUPS (записи на тренировки)
// =============================================

export const signups = {
  // Записаться
  signup(trainingId: number, userId: number): void {
    db.prepare('INSERT OR REPLACE INTO training_signups (training_id, user_id, status) VALUES (?, ?, ?)')
      .run(trainingId, userId, 'signed');
  },

  // Отменить запись
  cancel(trainingId: number, userId: number): void {
    db.prepare("UPDATE training_signups SET status = 'cancelled', cancelled_at = CURRENT_TIMESTAMP WHERE training_id = ? AND user_id = ?")
      .run(trainingId, userId);
  },

  // Отметить присутствие
  markAttended(trainingId: number, userId: number): void {
    db.prepare("UPDATE training_signups SET status = 'attended' WHERE training_id = ? AND user_id = ?")
      .run(trainingId, userId);
    users.updateStats(userId, true);
  },

  // Отметить неявку
  markMissed(trainingId: number, userId: number): void {
    db.prepare("UPDATE training_signups SET status = 'missed' WHERE training_id = ? AND user_id = ?")
      .run(trainingId, userId);
    users.updateStats(userId, false);
    users.addFoul(userId, trainingId, 'Неявка без предупреждения');
  },

  // Снять отметку посещения (удалить запись)
  removeSignup(trainingId: number, userId: number): void {
    // Проверяем был ли человек отмечен как пришедший
    const signup = db.prepare("SELECT status FROM training_signups WHERE training_id = ? AND user_id = ?")
      .get(trainingId, userId) as any;
    
    if (signup?.status === 'attended') {
      // Откатываем статистику
      const user = db.prepare("SELECT total_trainings FROM users WHERE id = ?").get(userId) as any;
      if (user && user.total_trainings > 0) {
        db.prepare("UPDATE users SET total_trainings = total_trainings - 1 WHERE id = ?").run(userId);
      }
    }
    
    // Удаляем запись
    db.prepare("DELETE FROM training_signups WHERE training_id = ? AND user_id = ?")
      .run(trainingId, userId);
  },

  // Получить записавшихся на тренировку
  getByTraining(trainingId: number): any[] {
    return db.prepare(`
      SELECT ts.*, u.first_name, u.last_name, u.rank
      FROM training_signups ts
      JOIN users u ON ts.user_id = u.id
      WHERE ts.training_id = ? AND ts.status != 'cancelled'
      ORDER BY u.last_name, u.first_name
    `).all(trainingId);
  },

  // Статус записи пользователя
  getStatus(trainingId: number, userId: number): string | undefined {
    const row = db.prepare('SELECT status FROM training_signups WHERE training_id = ? AND user_id = ?')
      .get(trainingId, userId) as { status: string } | undefined;
    return row?.status;
  },
};

// =============================================
// TRAINING NOTES (заметки учеников)
// =============================================

export const trainingNotes = {
  // Сохранить заметку
  save(trainingId: number, userId: number, data: { wellbeing?: number; difficulty?: number; note?: string }): void {
    db.prepare(`
      INSERT INTO training_notes (training_id, user_id, wellbeing, difficulty, note)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT (training_id, user_id) DO UPDATE SET
        wellbeing = excluded.wellbeing,
        difficulty = excluded.difficulty,
        note = excluded.note,
        updated_at = CURRENT_TIMESTAMP
    `).run(trainingId, userId, data.wellbeing || null, data.difficulty || null, data.note || null);
  },

  // Получить заметку
  get(trainingId: number, userId: number): any {
    return db.prepare('SELECT * FROM training_notes WHERE training_id = ? AND user_id = ?').get(trainingId, userId);
  },

  // Все заметки пользователя
  getByUser(userId: number): any[] {
    return db.prepare(`
      SELECT tn.*, t.date, t.description as training_description
      FROM training_notes tn
      JOIN trainings t ON tn.training_id = t.id
      WHERE tn.user_id = ?
      ORDER BY t.date DESC
    `).all(userId);
  },
};

// =============================================
// EVENTS
// =============================================

export const events = {
  findById(id: number): Event | undefined {
    return db.prepare('SELECT * FROM events WHERE id = ?').get(id) as Event | undefined;
  },

  getUpcoming(): Event[] {
    return db.prepare("SELECT * FROM events WHERE date >= date('now') AND status != 'cancelled' ORDER BY date ASC").all() as Event[];
  },

  create(data: { name: string; description?: string; date: string; time?: string; location?: string; signup_type?: EventSignupType; min_rank?: Rank; max_participants?: number }): Event {
    const stmt = db.prepare(`
      INSERT INTO events (name, description, date, time, location, signup_type, min_rank, max_participants)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const result = stmt.run(
      data.name,
      data.description || null,
      data.date,
      data.time || null,
      data.location || null,
      data.signup_type || 'all',
      data.min_rank || null,
      data.max_participants || null
    );
    return this.findById(result.lastInsertRowid as number)!;
  },

  // Записаться на событие
  signup(eventId: number, userId: number): { success: boolean; error?: string } {
    const event = this.findById(eventId);
    const user = users.findById(userId);
    if (!event || !user) return { success: false, error: 'Не найдено' };

    // Проверка ранга
    if (event.signup_type === 'rank' && event.min_rank) {
      const rankOrder: Rank[] = ['newbie', 'beginner', 'sparring', 'fighter', 'veteran', 'master', 'legend'];
      if (rankOrder.indexOf(user.rank) < rankOrder.indexOf(event.min_rank)) {
        return { success: false, error: `Требуется ранг: ${RANKS[event.min_rank].name}` };
      }
    }

    // Проверка лимита
    if (event.max_participants) {
      const count = db.prepare("SELECT COUNT(*) as c FROM event_signups WHERE event_id = ? AND status != 'rejected'").get(eventId) as { c: number };
      if (count.c >= event.max_participants) {
        return { success: false, error: 'Все места заняты' };
      }
    }

    db.prepare('INSERT OR REPLACE INTO event_signups (event_id, user_id, status) VALUES (?, ?, ?)')
      .run(eventId, userId, event.signup_type === 'manual' ? 'signed' : 'approved');
    
    return { success: true };
  },

  getSignups(eventId: number): any[] {
    return db.prepare(`
      SELECT es.*, u.first_name, u.last_name, u.rank
      FROM event_signups es
      JOIN users u ON es.user_id = u.id
      WHERE es.event_id = ?
      ORDER BY es.signed_at
    `).all(eventId);
  },
};

// =============================================
// TITLES (звания)
// =============================================

export const titles = {
  getAll(): any[] {
    return db.prepare('SELECT * FROM titles ORDER BY name').all();
  },

  create(name: string, description?: string, emoji?: string): any {
    const stmt = db.prepare('INSERT INTO titles (name, description, emoji) VALUES (?, ?, ?)');
    const result = stmt.run(name, description || null, emoji || null);
    return db.prepare('SELECT * FROM titles WHERE id = ?').get(result.lastInsertRowid);
  },

  assign(userId: number, titleId: number, assignedBy: number): void {
    db.prepare('INSERT OR IGNORE INTO user_titles (user_id, title_id, assigned_by) VALUES (?, ?, ?)')
      .run(userId, titleId, assignedBy);
  },

  remove(userId: number, titleId: number): void {
    db.prepare('DELETE FROM user_titles WHERE user_id = ? AND title_id = ?').run(userId, titleId);
  },

  getUserTitles(userId: number): any[] {
    return db.prepare(`
      SELECT t.*, ut.assigned_at
      FROM user_titles ut
      JOIN titles t ON ut.title_id = t.id
      WHERE ut.user_id = ?
      ORDER BY ut.assigned_at
    `).all(userId);
  },
};

// =============================================
// ACHIEVEMENTS
// =============================================

export const achievements = {
  getTypes(): any[] {
    return db.prepare('SELECT * FROM achievement_types').all();
  },

  getUserAchievements(userId: number): any[] {
    return db.prepare(`
      SELECT at.*, ua.granted_at
      FROM user_achievements ua
      JOIN achievement_types at ON ua.achievement_id = at.id
      WHERE ua.user_id = ?
      ORDER BY ua.granted_at
    `).all(userId);
  },

  grant(userId: number, achievementCode: string, grantedBy?: number): void {
    const achievement = db.prepare('SELECT id FROM achievement_types WHERE code = ?').get(achievementCode) as { id: number } | undefined;
    if (!achievement) return;
    
    db.prepare('INSERT OR IGNORE INTO user_achievements (user_id, achievement_id, granted_by) VALUES (?, ?, ?)')
      .run(userId, achievement.id, grantedBy || null);
  },

  // Проверить и выдать автоматические достижения
  checkAutoGrant(userId: number): string[] {
    const user = users.findById(userId);
    if (!user) return [];
    
    const granted: string[] = [];
    const existing = new Set(this.getUserAchievements(userId).map((a: any) => a.code));

    // Первая тренировка
    if (user.total_trainings >= 1 && !existing.has('first_punch')) {
      this.grant(userId, 'first_punch');
      granted.push('first_punch');
    }

    // Серия 3
    if (user.current_streak >= 3 && !existing.has('week_fire')) {
      this.grant(userId, 'week_fire');
      granted.push('week_fire');
    }

    // Серия 50
    if (user.current_streak >= 50 && !existing.has('iron_man')) {
      this.grant(userId, 'iron_man');
      granted.push('iron_man');
    }

    return granted;
  },
};

// =============================================
// SETTINGS
// =============================================

export const settings = {
  get(key: string): string | undefined {
    const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as { value: string } | undefined;
    return row?.value;
  },

  set(key: string, value: string): void {
    db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(key, value);
  },
};

// =============================================
// FAQ
// =============================================

export const faq = {
  getAll(): any[] {
    return db.prepare('SELECT * FROM faq WHERE is_active = 1 ORDER BY order_num').all();
  },

  create(question: string, answer: string): void {
    const maxOrder = db.prepare('SELECT MAX(order_num) as m FROM faq').get() as { m: number };
    db.prepare('INSERT INTO faq (question, answer, order_num) VALUES (?, ?, ?)').run(question, answer, (maxOrder.m || 0) + 1);
  },

  update(id: number, question: string, answer: string): void {
    db.prepare('UPDATE faq SET question = ?, answer = ? WHERE id = ?').run(question, answer, id);
  },

  delete(id: number): void {
    db.prepare('UPDATE faq SET is_active = 0 WHERE id = ?').run(id);
  },
};

// =============================================
// GALLERY
// =============================================

export const gallery = {
  createAlbum(name: string, description?: string): any {
    const stmt = db.prepare('INSERT INTO gallery_albums (name, description) VALUES (?, ?)');
    const result = stmt.run(name, description || null);
    return db.prepare('SELECT * FROM gallery_albums WHERE id = ?').get(result.lastInsertRowid);
  },

  getAlbums(): any[] {
    return db.prepare('SELECT * FROM gallery_albums ORDER BY created_at DESC').all();
  },

  addPhoto(albumId: number, fileId: string, caption?: string): void {
    db.prepare('INSERT INTO gallery_photos (album_id, file_id, caption) VALUES (?, ?, ?)').run(albumId, fileId, caption || null);
  },

  getPhotos(albumId: number): any[] {
    return db.prepare('SELECT * FROM gallery_photos WHERE album_id = ? ORDER BY uploaded_at DESC').all(albumId);
  },
};

export default db;
