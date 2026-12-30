import type {ArtifactDetail,ArtifactRef,Capabilities,Command,ConfirmReview,History,JobView,NeedDetail,NeedRow,Page,Receipt,ResumeResult,ReviewResult,SaveDocument,StudioEvent,ThreadSummary,ThreadView,WithdrawProposal} from '../generated'
export * from '../generated'
export class StudioError extends Error {
 constructor(public status:number,public code:string,message:string,public retryable=false,public traceId='',public currentRevision?:number){super(message);this.name='StudioError'}
}
export type FetchLike=(input:RequestInfo|URL,init?:RequestInit)=>Promise<Response>
export interface SSEFrame {id:string;event:string;data:string}
export async function* parseSSE(stream:ReadableStream<Uint8Array>):AsyncGenerator<SSEFrame>{
 const reader=stream.getReader(),decoder=new TextDecoder();let buffer='',id='',event='',data:string[]=[]
 try{while(true){const r=await reader.read();buffer+=r.done?decoder.decode():decoder.decode(r.value,{stream:true});let end
 while((end=buffer.indexOf('\n'))>=0){const line=buffer.slice(0,end).replace(/\r$/,'');buffer=buffer.slice(end+1)
 if(!line){if(data.length)yield{id,event:event||'message',data:data.join('\n')};event='';data=[];continue}
 if(line.startsWith(':'))continue
 const sep=line.indexOf(':'),key=sep<0?line:line.slice(0,sep);let value=sep<0?'':line.slice(sep+1);if(value.startsWith(' '))value=value.slice(1)
 if(key==='id'&&!value.includes('\0'))id=value;if(key==='event')event=value;if(key==='data')data.push(value)
 }if(r.done)break}
 }finally{await reader.cancel().catch(()=>{});reader.releaseLock()}
}
export interface EventState {lastSeq:number;text:string;attempt:number;needsSnapshot:boolean;status?:string}
export function reduceEvent(state:EventState,event:StudioEvent):EventState{
 if(event.seq<=state.lastSeq)return state
 if(event.schema!==1||event.seq!==state.lastSeq+1)return {...state,needsSnapshot:true}
 const next={...state,lastSeq:event.seq,attempt:event.attempt}
 if(event.type==='assistant.delta'){
 const offset=event.payload.offset as number,text=event.payload.text as string
 if(offset!==Array.from(state.text).length||typeof text!=='string')return {...state,needsSnapshot:true}
 next.text+=text
 }
 if(event.type==='job.finished')next.status=String(event.payload.status)
 return next
}
const encode=encodeURIComponent
export class StudioClient {
 readonly base:string
 constructor(baseUrl=process.env.NEXT_PUBLIC_API_BASE||'http://127.0.0.1:8091',private fetcher:FetchLike=(input, init) => globalThis.fetch(input, init)){this.base=baseUrl.replace(/\/$/,'')+'/api/v1/studio'}
 async response(path:string,init:RequestInit={}):Promise<Response>{
 const r=await this.fetcher(this.base+path,{...init,credentials:'include',headers:{...Object.fromEntries(new Headers(init.headers))}})
 if(!r.ok){let d;try{const body=await r.json();d=body.detail}catch{}throw new StudioError(r.status,d?.code||'HTTP_ERROR',d?.message||r.statusText,d?.retryable||false,d?.traceId,d?.currentRevision)}return r
 }
 async get<T>(path:string,signal?:AbortSignal):Promise<T>{return (await this.response(path,{signal})).json()}
 async post<T>(path:string,body:unknown,key:string=crypto.randomUUID()):Promise<T>{return (await this.response(path,{method:'POST',headers:{'Content-Type':'application/json','Idempotency-Key':key},body:JSON.stringify(body)})).json()}
 query(filters:Record<string,string|number|undefined|null>={}){const q=new URLSearchParams();for(const [k,v]of Object.entries(filters))if(v!==undefined&&v!==null&&v!=='')q.set(k,String(v));return q.size?'?'+q:''}
 command(threadId:string,body:Command|WithdrawProposal){return this.post<Receipt>('/threads/'+encode(threadId)+'/commands',body,body.commandId)}
 thread(id:string,signal?:AbortSignal,messageId?:string){return this.get<ThreadView>('/threads/'+encode(id)+this.query({messageId}),signal)}
 threads(filters:Record<string,string|number|undefined>={}){return this.get<Page<ThreadSummary>>('/threads'+this.query(filters))}
 job(id:string,signal?:AbortSignal){return this.get<JobView>('/jobs/'+encode(id),signal)}
 cancel(id:string,expectedAttempt:number,key?:string){return this.post<JobView>('/jobs/'+encode(id)+'/cancel',{expectedAttempt},key)}
 retry(id:string,expectedAttempt:number,stepId:string,key?:string){return this.post<Receipt>('/jobs/'+encode(id)+'/retry',{expectedAttempt,stepId},key)}
 needs(filters:Record<string,string|number|undefined>={},signal?:AbortSignal){return this.get<Page<NeedRow>>('/needs'+this.query(filters),signal)}
 need(id:string,signal?:AbortSignal){return this.get<NeedDetail>('/needs/'+encode(id),signal)}
 history(id:string,cursor?:string){return this.get<Page<History>>('/needs/'+encode(id)+'/history'+this.query({cursor}))}
 resume(id:string,preferredThreadId?:string,key?:string){return this.post<ResumeResult>('/needs/'+encode(id)+'/resume',{preferredThreadId:preferredThreadId??null},key)}
 artifacts(id:string,filters:Record<string,string|number|undefined>={}){return this.get<Page<ArtifactRef>>('/needs/'+encode(id)+'/artifacts'+this.query(filters))}
 artifact(id:string,signal?:AbortSignal){return this.get<ArtifactDetail>('/artifacts/'+encode(id),signal)}
 async preview(id:string,signal?:AbortSignal){return (await this.response('/artifacts/'+encode(id)+'/preview',{signal})).text()}
 saveDocument(id:string,body:SaveDocument,key?:string){return this.post<ArtifactRef>('/needs/'+encode(id)+'/documents',body,key)}
 confirmReview(id:string,body:ConfirmReview,key?:string){return this.post<ReviewResult>('/needs/'+encode(id)+'/reviews',body,key)}
 capabilities(){return this.get<Capabilities>('/capabilities')}
 async *events(id:string,after=0,signal?:AbortSignal):AsyncGenerator<StudioEvent>{
 const r=await this.response('/jobs/'+encode(id)+'/events?after='+after,{signal,headers:{Accept:'text/event-stream'}})
 if(!r.body)throw new StudioError(502,'EMPTY_STREAM','事件流为空',true)
 for await(const frame of parseSSE(r.body)){const value=JSON.parse(frame.data);yield {...value,type:frame.event,seq:Number(frame.id)||value.seq}}
 }
 async watch(id:string,onEvent:(event:StudioEvent)=>void,onSnapshot:(job:JobView)=>void,signal:AbortSignal,after=0){
 let cursor=after,delay=1000
 while(!signal.aborted){try{
 for await(const e of this.events(id,cursor,signal)){if(e.seq<=cursor)continue;if(e.schema!==1||e.seq!==cursor+1){const j=await this.job(id,signal);onSnapshot(j);cursor=j.latestSeq;break}cursor=e.seq;delay=1000;onEvent(e);if(e.type==='job.finished')return}
 }catch(e){if(signal.aborted)return;if(e instanceof StudioError){if(e.status===410){const j=await this.job(id,signal);onSnapshot(j);cursor=j.latestSeq;if(['succeeded','failed','partial','canceled','needs_input'].includes(j.status))return}else if(!e.retryable&&e.status>=400&&e.status<500)throw e}}
 if(!signal.aborted)await new Promise<void>(resolve=>{const timer=setTimeout(done,delay+Math.random()*200);function done(){clearTimeout(timer);signal.removeEventListener('abort',done);resolve()}signal.addEventListener('abort',done,{once:true})});delay=Math.min(delay*2,15000)
 }
 }
}
export {useStudioSession,useNeeds,useNeedDetail,useArtifact} from './hooks'
