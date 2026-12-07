import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import type { Article } from './data'
import { AuthorDocuments } from './documents'

export const roles = {author:'Автор', reviewer:'Рецензент', editor:'Редактор', chief:'Главный редактор', admin:'Администратор'} as const
export type Role = keyof typeof roles
export type Person = {id:string; name:string; email:string; roles:Role[]}
export type StaffRole = 'editor' | 'chief' | 'admin'
export type EventEntry = {date:string; actor:string; action:string; target:string}
export type EditorialMessage = {date:string; sender:string; body:string; channel:string}
export type Remark = {location:string; text:string; approved:boolean}
export type Review = {recommendation:string; scores:{criterion:string; value:number}[]; confidential:string; remarks:Remark[]; returned?:string}
export type Assignment = {
  id:string; reviewerId:string; round:number; due:string
  status:'Приглашён'|'Принял'|'Отказался'|'Заменён'; review?:Review; replacementReason?:string
}
export type Outcome = 'Принята' | 'На доработке' | 'Отклонена'
export type Decision = {outcome:Outcome; note:string; state:'pending'|'returned'; due?:string; feedback?:string}
export type Issue = {id:string; volume:string; number:string; date:string}
export type Publication = {issueId:string; doi:string; edn:string; firstPage:string; lastPage:string; url:string}
export type Editorial = {
  editorId:string; round:number; assignments:Assignment[]; messages:EditorialMessage[]; events:EventEntry[]
  contracts:Record<string,string>; publication:Publication; decision?:Decision; accepted?:string
  revision?:{requested:string; technical:boolean; due?:string}; withdrawal?:string
}
export type JournalSettings = {titleRu:string; titleEn:string; issn:string; eissn:string; jats:string; license:string}
export type ExportEntry = {date:string; actor:string; target:string; profile:string; result:string}
export type Journal = {people:Person[]; settings:JournalSettings; issues:Issue[]; events:EventEntry[]; exports:ExportEntry[]}

const demoPeople:Person[] = [
  {id:'self', name:'Автор кабинета', email:'', roles:['author']},
  {id:'editor-1', name:'Марина Соколова', email:'editor@example.org', roles:['editor']},
  {id:'editor-2', name:'Илья Орлов', email:'editor2@example.org', roles:['editor']},
  {id:'chief-1', name:'Ольга Миронова', email:'chief@example.org', roles:['chief']},
  {id:'admin-1', name:'Алексей Лебедев', email:'admin@example.org', roles:['admin']},
  {id:'reviewer-1', name:'Андрей Кузнецов', email:'reviewer@example.org', roles:['reviewer']},
  {id:'reviewer-2', name:'Елена Павлова', email:'reviewer2@example.org', roles:['reviewer']},
  {id:'reviewer-3', name:'Виктор Фомин', email:'reviewer3@example.org', roles:['reviewer']},
]

const journalKey = 'sait-ifz-journal-v1'
const initialJournal:Journal = {
  people:demoPeople, settings:{titleRu:'',titleEn:'',issn:'',eissn:'',jats:'1.3',license:'CC BY-NC 4.0'},
  issues:[], events:[], exports:[],
}

function loadJournal(): Journal {
  try { return JSON.parse(localStorage.getItem(journalKey) || 'null') ?? initialJournal } catch { return initialJournal }
}

const journal = createSlice({
  name:'journal', initialState:loadJournal(),
  reducers:{replaceJournal:(_, action:PayloadAction<Journal>)=>action.payload},
})
export const journalReducer = journal.reducer
export const {replaceJournal} = journal.actions

export function persistJournal(value:Journal) {
  localStorage.setItem(journalKey, JSON.stringify(value))
}

export const articleCode = (article:Article) => {
  const sample:Record<string,string> = {'example-draft':'005','example-revision':'001','example-accepted':'002','example-submitted':'003','example-review':'004'}
  return 'НИР-' + (sample[article.id] ?? article.id.slice(0,8).toUpperCase())
}
export const personName = (people:Person[], id:string) => people.find(person=>person.id===id)?.name
export const authorName = (author:Article['authors'][number]) => [author.surname,author.given,author.patronymic].filter(Boolean).join(' ')
export const formatDate = (value:string) => new Date(value).toLocaleDateString('ru-RU')
export const revisionDeadline = (value?:string) => value?'Срок доработки: '+formatDate(value)+'.':''
export const dateToday = () => new Date().toLocaleDateString('sv-SE')

export function editorialOf(article:Article): Editorial {
  if (article.editorial) return article.editorial
  const reviewed = article.id==='example-review'
  const assignments:Assignment[] = reviewed ? [{
    id:'sample-review', reviewerId:'reviewer-1', round:1, due:'2026-12-22', status:'Принял',
    review:{recommendation:'На доработку',scores:[{criterion:'Актуальность',value:4},{criterion:'Обоснованность выводов',value:3}],
      confidential:'Требуется проверить воспроизводимость результатов.',
      remarks:[{location:'Раздел 2',text:'Добавьте ссылку на исходный набор данных.',approved:false}]},
  }] : []
  return {
    editorId:['example-draft','example-revision','example-accepted','example-review'].includes(article.id)?'editor-1':'',
    round:reviewed?1:0, assignments, messages:[], events:[], contracts:{},
    publication:{issueId:'',doi:'',edn:'',firstPage:'',lastPage:'',url:''},
  }
}

export const isFinal = (article:Article) => ['Опубликована','Отозвана','Отклонена'].includes(article.status)
export const isAccepted = (article:Article) => ['Принята','Подготовка к публикации','Опубликована'].includes(article.status)
export const isArticleAuthor = (article:Article, person:Person) =>
  (person.id==='self' && !article.id.startsWith('example')) ||
  article.authors.some(author=>author.profileId===person.id || !!person.email && author.email.trim().toLowerCase()===person.email.toLowerCase())

export function articleXml(article:Article, journal:Journal) {
  const data = editorialOf(article)
  const issue = journal.issues.find(item=>item.id===data.publication.issueId)
  return AuthorDocuments.articleXml({
    ...article,id:articleCode(article),journal:journal.settings,publication:data.publication,issue,accepted:data.accepted,
  })
}

export function reviewRemarks(data:Editorial) {
  return data.assignments.filter(item=>item.round===data.round && item.status==='Принял' && item.review?.returned===undefined)
    .flatMap(item=>item.review?.remarks.filter(remark=>remark.approved) ?? [])
}

export function eventFor(actor:Person, action:string, target:string): EventEntry {
  return {actor:actor.name, date:new Date().toISOString(), action, target}
}

export function validIssn(value:string) {
  if (!/^\d{4}-\d{3}[\dX]$/.test(value)) return false
  const digits = value.replace('-','')
  const total = [...digits].reduce((sum,digit,i)=>sum+(digit==='X'?10:Number(digit))*(8-i),0)
  return total%11===0
}
