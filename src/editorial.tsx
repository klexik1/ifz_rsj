import { useState, type FormEvent } from 'react'
import { useSelector } from 'react-redux'
import { Link, useParams } from 'react-router-dom'
import { z } from 'zod'
import {
  articleStatuses, classifierKeys, classifiers, consentLabels, download, httpUrl, kinds, openAttachment, save, store, topics, validate, validateClassifiers,
  type Article, type Attachment, type State,
} from './data'
import {
  articleCode, articleXml, authorName, dateToday, editorialOf, eventFor, formatDate, isAccepted, isArticleAuthor, isFinal,
  personName, replaceJournal, reviewRemarks, revisionDeadline, roles, validIssn, type Assignment, type Editorial, type EventEntry,
  type Issue, type Journal, type JournalSettings, type Outcome, type Person, type Publication, type Role, type StaffRole,
} from './editorial-data'
import { AuthorDocuments } from './documents'
import { Field } from './ui'

type Option = {value:string; label:string}
type Commit = (action:string, changes?:Partial<Article>, editorial?:Partial<Editorial>, auditDetail?:string)=>void
const options = (values:readonly string[]) => values.map(value=>({value,label:value}))
const articleName = (article:Article) => article.title || 'Черновик без названия'
const issueName = (issue:Issue) => 'Том '+issue.volume+', № '+issue.number+' · '+issue.date.slice(0,4)
const personOptions = (people:Person[]) => people.map(person=>({value:person.id,label:person.name}))
const description = (error:unknown) => error instanceof Error ? error.message : 'Не удалось сохранить изменение.'

function Select({label, value, onChange, choices, placeholder, required, disabled}: {
  label:string; value:string; onChange:(value:string)=>void; choices:readonly Option[]; placeholder?:string; required?:boolean; disabled?:boolean
}) {
  return <label className="field">{label}{required && ' *'}
    <select value={value} onChange={event=>onChange(event.target.value)} required={required} disabled={disabled}>
      {placeholder && <option value="">{placeholder}</option>}
      {choices.map(choice=><option key={choice.value} value={choice.value}>{choice.label}</option>)}
    </select>
  </label>
}

function Tabs({label, items, value, onChange}: {label:string; items:readonly string[]; value:string; onChange:(value:string)=>void}) {
  return <div className="tabs" aria-label={label}>{items.map(item=>
    <button key={item} type="button" onClick={()=>onChange(item)} aria-pressed={item===value}>{item}</button>)}</div>
}

function ArticleStatus({status}: {status:Article['status']}) {
  return <span className="status" data-article-status={status}>{status}</span>
}

function Audit({events}: {events:EventEntry[]}) {
  const [search,setSearch] = useState('')
  const shown = events.filter(entry=>[entry.actor,entry.action,entry.target].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
    .sort((a,b)=>b.date.localeCompare(a.date))
  return <><h2>Журнал действий</h2><Field label="Поиск по статье, действию или сотруднику" value={search} onChange={setSearch}/>
    {shown.length ? <div className="table-scroll"><table><thead><tr><th>Дата и время</th><th>Сотрудник</th><th>Действие</th><th>Объект</th></tr></thead>
      <tbody>{shown.map((entry,index)=><tr key={entry.date+index}><td>{new Date(entry.date).toLocaleString('ru-RU')}</td><td>{entry.actor}</td><td>{entry.action}</td><td>{entry.target}</td></tr>)}</tbody>
    </table></div> : <p className="muted">Записей пока нет.</p>}</>
}

function readEvents(articles:Article[], journal:Journal) {
  return [...journal.events,...articles.flatMap(article=>editorialOf(article).events)]
}

export function StaffWorkspace({role}: {role:StaffRole}) {
  const articles = useSelector((state:State)=>state.articles)
  const journal = useSelector((state:State)=>state.journal)
  const {id} = useParams()
  const staff = journal.people.filter(person=>person.roles.includes(role))
  const [actorId,setActorId] = useState('')
  const [tab,setTab] = useState('Статьи')
  const actor = staff.find(person=>person.id===actorId) ?? staff[0]
  const assigned = articles.filter(article=>role==='chief' || editorialOf(article).editorId===actor?.id)
  const article = assigned.find(item=>item.id===id)
  return <>
    <div className="page-title staff-title"><div><h1>{roles[role]}</h1></div>
      {staff.length>1 && <Select label="Сотрудник" choices={personOptions(staff)} value={actor.id} onChange={setActorId}/>}</div>
    {!actor ? <div className="panel article-content"><p>Нет пользователей с этой ролью.</p><Link to="/admin">Управление пользователями</Link></div>
      : role==='admin' ? <AdminWorkspace key={actor.id} actor={actor} articles={articles} journal={journal}/>
      : id ? article ? <EditorialArticle key={actor.id+id} role={role} actor={actor} article={article} journal={journal}/>
        : <section className="panel article-content"><p>Статья недоступна.</p><Link to={'/'+role}>К списку статей</Link></section>
      : <section className="panel">
        <Tabs label={'Разделы кабинета'} items={role==='chief'?['Статьи','Ожидают утверждения','Экспорт','Журнал действий']:['Статьи','Экспорт']} value={tab} onChange={setTab}/>
        <div className="article-content">{tab==='Журнал действий' ? <Audit events={readEvents(articles,journal)}/>
          : tab==='Экспорт' ? <Exports actor={actor} articles={assigned} journal={journal}/>
          : <ArticleQueue articles={tab==='Ожидают утверждения'?assigned.filter(item=>editorialOf(item).decision?.state==='pending'):assigned} role={role} people={journal.people}/>}</div>
      </section>}
  </>
}

function ArticleQueue({articles, role, people}: {articles:Article[]; role:StaffRole; people:Person[]}) {
  const [search,setSearch] = useState('')
  const [status,setStatus] = useState('')
  const shown = articles.filter(article=>(!status || status===article.status) &&
    [articleCode(article),article.title,...article.authors.map(authorName)].join(' ').toLowerCase().includes(search.trim().toLowerCase()))
  return <><h2>{role==='editor'?'Назначенные статьи':'Статьи журнала'}</h2>
    <div className="grid staff-filters">
      <Field label="Поиск по номеру, названию или автору" type="search" value={search} onChange={setSearch}/>
      <Select label="Статус" choices={options(articleStatuses)} value={status} onChange={setStatus} placeholder="Все статусы"/>
    </div>
    {shown.length ? <div className="table-scroll"><table>
      <thead><tr><th>Статья</th><th>Авторы</th><th>Статус</th>{role==='chief' && <th>Ответственный редактор</th>}</tr></thead>
      <tbody>{shown.map(article=><tr key={article.id}>
        <td><small className="muted">{articleCode(article)}{article.submitted && ' · '+formatDate(article.submitted)}</small>
          <Link className="article-name" to={'/'+role+'/'+article.id}>{articleName(article)}</Link></td>
        <td>{article.authors.map(authorName).filter(Boolean).join(', ') || '—'}</td><td><ArticleStatus status={article.status}/></td>
        {role==='chief' && <td>{personName(people,editorialOf(article).editorId) || 'Не назначен'}</td>}
      </tr>)}</tbody>
    </table></div> : <p className="muted">Статей по выбранным условиям нет.</p>}</>
}

function EditorialArticle({article, role, actor, journal}: {article:Article; role:'editor'|'chief'; actor:Person; journal:Journal}) {
  const [tab,setTab] = useState('Обзор')
  const [notice,setNotice] = useState('')
  const [failure,setFailure] = useState(false)
  const data = editorialOf(article)
  const conflict = isArticleAuthor(article,actor)
  const mutable = !conflict && !isFinal(article)
  const editable = mutable && article.status!=='Черновик'
  const target = articleCode(article)
  const updateArticle = (mode:'article'|'decision', action:string, changes:Partial<Article>={}, editorial:Partial<Editorial>={}, auditDetail?:string) => {
    const current = store.getState().articles.find(item=>item.id===article.id)
    if (!current || isArticleAuthor(current,actor)) return
    if (mode==='decision' ? current.status==='Черновик' : isFinal(current)) return
    const currentData = editorialOf(current)
    if (role==='editor' && currentData.editorId!==actor.id) return
    const transition = changes.status && changes.status!==current.status ? current.status+' → '+changes.status : ''
    const loggedAction = [action,auditDetail,transition].filter(Boolean).join(' · ')
    try {
      store.dispatch(save({...current,...changes,updated:new Date().toISOString(),
        editorial:{...currentData,...editorial,events:[...currentData.events,eventFor(actor,loggedAction,target)]}}))
      setFailure(false)
      setNotice(action)
    } catch (error) {
      setFailure(true)
      setNotice(description(error))
    }
  }
  const commit:Commit = (...args) => updateArticle('article',...args)
  const commitDecision:Commit = (...args) => updateArticle('decision',...args)
  const tabs = ['Обзор','Материалы',...(conflict?[]:['Переписка']),...(article.status==='Черновик' || conflict?[]:['Рецензирование','Согласия','Решение','Публикация'])]
  const active = tabs.includes(tab)?tab:'Обзор'
  const openSection = (section:string) => {setTab(section);setNotice('')}
  return <>
    <Link className="back" to={'/'+role}>К списку статей</Link>
    <div className="page-title"><div><small className="muted">{target}</small><h2>{articleName(article)}</h2></div><ArticleStatus status={article.status}/></div>
    {conflict && <p className="inset">Вы указаны среди авторов этой статьи. Редакционные действия недоступны.</p>}
    <section className="panel">
      <Tabs label="Разделы карточки статьи" items={tabs} value={active} onChange={openSection}/>
      <div className="article-content">
        {active==='Обзор' && <>
          <h2>Сведения о статье</h2>
          <dl className="grid record-list">
            <div><dt>Ответственный редактор</dt><dd>{personName(journal.people,data.editorId) || 'Не назначен'}</dd></div>
            <div><dt>Дата поступления</dt><dd>{article.submitted?formatDate(article.submitted):'—'}</dd></div>
            {data.accepted && <div><dt>Дата принятия</dt><dd>{formatDate(data.accepted)}</dd></div>}
          </dl>
          {role==='chief' && mutable && <AssignEditor key={data.editorId} article={article} people={journal.people} commit={commit}/>}
          <Metadata key={article.id+article.updated} article={article} editable={editable} commit={commit}/>
          <h3>Авторы</h3><ul className="editorial-list">{article.authors.map(author=><li key={author.id}>
            <b>{authorName(author) || 'Имя не указано'}</b>{article.corresponding===author.id && <small>Корреспондирующий автор</small>}
            <small>{[author.email,author.orcid,author.position,author.degree,author.title,author.contribution].filter(Boolean).join(' · ')}</small>
            {author.affiliations.map((affiliation,index)=><small key={index}>{[affiliation.organization,affiliation.organizationEn,affiliation.city,affiliation.country,affiliation.ror].filter(Boolean).join(', ')}</small>)}
          </li>)}</ul>
        </>}
        {active==='Материалы' && <Materials article={article}/>}
        {active==='Переписка' && <Conversation key={article.id} article={article} actor={actor} people={journal.people} editable={mutable} commit={commit}/>}
        {active==='Рецензирование' && <Reviewing article={article} people={journal.people} editable={editable} commit={commit}/>}
        {active==='Согласия' && <Contracts article={article} editable={editable} commit={commit}/>}
        {active==='Решение' && <Decisions article={article} role={role} editable={editable} commit={commitDecision}/>}
        {active==='Публикация' && <Publishing key={article.status+article.updated} article={article} actor={actor} journal={journal} editable={editable} commit={commit}/>}
        {notice && <p className="inset" role={failure?'alert':'status'}>{notice}</p>}
      </div>
    </section>
  </>
}

function AssignEditor({article, people, commit}: {article:Article; people:Person[]; commit:Commit}) {
  const current = editorialOf(article).editorId
  const [selected,setSelected] = useState(current)
  const eligible = people.filter(person=>person.roles.includes('editor') && !isArticleAuthor(article,person))
  const canAssign = eligible.some(person=>person.id===selected) && (current!==selected || article.status==='Подана')
  return <form className="staff-form inline assign-editor" onSubmit={event=>{
    event.preventDefault()
    if (!canAssign) return
    commit('Назначен редактор '+personName(people,selected),article.status==='Подана'?{status:'Первичная проверка'}:{},{editorId:selected})
  }}>
    <Select label="Ответственный редактор" choices={personOptions(eligible)} value={selected} onChange={setSelected} placeholder="Выберите редактора" required/>
    <button disabled={!canAssign}>{current===selected && article.status==='Подана'?'Начать первичную проверку':'Назначить'}</button>
  </form>
}

const bilingualMetadata = [
  [['title','Название на русском'],['titleEn','Название на английском']],
  [['abstract','Аннотация на русском'],['abstractEn','Аннотация на английском']],
  [['keywords','Ключевые слова на русском'],['keywordsEn','Ключевые слова на английском']],
  [['references','Литература на русском'],['referencesEn','Литература на английском']],
] as const
const classifications = classifierKeys.map(key=>[key,classifiers[key].label] as const)
const fundingFields = [['funder','Финансирующая организация'],['grant','Номер гранта']] as const
const acknowledgements = ['acknowledgements','Благодарности'] as const
const metadataFields = [...bilingualMetadata.flat(),...classifications,...fundingFields,acknowledgements]
const typeAndTopic = [['kind','Тип статьи'],['topic','Тема']] as const
const otherMetadata = [...classifications,...fundingFields,acknowledgements] as const
const fundingOptions = [
  {value:'none',label:'Финансирования не было'},
  {value:'yes',label:'Было финансирование'},
] as const

function Metadata({article, editable, commit}: {article:Article; editable:boolean; commit:Commit}) {
  const [fields,setFields] = useState(()=>({kind:article.kind,topic:article.topic,funding:article.funding,
    ...Object.fromEntries(metadataFields.map(([key])=>[key,article[key]]))}) as Pick<Article,'kind'|'topic'|'funding'|typeof metadataFields[number][0]>)
  const field = (key:keyof typeof fields, value:string) => setFields(current=>({...current,[key]:value}))
  const [error,setError] = useState('')
  const [classifierErrors,setClassifierErrors] = useState<Record<string,string>>({})
  const editField = ([key,label]:typeof metadataFields[number]) =>
    <Field key={key} label={label} value={fields[key]} onChange={value=>field(key,value)}
      suggestions={key==='vak'||key==='udc'||key==='grnti'?classifiers[key].examples:undefined}
      error={classifierErrors[key]}
      max={key.startsWith('title')?500:key.startsWith('abstract')?3000:undefined}
      area={key.startsWith('abstract')||key.startsWith('references')||key==='acknowledgements'}/>
  const record = ([key,label]:readonly [typeof metadataFields[number][0]|'kind'|'topic',string]) =>
    <div key={key}><dt>{label}</dt><dd>{article[key] || '—'}</dd></div>
  const submit = (event:FormEvent) => {
    event.preventDefault()
    const errors = validateClassifiers(fields)
    setClassifierErrors(errors)
    setError('')
    if (Object.keys(errors).length) return
    const mandatory = ['title','titleEn','abstract','abstractEn','keywords','keywordsEn','kind','topic','references','referencesEn'] as const
    const missing = mandatory.some(key=>article[key].trim() && !fields[key].trim())
    if (missing || (fields.funding==='yes' && !fields.funder.trim())) {
      setError('Заполните обязательные поля и сведения о финансировании.')
      return
    }
    commit('Метаданные обновлены',fields)
  }
  return <section className="staff-section">
    <h3>Метаданные</h3>
    {(article.kind || article.topic) && <dl className="grid record-list">{typeAndTopic.map(record)}</dl>}
    {bilingualMetadata.filter(pair=>pair.some(([key])=>article[key])).map(pair=>
      <dl className="grid record-list metadata-pair" key={pair[0][0]}>{pair.map(record)}</dl>)}
    {(article.funding || otherMetadata.some(([key])=>article[key])) && <dl className="grid record-list">
      {article.funding && <div><dt>Финансирование</dt><dd>{article.funding==='yes'?'Было':'Не было'}</dd></div>}
      {otherMetadata.filter(([key])=>article[key]).map(record)}
    </dl>}
    {editable && <details><summary>Изменить метаданные</summary><form onSubmit={submit}>
      <div className="grid">
        <Field label="Тип статьи" value={fields.kind} onChange={value=>field('kind',value)} options={kinds}/>
        <Field label="Тема" value={fields.topic} onChange={value=>field('topic',value)} options={topics}/>
      </div>
      {bilingualMetadata.map(pair=><div className="grid metadata-pair" key={pair[0][0]}>{pair.map(editField)}</div>)}
      <div className="grid">{classifications.map(editField)}
        <Select label="Финансирование" value={fields.funding} onChange={value=>field('funding',value)} choices={fundingOptions} placeholder="Не указано"/>
      </div>
      {fields.funding==='yes' && <div className="grid">{fundingFields.map(editField)}</div>}
      {editField(acknowledgements)}
      {error && <p className="error" role="alert">{error}</p>}<button className="primary">Сохранить метаданные</button>
    </form></details>}
  </section>
}

function Files({title, files}: {title:string; files:Attachment[]}) {
  const [error,setError] = useState('')
  return <section className="staff-section"><h3>{title}</h3>{files.length ?
    <ul className="editorial-list">{files.map(file=><li key={file.key}>
      <button className="text-button" type="button" onClick={()=>{setError('');void openAttachment(file).catch(reason=>setError(description(reason)))}}>{file.name}</button>
    </li>)}</ul>:<p className="muted">Файлы отсутствуют.</p>}{error && <p className="error" role="alert">{error}</p>}</section>
}

function Materials({article}: {article:Article}) {
  const link = httpUrl.safeParse(article.url.trim())
  return <><h2>Материалы статьи</h2>
    {article.source==='link' && link.success ? <div className="staff-section"><h3>Рукопись</h3><a href={link.data} target="_blank" rel="noreferrer">{link.data}</a></div>
      : <Files title="Рукопись" files={article.manuscript?[article.manuscript]:[]}/>}
    {article.revision && <Files title="Исправленная рукопись" files={[article.revision]}/>}
    {article.reply && <div className="staff-section"><h3>Ответ автора на замечания</h3><p className="pre">{article.reply}</p></div>}
    <Files title="Рисунки" files={article.figures}/>
    <Files title="Каталоги" files={article.catalogs}/>
    <Files title="Другие приложения" files={article.extras}/>
    {article.comment && <div className="staff-section"><h3>Комментарий автора</h3><p className="pre">{article.comment}</p></div>}
  </>
}

function Conversation({article, actor, people, editable, commit}: {article:Article; actor:Person; people:Person[]; editable:boolean; commit:Commit}) {
  const data = editorialOf(article)
  const [channel,setChannel] = useState('author')
  const [text,setText] = useState('')
  const channels = [{value:'author',label:'Автор — Редакция'},{value:'internal',label:'Внутренний канал редакции'},
    ...data.assignments.map(item=>({value:item.id,label:'Редактор — '+(personName(people,item.reviewerId) || 'Рецензент')+' · '+item.status+' · '+formatDate(item.due)}))]
  const messages = channel==='author'?article.messages:data.messages.filter(item=>item.channel===channel)
  const assignment = data.assignments.find(item=>item.id===channel)
  const canSend = editable && (!assignment || !['Заменён','Отказался'].includes(assignment.status))
  const send = (event:FormEvent) => {
    event.preventDefault()
    const body = text.trim()
    if (!body || !canSend) return
    if (channel==='author') commit('Сообщение автору сохранено',{messages:[...article.messages,{sender:'Редакция',body}]})
    else commit('Сообщение сохранено',{}, {messages:[...data.messages,{channel,body,sender:actor.name,date:new Date().toISOString()}]})
    setText('')
  }
  return <><h2>Переписка</h2><Select label="Канал" value={channel} choices={channels} onChange={value=>{setChannel(value);setText('')}}/>
    {messages.length ? messages.map((message,index)=><div className="inset" key={index}><b>{message.sender}</b><p className="pre">{message.body}</p></div>)
      : <p className="muted">Сообщений пока нет.</p>}
    {canSend && <form onSubmit={send}><Field label="Сообщение" area value={text} onChange={setText} max={5000}/>
      <button className="primary" disabled={!text.trim()}>Отправить</button></form>}
  </>
}

function Reviewing({article, people, editable, commit}: {article:Article; people:Person[]; editable:boolean; commit:Commit}) {
  const data = editorialOf(article)
  const opened = article.status==='На рецензировании'
  const canStart = editable && ['Первичная проверка','Ожидает решения'].includes(article.status) && data.decision?.state!=='pending'
  const current = data.assignments.filter(item=>item.round===data.round)
  const activeIds = current.filter(item=>!['Заменён','Отказался'].includes(item.status)).map(item=>item.reviewerId)
  const eligible = people.filter(person=>person.roles.includes('reviewer') && !activeIds.includes(person.id) && !isArticleAuthor(article,person))
  const received = current.some(item=>item.status==='Принял' && item.review && item.review.returned===undefined)
  const updateAssignment = (id:string, action:string, changes:Partial<Assignment>) => {
    const returnReason = changes.review?.returned
    const assignments = data.assignments.map(item=>item.id===id?{...item,...changes}:item)
    if (returnReason!==undefined) {
      commit(action,{status:'На рецензировании'},{assignments,decision:undefined,messages:[...data.messages,{
        channel:id,sender:'Редакция',date:new Date().toISOString(),body:['Рецензия возвращена.',returnReason].filter(Boolean).join(' '),
      }]},returnReason)
      return
    }
    commit(action,{}, {assignments})
  }
  return <><h2>Рецензирование</h2>
    <p className="inset"><b>Обезличенная версия</b></p>
    {canStart && <button className="primary" onClick={()=>commit('Начато рецензирование',{status:'На рецензировании'},{round:data.round+1,decision:undefined})}>Направить на рецензирование</button>}
    {opened && editable && <Invite reviewers={eligible} onInvite={(id,due)=>commit('Создано приглашение рецензенту '+personName(people,id),{}, {
      assignments:[...data.assignments,{id:crypto.randomUUID(),reviewerId:id,round:data.round,due,status:'Приглашён'}],
    })}/>}
    {!data.assignments.length && <p className="muted">Назначений пока нет.</p>}
    {data.assignments.map(item=><ReviewerCard key={item.id+item.due+item.status} item={item} people={people} eligible={eligible}
      manage={editable && opened && item.round===data.round && item.status!=='Заменён'}
      moderate={editable && (opened || article.status==='Ожидает решения') && data.decision?.state!=='pending' && item.round===data.round && item.status==='Принял'}
      update={(action,changes)=>updateAssignment(item.id,action,changes)}
      remind={()=>commit('Напоминание рецензенту сохранено',{}, {messages:[...data.messages,{
        channel:item.id,sender:'Редакция',body:'Напоминание о рецензии. Срок '+formatDate(item.due)+'.',date:new Date().toISOString(),
      }]})}
      replace={(id,due,reason)=>commit('Рецензент заменён',{}, {assignments:[
        ...data.assignments.map(entry=>entry.id===item.id?{...entry,status:'Заменён' as const,replacementReason:reason}:entry),
        {id:crypto.randomUUID(),reviewerId:id,round:data.round,due,status:'Приглашён'},
      ]},reason)}/>)}
    {opened && editable && <div className="actions">
      <button className="primary" disabled={!received} onClick={()=>commit('Рецензии приняты',{status:'Ожидает решения'})}>Принять</button>
    </div>}
  </>
}

function Invite({reviewers, onInvite, replacement=false}: {
  reviewers:Person[]; onInvite:(id:string,due:string,reason:string)=>void; replacement?:boolean
}) {
  const [reviewer,setReviewer] = useState('')
  const [due,setDue] = useState('')
  const [reason,setReason] = useState('')
  const ready = reviewers.some(person=>person.id===reviewer) && due>=dateToday()
  return <form className="staff-form" onSubmit={event=>{
    event.preventDefault()
    if (!ready) return
    onInvite(reviewer,due,reason.trim())
    setReviewer('');setDue('');setReason('')
  }}>
    <div className="grid">
      <Select label={replacement?'Новый рецензент':'Рецензент'} choices={personOptions(reviewers)} value={reviewer} onChange={setReviewer} placeholder="Выберите из списка" required/>
      <Field label="Срок рецензии" type="date" value={due} onChange={setDue} required error={due && due<dateToday()?'Выберите сегодняшнюю или будущую дату.':''}/>
    </div>
    {replacement && <Field label="Причина замены" area value={reason} onChange={setReason}/>}
    {reviewers.length===0 && <p className="muted">Нет доступных рецензентов.</p>}
    <button className="primary" disabled={!ready}>{replacement?'Заменить рецензента':'Пригласить рецензента'}</button>
  </form>
}

function ReviewerCard({item, people, eligible, manage, moderate, update, remind, replace}: {
  item:Assignment; people:Person[]; eligible:Person[]; manage:boolean; moderate:boolean
  update:(action:string, changes:Partial<Assignment>)=>void; remind:()=>void
  replace:(id:string,due:string,reason:string)=>void
}) {
  const [due,setDue] = useState(item.due)
  const [reason,setReason] = useState('')
  const [returnDue,setReturnDue] = useState('')
  const review = item.review
  const returned = review?.returned!==undefined
  const changeDeadline = manage && !review && item.status!=='Отказался'
  return <section className="subpanel">
    <div className="inline spread reviewer-header">
      <h3>{personName(people,item.reviewerId) || 'Рецензент удалён'}</h3>
      <div className="inline reviewer-actions">
        {changeDeadline && <button type="button" onClick={remind}>Отправить напоминание</button>}
        <span className="status">{returned?'Рецензия возвращена':review?'Рецензия получена':item.status}</span>
      </div>
    </div>
    {changeDeadline ? <div className="inline reviewer-deadline">
      <Field label="Срок" type="date" value={due} onChange={setDue} error={due && due<dateToday()?'Выберите сегодняшнюю или будущую дату.':''}/>
      <button type="button" disabled={due===item.due || due<dateToday()} onClick={()=>update('Срок рецензии изменён',{due})}>Сохранить срок</button>
    </div> : <p className="muted">Срок {formatDate(item.due)}</p>}
    {item.replacementReason && <p>Причина замены: {item.replacementReason}</p>}
    {review && <>
      <p><b>Рекомендация</b> {review.recommendation}</p>
      <p>{review.scores.map(score=>score.criterion+' '+score.value+'/5').join(' · ')}</p>
      <div className="inset"><b>Комментарий для редакции</b><p className="pre">{review.confidential}</p></div>
      {review.returned && <p>Причина возврата: {review.returned}</p>}
      <h4>Замечания для автора</h4>
      {review.remarks.map((remark,index)=><label className="choice" key={index}><input type="checkbox" checked={remark.approved} disabled={!moderate || returned}
        onChange={event=>update('Отбор замечаний обновлён',{review:{...review,remarks:review.remarks.map((entry,i)=>i===index?{...entry,approved:event.target.checked}:entry)}})}/>
        <span><b>{remark.location}</b> — {remark.text}</span></label>)}
      {moderate && !returned && <details><summary>Вернуть рецензию</summary>
        <Field label="Причина возврата" area value={reason} onChange={setReason}/>
        <Field label="Новый срок" type="date" value={returnDue} onChange={setReturnDue} required/>
        <button disabled={returnDue<dateToday()} onClick={()=>update('Рецензия возвращена',{due:returnDue,review:{...review,returned:reason.trim()}})}>Вернуть на исправление</button>
      </details>}
    </>}
    {manage && !review && <details><summary>Заменить рецензента</summary><Invite reviewers={eligible.filter(person=>person.id!==item.reviewerId)} onInvite={replace} replacement/></details>}
  </section>
}

const checkedContract = (article:Article, author:Article['authors'][number]) => !!author.contract && editorialOf(article).contracts[author.id]===author.contract.key

function Contracts({article, editable, commit}: {article:Article; editable:boolean; commit:Commit}) {
  const data = editorialOf(article)
  return <><h2>Согласия и договоры</h2>{article.authors.map(author=>{
    const checked = checkedContract(article,author)
    const uploaded = author.contract
    return <section className="subpanel" key={author.id}><h3>{authorName(author) || 'Автор'}</h3>
      <ul>{consentLabels.map((label,index)=><li key={label}>{label} — {author.consents[index]?'подтверждено':'ожидается'}</li>)}</ul>
      {uploaded && <Files title="Подписанный договор" files={[uploaded]}/>}
      <p>{checked?'Проверен редакцией':uploaded?'Ожидает ручной проверки':'Договор ещё не загружен'}</p>
      {editable && uploaded && <button onClick={()=>commit(checked?'Отметка о проверке снята':'Договор проверен вручную',{}, {
        contracts:{...data.contracts,[author.id]:checked?'':uploaded.key},
      })}>{checked?'Снять отметку о проверке':'Отметить как проверенный'}</button>}
    </section>
  })}</>
}

const outcomes:Outcome[] = ['Принята','На доработке','Отклонена']
const outcomeLabels:Record<Outcome,string> = {'Принята':'Принять статью','На доработке':'Вернуть на доработку','Отклонена':'Отклонить статью'}
const outcomeMessages:Record<Outcome,string> = {'Принята':'Статья принята.','На доработке':'Статья возвращена на доработку.','Отклонена':'Статья отклонена.'}

function Decisions({article, role, editable, commit}: {article:Article; role:'editor'|'chief'; editable:boolean; commit:Commit}) {
  const data = editorialOf(article)
  const previous = data.decision
  const pending = previous?.state==='pending'
  const screening = article.status==='Первичная проверка'
  const accepted = isAccepted(article)
  const revision = data.revision
  const received = !!article.revision && !!article.reply && (!revision || !!article.revisionSubmitted && article.revisionSubmitted>=revision.requested)
  const [outcome,setOutcome] = useState<Outcome>(previous?.outcome ?? (screening?'На доработке':'Принята'))
  const [note,setNote] = useState(previous?.note ?? '')
  const [due,setDue] = useState(previous?.due ?? '')
  const [extended,setExtended] = useState(revision?.due ?? '')
  const [feedback,setFeedback] = useState('')
  const [withdrawal,setWithdrawal] = useState('')
  const dueError = outcome==='На доработке' && due && due<dateToday()?'Выберите сегодняшнюю или будущую дату.':''
  const remarks = reviewRemarks(data)
  const submit = (event:FormEvent) => {
    event.preventDefault()
    if (dueError) return
    const deadline = outcome==='На доработке'?due || undefined:undefined
    if (screening && outcome==='На доработке') {
      const body = ['Запрошена техническая доработка.',revisionDeadline(deadline),note.trim()].filter(Boolean).join('\n')
      commit('Запрошена техническая доработка',{
        status:'На доработке',messages:[...article.messages,{sender:'Редакция',body}],
      },{revision:{requested:new Date().toISOString(),technical:true,due:deadline}})
      return
    }
    const keepsStatus = accepted || isFinal(article) || article.status==='На доработке'
    commit('Решение передано главному редактору',keepsStatus?{}:{status:'Ожидает решения'},{
      decision:{outcome,note:note.trim(),state:'pending',due:deadline},
    })
  }
  const approve = () => {
    if (!previous || !pending || role!=='chief') return
    const now = new Date().toISOString()
    const text = [outcomeMessages[previous.outcome],revisionDeadline(previous.due),previous.note,
      ...remarks.map(remark=>remark.location+' — '+remark.text)].filter(Boolean).join('\n')
    const status = previous.outcome==='Принята' && accepted ? article.status : previous.outcome
    commit('Решение утверждено',{status,messages:[...article.messages,{sender:'Редакция',body:text}]},{
      decision:undefined, accepted:previous.outcome==='Принята'?(accepted?data.accepted ?? now:now):undefined, withdrawal:undefined,
      revision:previous.outcome==='На доработке'?{requested:now,technical:false,due:previous.due}:undefined,
    })
  }
  return <><h2>Решение по статье</h2>
    {pending && previous && <section className="subpanel">
      <h3>Ожидает утверждения</h3><p><b>{outcomeLabels[previous.outcome]}</b></p>{previous.note && <p className="pre">{previous.note}</p>}
      {previous.due && <p>{revisionDeadline(previous.due)}</p>}
      {remarks.length>0 && <ul>{remarks.map((remark,index)=><li key={index}>{remark.location} — {remark.text}</li>)}</ul>}
      {role==='chief' && <><button className="primary" onClick={approve}>Утвердить и отправить автору</button>
        <Field label="Причина возврата решения" area value={feedback} onChange={setFeedback}/>
        <button onClick={()=>{commit('Решение возвращено на пересмотр',{}, {
          decision:{...previous,state:'returned',feedback:feedback.trim()},
        });setFeedback('')}}>Вернуть на пересмотр</button></>}
    </section>}
    {previous?.state==='returned' && <p className="inset">На пересмотре. {previous.feedback}</p>}
    {!pending && <form className="staff-form" onSubmit={submit}>
      <fieldset className="selector">
        <legend>Вариант решения</legend>
        <div className="inline">{outcomes.map(value=>
          <button key={value} type="button" className={value===outcome?'primary':undefined} aria-pressed={value===outcome}
            onClick={()=>setOutcome(value)}>{outcomeLabels[value]}</button>)}</div>
      </fieldset>
      <Field label="Обоснование для автора" area value={note} onChange={setNote} max={5000}/>
      {outcome==='На доработке' && <Field label="Срок доработки" type="date" value={due} onChange={setDue} error={dueError}/>}
      <button className="primary" disabled={!!dueError}>
        {screening&&outcome==='На доработке'?'Запросить техническую доработку':'Передать на утверждение'}
      </button>
    </form>}
    {article.status==='На доработке' && <section className="subpanel"><h3>Доработка автора</h3>
      {revision?.due && <p>{revisionDeadline(revision.due)}</p>}
      <p>{received?'Исправленная рукопись и ответ получены.':'Ожидаются исправленная рукопись и ответ.'}</p>
      {article.reply && <p className="pre">{article.reply}</p>}
      {editable && <button disabled={!received || pending} onClick={()=>commit('Доработка проверена',{
        status:revision?.technical?'Первичная проверка':'Ожидает решения',
      },{revision:undefined})}>Завершить проверку доработки</button>}
      {editable && revision?.due && <div className="staff-form">
        <Field label="Новый срок доработки" type="date" value={extended} onChange={setExtended}/>
        <button disabled={!extended || extended<=revision.due || extended<dateToday()} onClick={()=>commit('Срок доработки продлён',{
          messages:[...article.messages,{sender:'Редакция',body:'Срок продлён. '+revisionDeadline(extended)}],
        },{revision:{...revision,due:extended}})}>Продлить срок</button>
      </div>}
    </section>}
    {data.withdrawal && <p className="inset">Причина отзыва: {data.withdrawal}</p>}
    {editable && <details><summary>Отозвать статью</summary>
      <Field label="Причина отзыва" area value={withdrawal} onChange={setWithdrawal}/>
      <button onClick={()=>commit('Статья отозвана',{
        status:'Отозвана',messages:[...article.messages,{sender:'Редакция',body:['Статья отозвана.',withdrawal.trim()].filter(Boolean).join(' ')}],
      },{
        withdrawal:withdrawal.trim(),decision:undefined,
        messages:[...data.messages,...data.assignments.filter(item=>['Приглашён','Принял'].includes(item.status)).map(item=>({
          date:new Date().toISOString(),sender:'Редакция',body:'Статья снята с рассмотрения.',channel:item.id,
        }))],
      },withdrawal.trim())}>Подтвердить отзыв</button>
    </details>}
  </>
}

function publicationProblem(fields:Publication) {
  if (fields.doi && !/^10\.\d{4,9}\/\S+$/i.test(fields.doi)) return 'Проверьте формат DOI.'
  if (fields.url && !httpUrl.safeParse(fields.url).success) return 'Проверьте URL опубликованной статьи.'
  if (fields.firstPage || fields.lastPage) {
    if (![fields.firstPage,fields.lastPage].every(value=>/^\d+$/.test(value) && Number(value)>0) ||
      Number(fields.lastPage)<Number(fields.firstPage)) return 'Укажите диапазон страниц. Последняя страница должна быть не меньше первой.'
  }
  return ''
}

function Publishing({article, actor, journal, editable, commit}: {article:Article; actor:Person; journal:Journal; editable:boolean; commit:Commit}) {
  const data = editorialOf(article)
  const [fields,setFields] = useState(data.publication)
  const [error,setError] = useState('')
  const [xmlPreview,setXmlPreview] = useState(false)
  const contractsReady = article.authors.length>0 && article.authors.every(author=>author.consents.every(Boolean) && checkedContract(article,author))
  const preparation = article.status==='Подготовка к публикации'
  const editFields = editable && isAccepted(article)
  const issue = journal.issues.find(item=>item.id===fields.issueId)
  const setField = (key:keyof Publication,value:string) => setFields(current=>({...current,[key]:value}))
  const savePublication = (publish=false) => {
    const values = {...fields,doi:fields.doi.trim(),edn:fields.edn.trim(),url:fields.url.trim()}
    const problem = publicationProblem(values)
    const metadataReady = [0,1,2].every(step=>!Object.keys(validate(article,step)).length)
    if (problem || (publish && (!contractsReady || !issue || !metadataReady || !values.firstPage || !values.lastPage))) {
      setError(problem || 'Для публикации проверьте согласия, метаданные, выпуск и страницы.')
      return
    }
    setError('')
    commit(publish?'Статья опубликована':'Публикационные данные сохранены',publish?{
      status:'Опубликована',messages:[...article.messages,{sender:'Редакция',body:'Статья опубликована.'}],
    }:{},{publication:values})
  }
  if (!isAccepted(article)) return <><h2>Подготовка к публикации</h2><p>Раздел станет доступен после принятия статьи.</p></>
  const xml = articleXml(article,journal)
  return <><h2>Подготовка к публикации</h2>
    <p>{contractsReady?'Согласия получены, договоры проверены.':'Ожидаются согласия и ручная проверка договоров всех авторов.'}</p>
    {article.status==='Принята' && editable && <button className="primary" disabled={!contractsReady}
      onClick={()=>commit('Начата подготовка к публикации',{status:'Подготовка к публикации'})}>Перейти к подготовке</button>}
    {editFields ? <form className="staff-form" onSubmit={event=>{event.preventDefault();savePublication()}}>
      <div className="grid">
        <Select label="Выпуск" value={fields.issueId} onChange={value=>setField('issueId',value)}
          choices={journal.issues.map(item=>({value:item.id,label:issueName(item)}))} placeholder="Выберите выпуск"/>
        <Field label="DOI" value={fields.doi} onChange={value=>setField('doi',value)}/>
        <Field label="EDN" value={fields.edn} onChange={value=>setField('edn',value)}/>
        <Field label="URL опубликованной статьи" value={fields.url} onChange={value=>setField('url',value)}/>
        <Field label="Первая страница" value={fields.firstPage} onChange={value=>setField('firstPage',value)} type="number"/>
        <Field label="Последняя страница" value={fields.lastPage} onChange={value=>setField('lastPage',value)} type="number"/>
      </div>
      {journal.issues.length===0 && <p className="muted">Выпуски добавляет администратор.</p>}
      {issue && <p>Дата выпуска: {formatDate(issue.date)}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="inline"><button>Сохранить публикационные данные</button>
        {preparation && <button className="primary" type="button" onClick={()=>savePublication(true)}>Зафиксировать публикацию</button>}</div>
    </form> : <dl className="grid record-list">
      <div><dt>Выпуск</dt><dd>{issue?issueName(issue):'—'}</dd></div><div><dt>DOI</dt><dd>{fields.doi || '—'}</dd></div>
      <div><dt>EDN</dt><dd>{fields.edn || '—'}</dd></div><div><dt>Страницы</dt><dd>{fields.firstPage}–{fields.lastPage}</dd></div>
    </dl>}
    <div className="inline actions"><button onClick={()=>setXmlPreview(value=>!value)}>{xmlPreview?'Скрыть XML':'Предпросмотр XML'}</button>
      <button onClick={()=>downloadExport(actor,journal,'JATS',articleCode(article),[[articleCode(article)+'.xml',xml]])}>Скачать XML</button></div>
    {xmlPreview && <pre className="xml-preview">{xml}</pre>}
  </>
}

function updateJournal(actor:Person, journal:Journal, action:string, target:string, changes:Partial<Journal>) {
  store.dispatch(replaceJournal({...journal,...changes,events:[...journal.events,eventFor(actor,action,target)]}))
}

function downloadExport(actor:Person, journal:Journal, profile:string, target:string, files:[string,string][]) {
  const xmlOk = files.every(([,xml])=>!new DOMParser().parseFromString(xml,'application/xml').querySelector('parsererror'))
  if (!files.length || !xmlOk) return 'XML не сформирован. Проверьте метаданные.'
  const name = files.length===1 ? files[0][0] : 'jats-'+target.replace(/[^a-z0-9-]/gi,'-')+'.zip'
  const blob = files.length===1 ? new Blob([files[0][1]],{type:'application/xml;charset=utf-8'}) : AuthorDocuments.archive(files)
  const result = 'Файл сформирован локально'
  updateJournal(actor,journal,'Сформирован файл '+profile,target,{
    exports:[...journal.exports,{date:new Date().toISOString(),actor:actor.name,target,profile,result}],
  })
  download(blob,name)
  return result
}

function AdminWorkspace({actor, articles, journal}: {actor:Person; articles:Article[]; journal:Journal}) {
  const [tab,setTab] = useState('Пользователи')
  const [notice,setNotice] = useState('')
  const [error,setError] = useState('')
  const saveJournal = (action:string,target:string,changes:Partial<Journal>) => {
    try {
      updateJournal(actor,journal,action,target,changes)
      setNotice(action);setError('')
    } catch (reason) {
      setNotice('');setError(description(reason))
    }
  }
  return <section className="panel">
    <Tabs label="Разделы администратора" items={['Пользователи','Журнал и выпуски','Экспорт','Журнал действий','Резервная копия']}
      value={tab} onChange={value=>{setTab(value);setNotice('');setError('')}}/>
    <div className="article-content">
      {tab==='Пользователи' && <People actor={actor} articles={articles} journal={journal} save={saveJournal}/>}
      {tab==='Журнал и выпуски' && <JournalForm journal={journal} save={saveJournal}/>}
      {tab==='Экспорт' && <Exports actor={actor} articles={articles} journal={journal}/>}
      {tab==='Журнал действий' && <Audit events={readEvents(articles,journal)}/>}
      {tab==='Резервная копия' && <><h2>Резервная копия</h2>
        <p>Можно скачать данные из текущего браузера в JSON. Прикреплённые файлы хранятся отдельно.</p>
        <button className="primary" onClick={()=>{
          const now = new Date().toISOString()
          const snapshot = {version:1,createdAt:now,articles,journal}
          download(new Blob([JSON.stringify(snapshot,null,2)],{type:'application/json;charset=utf-8'}),'sait-ifz-'+now.slice(0,10)+'.json')
          saveJournal('Выгружена копия данных','Журнал',{})
        }}>Скачать данные (JSON)</button>
      </>}
      {notice && <p className="inset" role="status">{notice}</p>}
      {error && <p className="error" role="alert">{error}</p>}
    </div>
  </section>
}

type SaveJournal = (action:string,target:string,changes:Partial<Journal>)=>void

function People({actor, articles, journal, save}: {actor:Person; articles:Article[]; journal:Journal; save:SaveJournal}) {
  const [search,setSearch] = useState('')
  const [role,setRole] = useState('')
  const [editing,setEditing] = useState<string|null>(null)
  const current = journal.people.find(person=>person.id===editing)
  const shown = journal.people.filter(person=>(!role || person.roles.includes(role as Role)) &&
    (person.name+' '+person.email).toLowerCase().includes(search.trim().toLowerCase()))
  const canRemoveRole = (person:Person, selected:Role[]) => {
    if (person.id===actor.id && !selected.includes('admin')) return 'У текущего администратора должна остаться роль администратора.'
    if (person.id==='self' && !selected.includes('author')) return 'У владельца кабинета должна остаться роль автора.'
    const inProgress = articles.filter(article=>!isFinal(article)).map(editorialOf)
    if (!selected.includes('editor') && inProgress.some(data=>data.editorId===person.id)) return 'У сотрудника есть активные статьи. Сначала переназначьте их.'
    if (!selected.includes('reviewer') && inProgress.some(data=>data.assignments.some(item=>item.reviewerId===person.id && ['Приглашён','Принял'].includes(item.status)))) return 'У рецензента есть действующие назначения.'
    return ''
  }
  return <><div className="inline spread"><h2>Пользователи</h2><button className="primary" onClick={()=>setEditing('')}>Добавить пользователя</button></div>
    {editing!==null && <PersonForm key={editing} person={current} people={journal.people} close={()=>setEditing(null)}
      change={person=>{
        const problem = current?canRemoveRole(current,person.roles):''
        if (problem) return problem
        save(current?'Пользователь обновлён':'Пользователь добавлен',person.name,{people:current?
          journal.people.map(item=>item.id===person.id?person:item):[...journal.people,person]})
        setEditing(null)
        return ''
      }}
      remove={current && current.id!==actor.id && current.id!=='self' ? ()=>{
        const problem = canRemoveRole(current,[])
        if (problem) return problem
        save('Пользователь удалён',current.name,{people:journal.people.filter(item=>item.id!==current.id)})
        setEditing(null)
        return ''
      }:undefined}/>}
    <div className="grid staff-filters"><Field label="Поиск по имени или email" value={search} onChange={setSearch} type="search"/>
      <Select label="Роль" value={role} onChange={setRole} choices={Object.entries(roles).map(([value,label])=>({value,label}))} placeholder="Все роли"/></div>
    {shown.length ? <div className="table-scroll"><table><thead><tr><th>Имя</th><th>Email</th><th>Роли</th><th>Действия</th></tr></thead>
      <tbody>{shown.map(person=><tr key={person.id}><td>{person.name}</td><td>{person.email || '—'}</td>
        <td>{person.roles.map(value=>roles[value]).join(', ')}</td>
        <td><button onClick={()=>setEditing(person.id)} aria-label={'Изменить пользователя '+person.name}>Изменить</button></td>
      </tr>)}</tbody></table></div>:<p className="muted">Пользователи не найдены.</p>}
  </>
}

function PersonForm({person, people, close, change, remove}: {
  person?:Person; people:Person[]; close:()=>void; change:(value:Person)=>string; remove?:()=>string
}) {
  const [name,setName] = useState(person?.name ?? '')
  const [email,setEmail] = useState(person?.email ?? '')
  const [selected,setSelected] = useState<Role[]>(person?.roles ?? [])
  const [error,setError] = useState('')
  const [confirm,setConfirm] = useState(false)
  return <form className="subpanel" noValidate onSubmit={event=>{
    event.preventDefault()
    const address = email.trim().toLowerCase()
    if (!name.trim() || !selected.length || (address || person?.id!=='self') && !z.email().safeParse(address).success) {
      setError('Укажите имя, действующий email и хотя бы одну роль.')
      return
    }
    if (address && people.some(item=>item.id!==person?.id && item.email.toLowerCase()===address)) {
      setError('Пользователь с таким email уже есть.')
      return
    }
    setError(change({id:person?.id ?? crypto.randomUUID(),name:name.trim(),email:address,roles:selected}))
  }}>
    <h3>{person?'Изменить пользователя':'Новый пользователь'}</h3>
    <div className="grid"><Field label="Имя" value={name} onChange={setName} required/>
      <Field label="Email" value={email} onChange={setEmail} type="email" required={person?.id!=='self'}/></div>
    <fieldset className="selector"><legend>Роли</legend><div className="inline">
      {(Object.keys(roles) as Role[]).map(role=><label className="choice" key={role}>
        <input type="checkbox" checked={selected.includes(role)} onChange={event=>setSelected(event.target.checked?[...selected,role]:selected.filter(value=>value!==role))}/>{roles[role]}
      </label>)}</div></fieldset>
    {error && <p className="error" role="alert">{error}</p>}
    <div className="inline actions"><button className="primary">Сохранить пользователя</button><button type="button" onClick={close}>Отмена</button>
      {remove && (confirm?<button type="button" onClick={()=>setError(remove())}>Подтвердить удаление</button>
        :<button type="button" onClick={()=>setConfirm(true)}>Удалить пользователя</button>)}</div>
  </form>
}

const journalFields = [['titleRu','Название журнала на русском'],['titleEn','Название журнала на английском'],
  ['issn','ISSN'],['eissn','eISSN'],['jats','Версия JATS'],['license','Лицензия']] as const

function JournalForm({journal, save}: {journal:Journal; save:SaveJournal}) {
  const [settings,setSettings] = useState<JournalSettings>(journal.settings)
  const [problem,setProblem] = useState('')
  const [editing,setEditing] = useState<string|null>(null)
  const submit = (event:FormEvent) => {
    event.preventDefault()
    const cleaned = {...settings,titleRu:settings.titleRu.trim(),titleEn:settings.titleEn.trim(),issn:settings.issn.trim().toUpperCase(),eissn:settings.eissn.trim().toUpperCase(),
      jats:settings.jats.trim(),license:settings.license.trim()}
    if (!cleaned.titleRu || !cleaned.titleEn || !cleaned.license || !/^\d+\.\d+$/.test(cleaned.jats) ||
      !validIssn(cleaned.issn) || cleaned.eissn && !validIssn(cleaned.eissn)) {
      setProblem('Проверьте названия, лицензию, версию JATS и контрольную цифру ISSN.')
      return
    }
    save('Настройки журнала сохранены','Журнал',{settings:cleaned})
  }
  const issue = journal.issues.find(item=>item.id===editing)
  return <><h2>Настройки журнала</h2><form className="staff-form" onSubmit={submit}>
    <div className="grid">{journalFields.map(([key,label])=><Field key={key} label={label} value={settings[key]}
      required={key!=='eissn'} onChange={value=>setSettings(current=>({...current,[key]:value}))}/>)}</div>
    {problem && <p className="error" role="alert">{problem}</p>}<button className="primary">Сохранить настройки журнала</button></form>
    <div className="inline spread staff-section"><h2>Выпуски</h2><button type="button" onClick={()=>setEditing('')}>Добавить выпуск</button></div>
    {editing!==null && <IssueForm key={editing} issue={issue} issues={journal.issues} cancel={()=>setEditing(null)} save={value=>{
      save(issue?'Выпуск обновлён':'Выпуск добавлен',issueName(value),{issues:issue?
        journal.issues.map(item=>item.id===value.id?value:item):[...journal.issues,value]})
      setEditing(null)
    }}/>}
    {journal.issues.length ? <ul className="editorial-list">{journal.issues.map(item=><li key={item.id} className="inline spread">
      <span>{issueName(item)} · {formatDate(item.date)}</span><button onClick={()=>setEditing(item.id)}>Изменить выпуск</button></li>)}</ul>
      : <p className="muted">Выпусков пока нет.</p>}
  </>
}

function IssueForm({issue, issues, cancel, save}: {issue?:Issue; issues:Issue[]; cancel:()=>void; save:(issue:Issue)=>void}) {
  const [details,setDetails] = useState(issue ?? {id:'',volume:'',number:'',date:''})
  const [error,setError] = useState('')
  const labels = [['volume','Том'],['number','Номер'],['date','Дата выпуска']] as const
  return <form className="subpanel" onSubmit={event=>{
    event.preventDefault()
    const value = {...details,volume:details.volume.trim(),number:details.number.trim()}
    if (!value.volume || !value.number || !value.date) { setError('Заполните том, номер и дату.'); return }
    if (issues.some(item=>item.id!==value.id && item.volume===value.volume && item.number===value.number && item.date.slice(0,4)===value.date.slice(0,4))) {
      setError('Выпуск с таким томом и номером за этот год уже есть.')
      return
    }
    save({...value,id:value.id || crypto.randomUUID()})
  }}>
    <div className="grid">{labels.map(([key,label])=><Field key={key} label={label} value={details[key]} required type={key==='date'?'date':'text'}
      onChange={value=>setDetails(current=>({...current,[key]:value}))}/>)}</div>
    {error && <p className="error" role="alert">{error}</p>}<div className="inline"><button className="primary">Сохранить выпуск</button>
      <button type="button" onClick={cancel}>Отмена</button></div>
  </form>
}

function Exports({actor, articles, journal}: {actor:Person; articles:Article[]; journal:Journal}) {
  const [scope,setScope] = useState('Статья')
  const [profile,setProfile] = useState('JATS')
  const [selected,setSelected] = useState('')
  const [notice,setNotice] = useState('')
  const [preview,setPreview] = useState(false)
  const published = articles.filter(article=>article.status==='Опубликована')
  const issue = journal.issues.find(item=>item.id===selected)
  const sources = scope==='Статья'?published.filter(article=>article.id===selected)
    :published.filter(article=>editorialOf(article).publication.issueId===selected)
  const target = scope==='Выпуск' && issue?issueName(issue):sources[0]?articleCode(sources[0]):''
  const prepared = sources.map((article):[string,string]=>[articleCode(article)+'.xml',articleXml(article,journal)])
  const crossrefMissing = profile==='Crossref' && sources.some(article=>{const publication=editorialOf(article).publication;return !publication.doi || !publication.url})
  const choose = (value:string) => {setSelected(value);setNotice('');setPreview(false)}
  const check = () => {
    if (!sources.length) return
    let result = crossrefMissing?'Заполните DOI и URL публикации для выбранных статей.':'Проверка по схеме получателя станет доступна после подключения интеграции.'
    try {
      if (profile==='JATS') result = downloadExport(actor,journal,profile,target,prepared)
      else updateJournal(actor,journal,'Проверены данные для '+profile,target,{
        exports:[...journal.exports,{date:new Date().toISOString(),actor:actor.name,target,profile,result}],
      })
    } catch (error) { result = description(error) }
    setNotice(result)
  }
  return <><h2>Экспорт метаданных</h2>
    <div className="grid">
      <Select label="Что выгрузить" value={scope} choices={options(['Статья','Выпуск'])} onChange={value=>{setScope(value);choose('')}}/>
      <Select label={scope} value={selected} choices={scope==='Статья'?published.map(article=>({value:article.id,label:articleName(article)})):
        journal.issues.map(item=>({value:item.id,label:issueName(item)}))} onChange={choose} placeholder="Выберите"/>
      <Select label="Профиль экспорта" value={profile} choices={options(['JATS','Crossref','ИС «Метафора»','РНЖ','РИНЦ / eLIBRARY'])}
        onChange={value=>{setProfile(value);setNotice('');setPreview(false)}}/>
    </div>
    {sources.length===0 && <p className="muted">{selected?'В выпуске пока нет опубликованных статей.':'Выберите опубликованную статью или выпуск.'}</p>}
    <div className="inline"><button disabled={!sources.length} onClick={()=>setPreview(value=>!value)}>{preview?'Скрыть данные':'Предпросмотр'}</button>
      <button className="primary" disabled={!sources.length} onClick={check}>{profile==='JATS'?'Скачать '+(scope==='Выпуск'?'ZIP':'XML'):'Проверить данные'}</button></div>
    {notice && <p className="inset" role="status">{notice}</p>}
    {preview && <div className="staff-section">{sources.map((article,index)=><details key={article.id}>
      <summary>{articleName(article)}</summary>
      {profile==='JATS'?<pre className="xml-preview">{prepared[index][1]}</pre>:<dl className="record-list">
        <dt>Авторский состав</dt><dd>{article.authors.map(authorName).join(', ')}</dd>
        <dt>DOI</dt><dd>{editorialOf(article).publication.doi || '—'}</dd>
        <dt>URL</dt><dd>{editorialOf(article).publication.url || '—'}</dd>
      </dl>}</details>)}</div>}
    <h3 className="staff-section">История экспорта</h3>
    {journal.exports.length ? <div className="table-scroll"><table><thead><tr><th>Дата</th><th>Сотрудник</th><th>Объект</th><th>Профиль</th><th>Результат</th></tr></thead>
      <tbody>{[...journal.exports].reverse().map((entry,index)=><tr key={entry.date+index}>
        <td>{new Date(entry.date).toLocaleString('ru-RU')}</td><td>{entry.actor}</td><td>{entry.target}</td><td>{entry.profile}</td><td>{entry.result}</td>
      </tr>)}</tbody></table></div>:<p className="muted">Выгрузок пока нет.</p>}
  </>
}
