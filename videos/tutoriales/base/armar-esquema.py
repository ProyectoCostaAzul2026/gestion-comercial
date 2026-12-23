import json,re
s=open('/root/.claude/projects/-home-user/11eeb44c-5abe-5fcc-b3b5-ab8b69846abb/tool-results/mcp-Supabase-execute_sql-zdunitkgbpcm.txt').read()
try: s=json.loads(s)['result']
except Exception as e: print('sin envoltura',e)
d=json.loads(s[s.index('[{"ddl"'):s.rindex('}]')+2])[0]['ddl']
json.dump(d,open('ddl.json','w'),ensure_ascii=False,indent=1)
o=["set client_min_messages=warning; set check_function_bodies=off;"]
P={'r':'select','a':'insert','w':'update','d':'delete','D':'truncate','x':'references','t':'trigger','m':'maintain','U':'usage','C':'create','X':'execute'}
def acl(txt):
    if not txt: return None
    r=[]
    for it in re.findall(r'"[^"]*"|[^,{}]+',txt):
        it=it.strip('"').replace('\\"','')
        a,b=it.split('=',1); b=b.split('/')[0].replace('*','')
        r.append((a or 'public',b))
    return r
QUIEN={'public','anon','authenticated','service_role'}
def dar(tipo,obj,txt):
    a=acl(txt)
    if a is None:
        return   # valores por defecto de Postgres
    o.append(f"revoke all on {tipo} {obj} from public, anon, authenticated, service_role;")
    for q,l in a:
        if q in QUIEN:
            ps=[P[c] for c in l if c in P and c!='m']
            if ps: o.append(f"grant {', '.join(ps)} on {tipo} {obj} to {q};")
for e in d['esquemas']:
    o.append(f"create schema if not exists {e['n']};")
for t in d['tipos'] or []:
    o.append(f"create type {t['n']} as enum ({', '.join(chr(39)+x+chr(39) for x in t['e'])});")
for q in d['secuencias'] or []:
    if not q['interna']: o.append(f"create sequence if not exists {q['n']};")
dif=[]
for t in d['tablas']:
    cs=[]
    for c in t['cols']:
        x=f"{c['c']} {c['t']}"
        if c['i']: x+=f" generated {'always' if c['i']=='a' else 'by default'} as identity"
        elif c['g']: x+=f" generated always as ({c['d']}) stored"
        elif c['d']: dif.append(f"alter table {t['n']} alter column {c['c']} set default {c['d']};")
        if c['nn'] and not c['i']: x+=" not null"
        cs.append(x)
    o.append(f"create table {t['n']} (\n  "+",\n  ".join(cs)+"\n);")
fs=[f['def'].rstrip()+';' for f in d['funciones'] if 'rls_auto_enable' not in f['n']]
o+=fs; o+=dif
for v in d['vistas'] or []: o.append(f"create view {v['n']} as {v['def']}")
for tipo in 'pucxf':
    for r in d['restricciones']:
        if r['tipo']==tipo: o.append(f"alter table {r['t']} add constraint {r['n']} {r['def']};")
o+=[i+';' for i in d['indices'] or []]
o+=[g['def']+';' for g in d['disparadores']]
for t in d['tablas']:
    if t['rls']: o.append(f"alter table {t['n']} enable row level security;")
    dar('table',t['n'],t['acl'])
    for c in t['cols']:
        for q,l in acl(c['acl']) or []:
            if q in QUIEN:
                for ch in l:
                    if ch in 'raw': o.append(f"grant {P[ch]} ({c['c']}) on {t['n']} to {q};")
for v in d['vistas'] or []: dar('table',v['n'],v['acl'])
for f in d['funciones']:
    if 'rls_auto_enable' not in f['n']: dar('function',f['n'],f['acl'])
for e in d['esquemas']: dar('schema',e['n'],e['acl'])
for p in d['politicas']:
    r=p['roles'].strip('{}')
    x=f"create policy \"{p['n']}\" on {p['s']}.{p['t']} as {p['perm']} for {p['cmd']} to {r}"
    if p['u']: x+=f" using ({p['u']})"
    if p['w']: x+=f" with check ({p['w']})"
    o.append(x+';')
open('esquema.sql','w').write('\n'.join(o)+'\n')
for k in d: print(k,len(d[k] or []))
print([t['n'] for t in d['tareas'] or []])
