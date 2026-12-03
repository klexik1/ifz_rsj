import { configureStore, createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { createApi, fakeBaseQuery } from '@reduxjs/toolkit/query/react'
import { z } from 'zod'

export type Attachment = { key: string; name: string }
export type Affiliation = { organization: string; organizationEn: string; city: string; country: string; ror: string }
export type Author = {
  id: string; profileId?: string; surname: string; given: string; patronymic: string
  surnameEn: string; givenEn: string; email: string; orcid: string
  position: string; degree: string; title: string; contribution: string; affiliations: Affiliation[]
  consents: boolean[]; contract?: Attachment
}
export type Article = {
  id: string; title: string; titleEn: string; abstract: string; abstractEn: string; keywords: string; keywordsEn: string
  kind: string; topic: string; vak: string; udc: string; grnti: string
  funding: string; funder: string; grant: string; acknowledgements: string; references: string; referencesEn: string
  authors: Author[]; corresponding: string; source: 'file' | 'link'; url: string; manuscript?: Attachment
  hasFigures: boolean; figures: Attachment[]; catalogs: Attachment[]; extras: Attachment[]; comment: string
  status: 'Черновик' | 'Подана' | 'На доработке' | 'Принята'; updated: string; submitted?: string
  messages: { sender: string; body: string }[]; revision?: Attachment; reply?: string
}

export const newAffiliation = (): Affiliation => ({organization:'', organizationEn:'', city:'', country:'', ror:''})
export function newAuthor(): Author {
  return {id:crypto.randomUUID(), surname:'', given:'', patronymic:'', surnameEn:'', givenEn:'', email:'', orcid:'',
    position:'', degree:'', title:'', contribution:'', affiliations:[newAffiliation()], consents:[false,false,false]}
}
export function newArticle(): Article {
  const author = newAuthor()
  return {id:crypto.randomUUID(), title:'', titleEn:'', abstract:'', abstractEn:'', keywords:'', keywordsEn:'',
    kind:'', topic:'', vak:'', udc:'', grnti:'', funding:'', funder:'', grant:'', acknowledgements:'', references:'', referencesEn:'',
    authors:[author], corresponding:author.id, source:'file', url:'', hasFigures:false, figures:[], catalogs:[], extras:[], comment:'',
    status:'Черновик', updated:new Date().toISOString(), messages:[]}
}
export const kinds = ['Научная статья', 'Обзор', 'Краткое сообщение']
export const topics = ['Информатика', 'Прикладная математика', 'Инженерные науки', 'Образование', 'Междисциплинарные исследования']
export const classifiers = {
  vak:['1.1.1 — Вещественный, комплексный и функциональный анализ', '1.1.2 — Дифференциальные уравнения и математическая физика'],
  udc:['004 — Информационные технологии', '51 — Математика', '62 — Инженерное дело', '37 — Образование'],
  grnti:['20 — Информатика', '27 — Математика', '50 — Автоматика и вычислительная техника', '14 — Народное образование. Педагогика'],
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
  ]
}
function loadArticles(): Article[] {
  try { return JSON.parse(localStorage.getItem(storageKey) || 'null') ?? demoArticles() } catch { return demoArticles() }
}
const articles = createSlice({
  name:'articles', initialState:loadArticles(),
  reducers:{ save(state, {payload}:PayloadAction<Article>) {
    const index = state.findIndex(item => item.id === payload.id)
    if (index < 0) state.unshift(payload)
    else state[index] = payload
  } },
})
export const {save} = articles.actions
export const store = configureStore({
  reducer:{articles:articles.reducer, [directory.reducerPath]:directory.reducer},
  middleware: defaults => defaults().concat(directory.middleware),
})
let lastSaved = store.getState().articles
store.subscribe(() => {
  const current = store.getState().articles
  if (lastSaved !== current) {
    localStorage.setItem(storageKey, JSON.stringify(current))
    lastSaved = current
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
export function validate(article: Article, step: number): Issues {
  const issues: Issues = {}
  const need = (key: string, value: string) => { if (!required.safeParse(value).success) issues[key] = 'Заполните это поле.' }
  if (step === 0) {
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
      const prefix = `author-${index}`
      for (const key of ['surname','given'] as const) need(`${prefix}-${key}`, author[key])
      if ((article.corresponding === author.id || author.email.trim()) && !email.safeParse(author.email.trim()).success) issues[`${prefix}-email`] = 'Укажите действующий формат email.'
      const orcid = author.orcid.trim().replace(/^https:\/\/orcid\.org\//, '')
      if (orcid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(orcid)) issues[`${prefix}-orcid`] = 'Формат: 0000-0000-0000-000X.'
      else if (orcid) {
        const digits = orcid.replaceAll('-', '')
        const remainder = [...digits.slice(0,15)].reduce((sum, digit) => (sum + Number(digit)) * 2 % 11, 0)
        if (digits.at(-1) !== '0123456789X'[(12 - remainder) % 11]) issues[`${prefix}-orcid`] = 'Проверьте контрольный символ ORCID.'
      }
      author.affiliations.forEach((affiliation, i) => {
        for (const key of ['organization','organizationEn','city','country'] as const) need(`${prefix}-aff-${i}-${key}`, affiliation[key])
        if (affiliation.ror && !/^(https:\/\/ror\.org\/)?0[0-9a-hjkmnp-tv-z]{6}[0-9]{2}$/i.test(affiliation.ror.trim())) issues[`${prefix}-aff-${i}-ror`] = 'Укажите код или ссылку на ror.org.'
      })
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
