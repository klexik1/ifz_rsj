import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react'
import { z } from 'zod'
import { journalReducer, persistJournal, type Editorial } from './editorial-data'

export type Attachment = { key: string; name: string }
const affiliationSchema = z.object({
  organization: z.string(), organizationEn: z.string(), city: z.string(), country: z.string(), ror: z.string(),
})
const authorProfileSchema = z.object({
  surname: z.string(), given: z.string(), patronymic: z.string(),
  email: z.string(), orcid: z.string(), position: z.string(), degree: z.string(), title: z.string(),
  affiliations: z.array(affiliationSchema).min(1),
})
export type Affiliation = z.infer<typeof affiliationSchema>
export type AuthorProfile = z.infer<typeof authorProfileSchema>
export type Author = AuthorProfile & {
  id: string; profileId?: string; surnameEn: string; givenEn: string; contribution: string
  consents: boolean[]; contract?: Attachment
}
export type Article = {
  id: string; title: string; titleEn: string; abstract: string; abstractEn: string; keywords: string; keywordsEn: string
  kind: string; topic: string; vak: string; udc: string; grnti: string
  funding: string; funder: string; grant: string; acknowledgements: string; references: string; referencesEn: string
  authors: Author[]; corresponding: string; source: 'file' | 'link'; url: string; manuscript?: Attachment
  hasFigures: boolean; figures: Attachment[]; catalogs: Attachment[]; extras: Attachment[]; comment: string
  status: ArticleStatus; updated: string; submitted?: string
  messages: { sender: string; body: string }[]; revision?: Attachment; reply?: string; revisionSubmitted?: string
  editorial?: Editorial
}
export const articleStatuses = ['Черновик','Подана','Первичная проверка','На рецензировании','Ожидает решения','На доработке','Принята','Подготовка к публикации','Опубликована','Отклонена','Отозвана'] as const
type ArticleStatus = typeof articleStatuses[number]

export const newAffiliation = (): Affiliation => ({organization:'', organizationEn:'', city:'', country:'', ror:''})
export function emptyAuthorProfile(): AuthorProfile {
  return {surname:'', given:'', patronymic:'', email:'', orcid:'', position:'', degree:'', title:'', affiliations:[newAffiliation()]}
}

const profileStorageKey = 'nir-react-author-profile-v1'

export function loadAuthorProfile(): AuthorProfile | undefined {
  try {
    const stored = localStorage.getItem(profileStorageKey)
    return stored ? authorProfileSchema.safeParse(JSON.parse(stored)).data : undefined
  } catch {
    return undefined
  }
}

export function saveAuthorProfile(profile: AuthorProfile) {
  localStorage.setItem(profileStorageKey, JSON.stringify(profile))
}

export function newAuthor(profile = emptyAuthorProfile()): Author {
  return {
    ...profile, id:crypto.randomUUID(), surnameEn:'', givenEn:'', contribution:'',
    affiliations:profile.affiliations.map(affiliation=>({...affiliation})), consents:[false,false,false],
  }
}
export function newArticle(profile?: AuthorProfile): Article {
  const author = newAuthor(profile)
  if (profile) author.profileId = 'self'
  return {id:crypto.randomUUID(), title:'', titleEn:'', abstract:'', abstractEn:'', keywords:'', keywordsEn:'',
    kind:'', topic:'', vak:'', udc:'', grnti:'', funding:'', funder:'', grant:'', acknowledgements:'', references:'', referencesEn:'',
    authors:[author], corresponding:author.id, source:'file', url:'', hasFigures:false, figures:[], catalogs:[], extras:[], comment:'',
    status:'Черновик', updated:new Date().toISOString(), messages:[]}
}
export const kinds = ['Научная статья', 'Обзор', 'Краткое сообщение']
export const topics = ['Информатика', 'Прикладная математика', 'Инженерные науки', 'Образование', 'Междисциплинарные исследования']
export const classifiers = {
  vak:{
    label:'Специальность ВАК', examples:['1.6.9','1.1.1','1.1.2'],
    pattern:/^[1-9]\.[1-9]\d?\.[1-9]\d?$/, error:'Укажите шифр специальности, например 1.6.9.',
  },
  udc:{
    label:'УДК', examples:['550.3','551.24','004','51','62','37'],
    pattern:/^(?=[\d([="'-])(?=.*\d)(?!.*\.\.)[\d\p{L}.()[\]+:\/='"*-]+(?<![.+:/=*'-])$/u,
    error:'Укажите индекс УДК без названия рубрики, например 550.3.',
  },
  grnti:{
    label:'ГРНТИ', examples:['37.31.19','37.31','37','20','27','50','14'],
    pattern:/^\d{2}(?:\.\d{2}){0,2}$/, error:'Укажите код ГРНТИ, например 37.31.19.',
  },
}
export const classifierKeys = ['vak','udc','grnti'] as const
type Classifier = typeof classifierKeys[number]
type ClassificationCodes = Pick<Article,Classifier>

function classifierCode(key:Classifier, value:string) {
  const code = typeof value==='string'?value.trim():''
  const prefix = code.split(/\s+[-–—]\s+/,1)[0]
  const candidate = key==='vak'?prefix.replace(/\.$/,''):prefix
  return classifiers[key].pattern.test(candidate)?candidate:code
}

export function classificationCodes(fields:ClassificationCodes): ClassificationCodes {
  return {
    vak:classifierCode('vak',fields.vak),udc:classifierCode('udc',fields.udc),grnti:classifierCode('grnti',fields.grnti),
  }
}

export function validateClassifiers(fields:ClassificationCodes): Record<string,string> {
  const normalized = classificationCodes(fields)
  const errors:Record<string,string> = {}
  for (const key of classifierKeys) {
    const classifier = classifiers[key]
    if (normalized[key] && !classifier.pattern.test(normalized[key])) errors[key] = classifier.error
  }
  return errors
}
const profiles = [
  {id:'p1', surname:'Волкова', given:'Мария', patronymic:'Андреевна', surnameEn:'Volkova', givenEn:'Maria', organization:'Учебный университет', organizationEn:'Teaching University'},
  {id:'p2', surname:'Волков', given:'Денис', patronymic:'Ильич', surnameEn:'Volkov', givenEn:'Denis', organization:'Институт прикладных исследований', organizationEn:'Institute of Applied Research'},
  {id:'p3', surname:'Орлова', given:'Анна', patronymic:'Сергеевна', surnameEn:'Orlova', givenEn:'Anna', organization:'Учебный университет', organizationEn:'Teaching University'},
]
export type DemoProfile = typeof profiles[number]
export function fromProfile(p: DemoProfile): Author {
  return {...newAuthor(), profileId:p.id, surname:p.surname, given:p.given, patronymic:p.patronymic,
    surnameEn:p.surnameEn, givenEn:p.givenEn, affiliations:[{...newAffiliation(), organization:p.organization, organizationEn:p.organizationEn, city:'Москва', country:'Россия'}]}
}
export const directory = createApi({
  reducerPath:'directory',
  baseQuery:fakeBaseQuery(),
  endpoints: builder => ({
    search: builder.query<DemoProfile[], string>({
      queryFn: query => ({data:profiles.filter(p => `${p.surname} ${p.given}`.toLowerCase().includes(query.trim().toLowerCase()))}),
    }),
  }),
})

const storageKey = 'nir-react-author-v1'
export function demoArticles(): Article[] {
  const example = newArticle()
  const author = {...fromProfile(profiles[0]), email:'author@example.org', consents:[true,true,true]}
  const common = {...example, authors:[author], corresponding:author.id, kind:kinds[0], topic:topics[0], submitted:'2026-11-25',
    titleEn:'Open data in research', abstract:'В работе рассматриваются способы описания и повторного использования научных данных.',
    abstractEn:'The paper discusses description and reuse of research data.', keywords:'данные, исследования', keywordsEn:'data, research',
    references:'Иванов И. Открытые данные. 2024.', referencesEn:'Ivanov I. Open Data. 2024.', funding:'none',
    source:'link' as const, url:'https://example.org/article'}
  return [
    {...common, id:'example-draft', title:'Подготовка научных данных к публикации', status:'Черновик', submitted:undefined,
      authors:[{...author,consents:[false,false,false]}]},
    {...common, id:'example-revision', title:'Методы проверки открытых данных', status:'На доработке',
      messages:[{sender:'Редакция', body:'Уточните источник набора данных и приложите исправленную рукопись.'}]},
    {...common, id:'example-accepted', title:'Открытые данные в исследованиях', status:'Принята',
      messages:[{sender:'Редакция', body:'Статья принята. Метаданные доступны для скачивания.'}]},
    {...common, id:'example-submitted', title:'Хранение исследовательских данных', status:'Подана'},
    {...common, id:'example-review', title:'Воспроизводимость вычислительных экспериментов', status:'На рецензировании'},
  ]
}
function loadArticles(): Article[] {
  try {
    const saved:Article[] | null = JSON.parse(localStorage.getItem(storageKey) || 'null')
    if (!Array.isArray(saved)) return demoArticles()
    const articles = saved.map(article=>({...article,...classificationCodes(article)}))
    if (!articles.some(article=>article.id.startsWith('example'))) return articles
    const added = demoArticles().filter(article=>['example-submitted','example-review'].includes(article.id) && !articles.some(item=>item.id===article.id))
    return [...articles,...added]
  } catch { return demoArticles() }
}
const articles = createSlice({
  name:'articles', initialState:loadArticles(),
  reducers:{ save(state, {payload}:PayloadAction<Article>) {
    const article = {...payload,...classificationCodes(payload)}
    const index = state.findIndex(item => item.id === article.id)
    if (index < 0) state.unshift(article)
    else state[index] = article
  } },
})
export const {save} = articles.actions
export const store = configureStore({
  reducer:{articles:articles.reducer, journal:journalReducer, [directory.reducerPath]:directory.reducer},
  middleware: defaults => defaults().concat(directory.middleware),
})
let lastSaved = store.getState().articles
let lastJournal = store.getState().journal
store.subscribe(() => {
  const current = store.getState().articles
  if (lastSaved !== current) {
    localStorage.setItem(storageKey, JSON.stringify(current))
    lastSaved = current
  }
  const journal = store.getState().journal
  if (lastJournal !== journal) {
    persistJournal(journal)
    lastJournal = journal
  }
})
export type State = ReturnType<typeof store.getState>

const required = z.string().trim().min(1)
const email = z.email()
export const httpUrl = z.url({protocol:/^https?$/})
const words = (value: string) => value.split(',').map(x => x.trim())
const lines = (value: string) => value.split(/\r?\n/).filter(x => x.trim())
export const consentLabels = ['Согласие на обработку персональных данных', 'Согласие на распространение персональных данных', 'Принятие условий лицензионного договора']
export const consentDescriptions = ['Разрешение использовать сведения автора для рассмотрения статьи и связи с ним.', 'Разрешение включить согласованные сведения об авторе в публикацию и её метаданные.', 'Подтверждение знакомства с условиями использования статьи издателем.']
type Issues = Record<string, string>
function requireValue(issues: Issues, key: string, value: string) {
  if (!required.safeParse(value).success) issues[key] = 'Заполните это поле.'
}

export function validateAuthor(author: AuthorProfile, prefix: string, requirements?: {email: boolean}): Issues {
  const issues: Issues = {}
  if (requirements) {
    for (const key of ['surname','given'] as const) requireValue(issues, `${prefix}-${key}`, author[key])
  }
  const address = author.email.trim()
  if ((requirements?.email || address) && !email.safeParse(address).success) issues[`${prefix}-email`] = 'Укажите действующий формат email.'
  const orcid = author.orcid.trim().replace(/^https:\/\/orcid\.org\//, '')
  if (orcid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)) issues[`${prefix}-orcid`] = 'Формат: 0000-0000-0000-000X.'
  else if (orcid) {
    const digits = orcid.replaceAll('-', '')
    const remainder = [...digits.slice(0,15)].reduce((sum, digit) => (sum + Number(digit)) * 2 % 11, 0)
    if (digits.at(-1) !== '0123456789X'[(12 - remainder) % 11]) issues[`${prefix}-orcid`] = 'Проверьте контрольный символ ORCID.'
  }
  author.affiliations.forEach((affiliation, i) => {
    if (requirements) {
      for (const key of ['organization','organizationEn','city','country'] as const) requireValue(issues, `${prefix}-aff-${i}-${key}`, affiliation[key])
    }
    if (affiliation.ror && !/^(https:\/\/ror\.org\/)?0[0-9a-hjkmnp-tv-z]{6}[0-9]{2}$/i.test(affiliation.ror.trim())) issues[`${prefix}-aff-${i}-ror`] = 'Укажите код или ссылку на ror.org.'
  })
  return issues
}

export function validate(article: Article, step: number): Issues {
  const issues: Issues = {}
  const need = (key: string, value: string) => requireValue(issues, key, value)
  if (step === 0) {
    Object.assign(issues,validateClassifiers(article))
    for (const key of ['kind','topic','title','titleEn','abstract','abstractEn','keywords','keywordsEn'] as const) need(key, article[key])
    for (const key of ['title','titleEn','abstract','abstractEn'] as const) {
      const max = key.startsWith('title') ? 500 : 3000
      if (article[key].length > max) issues[key] = `Максимум ${max} символов.`
    }
    if (article.keywords && article.keywordsEn && (words(article.keywords).length !== words(article.keywordsEn).length ||
      [...words(article.keywords), ...words(article.keywordsEn)].some(word => !word))) issues.keywordsEn = 'Укажите одинаковое число ключевых слов на двух языках.'
    if (article.funding === 'yes') need('funder', article.funder)
  }
  if (step === 1) {
    article.authors.forEach((author, index) => {
      Object.assign(issues, validateAuthor(author, `author-${index}`, {email:article.corresponding === author.id}))
    })
  }
  if (step === 2) {
    need('references', article.references)
    need('referencesEn', article.referencesEn)
    if (article.references && article.referencesEn && lines(article.references).length !== lines(article.referencesEn).length) issues.referencesEn = 'Число записей в списках должно совпадать.'
  }
  if (step === 3) {
    if (article.source === 'file' && !article.manuscript) issues.manuscript = 'Приложите файл рукописи.'
    if (article.source === 'link' && !httpUrl.safeParse(article.url.trim()).success) issues.url = 'Введите ссылку, начинающуюся с http:// или https://.'
    if (article.hasFigures && !article.figures.length) issues.figures = 'Приложите рисунки отдельными файлами.'
  }
  if (step === 4 && !article.authors.find(a => a.id === article.corresponding)?.consents.every(Boolean)) {
    issues.consents = 'Корреспондирующий автор должен подтвердить все три согласия.'
  }
  return issues
}

async function files<T>(mode: IDBTransactionMode, action: (store:IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const connection = indexedDB.open('nir-react-files', 1)
    connection.onupgradeneeded = () => connection.result.createObjectStore('files')
    connection.onerror = () => reject(connection.error)
    connection.onsuccess = () => {
      const db = connection.result
      const transaction = db.transaction('files', mode)
      const request = action(transaction.objectStore('files'))
      transaction.oncomplete = () => { db.close(); resolve(request.result) }
      transaction.onabort = () => { db.close(); reject(transaction.error) }
    }
  })
}
export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
export async function attach(file: File): Promise<Attachment> {
  if (!file.size || file.size > 25 * 1024 * 1024) throw new Error('Файл должен быть от 1 байта до 25 МБ.')
  const key = crypto.randomUUID()
  await files('readwrite', store => store.put(file, key))
  return {key, name:file.name}
}
export async function openAttachment(file: Attachment) {
  const blob = await files<Blob | undefined>('readonly', store => store.get(file.key))
  if (!blob) throw new Error('Файл отсутствует в этом браузере.')
  download(blob, file.name)
}
