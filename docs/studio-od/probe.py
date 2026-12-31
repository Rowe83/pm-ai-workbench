"""Explicit local synthetic probe. Run from repository root. Never reads secrets."""
import json
import time
import uuid
from pathlib import Path
import httpx

out=Path('docs/studio-od/probe-result.json')
c=httpx.Client(base_url='http://127.0.0.1:7456',timeout=30)
health=c.get('/api/health').json()
agents=c.get('/api/agents').json()['agents']
assert next(a for a in agents if a['id']=='claude')['available']
pid,cid=str(uuid.uuid4()),str(uuid.uuid4())
r=c.post('/api/projects',json={'id':pid,'conversationId':cid,'name':'知行A06合成验收-'+pid[:8],'skipDiscoveryBrief':True,'customInstructions':'Synthetic integration test. No real customer information. Create a self-contained Chinese HTML membership tier configuration. No external assets. Stop after the requested change.'})
r.raise_for_status()
record={'version':health['version'],'projectId':pid,'conversationId':cid,'agent':'claude','model':'sonnet','runs':[]}
out.write_text(json.dumps(record,ensure_ascii=False,indent=2))
for prompt in ['生成单文件原型member.html，净资产100000以上为黄金会员否则普通会员，提供输入框和试算按钮。','在现有页面加上净资产为负数时按普通会员处理的提示，保留试算。','将试算表单放到点击打开的右侧抽屉，保留此前规则。']:
 rid=str(uuid.uuid4());start=time.monotonic()
 resp=c.post('/api/runs',json={'projectId':pid,'conversationId':cid,'clientRequestId':rid,'agentId':'claude','model':'sonnet','message':prompt})
 item={'requestId':rid,'submitStatus':resp.status_code};record['runs'].append(item)
 if resp.status_code!=202:
  item['errorCode']=resp.json().get('error',{}).get('code') if isinstance(resp.json().get('error'),dict) else 'UPSTREAM_REJECTED'
  out.write_text(json.dumps(record,ensure_ascii=False,indent=2));break
 run_id=resp.json()['runId'];item['runId']=run_id
 while time.monotonic()-start<600:
  run=c.get('/api/runs/'+run_id).json()
  item.update({k:run.get(k) for k in ['status','deliverableValid','deliverableEntryFile','errorCode']});item['elapsedSeconds']=round(time.monotonic()-start,1)
  out.write_text(json.dumps(record,ensure_ascii=False,indent=2))
  if item['status'] in ['succeeded','failed','canceled']:break
  time.sleep(3)
 if item.get('status')!='succeeded':break
print(out.read_text())
