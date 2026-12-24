'use client';
import {useActionState,useState} from 'react';
import Link from 'next/link';
import {SettingSwitch} from '@/components/forms/setting-switch';
import {createService,archiveService,deleteServiceAction} from '@/app/services/actions';
import type {Service,ServiceStep} from '@/lib/services/input';
const field='mt-2 min-h-11 w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-stone-900';
const control='inline-flex min-h-11 items-center justify-center rounded-lg border border-stone-300 px-3 py-2 text-sm disabled:opacity-40';
type EditableStep=ServiceStep&{key:string;durationBase:number};
export function ServiceForm({requestKey,service,serviceTypes=[],overlapServices=[]}:{requestKey:string;service?:Service;serviceTypes?:string[];overlapServices?:Pick<Service,'id'|'name'|'durationMinutes'|'status'>[]}){
 const [state,action,pending]=useActionState(createService,{message:''});
 const availableOverlapServices=overlapServices.filter(option=>option.status==='draft').sort((a,b)=>b.durationMinutes-a.durationMinutes||a.name.localeCompare(b.name));
 const [steps,setSteps]=useState<EditableStep[]>(()=>{const saved:ServiceStep[]=service?.steps?.length?service.steps:[{label:'Service',kind:'active' as const,durationMinutes:service?.durationMinutes??30,released:false}];return saved.map((step,index)=>({...step,allowedOverlapServiceIds:step.allowedOverlapServiceIds?.filter(id=>availableOverlapServices.some(option=>option.id===id)),label:step.kind==='processing'?'Processing':'Hands-on',durationBase:step.durationMinutes%15,key:`step-${index}`}));});
 const [templateApplied,setTemplateApplied]=useState(false);
 const [category,setCategory]=useState(service?.serviceType??'');
 const [addingCategory,setAddingCategory]=useState(false);
 const [newCategory,setNewCategory]=useState('');
 const [draftCategories,setDraftCategories]=useState<string[]>([]);
 const categories=[...new Set([...serviceTypes,...(service?.serviceType?[service.serviceType]:[]),...draftCategories])].sort();
 function saveCategoryName(){
  const name=newCategory.trim();
  if(!name||name.length>80)return;
  const existing=categories.find(type=>type.toLowerCase()===name.toLowerCase());
  if(!existing)setDraftCategories(items=>[...items,name]);
  setCategory(existing??name);
  setAddingCategory(false);
  setNewCategory('');
 }
 const total=steps.reduce((sum,step)=>sum+step.durationMinutes,0);const released=steps.filter(step=>step.released).reduce((sum,step)=>sum+step.durationMinutes,0);
 function change(index:number,update:Partial<ServiceStep>){setSteps(items=>items.map((step,i)=>i===index?{...step,...update}:step));}
 function move(index:number,direction:number){setSteps(items=>{const next=[...items];[next[index],next[index+direction]]=[next[index+direction],next[index]];return next;});}
 function doubleBookingTemplate(){setSteps([{label:'Hands-on',kind:'active',durationMinutes:15,released:false},{label:'Processing',kind:'processing',durationMinutes:30,released:false},{label:'Hands-on',kind:'active',durationMinutes:45,released:false}].map(step=>({...step,kind:step.kind as ServiceStep['kind'],key:crypto.randomUUID(),durationBase:0})));setTemplateApplied(true);}
 return <form action={action} className="space-y-5">
 <input type="hidden" name="actionVersion" value="1"/><input type="hidden" name="requestKey" value={requestKey}/><input type="hidden" name="serviceId" value={service?.id??''}/><input type="hidden" name="revision" value={service?.revision??0}/><input type="hidden" name="steps" value={JSON.stringify(steps.map(({label,kind,durationMinutes,released,allowedOverlapServiceIds})=>({label,kind,durationMinutes,released,allowedOverlapServiceIds:released?allowedOverlapServiceIds:undefined})))}/>
 <fieldset disabled={pending} className="space-y-5 disabled:opacity-60">
 <div className="border-b border-stone-200 pb-3"><h2 className="font-serif text-2xl">1. Service details</h2><p className="mt-1 text-sm text-stone-600">What clients book and what you charge.</p></div>
 <label className="block">Service name<input className={field} name="name" required maxLength={160} placeholder="e.g. Color & finish" defaultValue={service?.name}/></label>
 <div className="space-y-2">
 <label className="block">Category<select className={field} name="serviceType" required value={category} onChange={event=>setCategory(event.target.value)} disabled={addingCategory}><option value="">Choose a category</option>{categories.map(type=><option key={type} value={type}>{type}</option>)}</select></label>
 {addingCategory?(
  <div className="space-y-2 rounded-lg border border-stone-200 bg-stone-50 p-3">
   <label className="block">New category name
    <input autoFocus className={field} required maxLength={80} placeholder="e.g. Color"
     value={newCategory} onChange={event=>setNewCategory(event.target.value)}
     onKeyDown={event=>{
      if(event.key==='Enter'&&!event.nativeEvent.isComposing){
       event.preventDefault();
       saveCategoryName();
      }
     }}/>
   </label>
   <p className="text-sm text-stone-600">Save the service to make this category available for other services.</p>
   <div className="flex flex-wrap gap-2">
    <button type="button" className={`${control} bg-[#382b3c] text-white`} disabled={!newCategory.trim()} onClick={saveCategoryName}>Save Category Name</button>
    <button type="button" className={control} onClick={()=>{setNewCategory('');setAddingCategory(false);}}>Cancel</button>
   </div>
  </div>
 ):(
  <>
   <button type="button" className={`${control} bg-white`} aria-expanded={false} onClick={()=>setAddingCategory(true)}>＋ Add category</button>
   {draftCategories.includes(category)&&<p role="status" className="text-sm text-stone-600">{category} selected. Save the service to reuse this category.</p>}
   {!categories.length&&<p className="text-sm text-stone-600">No categories yet. Add your first category below the dropdown.</p>}
  </>
 )}
 </div>
 <label className="block">Description (optional)<textarea className={field} name="description" maxLength={2000} rows={2} defaultValue={service?.description}/></label>
 <label className="block">Fixed price (USD)<input className={field} name="price" type="number" min="0" max="999999.99" step="0.01" required defaultValue={service?(service.priceCents/100).toFixed(2):undefined}/></label>
 <div className="border-b border-stone-200 pb-3 pt-3"><h2 className="font-serif text-2xl">2. Appointment timing</h2><p className="mt-1 text-sm text-stone-600">For a simple service, set the minutes below. Add processing and finishing steps when you need them.</p></div>
 <details className="space-y-3 rounded-xl border border-stone-200 bg-[#f7f3ed] p-4"><summary className="cursor-pointer font-semibold">Double booking template</summary><div><strong>Hands-on → Processing → Finish</strong><p className="mt-1 text-sm text-stone-600">Adds three editable steps. You set the service name and price.</p></div><p className="text-sm">Hands-on 15 min → Processing 30 min → Finish 45 min</p><button type="button" className={`${control} bg-white`} onClick={doubleBookingTemplate}>Use double booking template</button><p className="text-sm text-stone-600">This replaces the steps below.</p><p role="status" className="text-sm font-medium">{templateApplied?'Double booking template applied. Your three steps are ready to edit below.':''}</p></details>
 <p className="text-sm text-stone-600">Hands-on means you work with the client. Processing means the client waits while the color or treatment develops.</p>
 <ol className="space-y-4">{steps.map((step,index)=>{
  const selectedIds=step.allowedOverlapServiceIds??[];
  const fits=availableOverlapServices.filter(option=>option.durationMinutes<=step.durationMinutes);
  const selectedTooLong=availableOverlapServices.filter(option=>
   option.durationMinutes>step.durationMinutes&&selectedIds.includes(option.id));
  return <li key={step.key} className="rounded-xl border border-stone-200 bg-stone-50 p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong>Step {index+1}</strong><div className="flex gap-1"><button type="button" className={control} aria-label={`Move step ${index+1} up`} disabled={index===0} onClick={()=>move(index,-1)}>↑</button><button type="button" className={control} aria-label={`Move step ${index+1} down`} disabled={index===steps.length-1} onClick={()=>move(index,1)}>↓</button><button type="button" className={control} disabled={steps.length===1} onClick={()=>setSteps(items=>items.filter((_,i)=>i!==index))}>Remove<span className="sr-only"> step {index+1}</span></button></div></div>
 <label className="mt-3 block">Duration (minutes)<input className={field} type="number" min={step.durationBase||15} max={1440} step={15} required value={step.durationMinutes||''} onChange={event=>change(index,{durationMinutes:Number(event.target.value)})}/></label>
 <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label={`Step ${index+1} type`}><button type="button" className={`${control} ${step.kind==='active'?'bg-[#e5dfe8]':''}`} aria-pressed={step.kind==='active'} onClick={()=>change(index,{kind:'active',label:'Hands-on',released:false,allowedOverlapServiceIds:undefined})}>Hands-on</button><button type="button" className={`${control} ${step.kind==='processing'?'bg-[#e5dfe8]':''}`} aria-pressed={step.kind==='processing'} onClick={()=>change(index,{kind:'processing',label:'Processing'})}>Processing</button></div>
 {step.kind==='processing'&&<div className="mt-4 space-y-3 rounded-lg border border-stone-200 bg-white p-3">
  <SettingSwitch label="Allow bookings during processing" aria-label={`Allow bookings during processing step ${index+1}`}
   description="Aesthenda offers selected services when the full visit fits. You can have up to two clients at once."
   checked={step.released} onChange={event=>change(index,{released:event.target.checked,allowedOverlapServiceIds:step.allowedOverlapServiceIds??[]})}/>
  {step.released&&<fieldset className="space-y-1">
   <legend className="font-semibold">Suggested services</legend>
   {step.allowedOverlapServiceIds===undefined&&<p className="text-sm text-stone-600">This existing window allows any service that fits. Choose services below to limit it.</p>}
   {[...fits,...selectedTooLong].map(option=>{
    const tooLong=option.durationMinutes>step.durationMinutes;
    return <label key={option.id} className="flex min-h-11 items-center gap-2">
     <input type="checkbox" checked={selectedIds.includes(option.id)} onChange={event=>change(index,{
      allowedOverlapServiceIds:event.target.checked?[...selectedIds,option.id]:selectedIds.filter(id=>id!==option.id),
     })}/>
     {option.name} · {option.durationMinutes} min{tooLong?' (too long for this window)':option.durationMinutes===step.durationMinutes?' (exact fit)':''}
    </label>;
   })}
   {availableOverlapServices.length===0&&<p className="text-sm text-stone-600">Add another service to your catalog to select it here.</p>}
   {availableOverlapServices.length>0&&fits.length===0&&<p className="text-sm text-stone-600">No services fit in {step.durationMinutes} min. Increase the processing time or turn off bookings for this step.</p>}
   {fits.length>0&&step.allowedOverlapServiceIds?.length===0&&<p className="text-sm text-stone-600">Select at least one service before saving, or turn off this window.</p>}
  </fieldset>}
 </div>}
 </li>;
 })}</ol>
 <button type="button" disabled={steps.length>=20} className={control} onClick={()=>setSteps(items=>[...items,{key:crypto.randomUUID(),label:'Hands-on',kind:'active',durationMinutes:15,released:false,durationBase:0}])}>＋ Add step</button>
 <div className="rounded-xl bg-[#e9eee5] p-4" role="status"><strong>Total visit: {total} minutes</strong><p className="mt-1 text-sm">Open processing windows: {released} min</p>{total>1440&&<p className="text-red-800">Keep the visit within 1,440 minutes.</p>}</div>
 
 {service&&<p className="text-sm text-stone-600">Changes apply to new bookings. Existing appointments keep their booked steps, timing and price.</p>}
 <div className="flex flex-wrap items-center gap-4 border-t border-stone-200 pt-5"><button disabled={pending||addingCategory||total<1||total>1440} className="aw-primary disabled:opacity-60">{pending?'Saving…':service?'Save service changes':'Save service'}</button><Link href={service?`/services/${service.id}`:'/services'} className="inline-flex min-h-11 items-center underline">Cancel</Link></div>
 </fieldset><p role="alert">{state.message}</p></form>;
}
export function ArchiveServiceForm({id}:{id:string}){
 const [state,action,pending]=useActionState(archiveService,{message:''});return <form action={action} className="space-y-3"><input type="hidden" name="serviceId" value={id}/><p className="text-sm text-stone-600">Archiving keeps this record and its history.</p><button disabled={pending} className="min-h-11 rounded-lg border border-stone-400 px-4 py-2 disabled:opacity-60">{pending?'Archiving…':'Archive service'}</button><p role="alert">{state.message}</p></form>;
}

export function DeleteServiceForm({id,revision,deleted=false}:{id:string;revision:number;deleted?:boolean}){const [state,action,pending]=useActionState(deleteServiceAction,{message:''});return <form action={action} className="space-y-3"><input type="hidden" name="serviceId" value={id}/><input type="hidden" name="revision" value={revision}/>{deleted&&<input type="hidden" name="restore" value="yes"/>}<p className="text-sm text-stone-600">{deleted?'Restore this service to your catalog.':'Removes this service from your catalog. Past and existing appointments keep their details. You can restore it from Deleted services.'}</p><button className="ac-button" disabled={pending}>{pending?'Saving…':deleted?'Restore service':'Delete service'}</button><p role="alert">{state.message}</p></form>;}
