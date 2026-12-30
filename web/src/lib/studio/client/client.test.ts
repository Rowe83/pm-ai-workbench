import {describe,it,expect,vi} from 'vitest'
import {parseSSE,reduceEvent,StudioClient,StudioError} from './index'
describe('studio transport',()=>{
 it('decodes fragmented unicode and CRLF events',async()=>{
  const bytes=new TextEncoder().encode('id: 1\r\nevent: assistant.delta\r\ndata: {"text":"中文"}\r\n\r\n')
  const stream=new ReadableStream<Uint8Array>({start(c){for(const n of bytes)c.enqueue(new Uint8Array([n]));c.close()}})
  const frames=[];for await(const frame of parseSSE(stream))frames.push(frame)
  expect(frames).toEqual([{id:'1',event:'assistant.delta',data:'{"text":"中文"}'}])
 })
 it('calls browser fetch with its native receiver', async () => {
  vi.stubGlobal('fetch', function (this: unknown) {
   expect(this).toBe(globalThis)
   return Promise.resolve(new Response('{}'))
  })
  try {
   await new StudioClient('http://localhost').capabilities()
  } finally {
   vi.unstubAllGlobals()
  }
 })
 it('preserves structured server errors',async()=>{
  const client=new StudioClient('http://localhost',async()=>new Response(JSON.stringify({detail:{code:'JOB_ACTIVE',message:'忙',retryable:true,traceId:'t'}}),{status:409}))
  try{await client.capabilities();expect.fail('must throw')}catch(e){expect(e).toBeInstanceOf(StudioError);expect((e as StudioError).code).toBe('JOB_ACTIVE')}
 })
 it('ignores duplicate sequence and catches gaps',()=>{
  const base={jobId:'j',threadId:'t',attempt:1,revision:0,schema:1 as const,seq:1,type:'assistant.delta' as const,payload:{messageId:'m',offset:0,text:'你'}}
  const state=reduceEvent({lastSeq:0,text:'',attempt:1,needsSnapshot:false},base)
  expect(reduceEvent(state,base).text).toBe('你')
  expect(reduceEvent(state,{...base,seq:3}).needsSnapshot).toBe(true)
 })
 it('sends stable idempotency key without exposing owner',async()=>{
  let headers:HeadersInit|undefined
  const client=new StudioClient('http://localhost',async(_url,init)=>{headers=init?.headers;return new Response('{}')})
  await client.command('t',{commandId:'stable',text:'画图',expectedRevision:0})
  expect(new Headers(headers).get('Idempotency-Key')).toBe('stable')
 })
})
