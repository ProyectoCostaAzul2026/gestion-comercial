# Índice «qué video ver»: toma título, capítulos y minutos de los MP4 y arma una página imprimible (HTML) para PDF
import json,subprocess,glob,os,html,sys
D=sys.argv[2]
def info(f):
    j=json.loads(subprocess.check_output(['ffprobe','-v','error','-show_format','-show_chapters','-of','json',f]))
    return float(j['format']['duration']),[(float(c['start_time']),c['tags'].get('title','')) for c in j['chapters']]
m=lambda s:f'{int(s)//60}:{int(s)%60:02d}'
def serie(titulo,nota,desde,hasta):
    o=f'<h2>{titulo}</h2><p class="n">{nota}</p>'
    for f in sorted(glob.glob(D+'/[0-9][0-9] *.mp4')):
        n=int(os.path.basename(f)[:2])
        if not desde<=n<=hasta: continue
        d,c=info(f)
        o+=f'<section><h3><b>{n}</b> {html.escape(os.path.basename(f)[3:-4])} <i>{m(d)}</i></h3><ul>'+''.join(f'<li><span>{m(s)}</span> {html.escape(t)}</li>' for s,t in c)+'</ul></section>'
    return o
css='''@page{size:A4;margin:14mm}body{font:10.5pt Arial;color:#111}h1{font-size:19pt;color:#0b4ea2;margin:0}h2{font-size:14pt;color:#0b4ea2;border-bottom:2px solid #ffd400;margin:14pt 0 2pt}
.n{margin:2pt 0 8pt;color:#444}.c{columns:2;column-gap:9mm}section{break-inside:avoid;margin:0 0 9pt}h3{font-size:11pt;margin:0 0 2pt}h3 b{background:#0b4ea2;color:#fff;border-radius:3px;padding:0 4pt}h3 i{font-weight:400;color:#555;font-style:normal}
ul{list-style:none;margin:0;padding:0}li span{display:inline-block;width:30pt;color:#0b4ea2}'''
s1=serie('Para todo el equipo','Lo que hace cualquiera en el mostrador, el inventario y la recepción.',1,14).split('</p>',1)
s2=serie('Solo para administradores','Estas funciones no le salen a un empleado.',15,28).split('</p>',1)
open(sys.argv[1],'w').write(f'<meta charset=utf-8><style>{css}</style><h1>Qué video ver para cada tarea</h1><p class="n">Busca lo que quieres hacer y abre el video en el minuto indicado.</p>'+''.join(a+'</p><div class="c">'+b+'</div>' for a,b in (s1,s2)))
