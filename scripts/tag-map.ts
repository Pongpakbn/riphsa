// Controlled tag set + ตารางยุบ tag อิสระของคลัง seed เข้าชุดควบคุม (PR6)
//
// ทำไมต้องยุบ: tag อิสระใน seed รุ่น gen มี 684 ตัว (353 ตัวใช้ ≤3 ครั้ง) ทำ filter/ชั้นหนังสือ
// ใช้อะไรไม่ได้จริง — ยุบเป็นชุดเดียวกันทุกภาษา: 10 category (กระดูกหลัก เดียวกับ sentence.category)
// + 6 functional (ลักษณะการใช้งานข้ามหมวด) + 6 POS/grammar
//
// tag ที่อยู่นอกตารางและนอก controlled set = "map ไม่ได้" → ทิ้ง และต้องรายงานทุกตัว (ห้ามแก้เงียบ)
// การตัดสินที่นี่เป็น editorial call — ดูตัวอย่างจริงใน seed ก่อนกำหนด (เช่น service = ขอ staff ทำอะไรให้ → polite,
// communication = ขอความชัดเจน/บอกไม่เข้าใจ → question, action = กริยาล้วน → verb)

// 10 category — เดียวกับ CATEGORIES ใน gen-corpus.ts / sentence.category
export const CATEGORY_TAGS = ['intro', 'daily', 'restaurant', 'shopping', 'travel', 'hotel', 'work', 'phone', 'health', 'weather'] as const

// functional ข้ามหมวด — สัญญาณการสอนที่มีค่าจริง (polite คือ tag ที่ใช้มากสุดในคลังเดิม: 777 ครั้ง)
export const FUNCTIONAL_TAGS = ['polite', 'question', 'greeting', 'thanks', 'apology', 'emergency'] as const

// POS/grammar — de/ko ใช้ติดคำศัพท์อยู่แล้ว (verb 47, noun 43) ให้เป็นชุดมาตรฐาน
export const GRAMMAR_TAGS = ['verb', 'noun', 'adjective', 'adverb', 'pronoun', 'grammar'] as const

export const CONTROLLED_TAGS: ReadonlySet<string> = new Set([...CATEGORY_TAGS, ...FUNCTIONAL_TAGS, ...GRAMMAR_TAGS])

// system tag ของแอป — ส่งผ่านเป็นๆ ไม่แปลงไม่ทิ้ง (movie-quote ขับชั้น "บทพูดจากหนัง" ใน CollectionShelves)
export const PRESERVED_TAGS: ReadonlySet<string> = new Set(['movie-quote'])

// ---- ตารางแปลง: tag เดิม → ตัวในชุดควบคุม (เขียนเป็นกลุ่มตามปลายทางเพื่ออ่านง่าย) ----

const GROUPS: Record<string, string[]> = {
  intro: [
    'introduction', 'self-introduction', 'identity', 'name', 'surname', 'nationality', 'country', 'origin',
    'age', 'occupation', 'profession', 'personal', 'family', 'title', 'language',
    'residence', 'ability', 'personality',
  ],
  daily: [
    'time', 'problem', 'complaint', 'trouble', 'issue', 'mistake', 'error', 'misunderstanding',
    'social', 'feeling', 'feelings', 'emotion', 'mood', 'positive', 'negative', 'sad', 'disappointed',
    'unfortunate', 'stress', 'tired', 'exhausted', 'fatigue', 'dislike', 'interest', 'confidence',
    'routine', 'housework', 'chore', 'chores', 'cleaning', 'laundry', 'home', 'house', 'cooking',
    'hobby', 'hobbies', 'leisure', 'morning', 'night', 'evening', 'sleep', 'bedtime', 'wake-up', 'rest',
    'lifestyle', 'life', 'living', 'habit', 'number', 'numbers', 'people', 'person', 'friends',
    'relationships', 'relationship', 'culture', 'sports', 'exercise', 'appearance', 'queue', 'waiting',
    'wait', 'hurry', 'affirmation', 'assurance', 'offer', 'invite', 'invitation', 'promise', 'desire',
    'denial', 'refuse', 'refusal', 'opinion', 'advice', 'recommendation', 'preference', 'choice',
    'feedback', 'comment', 'discussion', 'decision', 'agreement', 'agree', 'discuss', 'busy', 'change',
    'suggestion', 'correction', 'break', 'weekend', 'daily life',
    'plan', 'planning', 'preparation', 'calendar', 'duration', 'process', 'start', 'finish', 'event',
    'activity', 'experience', 'crowd', 'furniture', 'appliance', 'bathroom', 'bath', 'errand', 'tools',
    'tool', 'supplies', 'utility', 'material', 'measurement', 'measure', 'rules', 'behavior', 'discipline',
    'education', 'study', 'learning', 'school', 'student', 'test', 'science', 'math', 'teaching', 'news', 'media',
  ],
  restaurant: [
    'food', 'ordering', 'order', 'drink', 'drinks', 'beverage', 'coffee', 'water', 'wine', 'ice',
    'menu', 'taste', 'flavor', 'spicy', 'specialty', 'tasting', 'ingredient', 'side dish', 'refill',
    'takeaway', 'takeout', 'cafe', 'dining', 'eating', 'meal', 'breakfast', 'lunch', 'dinner',
    'seating', 'seat', 'tableware', 'utensils', 'utensil', 'staple', 'check', 'tipping', 'tip', 'tips',
  ],
  shopping: [
    'payment', 'price', 'money', 'cash', 'card', 'discount', 'sale', 'receipt', 'refund', 'exchange',
    'return', 'bargain', 'bargaining', 'negotiation', 'budget', 'cost', 'purchase', 'buy', 'clothing',
    'clothes', 'fashion', 'style', 'size', 'fitting', 'color', 'colors', 'store', 'product', 'brand',
    'stock', 'quantity', 'amount', 'grocery', 'gift', 'retail', 'total', 'transfer', 'delivery',
    'warranty', 'quality', 'item', 'taxfree', 'bag',
  ],
  travel: [
    'transport', 'transportation', 'airport', 'ticket', 'tickets', 'train', 'taxi', 'bus', 'subway',
    'metro', 'station', 'direction', 'directions', 'asking-directions', 'navigation', 'nav', 'map',
    'location', 'place', 'commute', 'fare', 'flight', 'trip', 'vacation', 'holiday', 'tourism',
    'tourist', 'sightseeing', 'scenery', 'luggage', 'photo', 'walk', 'walking', 'destination',
    'distance', 'parking', 'delay', 'arrival', 'car', 'city', 'geography', 'bangkok', 'paris',
    'thailand', 'border', 'traffic', 'lost', 'view', 'local',
  ],
  hotel: [
    'booking', 'reservation', 'room', 'check-in', 'checkin', 'check-out', 'checkout', 'amenity',
    'amenities', 'facility', 'facilities', 'stay', 'reception', 'accommodation', 'staff',
    'comfortable', 'comfort', 'registration', 'cleanliness',
  ],
  work: [
    'business', 'office', 'meeting', 'job', 'career', 'colleague', 'boss', 'team', 'teamwork',
    'project', 'task', 'tasks', 'deadline', 'report', 'reporting', 'presentation', 'email', 'document',
    'documents', 'paperwork', 'contract', 'invoice', 'salary', 'overtime', 'interview', 'hiring',
    'promotion', 'resume', 'admin', 'administration', 'management', 'duty', 'responsibility', 'skill',
    'employee', 'department', 'status', 'schedule', 'scheduling', 'instruction', 'instructions',
    'followup', 'follow-up', 'summary', 'submit', 'estimate', 'organize', 'complete', 'solve',
    'solution', 'effort', 'goal', 'success', 'achievement', 'progress', 'productivity', 'efficiency',
    'strategy', 'priority', 'focus', 'performance', 'leadership', 'manage', 'cooperation',
    'collaboration', 'support', 'approval', 'approve', 'late', 'punctual', 'attendance', 'absence',
    'sickleave', 'homeoffice', 'remote', 'pressure', 'privacy', 'motivation', 'professional',
    'networking', 'policy', 'customer', 'customer service', 'customer-service', 'client', 'agenda',
    'obligation', 'update', 'procedure', 'completion', 'company', 'review',
  ],
  phone: [
    'message', 'call', 'voicemail', 'contact', 'callback', 'reply', 'response',
    'answer', 'technology', 'tech', 'device', 'gadget', 'digital', 'wifi', 'network', 'data', 'mobile',
    'system', 'setting', 'settings', 'battery', 'audio', 'repair', 'fix', 'maintenance', 'hardware',
    'electronics', 'file', 'signal', 'notification', 'technical', 'browsing', 'access', 'internet',
    'sound', 'connection', 'finance',
  ],
  health: [
    'medicine', 'medical', 'hospital', 'doctor', 'pharmacy', 'appointment', 'symptoms', 'symptom',
    'pain', 'illness', 'sickness', 'sick', 'allergy', 'fever', 'injury', 'recovery', 'treatment',
    'prescription', 'dentist', 'clinic', 'checkup', 'stomach', 'stomachache', 'throat', 'eye',
    'cough', 'dizzy', 'dizziness', 'nausea', 'blood', 'body', 'diet', 'dietary', 'appetite',
    'wellness', 'well-being', 'hygiene', 'supplement', 'supplements', 'vitamin', 'hydration',
    'digestive', 'discomfort', 'injection', 'dosage', 'care', 'condition', 'insurance', 'nursing',
    'specialist', 'insomnia', 'consultation', 'usage',
  ],
  weather: [
    'season', 'seasons', 'forecast', 'temperature', 'rain', 'cold', 'hot', 'warm', 'sun', 'sunny',
    'cloudy', 'clouds', 'snow', 'storm', 'thunder', 'wind', 'windy', 'humidity', 'humid', 'fog',
    'climate', 'sky', 'nature', 'spring', 'summer', 'autumn', 'winter', 'heat',
    'environment', 'pollution', 'wet', 'dry', 'prediction',
  ],
  polite: [
    'service', 'services', 'request', 'formal', 'casual', 'informal', 'compliment', 'praise',
    'kindness', 'etiquette', 'manners', 'modest', 'soften', 'colloquial', 'empathy',
  ],
  question: [
    'communication', 'inquiry', 'query', 'enquiry', 'information', 'info', 'asking', 'ask', 'clarification',
    'confirmation', 'confirm', 'permission', 'questions', 'availability', 'explanation',
  ],
  greeting: [
    'conversation', 'farewell', 'leave', 'leaving', 'closing', 'small-talk', 'smalltalk', 'chat',
    'encouragement', 'wishes', 'wish', 'well-wishing', 'wellwishing', 'hope', 'friendly',
  ],
  thanks: ['thankyou', 'thank you', 'appreciation', 'gratitude', 'thankful'],
  apology: ['sorry', 'excuse'],
  emergency: ['help', 'urgent', 'accident', 'danger', 'safety', 'security', 'warning', 'caution', 'firstaid'],
  verb: ['action', 'movement'],
  adjective: ['adj'],
  adverb: ['adv'],
  grammar: [
    'particle', 'preposition', 'demonstrative', 'connector', 'linking', 'modal', 'idiom', 'expression',
    'exclamation', 'spelling', 'comparison', 'past', 'future', 'negation', 'passive', 'frequency',
    'intensity', 'emphasis', 'degree', 'object', 'sequence',
  ],
}

// flatten เป็น lookup เดียว — กลุ่มต้นทางซ้ำกันตอน build = โปรแกรมเมอร์พิมพ์พลาด ตรวจตอน import เลย
export const TAG_MAP: Readonly<Record<string, string>> = (() => {
  const map: Record<string, string> = {}
  for (const [target, sources] of Object.entries(GROUPS)) {
    if (!CONTROLLED_TAGS.has(target)) throw new Error(`tag-map: ปลายทาง "${target}" ไม่อยู่ใน controlled set`)
    for (const src of sources) {
      if (map[src]) throw new Error(`tag-map: "${src}" ชี้ซ้ำ (${map[src]} และ ${target})`)
      map[src] = target
    }
  }
  return map
})()

// แปลงชุด tag หนึ่งรายการ — คืนของที่แปลงแล้ว (dedupe คงลำดับ) + รายการที่ map ไม่ได้ (เพื่อรายงาน)
// tag ใน controlled/preserved set อยู่แล้วผ่านตรงๆ
export function mapTags(tags: string[]): { tags: string[]; unmapped: string[] } {
  const out: string[] = []
  const unmapped: string[] = []
  const seen = new Set<string>()
  const push = (tag: string) => {
    if (!seen.has(tag)) {
      seen.add(tag)
      out.push(tag)
    }
  }
  for (const raw of tags) {
    const tag = raw.trim().toLowerCase()
    if (!tag) continue
    if (PRESERVED_TAGS.has(tag) || CONTROLLED_TAGS.has(tag)) {
      push(tag)
      continue
    }
    const mapped = TAG_MAP[tag]
    if (mapped) push(mapped)
    else unmapped.push(tag)
  }
  return { tags: out, unmapped }
}
