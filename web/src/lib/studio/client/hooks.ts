'use client'
import {useCallback,useEffect,useRef,useState} from 'react'
import {StudioClient,StudioError} from './index'
import type {ArtifactDetail,Command,JobView,NeedDetail,NeedRow,Page,ThreadView} from '../generated'
function useQuery<T>(key:string,read:(signal:AbortSignal)=>Promise<T>){
 const [data,setData]=useState<T|null>(null),[error,setError]=useState<Error|null>(null),[loading,setLoading]=useState(false),[nonce,setNonce]=useState(0)
 const reader=useRef(read);reader.current=read
 const previousKey=useRef<string|null>(null)
 const reload=useCallback(()=>setNonce(n=>n+1),[])
 useEffect(()=>{const ac=new AbortController();if(previousKey.current!==key){previousKey.current=key;setData(null)}setError(null);if(!key){setLoading(false);return;}setLoading(true);reader.current(ac.signal).then(v=>{if(!ac.signal.aborted)setData(v)}).catch(e=>{if(!ac.signal.aborted)setError(e)}).finally(()=>{if(!ac.signal.aborted)setLoading(false)});return()=>ac.abort()},[key,nonce])
 return {data,error,loading,reload,setData}
}
export function useNeeds(client:StudioClient,filters:Record<string,string|number|undefined>={}){return useQuery<Page<NeedRow>>(client.base+JSON.stringify(filters),signal=>client.needs(filters,signal))}
export function useNeedDetail(client:StudioClient,id?:string){return useQuery<NeedDetail>(id?client.base+id:'',signal=>client.need(id!,signal))}
export function useArtifact(client:StudioClient,id?:string){return useQuery<ArtifactDetail>(id?client.base+id:'',signal=>client.artifact(id!,signal))}
export function useStudioSession(client:StudioClient,threadId?:string,messageId?:string){
 const query=useQuery<ThreadView>(threadId?client.base+threadId+':'+(messageId??''):'',signal=>client.thread(threadId!,signal,messageId));const [jobs,setJobs]=useState<JobView[]>([]),[error,setError]=useState<Error|null>(null)
 const latestId=useRef(threadId);latestId.current=threadId
 useEffect(()=>{setJobs(query.data?.activeJobs??[])},[query.data])
 const terminal = new Set(['succeeded','failed','partial','canceled','needs_input'])
 const watchable=(query.data?.activeJobs??[]).filter(j=>!terminal.has(j.status))
 const jobKey=watchable.map(j=>j.jobId+':'+j.attempt).join(',')
 useEffect(()=>{if(!threadId||!query.data)return;const ac=new AbortController(),id=threadId
 for(const job of watchable)void client.watch(job.jobId,e=>{if(latestId.current!==id)return;if(e.type==='assistant.delta'){query.setData(old=>{if(!old)return old;const id=String(e.payload.messageId),text=String(e.payload.text),offset=Number(e.payload.offset);return {...old,messages:(old.messages??[]).map(m=>m.id===id&&Array.from(m.content).length===offset?{...m,content:m.content+text}:m)}})}if(e.type==='job.finished'||e.type==='artifact.ready'||e.type==='review.proposed'||e.type==='need.bound'||e.type==='step.progress')query.reload()},j=>{if(latestId.current===id){setJobs(old=>old.map(x=>x.jobId===j.jobId?j:x));query.reload()}},ac.signal,job.latestSeq).catch(e=>{if(!ac.signal.aborted)setError(e)})
 return()=>ac.abort()
 },[client,threadId,jobKey,query.reload])
 async function submit(command:Command){if(!threadId)throw new StudioError(400,'THREAD_REQUIRED','请先创建会话');const r=await client.command(threadId,command);query.reload();return r}
 async function stop(job:JobView){await client.cancel(job.jobId,job.attempt);query.reload()}
 async function retry(job:JobView,stepId:string){await client.retry(job.jobId,job.attempt,stepId);query.reload()}
 return {thread:query.data,jobs,error:error||query.error,loading:query.loading,submit,stop,retry,withdraw:stop,reload:query.reload}
}
