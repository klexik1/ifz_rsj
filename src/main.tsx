import { Fragment, lazy, Suspense, useId as ReactId, useState, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Provider, useDispatch, useSelector } from 'react-redux'
import { HashRouter, Link, NavLink, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import {
  articleStatuses, attach, classificationCodes, classifierKeys, classifiers, consentDescriptions, consentLabels, directory, download, emptyAuthorProfile, fromProfile, httpUrl,
  kinds, loadAuthorProfile, newAffiliation, newArticle, newAuthor, openAttachment, save, saveAuthorProfile,
  store, topics, validate, validateAuthor, validateClassifiers, type Article, type Attachment, type Author, type AuthorProfile, type State,
} from './data'
import { AuthorDocuments } from './documents'
import { articleCode as code, articleXml, authorName as names, formatDate as date, isAccepted, isFinal, revisionDeadline, roles } from './editorial-data'
import { Field } from './ui'
import './style.css'

const steps = ['О статье', 'Авторы', 'Литература', 'Материалы', 'Согласия', 'Предпросмотр']
const errorText = (error: unknown) => error instanceof Error ? error.message : 'Не удалось выполнить действие.'
const StaffWorkspace = lazy(async()=>({default:(await import('./editorial')).StaffWorkspace}))

function Upload({label, value, onChange, accept, multiple, required, hint, error}: {
  label:string; value:Attachment[]; onChange:(files:Attachment[])=>void; accept?:string; multiple?:boolean;
  required?:boolean; hint?:string; error?:string
}) {
  const [problem, setProblem] = useState('')
  const [loading, setLoading] = useState(false)
  const id = ReactId()
  return <div className="upload">
    <label htmlFor={id}>{label}{required ? ' *' : ''}</label>
    {hint && <small className="muted">{hint}</small>}
    <input type="file" id={id} accept={accept} multiple={multiple} disabled={loading} aria-required={!!required} aria-invalid={!!error} onChange={async e=>{
      const input = e.currentTarget
      const selected = Array.from(input.files || [])
      input.value = ''
      if (!selected.length) return
      setProblem('')
      setLoading(true)
      try {
        if (accept && selected.some(file => !accept.split(',').some(ext => file.name.toLowerCase().endsWith(ext)))) throw new Error('Выберите файл одного из указанных форматов.')
        const files = await Promise.all(selected.map(attach))
        onChange(multiple ? [...value,...files] : files)
      } catch (e) { setProblem(errorText(e)) }
      finally { setLoading(false) }
    }}/>
    {loading && <small role="status">Сохраняем файл…</small>}
    {value.map(file=><div className="file-row" key={file.key}>
      <button className="text-button" type="button" onClick={()=>openAttachment(file).catch(e=>setProblem(errorText(e)))}>{file.name}</button>
      <button type="button" onClick={()=>onChange(value.filter(item=>item.key!==file.key))} aria-label={'Убрать ' + file.name}>Убрать</button>
    </div>)}
    {(problem || error) && <small className="error" role="alert">{problem || error}</small>}
  </div>
}

function Dashboard() {
  const articles = useSelector((state:State)=>state.articles)
  const [filter, setFilter] = useState('Все')
  const [search, setSearch] = useState('')
  const shown = articles.filter(a=>(filter==='Все'||a.status===filter) && (a.title+' '+code(a)).toLowerCase().includes(search.trim().toLowerCase()))
  const statuses = ['Все',...articleStatuses.filter(status=>['Черновик','Подана','На доработке','Принята'].includes(status) || articles.some(article=>article.status===status))]
  return <>
    <div className="page-title"><div><h1>Мои статьи</h1><p className="muted">Черновики, поданные рукописи и решения редакции.</p></div><Link className="button primary" to="/new">Подать статью</Link></div>
    <div className="panel">
      <div className="tabs" aria-label="Фильтр по статусу">{statuses.map(x=><button key={x} aria-pressed={filter===x} onClick={()=>setFilter(x)}>{x==='Черновик'?'Черновики':x} <span>{articles.filter(a=>x==='Все'||a.status===x).length}</span></button>)}</div>
      <div className="search"><Field label="Поиск по названию или номеру" value={search} onChange={setSearch} type="search"/></div>
      {shown.length ? <ul className="article-list">{shown.map(a=><li key={a.id}><div><small className="muted">{code(a)} · {date(a.updated)}</small><Link className="article-name" to={a.status==='Черновик'?'/edit/'+a.id:'/article/'+a.id}>{a.title || 'Черновик без названия'}</Link></div><span className="status">{a.status}</span></li>)}</ul> : <p className="empty">По выбранным условиям статей нет.</p>}
    </div>
  </>
}

function DirectoryPicker({onAdd, used}: {onAdd:(a:Author)=>void; used:string[]}) {
  const [search, setSearch] = useState('')
  const {data = []} = directory.useSearchQuery(search, {skip:search.trim().length<2})
  const matches = data.filter(profile=>!used.includes(profile.id))
  return <details className="directory"><summary>Найти зарегистрированного автора</summary>
    <Field label="Имя или фамилия" value={search} onChange={setSearch} hint="Введите от 2 букв. Например, Волкова."/>
    {search.trim().length>=2 && (matches.length ? <ul className="matches">{matches.map(p=><li key={p.id}><div><b>{p.surname} {p.given}</b><small>{p.organization}</small></div><button type="button" onClick={()=>{onAdd(fromProfile(p));setSearch('')}}>Добавить</button></li>)}</ul> : <p className="muted">Подходящих профилей нет. Добавьте автора вручную.</p>)}
  </details>
}
const nameFields = [
  ['surname','Фамилия'],['given','Имя'],['patronymic','Отчество'],
] as const
const professionalFields = [['position','Должность'],['degree','Учёная степень'],['title','Учёное звание']] as const
const affFields = [['organization','Организация на русском'],['organizationEn','Организация на английском'],['city','Город'],['country','Страна'],['ror','ROR']] as const

function AuthorFields({author, prefix, errors, update, correspondence, children}: {
  author:AuthorProfile; prefix:string; errors:Record<string,string>; update:(fields:Partial<AuthorProfile>)=>void
  correspondence?:{checked:boolean; choose:()=>void}; children?:ReactNode
}) {
  const required = correspondence !== undefined
  return <>
    <div className="grid author-name">{nameFields.map(([key,label])=><Field key={key} label={label} value={author[key]} onChange={value=>update({[key]:value})} required={required && key!=='patronymic'} error={errors[prefix+'-'+key]}/>)}</div>
    <div className="author-contact">
      {correspondence && <label className="choice"><input type="radio" name="corresponding" checked={correspondence.checked} onChange={correspondence.choose}/> Корреспондирующий автор</label>}
      <div className="grid">
        <Field label="Email" type="email" value={author.email} onChange={email=>update({email})} required={correspondence?.checked} error={errors[prefix+'-email']}/>
        <Field label="ORCID" value={author.orcid} onChange={orcid=>update({orcid})} error={errors[prefix+'-orcid']}/>
      </div>
    </div>
    <div className="author-organizations">
      <h4>Аффилиации</h4>
      {author.affiliations.map((aff,i)=><div className="affiliation" key={i}>
        <div className="grid">{affFields.map(([key,label])=><Field key={key} label={label} value={aff[key]} required={required && key!=='ror'} onChange={value=>update({affiliations:author.affiliations.map((x,j)=>j===i?{...x,[key]:value}:x)})} error={errors[prefix+'-aff-'+i+'-'+key]}/>)}</div>
        {author.affiliations.length>1 && <button type="button" onClick={()=>update({affiliations:author.affiliations.filter((_,j)=>i!==j)})}>Убрать организацию</button>}
      </div>)}
      <button type="button" onClick={()=>update({affiliations:[...author.affiliations,newAffiliation()]})}>Добавить организацию</button>
    </div>
    <div className="grid author-professional">
      {professionalFields.map(([key,label])=><Field key={key} label={label} value={author[key]} onChange={value=>update({[key]:value})}/>)}
      {children}
    </div>
  </>
}

function AuthorProfilePage() {
  const [profile,setProfile] = useState(()=>loadAuthorProfile() ?? emptyAuthorProfile())
  const [errors,setErrors] = useState<Record<string,string>>({})
  const [saved,setSaved] = useState(false)
  const [problem,setProblem] = useState('')
  const update = (fields:Partial<AuthorProfile>) => {
    setProfile(current=>({...current,...fields}))
    setSaved(false)
  }
  return <>
    <div className="page-title"><div><h1>Профиль автора</h1><p className="muted">Эти данные подставляются на шаге «Авторы» при создании статьи.</p></div></div>
    <form className="panel article-content profile-panel" noValidate onSubmit={event=>{
      event.preventDefault()
      const issues = validateAuthor(profile,'profile')
      setErrors(issues)
      setProblem('')
      if (Object.keys(issues).length) return
      try {
        saveAuthorProfile(profile)
        setSaved(true)
      } catch {
        setProblem('Не удалось сохранить профиль в браузере.')
      }
    }}>
      <AuthorFields author={profile} prefix="profile" errors={errors} update={update}/>
      <div className="inline actions">
        <button type="submit" className="primary">Сохранить профиль</button>
        {saved && <small role="status">Профиль сохранён.</small>}
        {Object.keys(errors).length>0 && <small className="error" role="alert">Проверьте отмеченные поля.</small>}
        {problem && <small className="error" role="alert">{problem}</small>}
      </div>
    </form>
  </>
}

function AuthorCard({a, index, count, corresponding, errors, update, choose, remove}:{
  a:Author; index:number; count:number; corresponding:boolean; errors:Record<string,string>;
  update:(patch:Partial<Author>)=>void; choose:()=>void; remove:()=>void
}) {
  const heading = ReactId()
  return <section className="author-card" aria-labelledby={heading}>
    <div className="author-card-header">
      <h3 id={heading}>{index+1}. {names(a) || 'Автор'}</h3>
      {count>1 && <button className="author-remove" type="button" onClick={remove}>Убрать автора</button>}
    </div>
    <div className="author-card-body">
      {a.profileId && <small className="muted">Из профиля. Правки применяются к этой статье.</small>}
      <AuthorFields author={a} prefix={'author-'+index} errors={errors} update={update} correspondence={{checked:corresponding,choose}}>
        <Field label="Вклад в статью" value={a.contribution} onChange={contribution=>update({contribution})}/>
      </AuthorFields>
    </div>
  </section>
}

function Agreements({author, active, onChange}: {author:Author; active:boolean; onChange:(index:number,value:boolean)=>void}) {
  return <div className="subpanel">
    <h3>{names(author) || 'Автор'}</h3>
    {active ? consentLabels.map((label,index)=><div key={label} className="agreement"><label className="choice"><input type="checkbox" checked={author.consents[index]} onChange={e=>onChange(index,e.target.checked)}/>{label} *</label><details><summary>Текст</summary><p>{consentDescriptions[index]}</p></details></div>) : <p className="muted">Ожидается отдельное подтверждение этого соавтора.</p>}
  </div>
}

function Summary({a, jump}: {a:Article; jump?:(step:number)=>void}) {
  const codes = classificationCodes(a)
  const url = httpUrl.safeParse(a.url.trim()).success ? a.url.trim() : ''
  const box = (title:string, index:number, content:ReactNode) => <section className="summary-box"><div className="inline spread"><h3>{title}</h3>{jump && <button type="button" onClick={()=>jump(index)}>Изменить</button>}</div>{content}</section>
  return <>
    {box('О статье', 0, <><p className="muted">{[a.kind,a.topic].filter(Boolean).join(' · ')}</p><b>{a.title || 'Без названия'}</b><p lang="en">{a.titleEn}</p><dl><dt>Аннотация</dt><dd>{a.abstract || '—'}</dd><dt>Abstract</dt><dd lang="en">{a.abstractEn || '—'}</dd><dt>Ключевые слова / Keywords</dt><dd>{a.keywords || '—'} / {a.keywordsEn || '—'}</dd>
      {classifierKeys.filter(key=>codes[key]).map(key=><Fragment key={key}><dt>{classifiers[key].label}</dt><dd>{codes[key]}</dd></Fragment>)}
      {a.funding && <><dt>Финансирование</dt><dd>{a.funding==='yes'? [a.funder,a.grant].filter(Boolean).join(' · '):'Нет'}</dd></>}{a.acknowledgements && <><dt>Благодарности</dt><dd>{a.acknowledgements}</dd></>}</dl></>)}
    {box('Авторы', 1, <ol>{a.authors.map(author=><li key={author.id}><b>{names(author) || 'Без имени'}</b>{author.id===a.corresponding && ' · корреспондирующий автор'}<small>{author.affiliations.map(x=>[x.organization,x.city,x.country].filter(Boolean).join(', ')).filter(Boolean).join(' · ')}</small>{author.orcid && <small>ORCID {author.orcid}</small>}</li>)}</ol>)}
    {box('Литература', 2, <div className="grid"><div><b>На русском</b><p className="pre">{a.references || '—'}</p></div><div lang="en"><b>In English</b><p className="pre">{a.referencesEn || '—'}</p></div></div>)}
    {box('Материалы',3,<><p>Рукопись: {a.source==='link' ? url ? <a href={url} target="_blank" rel="noreferrer">{url}</a> : '—' : a.manuscript?.name || '—'}</p><p>Рисунки: {a.figures.map(f=>f.name).join(', ') || '—'}</p><p>Каталоги: {a.catalogs.map(f=>f.name).join(', ') || '—'}</p>{a.extras.length>0 && <p>Приложения: {a.extras.map(f=>f.name).join(', ')}</p>}{a.comment && <p className="pre">Комментарий редакции: {a.comment}</p>}</>)}
    {jump && box('Согласия',4,<ul>{a.authors.map(author=><li key={author.id}>{names(author) || 'Автор'} — {author.consents.every(Boolean)?'подтверждены':'ожидаются'}</li>)}</ul>)}
  </>
}

function Wizard({initial}: {initial:Article}) {
  const route = useLocation()
  const [a,set] = useState(initial)
  const [step,setStep] = useState<number>(route.state?.step ?? 0)
  const [issues,setIssues] = useState<Record<string,string>>({})
  const [notice,setNotice] = useState(route.state?.step !== undefined ? 'Черновик сохранён.' : '')
  const dispatch = useDispatch()
  const navigate = useNavigate()
  const stored = useSelector((state:State)=>state.articles.find(article=>article.id===initial.id))
  const [reply,setReply] = useState('')
  const patch = (fields:Partial<Article>) => set(current=>({...current,...fields}))
  const authorUpdate = (id:string, fields:Partial<Author>) => set(current=>({...current,authors:current.authors.map(author=>author.id===id?{...author,...fields}:author)}))
  const add = (author:Author) => set(current=>({...current,authors:[...current.authors,author]}))
  const go = (i:number, errors:Record<string,string> = {}) => {
    setIssues(errors); setNotice(''); setStep(i)
    window.scrollTo(0,0)
  }
  const next = () => {
    const errors = validate(a,step)
    if (Object.keys(errors).length) { setIssues(errors); return }
    if (step===0) patch(classificationCodes(a))
    go(step+1)
  }
  const persist = (submit = false) => {
    const codes = classificationCodes(a)
    if (submit) {
      for (let index=0; index<5; index++) {
        const errors = validate(a,index)
        if (Object.keys(errors).length) { go(index,errors); return }
      }
    } else {
      const classifierErrors = validateClassifiers(codes)
      if (Object.keys(classifierErrors).length) { go(0,classifierErrors); return }
    }
    const now = new Date().toISOString()
    const latest = store.getState().articles.find(article=>article.id===a.id)
    const draft = {...a,...codes,messages:latest?.messages ?? a.messages,editorial:latest?.editorial ?? a.editorial,updated:now}
    try {
      dispatch(save(submit ? {...draft,status:'Подана',submitted:now} : draft))
      if (submit) navigate('/article/'+a.id, {state:{submitted:true}})
      else { patch(codes); setNotice('Черновик сохранён.'); if (route.pathname==='/new') navigate('/edit/'+a.id, {replace:true,state:{step}}) }
    } catch (error) { setNotice(errorText(error)) }
  }
  const field = (key: keyof Pick<Article,'title'|'titleEn'|'abstract'|'abstractEn'|'keywords'|'keywordsEn'|'kind'|'topic'|'vak'|'udc'|'grnti'|'funder'|'grant'|'acknowledgements'|'references'|'referencesEn'|'url'|'comment'>, label:string,
    options:Partial<Pick<Parameters<typeof Field>[0],'required'|'area'|'max'|'options'|'suggestions'|'hint'|'type'>>={}) =>
    <Field label={label} value={a[key]} onChange={value=>patch({[key]:value})} error={issues[key]} {...options}/>
  return <>
    <Link className="back" to="/">Мои статьи</Link>
    <div className="page-title"><div><h1>{initial.title?'Черновик статьи':'Новая статья'}</h1><p className="muted">Шаг {step+1} из {steps.length}</p></div><button onClick={()=>persist()}>Сохранить черновик</button></div>
    {stored && (stored.messages.length>0 || stored.editorial?.editorId) && <details>
      <summary>Переписка с редакцией</summary>
      {stored.messages.map((entry,index)=><div className="inset" key={index}><b>{entry.sender}</b><p className="pre">{entry.body}</p></div>)}
      <Field label="Сообщение редакции" value={reply} onChange={setReply} area max={5000}/>
      <button className="primary" disabled={!reply.trim()} onClick={()=>{
        const current = store.getState().articles.find(article=>article.id===stored.id)
        if (!current || !reply.trim()) return
        dispatch(save({...current,messages:[...current.messages,{sender:'Автор',body:reply.trim()}]}))
        setReply('')
      }}>Отправить сообщение</button>
    </details>}
    <div className="wizard">
      <nav className="steps" aria-label="Этапы подачи">{steps.map((label,i)=><button key={label} type="button" aria-current={i===step?'step':undefined} onClick={()=>go(i)}><span>{i+1}</span>{label}</button>)}</nav>
      <div className="panel wizard-panel">
        <h2>{steps[step]}</h2>
        {step<5 && <p className="muted">Поля со звёздочкой обязательны.</p>}
        {step===0 && <>
          <div className="grid">{field('kind','Тип статьи',{required:true,options:kinds})}{field('topic','Тема статьи',{required:true,options:topics})}</div>
          <div className="grid">{field('title','Название на русском',{required:true,max:500})}{field('titleEn','Название на английском',{required:true,max:500})}{field('abstract','Аннотация на русском',{required:true,area:true,max:3000})}{field('abstractEn','Аннотация на английском',{required:true,area:true,max:3000})}{field('keywords','Ключевые слова на русском',{required:true,hint:'Укажите через запятую.'})}{field('keywordsEn','Ключевые слова на английском',{required:true,hint:'Число слов должно совпадать.'})}</div>
          <div className="article-metadata">
            <div className="grid">{classifierKeys.map(key=><Fragment key={key}>{field(key,classifiers[key].label,{suggestions:classifiers[key].examples})}</Fragment>)}</div>
            <label className="field">Финансирование<select value={a.funding} onChange={e=>patch({funding:e.target.value})}><option value="">Не указано</option><option value="none">Финансирования не было</option><option value="yes">Было финансирование</option></select></label>
            {a.funding==='yes' && <div className="grid">{field('funder','Финансирующая организация',{required:true})}{field('grant','Номер гранта')}</div>}
            {field('acknowledgements','Благодарности',{area:true})}
          </div>
        </>}
        {step===1 && <>
          <p>Выберите корреспондирующего автора. Его email обязателен, у соавторов email можно пропустить.</p>
          <DirectoryPicker onAdd={add} used={a.authors.flatMap(author=>author.profileId?[author.profileId]:[])}/>
          {a.authors.map((author,index)=><AuthorCard key={author.id} a={author} index={index} count={a.authors.length} corresponding={a.corresponding===author.id} errors={issues} update={fields=>authorUpdate(author.id,fields)} choose={()=>patch({corresponding:author.id})}
            remove={()=>{ const authors=a.authors.filter(x=>x.id!==author.id); patch({authors,corresponding:a.corresponding===author.id?authors[0].id:a.corresponding});setIssues({}) }}/>)}
          <button type="button" onClick={()=>add(newAuthor())}>Добавить автора вручную</button>
        </>}
        {step===2 && <div className="grid">{field('references','Литература на русском',{required:true,area:true,hint:'Одна ссылка на строку.'})}{field('referencesEn','Литература на английском',{required:true,area:true,hint:'Сохраните порядок ссылок.'})}</div>}
        {step===3 && <>
          <fieldset className="selector"><legend>Рукопись *</legend><div className="inline">{(['file','link'] as const).map(source=><label className="choice" key={source}><input type="radio" name="source" checked={a.source===source} onChange={()=>patch({source,url:'',manuscript:undefined})}/>{source==='file'?'Загрузить файл':'Указать ссылку'}</label>)}</div></fieldset>
          {a.source==='file' ? <Upload label="Файл рукописи" required accept=".pdf,.docx" value={a.manuscript?[a.manuscript]:[]} onChange={files=>patch({manuscript:files[0]})} error={issues.manuscript} hint="PDF или DOCX, до 25 МБ."/>:field('url','Ссылка на рукопись',{required:true,type:'url'})}
          <label className="choice"><input type="checkbox" checked={a.hasFigures} onChange={e=>patch({hasFigures:e.target.checked,figures:e.target.checked?a.figures:[]})}/>В рукописи есть рисунки</label>
          {a.hasFigures && <Upload label="Рисунки" required multiple value={a.figures} onChange={figures=>patch({figures})} error={issues.figures} hint="Оставьте рисунки в рукописи и приложите отдельные файлы."/>}
          <Upload label="Каталоги" multiple value={a.catalogs} onChange={catalogs=>patch({catalogs})} hint="Дополнительные материалы для редакции."/>
          <Upload label="Другие приложения" multiple value={a.extras} onChange={extras=>patch({extras})}/>
          {field('comment','Комментарий редакции',{area:true})}
          <p className="inset"><b>Обезличенная версия</b></p>
        </>}
        {step===4 && <>
          <p>При подаче корреспондирующий автор подтверждает согласия за себя. Договоры доступны в карточке поданной статьи.</p>
          {a.authors.map(author=><Agreements key={author.id} author={author} active={author.id===a.corresponding} onChange={(i,value)=>authorUpdate(author.id,{consents:author.consents.map((x,j)=>i===j?value:x)})}/>)}
          {issues.consents && <p className="error">{issues.consents}</p>}
        </>}
        {step===5 && <Summary a={a} jump={go}/>}
        {Object.keys(issues).length>0 && <p className="error" role="alert">Проверьте отмеченные поля.</p>}
        {notice && <p className="inset" role="status">{notice}</p>}
        <div className="inline spread actions">
          {step>0 ? <button onClick={()=>go(step-1)}>Назад</button> : <Link className="button" to="/">К списку статей</Link>}
          {step<5 ? <button className="primary" onClick={next}>{step===4?'Предпросмотр':'Продолжить'}</button> : <button className="primary" onClick={()=>persist(true)}>Подать статью (демо)</button>}
        </div>
      </div>
    </div>
  </>
}

function ArticlePage({article}: {article:Article}) {
  const [tab,setTab] = useState('Обзор')
  const [message,setMessage] = useState('')
  const [request,setRequest] = useState(false)
  const [reply,setReply] = useState(article.reply||'')
  const [revision,setRevision] = useState(article.revision)
  const [notice,setNotice] = useState('')
  const journal = useSelector((state:State)=>state.journal)
  const dispatch=useDispatch()
  const update = (value:Partial<Article>) => dispatch(save({...article,...value,updated:new Date().toISOString()}))
  const accepted = isAccepted(article)
  const final = isFinal(article)
  const revisionMessage = [...article.messages].reverse().find(entry=>entry.sender==='Редакция')?.body
  const deadline = revisionDeadline(article.editorial?.revision?.due)
  const tabs=['Обзор','Согласия и договоры','Переписка',...(article.status==='На доработке'?['Доработка']:[]),...(accepted?['Решение и XML']:[])]
  const send = () => {
    const text = message.trim()
    if (!request && !text) return
    const body = request?['Запрос на отзыв',text].filter(Boolean).join(': '):text
    update({messages:[...article.messages,{sender:'Автор',body}]})
    setMessage('');setRequest(false)
  }
  return <>
    <Link className="back" to="/">Мои статьи</Link>
    <div className="page-title"><div><small className="muted">{code(article)}</small><h1>{article.title || 'Статья'}</h1></div><span className="status">{article.status}</span></div>
    <div className="panel">
      <div className="tabs" aria-label="Разделы статьи">{tabs.map(label=><button key={label} onClick={()=>{setTab(label);setNotice('')}} aria-pressed={label===tab}>{label}</button>)}</div>
      <div className="article-content">
        {tab==='Обзор' && <Summary a={article}/>}
        {tab==='Согласия и договоры' && <>
          {article.authors.map((author,index)=><div key={author.id} className="summary-box">
            {!final ? <Agreements author={author} active onChange={(i,value)=>update({authors:article.authors.map(x=>x.id===author.id?{...x,consents:x.consents.map((v,j)=>i===j?value:v)}:x)})}/>
              : <h3>{names(author) || 'Автор'}</h3>}
            <button onClick={()=>AuthorDocuments.download(AuthorDocuments.contract({...article,id:code(article),submittedAt:article.submitted},author),code(article)+'-договор-'+(index+1)+'.docx')}>Скачать договор DOCX</button>
            {!final && <Upload label="Подписанный договор" accept=".docx" value={author.contract?[author.contract]:[]} onChange={files=>update({authors:article.authors.map(x=>x.id===author.id?{...x,contract:files[0]}:x)})} hint="Загруженный договор проверяется редакцией вручную."/>}
          </div>)}
        </>}
        {tab==='Переписка' && <>
          <h2>Автор и редакция</h2>
          {article.messages.length===0 && <p className="muted">Сообщений пока нет.</p>}
          {article.messages.map((entry,i)=><article className="inset" key={i}><b>{entry.sender}</b><p className="pre">{entry.body}</p></article>)}
          {!final && <><Field label={request?'Причина запроса на отзыв':'Сообщение'} area value={message} onChange={setMessage}/>
            <div className="inline"><button className="primary" disabled={!request && !message.trim()} onClick={send}>{request?'Отправить запрос':'Отправить сообщение'}</button>
            <button onClick={()=>setRequest(value=>!value)}>{request?'Назад к сообщению':'Запросить отзыв'}</button></div></>}
        </>}
        {tab==='Доработка' && <>
          <h2>Ответ на замечание</h2>
          {deadline && !revisionMessage?.includes(deadline) && <p>{deadline}</p>}
          {revisionMessage && <p className="inset pre">{revisionMessage}</p>}
          <Field required area label="Ответ автора" value={reply} onChange={setReply}/>
          <Upload required label="Исправленная рукопись" accept=".pdf,.docx" value={revision?[revision]:[]} onChange={files=>setRevision(files[0])}/>
          <button className="primary" disabled={!reply.trim()||!revision} onClick={()=>{update({revision,reply,revisionSubmitted:new Date().toISOString()});setNotice('Доработка сохранена.')}}>Сохранить доработку</button>
        </>}
        {tab==='Решение и XML' && accepted && <><h2>{article.status==='Опубликована'?'Статья опубликована':'Статья принята'}</h2><button onClick={()=>download(new Blob([articleXml(article,journal)],{type:'application/xml;charset=utf-8'}),code(article)+'.xml')}>Скачать XML</button></>}
        {notice && <p role="status" className="inset">{notice}</p>}
      </div>
    </div>
  </>
}

function Entry({edit = false}: {edit?:boolean}) {
  const {id}=useParams()
  const article=useSelector((state:State)=>state.articles.find(x=>x.id===id))
  if (!article) return <div className="panel"><h1>Статья не найдена</h1><Link to="/">Мои статьи</Link></div>
  if (article.status==='Черновик') return <Wizard key={article.id} initial={article}/>
  if (edit) return <div className="panel"><h1>Статья уже подана</h1><Link to={'/article/'+article.id}>Открыть карточку</Link></div>
  return <ArticlePage key={article.id} article={article}/>
}

function NewEntry() {
  const [article] = useState(()=>newArticle(loadAuthorProfile()))
  return <Wizard initial={article}/>
}

function App() {
  const location = useLocation()
  const navigate = useNavigate()
  const role = location.pathname.split('/')[1]
  const workspace = role==='editor'||role==='chief'||role==='admin'?role:'author'
  return <>
    <header className="header"><div className="header-inner">
      <Link className="brand" to={workspace==='author'?'/':'/'+workspace}>{workspace==='author'?'Кабинет автора':'Редакция журнала'}</Link>
      {workspace==='author' && <nav aria-label="Основное меню"><NavLink to="/" end>Мои статьи</NavLink><NavLink to="/new">Новая статья</NavLink><NavLink to="/profile">Профиль</NavLink></nav>}
      <label className="field role-switch"><span>Кабинет</span><select value={workspace} onChange={event=>navigate(event.target.value==='author'?'/':'/'+event.target.value)}>
        {(['author','editor','chief','admin'] as const).map(value=><option value={value} key={value}>{roles[value]}</option>)}
      </select></label>
    </div></header>
    <main><Suspense fallback={<p role="status">Загрузка кабинета…</p>}><Routes>
      <Route path="/" element={<Dashboard/>}/><Route path="/new" element={<NewEntry/>}/><Route path="/profile" element={<AuthorProfilePage/>}/>
      <Route path="/edit/:id" element={<Entry edit/>}/><Route path="/article/:id" element={<Entry/>}/>
      <Route path="/editor/:id?" element={<StaffWorkspace key="editor" role="editor"/>}/>
      <Route path="/chief/:id?" element={<StaffWorkspace key="chief" role="chief"/>}/>
      <Route path="/admin" element={<StaffWorkspace key="admin" role="admin"/>}/>
      <Route path="*" element={<div className="panel"><h1>Страница не найдена</h1><Link to="/">Мои статьи</Link></div>}/>
    </Routes></Suspense></main>
  </>
}
createRoot(document.getElementById('root')!).render(<Provider store={store}><HashRouter><App/></HashRouter></Provider>)
