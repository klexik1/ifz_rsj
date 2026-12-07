import { useId as ReactId, type ChangeEvent } from 'react'

export function Field({label, value, onChange, required, error, area, type = 'text', max, options, suggestions, hint}: {
  label:string; value:string; onChange:(s:string)=>void; required?:boolean; error?:string; area?:boolean;
  type?:string; max?:number; options?:string[]; suggestions?:string[]; hint?:string
}) {
  const id = ReactId()
  const props = {id, value, onChange:(e:ChangeEvent<HTMLInputElement|HTMLTextAreaElement|HTMLSelectElement>) => onChange(e.currentTarget.value),
    'aria-required':required, 'aria-invalid':!!error, 'aria-describedby':error || hint ? id + '-help' : undefined}
  return <div className="field">
    <label htmlFor={id}>{label}{required && <span aria-hidden="true"> *</span>}</label>
    {options ? <select {...props}><option value="">Выберите</option>{options.map(x=><option key={x}>{x}</option>)}</select>
      : area ? <textarea {...props} rows={4} maxLength={max}/>
      : <input {...props} type={type} maxLength={max} list={suggestions ? id + '-options' : undefined}/>}
    {suggestions && <datalist id={id + '-options'}>{suggestions.map(x=><option key={x} value={x}/>)}</datalist>}
    {(error || hint) && <small id={id + '-help'} className={error ? 'error' : 'muted'}>{error || hint}</small>}
  </div>
}
