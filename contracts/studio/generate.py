"""Run from repository root with the API environment. No application database import."""
from pathlib import Path
import inspect,json,sys
sys.path.insert(0,str(Path(__file__).resolve().parents[2]/'api'))
import app.schemas.studio as m
from pydantic import BaseModel
from fastapi import FastAPI
from fastapi.responses import HTMLResponse,StreamingResponse
root=Path(__file__).resolve().parents[2]
app=FastAPI(title='Studio contracts',version='1.0.0')
def operation(method,path,input_type,output,status=200):
    async def read(): pass
    async def write(body): pass
    fn=write if input_type else read
    fn.__name__=method.lower()+path.replace('/','_')
    if input_type:fn.__annotations__={'body':input_type}
    app.add_api_route('/api/v1/studio'+path,fn,methods=[method],response_model=output,status_code=status)
operations=[('POST','/threads/{threadId}/commands',m.Command|m.WithdrawProposal,m.Receipt,202),('GET','/threads/{threadId}',None,m.ThreadView,200),('GET','/jobs/{jobId}',None,m.JobView,200),('GET','/jobs/{jobId}/events',None,None,200),('POST','/jobs/{jobId}/cancel',m.CancelRequest,m.JobView,202),('POST','/jobs/{jobId}/retry',m.RetryRequest,m.Receipt,202),('GET','/needs',None,m.Page[m.NeedRow],200),('GET','/needs/{needId}',None,m.NeedDetail,200),('GET','/needs/{needId}/history',None,m.Page[m.History],200),('POST','/needs/{needId}/resume',m.ResumeRequest,m.ResumeResult,200),('GET','/needs/{needId}/artifacts',None,m.Page[m.ArtifactRef],200),('GET','/artifacts/{artifactId}',None,m.ArtifactDetail,200),('GET','/artifacts/{artifactId}/preview',None,None,200),('POST','/needs/{needId}/documents',m.SaveDocument,m.ArtifactRef,201),('POST','/needs/{needId}/reviews',m.ConfirmReview,m.ReviewResult,201),('GET','/threads',None,m.Page[m.ThreadSummary],200),('GET','/capabilities',None,m.Capabilities,200)]
for method,path,inp,out,status in operations:operation(method,path,inp,out,status)
doc=app.openapi()
for method,path,inp,out,status in operations:
    op=doc['paths']['/api/v1/studio'+path][method.lower()]
    op['parameters']=[{'name':name,'in':'path','required':True,'schema':{'type':'string'}} for name in __import__('re').findall(r'{(.*?)}',path)]
    if method=='POST':op['parameters'].append({'name':'Idempotency-Key','in':'header','required':True,'schema':{'type':'string','format':'uuid'}})
    for code in [400,401,403,404,409,410,422,429,503]:
        op['responses'][str(code)]={'description':'Studio error','content':{'application/json':{'schema':{'$ref':'#/components/schemas/ErrorResponse'}}}}
    queries=[]
    if method=='GET' and not path.endswith('/preview') and path not in ['/capabilities']:
        if path.endswith('/events'):queries=[('after','integer')]
        elif path=='/threads/{threadId}':queries=[('before','string'),('limit','integer'),('messageId','string')]
        elif path in ['/needs','/threads'] or path.endswith('/history') or path.endswith('/artifacts'):queries=[('cursor','string'),('limit','integer')]
        if path=='/needs':queries += [('scope','string'),('stage','string'),('q','string'),('bizCode','string')]
        if path=='/threads':queries += [('q','string')]
        if path.endswith('/artifacts'):queries += [('kind','string')]
    op['parameters'] += [{'name':name,'in':'query','required':False,'schema':{'type':kind}} for name,kind in queries]
    if path.endswith('/events'):op['responses']['200']['content']={'text/event-stream':{'schema':{'type':'string'}}}
    if path.endswith('/preview'):op['responses']['200']['content']={'text/html':{'schema':{'type':'string'}}}
errors=m.ErrorResponse.model_json_schema(ref_template='#/components/schemas/{model}')
doc['components']['schemas'].update(errors.pop('$defs',{}))
doc['components']['schemas']['ErrorResponse']=errors
(root/'contracts/studio/openapi.json').write_text(json.dumps(doc,ensure_ascii=False,indent=2)+'\n')
models={name:cls for name,cls in vars(m).items() if inspect.isclass(cls) and issubclass(cls,BaseModel) and cls.__module__==m.__name__ and name not in ['Contract','Page']}
def ts(s):
    if '$ref' in s:return s['$ref'].split('/')[-1]
    if 'anyOf' in s:return ' | '.join(ts(v) for v in s['anyOf'])
    if 'enum' in s:return ' | '.join(json.dumps(v) for v in s['enum'])
    if 'const' in s:return json.dumps(s['const'])
    t=s.get('type')
    if t=='array': return '('+ts(s.get('items',{}))+')[]'
    return {'string':'string','integer':'number','number':'number','boolean':'boolean','null':'null','object':'Record<string, unknown>'}.get(t,'unknown')
def interface(name,s):
    req=s.get('required',[])
    return 'export interface '+name+' {\n'+''.join('  '+k+('' if k in req else '?')+': '+ts(v)+'\n' for k,v in s.get('properties',{}).items())+'}\n'
schemas={};texts=[]
for name,cls in models.items():
    schema=cls.model_json_schema(by_alias=True);schemas[name]=schema
    texts.append(interface(name,schema))
(root/'contracts/studio/schemas.json').write_text(json.dumps(schemas,ensure_ascii=False,indent=2)+'\n')
(root/'web/src/lib/studio/generated/index.ts').write_text('// Generated by contracts/studio/generate.py. Do not edit.\n'+''.join(texts)+'export interface Page<T> { items: T[]; nextCursor?: string | null }\n')
