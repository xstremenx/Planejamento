(()=>{
const $=id=>document.getElementById(id);
const view=$('view');
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=String(s).split('-').map(Number);return new Date(y,m-1,d)};
const addDays=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const today=()=>iso(new Date());
const monday=(off=0)=>{const d=new Date();return addDays(d,-((d.getDay()+6)%7)+off*7)};
// criar um formatador de data é caro: cada formato é criado uma vez só
const formatos=new Map();
const fmt=(s,o={day:'2-digit',month:'2-digit'})=>{
  const chave=JSON.stringify(o),d=parse(s);
  if(!formatos.has(chave))formatos.set(chave,new Intl.DateTimeFormat('pt-BR',o));
  return isNaN(d)?'Invalid Date':formatos.get(chave).format(d);
};
const uid=()=>'i'+Date.now().toString(36)+Math.random().toString(36).slice(2,7);

/* ---------- armazenamento ---------- */
const items=new Map(), pending=new Map(), writing=new Set(), fila=[];
let col=null, ready=false, downloads=null;
const KEY='meu-rumo-v1';
// índice por tipo, refeito só quando os dados mudam (quem usa não altera a lista devolvida)
let porTipo=null;
const mudou=()=>{porTipo=null};
const all=k=>{
  if(!porTipo){porTipo={};for(const i of items.values())(porTipo[i.k]||(porTipo[i.k]=[])).push(i)}
  return porTipo[k]||[];
};
const get=id=>items.get(id);
function saveLocal(){try{localStorage.setItem(KEY,JSON.stringify([...items.values()]))}catch(e){toast('Não consegui salvar neste aparelho.')}}
/* no máximo 6 gravações ao mesmo tempo: importar um backup grande não estoura o limite */
const JUNTAS=6, OCUPADO=['resource_exhausted','unavailable'];
const esperar=ms=>new Promise(r=>setTimeout(r,ms));
let enviando=0;
function enviar(id){if(writing.has(id))return;writing.add(id);fila.push(id);escoar()}
function escoar(){while(enviando<JUNTAS&&fila.length){enviando++;flush(fila.shift())}}
async function flush(id){
  let falhas=0;
  while(pending.has(id)){
    const v=pending.get(id);
    try{await(v?col.doc(id).set(v):col.doc(id).delete());falhas=0}
    catch(e){
      if(OCUPADO.includes(e?.code)&&++falhas<=4){await esperar(400*2**falhas+Math.random()*300);continue}
      toast(e?.code==='quota_exceeded'?'Espaço cheio. Apague itens antigos.':'Não foi possível salvar. Tente de novo.');
    }
    if(pending.get(id)===v)pending.delete(id);
  }
  writing.delete(id);enviando--;escoar();
}
function write(id,v){
  if(!ready){toast('Aguarde a sincronização terminar.');return false}
  v?items.set(id,v):items.delete(id);
  mudou();escritas++;
  if(col){pending.set(id,v);enviar(id)}else saveLocal();
  return true;
}
const put=o=>{const ok=write(o.id,o);render();return ok};
const del=id=>{write(id,null);render()};

async function boot(){
  let db=null,user=null,me=null;
  try{
    if(window.claude?.use){
      [db,user,downloads]=await Promise.all([claude.use('db'),claude.use('user'),claude.use('downloads')]);
      me=user?await user.id():null;
    }
  }catch(e){}
  if(db&&me){
    col=db.collection('data/users/'+me);
    const slow=setTimeout(()=>{setSync('Sem acesso aos dados ainda','err');semResposta=true;render()},10000);
    ouvir(slow);
  }else{
    try{JSON.parse(localStorage.getItem(KEY)||'[]').forEach(i=>items.set(i.id,i))}catch(e){}
    mudou();
    ready=true;setSync('Salvo só neste aparelho','wait');render();
  }
}
function setSync(text,state){const el=$('sync');el.textContent=text;el.title=text;el.dataset.state=state;el.closest('.top').classList.toggle('falha',state==='err')}

/* ---------- sincronização ---------- */
// as mudanças chegam na hora pela assinatura; a conferência a cada 5 minutos é a garantia
const INTERVALO=300000;
let escritas=0,caiu='',conferindo=false,conferido=0;
function chegou(s){
  items.clear();
  s.docs.forEach(d=>items.set(d.id,{...d.data(),id:d.id}));
  pending.forEach((v,id)=>v?items.set(id,v):items.delete(id));
  mudou();
  if(!s.metadata.fromCache){ready=true;conferido=Date.now();setSync('Sincronizado','ok')}
  agendar();
}
function ouvir(slow){
  caiu='';
  col.onSnapshot(s=>{if(!s.metadata.fromCache)clearTimeout(slow);chegou(s)},e=>{
    caiu=e?.code||'unavailable';clearTimeout(slow);setSync('Sem conexão com os dados','err');
    if(!ready)toast('Recarregue a página para tentar de novo.');
    semResposta=true;render();
  });
}
async function conferir(){
  if(!col||conferindo)return;
  if(caiu){if(caiu!=='revoked')ouvir();return}
  if(pending.size)return; // ainda enviando: o que está na tela é o mais novo
  const antes=escritas;conferindo=true;
  try{
    const s=await col.get();
    if(antes===escritas&&!s.metadata.fromCache)chegou(s);
  }catch(e){setSync('Sem conexão agora','wait')}
  conferindo=false;
}
/* ao fechar ou sair do app, grava o texto que ainda estava esperando */
function salvarPendentes(){
  timers.forEach(([t,el])=>{clearTimeout(t);saveField(el)});
  timers.clear();
}
setInterval(conferir,INTERVALO);
addEventListener('online',conferir);
addEventListener('pagehide',salvarPendentes);
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='hidden')salvarPendentes();
  else if(Date.now()-conferido>60000)conferir();
});

/* ---------- app instalado ---------- */
const LINK='https://claude.ai/artifact/JffRH8dFdhxG3ru1QCC4uY';
let desktop=null,instalar=''; // '', 'app' (já está nele), 'available', 'installed' ou 'unavailable'
/* o ícone do app é o mesmo desenho que fica ao lado do nome */
function iconeDoApp(){
  const svg=document.querySelector('.brand svg').cloneNode(true);
  svg.setAttribute('xmlns','http://www.w3.org/2000/svg');svg.setAttribute('width',256);svg.setAttribute('height',256);
  const img=new Image();
  img.onload=()=>{
    const c=document.createElement('canvas');c.width=c.height=256;c.getContext('2d').drawImage(img,0,0,256,256);
    desktop.app.dock.setIcon(c.toDataURL('image/png'))?.catch(()=>{});
  };
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new XMLSerializer().serializeToString(svg));
}
async function atalho(){
  try{
    desktop=await window.claude?.use?.('desktop')||null;
    if(desktop?.app){instalar='app';iconeDoApp();ajustarJanela()}
    else instalar=await desktop?.install?.state()||'unavailable';
  }catch(e){instalar='unavailable'}
  if(current()==='config')render();
}
async function instalarApp(){
  const r=await desktop.install.request().catch(()=>'failed');
  if(r==='installed'){instalar='installed';toast('Instalando o app.')}
  else if(r!=='cancelled')toast('Não consegui instalar. Use o menu do app no Claude: Install as app.');
  render();
}
async function copiarLink(){
  try{await navigator.clipboard.writeText(LINK);toast('Link copiado.')}
  catch(e){st.verLink=true;render()} // sem acesso à área de transferência: mostra o link para copiar à mão
}
/* curto de propósito: no computador todos os cartões de Configurações têm a mesma altura */
function cartaoApp(){
  if(!window.claude)return'';
  const computador={app:'Você está no app instalado.',
    available:'No computador, instale para abrir em janela própria.',
    installed:'O app já está instalado neste computador.'}[instalar]
    ||'No computador: no Claude, clique no nome do app e em Install as app.';
  const celular='No celular, abra o link no navegador e toque em “Adicionar à tela inicial” (iPhone: em Compartilhar).';
  const hora=conferido?new Date(conferido).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'';
  const sinc=col?` Sincroniza na hora e confere a cada 5 min${hora?' (última: '+hora+')':''}.`:'';
  const botao=instalar==='available'?'<button class="primary" data-act="instalar">Instalar no computador</button>'
    :instalar==='installed'&&desktop.install.open?'<button class="primary" data-act="abrirapp">Abrir o app</button>':'';
  return`<section class="card wide">${tit('app','Aplicativo',1)}${empty(computador+' '+celular+sinc)}<div class="chips">${botao}<button class="chip" data-act="copiarlink">Copiar link</button></div>${st.verLink?`<div class="muted" style="user-select:all;overflow-wrap:anywhere">${LINK}</div>`:''}</section>`;
}

/* ---------- tema ---------- */
function setMode(m){
  if(m==='auto')delete document.documentElement.dataset.modo;else document.documentElement.dataset.modo=m;
  try{localStorage.setItem('meu-rumo-modo',m)}catch(e){}
  render();
}

/* ---------- design do menu ---------- */
let semResposta=false,menuPendente=null;
const MENUS=['arco','simples'];
function guardaMenu(m){document.documentElement.dataset.menu=m;try{localStorage.setItem('meu-rumo-menu',m)}catch(e){}ajustaMenu()}
/* mostra a escolha só quando se sabe que nada foi escolhido antes */
function marcaTema(){
  const r=document.documentElement,atual=r.dataset.modo||r.dataset.theme||(matchMedia('(prefers-color-scheme:dark)').matches?'dark':'light');
  const escuro=atual==='escuro'||atual==='dark';
  document.querySelectorAll('#escolha [data-m][data-act=modo]').forEach(b=>b.setAttribute('aria-pressed',(b.dataset.m==='escuro')===escuro));
}
function conferirMenu(){
  if(ready&&menuPendente){const m=menuPendente;menuPendente=null;put({...cfg(),menu:m});return}
  const salvo=ready?get('cfg')?.menu:null;
  if(MENUS.includes(salvo)&&salvo!==document.documentElement.dataset.menu)guardaMenu(salvo);
  const falta=!document.documentElement.dataset.menu&&(ready||semResposta),el=$('escolha');
  if(falta)marcaTema();
  if(el.hidden!==falta)return;
  el.hidden=!falta;document.body.classList.toggle('escolhendo',falta);
  document.querySelectorAll('.top,.abas,#vermenu,.shell,#ppanel').forEach(x=>x.inert=falta);
  if(falta)el.querySelector('.caixa').focus({preventScroll:true});
}
function setMenu(m){
  guardaMenu(m);
  if(ready)put({...cfg(),menu:m});else{menuPendente=m;render()}
}

/* ---------- estado da tela ---------- */
const VIEWS={hoje:['Início','M4 11l8-7 8 7M6 9.5V20h12V9.5M10 20v-5h4v5'],
semana:['Semana','M4 6h16v14H4zM4 10h16M9 3v5M15 3v5'],
tarefas:['Tarefas','M9 6h11M9 12h11M9 18h11M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2'],
metas:['Metas','M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 12h.01'],
habitos:['Hábitos','M20 12a8 8 0 11-3-6.2M20 4v4h-4M8 12l3 3 5-6'],
trabalho:['Trabalho','M4 8h16v12H4zM9 8V5h6v3M4 13h16'],
config:['Configurações','M12 15a3 3 0 100-6 3 3 0 000 6zM19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 11-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 110-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 114 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 112.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 110 4h-.09a1.65 1.65 0 00-1.51 1z']};
const st={week:0,sweek:0,month:0,work:'',newTab:false,open:null,past:false,review:false,proj:'',armed:null,exportText:'',done:false,goal:null,range:7,verLink:false};
const current=()=>{const h=location.hash.slice(1);return VIEWS[h]?h:'hoje'};

/* ---------- peças ---------- */
const delBtn=id=>`<button class="quiet ${st.armed===id?'danger':''}" data-act="del" data-id="${id}" aria-label="Apagar">${st.armed===id?'Apagar?':'✕'}</button>`;
const empty=t=>`<p class="muted" style="margin:0">${t}</p>`;
const due=d=>{if(!d)return'';const t=today();return`<span class="tag ${d<t?'late':''}">${d===t?'hoje':fmt(d)}</span>`};
const taskRow=(t,extra='')=>`<div class="row" data-r="t-${t.id}"><input type="checkbox" id="c-${t.id}" data-act="toggle" data-id="${t.id}" ${t.done?'checked':''} aria-label="Concluir"><span class="grow ${t.done?'done':''}">${esc(t.title)}${due(t.due)}${t.proj?`<span class="tag">${esc(t.proj)}</span>`:''}${t.tag?`<span class="tag">#${esc(t.tag)}</span>`:''}</span>${extra}${delBtn(t.id)}</div>`;
const dayItems=date=>[...all('event').filter(e=>e.date===date).map(e=>({...e,start:e.time})),...all('block').filter(b=>b.date===date)].sort((a,b)=>(a.start||'').localeCompare(b.start||''));
const agendaRow=e=>`<div class="row" data-r="a-${e.id}"><b style="min-width:3.2em;font-variant-numeric:tabular-nums">${esc(e.start||'—')}</b><span class="grow">${esc(e.title)}${e.end?` <span class="muted">até ${esc(e.end)}</span>`:''}${tabTag(e)}</span>${delBtn(e.id)}</div>`;
const ICONS={menu:'M4 7h16M4 12h16M4 17h16',app:'M7 3h10v18H7zM11 18h2',espera:'M7 3h10M7 21h10M8 3v4l4 5-4 5v4M16 3v4l-4 5 4 5v4',flag:'M5 21V4M5 4h11l-2 4 2 4H5',cal:'M4 6h16v14H4zM4 10h16M9 3v5M15 3v5',rep:'M20 12a8 8 0 11-3-6.2M20 4v4h-4M8 12l3 3 5-6',moon:'M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z',map:'M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2zM9 4v14M15 6v14',bars:'M5 20V10M12 20V4M19 20v-7',check:'M4 12l5 5L20 6',note:'M6 3h9l3 3v15H6zM9 11h6M9 15h6',plus:'M12 5v14M5 12h14',target:'M12 3a9 9 0 100 18 9 9 0 000-18zM12 8a4 4 0 100 8 4 4 0 000-8zM12 12h.01'};
const icone=d=>`<svg class="i" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ic=n=>icone(ICONS[n]);
const tit=(icon,text,cor=0,extra='')=>`<div class="tit"><span class="ico" style="--c:var(--c${cor})">${ic(icon)}</span><h2>${text}</h2>${extra}</div>`;
function streak(h){let d=new Date(),n=0;if(!h.log?.[iso(d)])d=addDays(d,-1);while(h.log?.[iso(d)]){n++;d=addDays(d,-1)}return n}
function progress(g,seen=new Set()){
  if(seen.has(g.id))return 0;seen.add(g.id);
  const parts=[...all('goal').filter(c=>c.parent===g.id).map(c=>progress(c,seen)),...all('task').filter(t=>t.goal===g.id).map(t=>t.done?100:0)];
  return parts.length?Math.round(parts.reduce((a,b)=>a+b,0)/parts.length):(Number(g.pct)||0);
}
function ritmo(g,p){
  const hoje=parse(today()),q=new Date(hoje.getFullYear(),Math.floor(hoje.getMonth()/3)*3,1);
  let ini,n;
  if(g.level==='ano'){const a=+g.year||hoje.getFullYear();ini=new Date(a,0,1);n=Math.round((new Date(a+1,0,1)-ini)/864e5)}
  else if(g.level==='sem'){ini=g.start?addDays(parse(g.start),-((parse(g.start).getDay()+6)%7)):monday();n=7}
  else{const t=parseInt(String(g.id).slice(1,9),36),criada=t>Date.UTC(2025,0,1)&&t<Date.now()+864e5?new Date(new Date(t).setHours(0,0,0,0)):q;ini=g.start?parse(g.start):criada;n=90}
  const dia=Math.round((hoje-ini)/864e5)+1;
  const quando=dia<1?`Começa em ${fmt(iso(ini))}`:dia>n?`Prazo encerrado em ${fmt(iso(addDays(ini,n-1)))}`:`Dia ${dia} de ${n}, ${n-dia===1?'falta 1':'faltam '+(n-dia)}`;
  if(p>=100)return{nome:'Concluída',cor:'var(--ok)',quando};
  if(dia<1)return{nome:'Planejada',cor:'var(--brand)',quando};
  const dif=p-Math.min(n,dia-1)/n*100;
  return dif>=-10?{nome:'No ritmo',cor:'var(--ok)',quando}:dif>=-25?{nome:'Ajustar',cor:'var(--amber)',quando}:{nome:'Fora do ritmo',cor:'var(--danger)',quando};
}
const linked=g=>all('goal').some(c=>c.parent===g.id)||all('task').some(t=>t.goal===g.id);
const LEVEL={ano:'Ano',tri:'Trimestre',sem:'Semana'};
const goalOptions=()=>'<option value="">Sem meta</option>'+all('goal').map(g=>`<option value="${g.id}">${LEVEL[g.level]||''}: ${esc(g.title)}</option>`).join('');

/* ---------- trabalho ---------- */
const works=()=>cfg().works||[];
const whenOf=x=>String((x.k==='event'||x.k==='block'?x.date:x.due)||'');
const timeOf=x=>String(x.time||x.start||'');
const stepsOf=x=>Array.isArray(x.steps)?x.steps:[];
const inWork=(x,w)=>!w||x.work===w;
const workTag=x=>works().find(w=>w.id===x.work)?.name||'';
const workColor=id=>{const i=works().findIndex(w=>w.id===id);if(i<0)return'';const c=works()[i].c;return`var(--c${Number.isInteger(c)?c%6:i%6})`};
const tabTag=x=>workTag(x)?`<span class="tag cor" style="--c:${workColor(x.work)}">${esc(workTag(x))}</span>`:'';
const workOptions=sel=>'<option value="">Sem aba</option>'+works().map(w=>`<option value="${esc(w.id)}" ${sel===w.id?'selected':''}>${esc(w.name)}</option>`).join('');
const KIND={event:'Ação ou reunião',block:'Horário reservado',deadline:'Prazo de entrega',task:'Tarefa'};
function actCard(x){
  const s=stepsOf(x),n=s.filter(p=>p.done).length,open=st.open===x.id;
  return`<article class="act" data-r="x-${x.id}"><div class="row"><input type="checkbox" id="c-${x.id}" data-act="toggle" data-id="${x.id}" ${x.done?'checked':''} aria-label="Concluída"><div class="grow"><b class="${x.done?'done':''}">${esc(x.title)}</b><div class="muted">${whenOf(x)<today()?esc(fmt(whenOf(x)))+' · ':''}${timeOf(x)?esc(timeOf(x))+' · ':''}${KIND[x.k]||''}${tabTag(x)}</div></div>${delBtn(x.id)}</div>
  ${s.length?`<div class="bar" aria-hidden="true"><i style="width:${Math.round(n/s.length*100)}%"></i></div>`:''}
  <button class="passos" data-act="open" data-id="${x.id}" aria-expanded="${open}">${open?'Fechar':'Passo a passo'}${s.length?` (${n}/${s.length})`:''}</button>
  ${open?`<div class="painel"><ol class="steps">${s.map((p,i)=>`<li class="row" data-r="p-${x.id}-${i}"><input type="checkbox" id="sk-${x.id}-${i}" data-act="stepdone" data-id="${x.id}" data-i="${i}" ${p.done?'checked':''} aria-label="Passo ${i+1} feito"><b>${i+1}</b><textarea class="passo grow" rows="2" id="st-${x.id}-${i}" data-field="steptext" data-id="${x.id}" data-i="${i}" aria-label="Passo ${i+1}">${esc(p.t)}</textarea><span class="ops">${i?`<button class="quiet" data-act="stepup" data-id="${x.id}" data-i="${i}" aria-label="Subir passo ${i+1}">↑</button>`:''}<button class="quiet ${st.armed===x.id+':'+i?'danger':''}" data-act="stepdel" data-id="${x.id}" data-i="${i}" aria-label="Apagar passo ${i+1}">${st.armed===x.id+':'+i?'Apagar?':'✕'}</button></span></li>`).join('')}</ol>
   <form class="add" data-form="step" data-id="${x.id}"><input class="grow" id="ns-${x.id}" data-draft required placeholder="${s.length?'Próximo passo':'Primeiro passo'}" aria-label="Novo passo"><button class="primary">Adicionar passo</button></form>
   <textarea id="ob-${x.id}" data-field="obs" data-id="${x.id}" aria-label="Anotações desta ação" placeholder="Anotações: o que aconteceu, o que falta, materiais">${esc(x.obs)}</textarea>
   ${works().length?`<label class="row">Aba <select id="wk-${x.id}" data-field="work" data-id="${x.id}">${workOptions(x.work)}</select></label>`:''}</div>`:''}</article>`;
}

/* ---------- telas ---------- */
const pomo={end:0,left:0,mode:'foco'};
try{Object.assign(pomo,JSON.parse(localStorage.getItem('meu-rumo-pomo')||'{}'))}catch(e){}
const savePomo=()=>{try{localStorage.setItem('meu-rumo-pomo',JSON.stringify(pomo))}catch(e){}};
const texto=(id,t)=>{const el=$(id);if(el.textContent!==t)el.textContent=t};
/* trava do foco: o aplicativo continua livre para usar; o que ela evita é a
   saída. Tela cheia, aviso ao fechar e, no app instalado no computador, a
   janela por cima das outras. */
const travado=()=>pomo.mode==='foco'&&pomo.end>Date.now();
let travaAberta=false,filaJanela=Promise.resolve();
const telaCheia=()=>{try{document.documentElement.requestFullscreen?.()?.catch(()=>{})}catch(e){}};
const avisarSaida=e=>{e.preventDefault();e.returnValue=''};
/* App instalado no computador: durante o foco a janela fica por cima das outras.
   Trocar essa opção recria a janela e recarrega a página; por isso só troca quando
   o que está salvo é diferente (uma vez por foco) e termina o serviço depois que a
   página volta. A posição de antes fica guardada no aparelho. */
const JANELA='meu-rumo-janela';
const lerJanela=()=>{try{return JSON.parse(localStorage.getItem(JANELA))||{}}catch(e){return{}}};
const guardarJanela=v=>{try{localStorage.setItem(JANELA,JSON.stringify(v))}catch(e){}};
function ajustarJanela(){
  filaJanela=filaJanela.then(async()=>{
    const w=desktop?.window;if(!w?.setOptions||!w.getOptions)return;
    const sim=travado(),salvo=lerJanela(),pedido=sim?'foco:'+pomo.end:'livre';
    const porCima=!!(await w.getOptions())?.options?.alwaysOnTop;
    if(sim!==porCima&&salvo.pedido!==pedido){
      if(sim){await desktop.permissions?.request?.(['overlay']);salvo.antes=await w.getBounds?.()}
      guardarJanela({...salvo,pedido});
      salvarPendentes();
      removeEventListener('beforeunload',avisarSaida); // senão o aviso de saída impede recriar a janela
      let r;
      try{r=await w.setOptions(sim?{alwaysOnTop:true}:{})}
      finally{if(!r?.reloading&&travado())addEventListener('beforeunload',avisarSaida)}
      if(r?.reloading)return;
    }
    if(sim){
      const tela=(await desktop.screen?.getAllDisplays?.())?.[0];
      if(tela)await w.setBounds(tela.workArea);
    }else if(salvo.antes){
      await w.setBounds(salvo.antes);guardarJanela({pedido:'livre'});
    }
  }).catch(()=>{});
}
function travar(){
  const sim=travado();
  if(sim)$('trv-cheia').hidden=!document.fullscreenEnabled||!!document.fullscreenElement;
  if(sim===travaAberta)return;
  travaAberta=sim;
  $('trv').hidden=!sim;$('pgo').parentElement.hidden=sim;
  document.querySelectorAll('#ppanel [data-act=preset],#ppanel input').forEach(x=>x.disabled=sim);
  // o aviso só existe durante o foco: fora dele a página pode voltar na hora pelo botão Voltar
  if(sim)addEventListener('beforeunload',avisarSaida);
  else{
    removeEventListener('beforeunload',avisarSaida);
    if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
  }
  ajustarJanela();
}
document.addEventListener('fullscreenchange',()=>travar());
// saiu da tela cheia durante o foco: o próximo toque no aplicativo volta. Campos, listas
// e botões que abrem algo do aparelho ficam de fora, porque a tela cheia fecharia o que abriram
const SEM_TELA_CHEIA='input,select,textarea,label,#trv-sair,[data-act=export],[data-act=copiarlink],[data-act=instalar],[data-act=abrirapp]';
document.addEventListener('click',e=>{if(travado()&&document.fullscreenEnabled&&!document.fullscreenElement&&!e.target.closest(SEM_TELA_CHEIA))telaCheia()},true);
// saída de emergência: só depois de segurar por 5 segundos
let segura=0;
const soltar=()=>{clearTimeout(segura);segura=0;$('trv-sair').classList.remove('segurando')};
const segurar=()=>{
  if(segura)return;$('trv-sair').classList.add('segurando');
  segura=setTimeout(()=>{soltar();if(travado()){comecarOuPausar();render();toast('Foco pausado.')}},5000);
};
$('trv-sair').addEventListener('pointerdown',segurar);
for(const ev of ['pointerup','pointerleave','pointercancel','blur','keyup'])$('trv-sair').addEventListener(ev,soltar);
$('trv-sair').addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();segurar()}});
$('trv-sair').addEventListener('contextmenu',e=>e.preventDefault());
function renderPomo(){
  travar();
  const on=!!(pomo.end||pomo.left||pomo.mode==='pausa'),resta=pomoLeft(),t=clock(resta),mode=pomo.mode==='foco'?'Hora de focar':'Pausa';
  texto('ptime',t);texto('pomo',t);texto('pmode',mode);texto('pgo',pomo.end?'Pausar':'Começar');
  $('ptime').hidden=!on;
  const botao=$('pbtn'),nome=on?`Foco (Pomodoro): ${t}, ${mode}`:'Foco (Pomodoro)';
  botao.classList.toggle('on',on);botao.closest('.top').classList.toggle('rodando',on);
  if(botao.getAttribute('aria-label')!==nome)botao.setAttribute('aria-label',nome);
  // o anel, os campos e o resumo do dia só existem com o painel aberto
  if($('ppanel').hidden)return;
  const tot=(pomo.mode==='foco'?(pomo.dur||cfg().focus):cfg().pause)*60;
  $('pring').style.setProperty('--p',on?Math.min(100,Math.max(0,100-resta/tot*100)):0);
  const d=get('day-'+today())||{};
  texto('phoje',d.sessions?`Hoje: ${d.focusMin} min em foco, ${d.sessions} ${d.sessions>1?'sessões':'sessão'}`:'Hoje: nenhuma sessão concluída ainda');
  for(const[id,k]of[['cf','focus'],['cp','pause']]){const el=$(id),v=String(cfg()[k]);if(document.activeElement!==el&&el.value!==v)el.value=v}
}
function showPomo(open){$('ppanel').hidden=!open;$('pbtn').setAttribute('aria-expanded',open);if(open)renderPomo()}
const cfg=()=>get('cfg')||{id:'cfg',k:'cfg',focus:25,pause:5};
const pomoLeft=()=>pomo.end?Math.max(0,Math.round((pomo.end-Date.now())/1000)):(pomo.left||cfg()[pomo.mode==='foco'?'focus':'pause']*60);
const clock=s=>pad(Math.floor(s/60))+':'+pad(s%60);

const screens={
hoje(){
  const t=today(),now=new Date();
  const day=get('day-'+t)||{prios:[]},ontem=get('day-'+iso(addDays(now,-1)));
  const tasks=all('task').filter(x=>!x.done&&x.due&&x.due<=t).sort((a,b)=>a.due.localeCompare(b.due));
  const ag=dayItems(t),habits=all('habit');
  const prios=(day.prios||[]).filter(p=>p?.text),pf=prios.filter(p=>p.done).length,hf=habits.filter(h=>h.log?.[t]).length,feitos=pf+hf,meta=prios.length+habits.length,pct=meta?Math.round(feitos/meta*100):0;
  const ola=now.getHours()<12?'Bom dia':now.getHours()<18?'Boa tarde':'Boa noite';
  const week=[...Array(7)].map((_,i)=>{const d=addDays(monday(),i),k=iso(d),has=dayItems(k).length||all('task').some(x=>!x.done&&x.due===k)||all('deadline').some(x=>!x.done&&x.due===k);return`<a href="#semana" ${k===t?'aria-current="date"':''} aria-label="${fmt(k,{weekday:'long',day:'numeric',month:'long'})}${has?', com itens':''}"><small>${fmt(k,{weekday:'short'}).replace('.','')}</small><b>${d.getDate()}</b><i class="${has?'tem':''}"></i></a>`}).join('');
  const momentos=[['m','Manhã'],['t','Tarde'],['n','Noite'],['','Qualquer hora']],usa=habits.some(h=>h.momento);
  const chip=h=>`<button class="chip" data-r="c-${h.id}" data-act="habit" data-id="${h.id}" data-date="${t}" aria-pressed="${!!h.log?.[t]}">${esc(h.name)}</button>`;
  const chips=usa?momentos.map(([m,n])=>{const l=habits.filter(h=>(h.momento||'')===m);return l.length?`<span class="momento">${n}</span>${l.map(chip).join('')}`:''}).join(''):habits.map(chip).join('');
  const humor=[['bom','Rendeu bem'],['medio','Mais ou menos'],['dificil','Foi difícil']];
  // o que está em aberto, mais o resolvido hoje (dá para desmarcar se foi sem querer)
  const espera=all('wait').filter(x=>!x.done||x.doneAt===t).sort((a,b)=>!!a.done-!!b.done||String(a.since).localeCompare(String(b.since)));
  const abertos=espera.filter(x=>!x.done).length;
  const desde=d=>{const n=Math.round((parse(t)-parse(d||t))/864e5);return n>1?`há ${n} dias`:n===1?'desde ontem':'desde hoje'};
  const waitRow=x=>`<div class="row" data-r="w-${x.id}"><input type="checkbox" id="c-${x.id}" data-act="toggle" data-id="${x.id}" ${x.done?'checked':''} aria-label="Resolvido"><div class="grow"><span class="${x.done?'done':''}">${esc(x.title)}</span><div class="sub"><span class="muted">${x.who?esc(x.who)+' · ':''}${desde(x.since)}</span>${x.done?'':`<button class="quiet" data-act="priorizar" data-id="${x.id}">Virar prioridade</button>`}</div></div>${delBtn(x.id)}</div>`;
  return`<section class="capa"><div><span class="ola">${ola}</span><h1>${esc(now.toLocaleDateString('pt-BR',{weekday:'long',day:'numeric',month:'long'}).replace(/^./,c=>c.toUpperCase()))}</h1></div>
  <div class="anel" style="--p:${pct}" role="img" aria-label="${feitos} de ${meta} prioridades e hábitos feitos hoje"><span><b>${pct}%</b>do dia</span></div>
  <div class="strip">${week}</div></section>
  <div class="grid iguais tres">
  <section class="card">${tit('check','Vence hoje ou atrasou',3)}<div class="list">${tasks.map(x=>taskRow(x,`<button class="quiet" data-act="adiar" data-id="${x.id}" aria-label="Passar para amanhã">Amanhã</button>`)).join('')||empty('Sem pendências com prazo.')}</div></section>
  <section class="card">${tit('flag','3 prioridades',4)}${[0,1,2].map(i=>{const p=day.prios?.[i]||{};return`<div class="row prio"><b>${i+1}</b><input type="text" id="p-${t}-${i}" data-field="prio" data-i="${i}" data-date="${t}" value="${esc(p.text)}" placeholder="O que não pode esperar" aria-label="Prioridade ${i+1}"><input type="checkbox" id="pc-${i}" data-act="prio" data-i="${i}" ${p.done?'checked':''} aria-label="Prioridade ${i+1} feita"></div>`}).join('')}${ontem?.amanha?`<p class="muted">Ontem você anotou para começar por: <b>${esc(ontem.amanha)}</b></p>`:''}</section>
  <section class="card">${tit('espera',abertos?`Lista de espera (${abertos})`:'Lista de espera',1)}<div class="list curta">${espera.map(waitRow).join('')||empty('Nada em espera. Anote o que depende de alguém ou não é para hoje.')}</div>
   <form class="add fim" data-form="wait"><input class="grow" id="wt-title" data-draft required placeholder="Esperando o quê?" aria-label="Item em espera"><input class="quem" id="wt-who" data-draft placeholder="De quem?" aria-label="De quem você espera"><button>Adicionar</button></form></section>
  <section class="card">${tit('cal','Compromissos',0)}<div class="list">${ag.map(agendaRow).join('')||empty('Nada marcado para hoje.')}</div>
   <form class="add fim" data-form="event"><input type="time" id="ev-time" data-draft aria-label="Hora"><input class="grow" id="ev-title" data-draft required placeholder="Novo compromisso" aria-label="Compromisso"><button>Adicionar</button></form></section>
  <section class="card">${tit('moon','Fechar o dia',5)}<div class="chips" role="group" aria-label="Como foi o dia">${humor.map(([v,n])=>`<button class="chip" data-act="mood" data-v="${v}" aria-pressed="${day.mood===v}">${n}</button>`).join('')}</div>
   <input id="d-bom-${t}" data-field="day" data-k="bom" data-date="${t}" value="${esc(day.bom)}" placeholder="O que funcionou hoje?" aria-label="O que funcionou hoje?">
   <input class="fim" id="d-am-${t}" data-field="day" data-k="amanha" data-date="${t}" value="${esc(day.amanha)}" placeholder="Amanhã começo por…" aria-label="Por onde começar amanhã"></section>
  <section class="card">${tit('rep','Hábitos de hoje',2)}<div class="chips">${chips||empty('Crie seu primeiro hábito na tela <a href="#habitos">Hábitos</a>.')}</div></section>
  </div>`;
},
semana(){
  const tres=st.range===3,start=tres?addDays(new Date(),st.week*3):monday(st.week),days=[...Array(st.range)].map((_,i)=>iso(addDays(start,i))),t=today();
  const base=iso(tres?monday():start),rk='review-'+base,rv=get(rk)||{steps:[],notes:''};
  const inbox=all('task').filter(x=>!x.done&&!x.quad).length;
  const from=iso(addDays(parse(base),-7));
  const doneN=all('task').filter(x=>x.done&&x.doneAt>=from&&x.doneAt<=iso(addDays(parse(base),6))).length;
  const steps=[`Esvaziar a caixa de entrada: <a href="#tarefas">${inbox} item(ns)</a>`,`Olhar a semana que passou: ${doneN} tarefa(s) concluída(s) desde ${fmt(from)}`,`Atualizar o progresso das <a href="#metas">metas</a>`,'Planejar os blocos da próxima semana'];
  const mins=s=>{const[h,m]=String(s).split(':').map(Number);return h*60+m};
  const soma=new Map();days.forEach(d=>dayItems(d).forEach(e=>{if(!e.start||!e.end)return;const n=mins(e.end)-mins(e.start);if(!(n>0))return;const k=workTag(e)?e.work:'';soma.set(k,(soma.get(k)||0)+n)}));
  const maior=Math.max(1,...soma.values()),horas=n=>Math.floor(n/60)+'h'+(n%60?pad(n%60):'');
  return`<div class="head gap"><h1>${fmt(days[0])} a ${fmt(days[days.length-1])}</h1><div class="row wrap"><span class="seg" role="group" aria-label="Quantos dias ver"><button data-act="range" data-n="7" aria-pressed="${!tres}">Semana</button><button data-act="range" data-n="3" aria-pressed="${tres}">3 dias</button></span><button data-act="week" data-d="-1" aria-label="Anterior">‹</button><button data-act="week" data-d="0">Hoje</button><button data-act="week" data-d="1" aria-label="Próximo">›</button><button class="primary" data-act="review">Revisão semanal</button></div></div>
  ${st.review?`<section class="card gap">${tit('check','Revisão semanal',2)}${steps.map((s,i)=>`<div class="row"><input type="checkbox" id="rv-${i}" data-act="step" data-key="${rk}" data-i="${i}" ${rv.steps?.[i]?'checked':''}><label class="grow" for="rv-${i}">${s}</label></div>`).join('')}<textarea id="${rk}" data-field="review" data-key="${rk}" aria-label="Anotações da revisão" placeholder="O que funcionou? O que muda na próxima semana?">${esc(rv.notes)}</textarea></section>`:''}
  <section class="card gap">${tit('plus','Reservar um horário',0)}<form class="add" data-form="block">
   <select id="bl-day" data-draft aria-label="Dia">${days.map(d=>`<option value="${d}" ${d===t?'selected':''}>${fmt(d,{weekday:'short',day:'2-digit',month:'2-digit'})}</option>`).join('')}</select>
   <label class="row">de <input type="time" id="bl-start" data-draft required></label><label class="row">até <input type="time" id="bl-end" data-draft></label>
   ${works().length?`<select id="bl-work" data-draft aria-label="Aba">${workOptions('')}</select>`:''}
   <input class="grow" id="bl-title" data-draft required placeholder="Ex.: preparar a apresentação" aria-label="Atividade"><button class="primary">Reservar</button></form></section>
  <div class="week gap ${tres?'tres':''}">${days.map(d=>`<div class="day ${d===t?'today':''}" data-r="d-${d}"><h3>${esc(fmt(d,{weekday:'long'}).replace('-feira',''))}<span class="muted">${fmt(d)}</span></h3>${dayItems(d).map(e=>`<div class="block row" data-r="b-${e.id}" style="${workTag(e)?'--c:'+workColor(e.work):''}"><span class="grow"><b>${esc(e.start||'')}${e.end?'–'+esc(e.end):''}</b>${esc(e.title)}</span>${delBtn(e.id)}</div>`).join('')||'<p class="muted" style="margin-top:8px">Livre</p>'}</div>`).join('')}</div>
  ${soma.size?`<section class="card">${tit('bars','Para onde vai o tempo reservado',1)}${[...soma].sort((a,b)=>b[1]-a[1]).map(([k,n])=>`<div class="tempo"><span>${esc(k?workTag({work:k}):'Sem aba')}</span><div class="bar"><i style="width:${Math.round(n/maior*100)}%;${k?'--c:'+workColor(k):''}"></i></div><b>${horas(n)}</b></div>`).join('')}<p class="muted">Compare com suas metas. O que mais importa está recebendo tempo?</p></section>`:''}`;
},
tarefas(){
  const every=all('task'),projs=[...new Set(every.map(t=>t.proj).filter(Boolean))].sort();
  if(st.proj&&!projs.includes(st.proj))st.proj='';
  const open=every.filter(t=>!t.done&&(!st.proj||t.proj===st.proj)).sort((a,b)=>(a.due||'9').localeCompare(b.due||'9'));
  const Q=[[1,'Fazer agora','Importante e urgente'],[2,'Agendar','Importante, sem urgência'],[3,'Delegar','Urgente, pouco importante'],[4,'Eliminar','Nem urgente nem importante']];
  const mover=t=>`<select data-field="quad" data-id="${t.id}" id="m-${t.id}" aria-label="Mover" style="max-width:9.6em"><option value="0">Entrada</option>${Q.map(q=>`<option value="${q[0]}" ${t.quad===q[0]?'selected':''}>${q[1]}</option>`).join('')}</select>`;
  const inbox=open.filter(t=>!t.quad),done=every.filter(t=>t.done).sort((a,b)=>(b.doneAt||'').localeCompare(a.doneAt||'')).slice(0,30);
  return`<h1 class="hero">Tarefas</h1>
  <section class="card" style="margin-bottom:16px"><form class="add" data-form="task">
   <input class="grow" id="tk-title" data-draft required placeholder="Nova tarefa" aria-label="Tarefa">
   <select id="tk-quad" data-draft aria-label="Prioridade"><option value="0">Caixa de entrada</option>${Q.map(q=>`<option value="${q[0]}">${q[1]}</option>`).join('')}</select>
   <label class="row">Prazo <input type="date" id="tk-due" data-draft></label>
   <input id="tk-proj" data-draft list="projs" placeholder="Projeto" aria-label="Projeto"><datalist id="projs">${projs.map(p=>`<option value="${esc(p)}">`).join('')}</datalist>
   <input id="tk-tag" data-draft placeholder="Etiqueta" aria-label="Etiqueta">
   <select id="tk-goal" data-draft aria-label="Meta">${goalOptions()}</select><button class="primary">Adicionar</button></form></section>
  ${projs.length?`<div class="chips hero"><button class="chip" data-act="proj" data-p="" aria-pressed="${!st.proj}">Todos</button>${projs.map(p=>`<button class="chip" data-act="proj" data-p="${esc(p)}" aria-pressed="${st.proj===p}">${esc(p)}</button>`).join('')}</div>`:''}
  <section class="card" style="margin-bottom:16px">${tit('note',`Caixa de entrada (${inbox.length})`,0)}<div class="list">${inbox.map(t=>taskRow(t,mover(t))).join('')||empty('Entrada vazia. Tudo organizado.')}</div></section>
  <div class="grid iguais">${Q.map(q=>`<section class="quad q${q[0]}"><h2>${q[1]}</h2><p class="muted" style="margin:0 0 8px">${q[2]}</p><div class="list">${open.filter(t=>t.quad===q[0]).map(t=>taskRow(t,mover(t))).join('')||empty('Vazio')}</div></section>`).join('')}</div>
  ${done.length?`<div style="margin-top:18px"><button data-act="done" aria-expanded="${st.done}">${st.done?'Ocultar':'Ver'} concluídas (${done.length})</button></div>${st.done?`<section class="card" style="margin-top:12px">${tit('check','Concluídas recentes',2)}<div class="list">${done.map(t=>taskRow(t)).join('')}</div></section>`:''}`:''}`;
},
metas(){
  const goals=all('goal'),ids=new Set(goals.map(g=>g.id)),now=new Date(),y=now.getFullYear()+(now.getMonth()===11?1:0);
  const areas=cfg().areas||[],EST=[['Bem','var(--ok)'],['Atenção','var(--amber)'],['Urgente','var(--danger)']];
  const PAPEL={main:'Principal',side:'Secundária',keep:'Manutenção'};
  const node=(g,seen=new Set())=>{if(seen.has(g.id))return'';seen.add(g.id);const p=progress(g),r=ritmo(g,p);return`<div class="list" data-r="m-${g.id}"><div class="row"><span class="grow"><b>${esc(g.title)}</b><span class="tag">${LEVEL[g.level]||''}${g.level==='ano'&&g.year?' '+esc(g.year):''}</span>${PAPEL[g.role]?`<span class="tag ${g.role==='main'?'principal':''}">${PAPEL[g.role]}</span>`:''}</span><b>${p}%</b>${delBtn(g.id)}</div><div class="bar"><i style="width:${Math.min(100,p)}%"></i></div>
   <div class="row wrap"><span class="status" style="--c:${r.cor}">${r.nome}</span><span class="muted grow">${r.quando}</span><button class="quiet" data-act="gps" data-id="${g.id}" aria-expanded="${st.goal===g.id}">Plano</button></div>
   ${linked(g)?'':`<input type="range" id="r-${g.id}" data-field="pct" data-id="${g.id}" min="0" max="100" step="5" value="${p}" aria-label="Progresso de ${esc(g.title)}">`}<div class="child list">${goals.filter(c=>c.parent===g.id).map(c=>node(c,seen)).join('')}</div></div>`};
  const ordem={main:0,side:1,keep:3};
  const roots=goals.filter(g=>!g.parent||!ids.has(g.parent)).sort((a,b)=>(ordem[a.role]??2)-(ordem[b.role]??2));
  const sel=st.goal&&get(st.goal);
  const campo=(g,k,label,ph)=>`<label class="f">${label}<textarea id="g-${k}-${g.id}" data-field="gps" data-k="${k}" data-id="${g.id}" placeholder="${ph}">${esc(g[k])}</textarea></label>`;
  return`<h1 class="gap">Metas</h1>
  <section class="card gap">${tit('map','Mapa da vida',2)}<p class="muted">Liste as áreas da sua vida e toque em cada uma para marcar como ela está: bem, atenção ou urgente.</p>
   ${areas.length?`<div class="chips">${areas.map(a=>{const e=EST[a.s]||EST[0];return`<span class="area" style="--c:${e[1]}"><button class="estado" data-act="area" data-id="${esc(a.id)}" aria-label="${esc(a.name)}: ${e[0]}. Toque para mudar"><i></i>${esc(a.name)} <small>${e[0]}</small></button><button class="quiet ${st.armed==='area:'+a.id?'danger':''}" data-act="areadel" data-id="${esc(a.id)}" aria-label="Apagar área ${esc(a.name)}">${st.armed==='area:'+a.id?'Apagar?':'✕'}</button></span>`}).join('')}</div>`:''}
   <form class="add" data-form="area"><input class="grow" id="ar-name" data-draft required maxlength="30" placeholder="Ex.: Saúde, Família, Estudos, Finanças" aria-label="Nova área"><button>Adicionar área</button></form></section>
  <section class="card gap">${tit('target','Nova meta',1)}<form class="add" data-form="goal">
   <input class="grow" id="gl-title" data-draft required placeholder="O que você quer alcançar" aria-label="Meta">
   <select id="gl-level" data-draft aria-label="Prazo"><option value="tri">De 90 dias</option><option value="ano">Do ano</option><option value="sem">Da semana</option></select>
   <select id="gl-role" data-draft aria-label="Peso"><option value="">Sem peso definido</option><option value="main">Principal</option><option value="side">Secundária</option><option value="keep">Manutenção</option></select>
   <label class="row">Ano <input type="number" id="gl-year" data-draft value="${y}" style="width:6em"></label>
   <select id="gl-parent" data-draft aria-label="Faz parte de">${goalOptions().replace('Sem meta','Não faz parte de outra')}</select><button class="primary">Criar meta</button></form>
   <p class="muted">Escolha uma meta principal de 90 dias para o trabalho e uma para a vida. O resto pode ficar em manutenção.</p></section>
  ${sel?`<section class="card gap" id="gps">${tit('note','Plano: '+esc(sel.title),0,'<button class="quiet" data-act="gps" data-id="'+sel.id+'">Fechar</button>')}<div class="gps">${campo(sel,'why','Por que essa meta importa','O que muda quando eu chegar lá')}${campo(sel,'avoid','O que não quero sacrificar','Ex.: sono, tempo com a família')}${campo(sel,'plan','3 a 5 passos principais','Um passo por linha')}${campo(sel,'system','O que faço todo dia ou toda semana','Ex.: 30 minutos, segunda a sexta')}</div></section>`:''}
  <div class="grid">${roots.map(g=>`<section class="card" data-r="g-${g.id}">${node(g)}</section>`).join('')||`<section class="card wide">${empty('Comece por uma meta de 90 dias. Depois divida em passos da semana.')}</section>`}</div>`;
},
habitos(){
  const base=new Date(),m=new Date(base.getFullYear(),base.getMonth()+st.month,1),len=new Date(m.getFullYear(),m.getMonth()+1,0).getDate(),t=today();
  return`<div class="head hero"><h1>Hábitos</h1><div class="row"><button data-act="month" data-d="-1" aria-label="Mês anterior">‹</button><b>${esc(m.toLocaleDateString('pt-BR',{month:'long',year:'numeric'}))}</b><button data-act="month" data-d="1" aria-label="Próximo mês">›</button></div></div>
  <section class="card" style="margin-bottom:16px"><form class="add" data-form="habit"><input class="grow" id="hb-name" data-draft required placeholder="Ex.: ler 10 páginas" aria-label="Hábito"><select id="hb-mom" data-draft aria-label="Momento do dia"><option value="">Qualquer hora</option><option value="m">Manhã</option><option value="t">Tarde</option><option value="n">Noite</option></select><button class="primary">Criar hábito</button></form></section>
  <div class="grid">${all('habit').map(h=>`<section class="card" data-r="h-${h.id}"><div class="head"><h2>${esc(h.name)}</h2>${delBtn(h.id)}</div><span class="muted">${streak(h)} dia(s) seguidos</span><div class="month">${'DSTQQSS'.split('').map(c=>`<span>${c}</span>`).join('')}${'<span></span>'.repeat(m.getDay())}${Array.from({length:len},(_,i)=>{const d=iso(new Date(m.getFullYear(),m.getMonth(),i+1));return`<button data-act="habit" data-id="${h.id}" data-date="${d}" class="${d===t?'today':''}" aria-pressed="${!!h.log?.[d]}" aria-label="${fmt(d)}" ${d>t?'disabled':''}>${i+1}</button>`}).join('')}</div></section>`).join('')||`<section class="card wide">${empty('Nenhum hábito ainda. Comece com um só, bem pequeno.')}</section>`}</div>`;
},
trabalho(){
  const t=today(),ws=works();
  if(st.work&&!ws.some(w=>w.id===st.work))st.work='';
  const agenda=[...all('event'),...all('block'),...all('deadline'),...all('task')].filter(x=>whenOf(x)&&inWork(x,st.work)).sort((a,b)=>(whenOf(a)+timeOf(a)).localeCompare(whenOf(b)+timeOf(b)));
  const late=agenda.filter(x=>!x.done&&whenOf(x)<t&&(x.k==='deadline'||x.k==='task'));
  const next=agenda.filter(x=>!x.done&&whenOf(x)>=t);
  const emAberto=new Set([...late,...next]);
  const past=agenda.filter(x=>!emAberto.has(x)).reverse().slice(0,30);
  const dayName=d=>d===t?'Hoje':fmt(d,{weekday:'long',day:'2-digit',month:'2-digit'}).replace(/^./,c=>c.toUpperCase());
  const porDia=new Map();
  for(const x of next){const d=whenOf(x);porDia.has(d)?porDia.get(d).push(x):porDia.set(d,[x])}
  const groups=[...porDia].map(([d,l])=>`<h3>${esc(dayName(d))}</h3>${l.map(actCard).join('')}`).join('');
  const start=monday(st.sweek),wk=iso(start),key=`plan-${st.work||'geral'}-${wk}`,p=get(key)||{text:''},name=ws.find(w=>w.id===st.work)?.name||'Geral';
  const others=st.work?[]:ws.map(w=>({...w,text:get(`plan-${w.id}-${wk}`)?.text})).filter(w=>w.text);
  return`<h1 class="hero">Trabalho</h1>
  <div class="chips" style="margin-bottom:12px" role="group" aria-label="Abas"><button class="chip" data-act="work" data-w="" aria-pressed="${!st.work}">Tudo</button>${ws.map(w=>`<button class="chip" style="--c:${workColor(w.id)}" data-act="work" data-w="${esc(w.id)}" aria-pressed="${st.work===w.id}"><span class="ponto"></span>${esc(w.name)}</button>`).join('')}<button class="chip nova" data-act="newtab" aria-expanded="${st.newTab}">+ Nova aba</button></div>
  ${st.newTab?`<form class="add hero" data-form="work"><input class="grow" id="nw-name" data-draft required maxlength="40" placeholder="Nome da aba (projeto, cliente, setor)" aria-label="Nome da nova aba"><button class="primary">Adicionar</button></form>`:''}
  ${st.work?`<div class="hero"><button class="quiet ${st.armed==='work'?'danger':''}" data-act="workdel">${st.armed==='work'?'Confirmar remoção?':'Remover esta aba'}</button></div>`:''}
  <section class="card gap">${tit('plus','Planejar uma ação',0)}<form class="add" data-form="action">
   <input class="grow" id="ac-title" data-draft required placeholder="O que vai ser feito" aria-label="Ação">
   <select id="ac-kind" name="kind" data-draft aria-label="Tipo"><option value="event">Ação ou reunião</option><option value="deadline">Prazo de entrega</option></select>
   ${ws.length?`<select id="ac-work-${esc(st.work||'all')}" name="work" data-draft aria-label="Aba">${workOptions(st.work)}</select>`:''}
   <input type="date" id="ac-date" data-draft required value="${t}" aria-label="Data"><input type="time" id="ac-time" data-draft aria-label="Hora"><button class="primary">Agendar</button></form></section>
  <section class="card gap">${tit('cal','Agendado',1)}
   ${late.length?`<h3 class="late">Atrasado</h3>${late.map(actCard).join('')}`:''}
   ${groups||(late.length?'':empty('Nada agendado. O que você marcar em Início, Semana ou Tarefas com prazo também aparece aqui.'))}
   ${past.length?`<button class="quiet" data-act="past" aria-expanded="${st.past}">${st.past?'Ocultar':'Ver'} anteriores e concluídos (${past.length})</button>${st.past?past.map(actCard).join(''):''}`:''}</section>
  <section class="card">${tit('note',`Anotações da semana · ${esc(name)}`,2)}
   <div class="row"><button data-act="sweek" data-d="-1" aria-label="Semana anterior">‹</button><b>${fmt(wk)} a ${fmt(iso(addDays(start,6)))}</b><button data-act="sweek" data-d="1" aria-label="Próxima semana">›</button></div>
   <textarea id="${esc(key)}" data-field="plan" data-key="${esc(key)}" aria-label="Anotações da semana" placeholder="Objetivos, atividades, materiais e pendências da semana">${esc(p.text)}</textarea>
   <div class="row"><input type="checkbox" id="pl-ok" data-act="planok" data-key="${esc(key)}" ${p.done?'checked':''}><label for="pl-ok">Planejamento pronto</label></div>
   ${others.map(w=>`<div class="act"><button class="passos" data-act="work" data-w="${esc(w.id)}">${esc(w.name)} ›</button><div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(w.text)}</div></div>`).join('')}</section>`;
},
config(){
  const cur=document.documentElement.dataset.modo||'auto';
  const temas=[['claro','Claro','M12 8a4 4 0 100 8 4 4 0 000-8zM12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5'],['escuro','Escuro','M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z'],['auto','Automático','M4 5h16v11H4zM9 20h6M12 16v4']];
  return`<h1 class="hero">Configurações</h1><div class="grid">
  <section class="card wide">${tit('moon','Aparência',1)}<div class="chips" role="group" aria-label="Tema">${temas.map(([m,n,path])=>`<button class="chip" data-act="modo" data-m="${m}" aria-pressed="${cur===m}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${path}"/></svg>${n}</button>`).join('')}</div>${empty('Automático segue o tema do aparelho. A escolha vale para este aparelho.')}</section>
  <section class="card wide">${tit('menu','Design do menu',3)}<div class="chips" role="group" aria-label="Design do menu">${[['arco','Arco'],['simples','Simples']].map(([m,n])=>`<button class="chip" data-act="menu" data-m="${m}" aria-pressed="${document.documentElement.dataset.menu===m}">${n}</button>`).join('')}</div>${empty('Arco: botão embaixo, à esquerda no celular e à direita no computador. Simples: barra embaixo no celular e abas no topo no computador. '+(col?'Vale para todos os seus aparelhos.':'Vale para este aparelho.'))}</section>
  ${cartaoApp()}
  <section class="card">${tit('note','Exportar',0)}${empty('Baixe uma cópia de tudo o que você registrou.')}<div><button class="primary" data-act="export">Exportar backup</button></div>${st.exportText?`<textarea readonly aria-label="Backup em texto">${esc(st.exportText)}</textarea>${empty('Copie o texto e guarde em um arquivo .json.')}`:''}</section>
  <section class="card">${tit('plus','Importar',2)}${empty('Os itens do arquivo são somados aos atuais. Itens iguais são substituídos.')}<input type="file" id="imp" accept=".json,application/json" data-field="import" aria-label="Arquivo de backup"></section></div>`;
}};

/* ---------- desenho ---------- */
/* não redesenha no meio de um toque, para o clique não se perder */
let pointer=false,dirty=false,pointerT,first=true,entraT;
const entrar=()=>{view.classList.add('entra');clearTimeout(entraT);entraT=setTimeout(()=>view.classList.remove('entra'),1200)};
const release=()=>{clearTimeout(pointerT);pointerT=setTimeout(()=>{pointer=false;if(dirty){dirty=false;render()}},0)};
addEventListener('pointerdown',()=>{pointer=true;clearTimeout(pointerT);pointerT=setTimeout(release,1500)},true);
addEventListener('pointerup',release,true);
addEventListener('pointercancel',release,true);
/* atualiza só o que mudou, em vez de recriar a tela: menos trabalho para o celular
   e a rolagem das listas, o foco e o cursor ficam onde estão */
const molde=document.createElement('template');
const desenhado=new WeakMap();
const chave=n=>n.nodeType===1?(n.id||n.dataset.r||''):'';
function igualar(alvo,novo){
  const ficam=new Set();
  for(const n of novo.children){const k=chave(n);if(k)ficam.add(k)}
  let a=alvo.firstChild,b=novo.firstChild;
  const descartarSobras=()=>{while(a&&chave(a)&&!ficam.has(chave(a))){const prox=a.nextSibling;a.remove();a=prox}};
  while(b){
    const prox=b.nextSibling,k=chave(b);
    descartarSobras();
    let m=a;
    if(k){while(m&&chave(m)!==k)m=m.nextSibling}
    if(m&&m.nodeName===b.nodeName&&chave(m)===k){
      if(m===a)a=a.nextSibling;else alvo.insertBefore(m,a);
      if(!m.isEqualNode(b))atualizar(m,b);
    }else alvo.insertBefore(b,a);
    b=prox;
  }
  while(a){const prox=a.nextSibling;a.remove();a=prox}
}
function atualizar(m,b){
  if(m.nodeType!==1){m.nodeValue=b.nodeValue;return}
  for(const{name}of[...m.attributes])if(!b.hasAttribute(name)&&!(name==='style'&&m.nodeName==='TEXTAREA'))m.removeAttribute(name);
  for(const{name,value}of b.attributes)if(m.getAttribute(name)!==value)m.setAttribute(name,value);
  igualar(m,b);
}
function limpar(el){el.textContent='';desenhado.delete(el)}
/* devolve false quando não havia nada a mudar */
function pintar(el,html){
  if(desenhado.get(el)===html)return false;
  desenhado.set(el,html);
  if(!el.firstChild)el.innerHTML=html;
  else{molde.innerHTML=html;igualar(el,molde.content)}
  return true;
}
const opcaoPadrao=el=>Math.max(0,[...el.options].findIndex(o=>o.defaultSelected));
/* campos voltam a mostrar o que está salvo, menos o que está com o cursor */
function sincronizarCampos(foco){
  for(const el of view.querySelectorAll('input,textarea,select')){
    if(el===foco&&!el.matches('[type=checkbox],[type=file]'))continue;
    if(el.type==='checkbox')el.checked=el.defaultChecked;
    else if(el.nodeName==='SELECT')el.selectedIndex=opcaoPadrao(el);
    else if(el.type!=='file'&&el.value!==el.defaultValue)el.value=el.defaultValue;
  }
}
/* o que a pessoa digitou ou escolheu nos formulários e ainda não enviou */
function rascunhos(){
  const r=[];
  for(const el of view.querySelectorAll('[data-draft]')){
    const mexeu=el.nodeName==='SELECT'?el.selectedIndex>=0&&el.selectedIndex!==opcaoPadrao(el):el.value!==''&&el.value!==el.defaultValue;
    if(mexeu)r.push([el.id,el.value]);
  }
  return r;
}
function devolver(lista){
  for(const[id,val]of lista){
    const el=$(id);if(!el)continue;
    if(el.nodeName==='SELECT'&&![...el.options].some(o=>o.value===val))continue;
    if(el.value!==val)el.value=val;
  }
}

function marcarTela(v){
  const nav=$('nav');
  if(!nav.firstChild)nav.innerHTML=Object.entries(VIEWS).filter(([k])=>k!=='config').map(([k,[n,d]])=>`<a href="#${k}">${icone(d)}<span>${n}</span></a>`).join('');
  for(const a of [...nav.children,$('ajustes')])a.hash==='#'+v?a.setAttribute('aria-current','page'):a.removeAttribute('aria-current');
}

let quadro=0,pintando=false,diaPintado='';
/* junta várias chegadas de dados em um único desenho */
function agendar(){if(!quadro)quadro=requestAnimationFrame(()=>{quadro=0;render()})}
function render(){
  if(pintando)return agendar();
  if(quadro){cancelAnimationFrame(quadro);quadro=0}
  renderPomo();
  conferirMenu();
  if(pointer){dirty=true;return}
  pintando=true;
  try{desenhar(current())}finally{pintando=false}
}
function desenhar(v){
  marcarTela(v);
  diaPintado=today();
  if(!ready&&!items.size){pintar(view,empty('Carregando seus dados…'));return}
  const a=document.activeElement,foco=a&&view.contains(a)?a:null,fid=foco?.id||'';
  const digitado=fid&&foco.matches('textarea,input:not([type=checkbox]):not([type=file]),select')?foco.value:null;
  let sel=null;try{if(fid&&foco.selectionStart!=null)sel=[foco.selectionStart,foco.selectionEnd]}catch(e){}
  const guardados=rascunhos();
  const nota=v==='hoje'&&[...items.values()].some(i=>i.ex)?`<div class="note"><span>Há itens de <b>exemplo</b> na tela.</span><button data-act="undemo">Apagar exemplos</button></div>`:'';
  // sem mudança na tela e com os dados prontos, não há o que fazer
  if(!pintar(view,nota+screens[v]())&&ready)return;
  if(first){first=false;entrar()}
  sincronizarCampos(document.activeElement);
  devolver(guardados);
  if(!fid)return;
  const el=$(fid);
  if(!el||(el===foco&&document.activeElement===el))return;
  if(digitado!==null&&el.value!==digitado)el.value=digitado;
  el.focus({preventScroll:true});
  if(sel)try{el.setSelectionRange(sel[0],sel[1])}catch(e){}
}
let toastT;
function toast(m){$('toast').textContent=m;$('toast').hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>$('toast').hidden=true,3500)}

/* ---------- ações ---------- */
/* um bloco por ação (data-act) */
const registro=(id,padrao)=>get(id)||{id,...padrao};
const diaDe=data=>registro('day-'+data,{k:'day',prios:[]});
const tresPrios=dia=>[0,1,2].map(n=>({...dia.prios?.[n]}));
const alterar=(id,mudanca)=>{const x=get(id);if(x)put({...x,...mudanca(x)})};
const alternar=campo=>()=>{st[campo]=!st[campo];render()};
/* apagar pede um segundo toque */
const confirmar=(marca,apagar)=>{
  if(st.armed!==marca){st.armed=marca;render()}
  else{st.armed=null;apagar()}
};
function mexerPasso(acao,b){
  const{id,i}=b.dataset,x=get(id);if(!x)return;
  const s=stepsOf(x).map(p=>({...p})),n=+i;if(!s[n])return;
  const gravar=()=>put({...x,steps:s});
  if(acao==='feito'){s[n].done=b.checked;gravar()}
  else if(acao==='subir'){if(n>0)[s[n-1],s[n]]=[s[n],s[n-1]];gravar()}
  else confirmar(id+':'+n,()=>{s.splice(n,1);gravar()});
}
function comecarOuPausar(){
  if(pomo.end){pomo.left=pomoLeft();pomo.end=0}
  else{
    if(!pomo.left&&pomo.mode==='foco')pomo.dur=cfg().focus;
    pomo.end=Date.now()+pomoLeft()*1000;
  }
  savePomo();
}
async function exportar(){
  const text=JSON.stringify({app:'meu-rumo',items:[...items.values()]},null,1);
  if(downloads){try{await downloads.save({filename:`meu-rumo-backup-${today()}.json`,data:text});toast('Backup salvo.')}catch(err){if(err?.code!=='declined'){st.exportText=text;render()}}}
  else{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type:'application/json'}));a.download=`meu-rumo-backup-${today()}.json`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),2000);toast('Backup salvo.')}
}
const ACOES={
  modo:b=>setMode(b.dataset.m),
  menu:b=>setMenu(b.dataset.m),
  adiar:b=>{const x=get(b.dataset.id);if(x&&put({...x,due:iso(addDays(new Date(),1))}))toast('Passou para amanhã.')},
  mood:b=>{const x=diaDe(today());put({...x,ex:false,mood:x.mood===b.dataset.v?'':b.dataset.v})},
  priorizar:b=>{
    const x=get(b.dataset.id);if(!x)return;
    const dia=diaDe(today()),p=tresPrios(dia),i=p.findIndex(v=>!v.text);
    if(i<0)return toast('As 3 prioridades já estão preenchidas.');
    p[i]={text:x.title,done:false};
    if(put({...dia,prios:p,ex:false})){del(x.id);toast('Virou prioridade de hoje.')}
  },
  preset:b=>{
    if(pomo.end)return toast('Pause ou zere o cronômetro antes de mudar.');
    pomo.left=0;pomo.mode='foco';savePomo();put({...cfg(),focus:+b.dataset.f,pause:+b.dataset.p});
  },
  pomopanel:()=>showPomo($('ppanel').hidden),
  pomo:()=>{comecarOuPausar();if(travado()){telaCheia();showPomo(false);toast('Foco iniciado. Use o app até o tempo acabar.')}render()},
  telacheia:telaCheia,
  'pomo-reset':()=>{pomo.end=0;pomo.left=0;pomo.mode='foco';savePomo();render()},
  range:b=>{st.range=+b.dataset.n;st.week=0;render()},
  week:b=>{const d=+b.dataset.d;st.week=d?st.week+d:0;render()},
  sweek:b=>{st.sweek+=+b.dataset.d;render()},
  month:b=>{st.month+=+b.dataset.d;render()},
  done:alternar('done'),
  past:alternar('past'),
  review:alternar('review'),
  newtab:()=>{alternar('newTab')();if(st.newTab)setTimeout(()=>$('nw-name')?.focus(),30)},
  open:b=>{st.open=st.open===b.dataset.id?null:b.dataset.id;render()},
  work:b=>{st.work=b.dataset.w;render()},
  proj:b=>{st.proj=b.dataset.p;render()},
  gps:b=>{
    st.goal=st.goal===b.dataset.id?null:b.dataset.id;render();
    const plano=st.goal&&$('gps');
    // se o plano não cabe na tela, mostra o começo dele
    if(plano)plano.scrollIntoView({block:plano.offsetHeight>innerHeight-160?'start':'nearest',behavior:'smooth'});
  },
  area:b=>put({...cfg(),areas:(cfg().areas||[]).map(a=>a.id===b.dataset.id?{...a,s:((a.s||0)+1)%3}:a)}),
  areadel:b=>confirmar('area:'+b.dataset.id,()=>put({...cfg(),areas:(cfg().areas||[]).filter(a=>a.id!==b.dataset.id)})),
  workdel:()=>confirmar('work',()=>{const fora=st.work;st.work='';put({...cfg(),works:works().filter(w=>w.id!==fora)})}),
  del:b=>confirmar(b.dataset.id,()=>del(b.dataset.id)),
  stepdone:b=>mexerPasso('feito',b),
  stepup:b=>mexerPasso('subir',b),
  stepdel:b=>mexerPasso('apagar',b),
  toggle:b=>alterar(b.dataset.id,()=>({done:b.checked,doneAt:b.checked?today():''})),
  habit:b=>alterar(b.dataset.id,h=>{const log={...h.log},d=b.dataset.date;log[d]?delete log[d]:log[d]=1;return{log}}),
  prio:b=>{const x=diaDe(today()),p=tresPrios(x);p[b.dataset.i].done=b.checked;put({...x,prios:p,ex:false})},
  step:b=>{
    const x=registro(b.dataset.key,{k:'review',steps:[],notes:''}),s=[0,1,2,3].map(n=>!!x.steps?.[n]);
    s[b.dataset.i]=b.checked;put({...x,steps:s});
  },
  planok:b=>put({...registro(b.dataset.key,{k:'plan',text:''}),done:b.checked}),
  undemo:()=>{[...items.values()].filter(x=>x.ex).forEach(x=>write(x.id,null));render()},
  export:exportar,
  instalar:instalarApp,
  abrirapp:()=>{desktop.install.open().catch(()=>toast('Não consegui abrir. Abra pela lista de aplicativos.'))},
  copiarlink:copiarLink
};
const PEDEM_CONFIRMACAO=new Set(['del','stepdel','workdel','areadel']);
document.addEventListener('click',e=>{
  if(!$('ppanel').hidden&&!e.target.closest('#ppanel,#pbtn'))showPomo(false);
  const b=e.target.closest('[data-act]');
  if(!b){if(st.armed){st.armed=null;render()}return}
  const act=b.dataset.act;
  if(!PEDEM_CONFIRMACAO.has(act))st.armed=null;
  ACOES[act]?.(b);
});
function saveField(el){
  const{field,id,key,i,date}=el.dataset,val=el.value;
  const keep=o=>write(o.id,o);
  if(field==='prio'){const x=diaDe(date),p=tresPrios(x);if((p[i].text||'')===val)return;p[i].text=val;put({...x,prios:p,ex:false})}
  else if(field==='day'){const x=diaDe(date);if((x[el.dataset.k]||'')!==val)keep({...x,ex:false,[el.dataset.k]:val})}
  else if(field==='gps'){const x=get(id);if(x&&(x[el.dataset.k]||'')!==val)keep({...x,ex:false,[el.dataset.k]:val})}
  else if(field==='plan'){const x=registro(key,{k:'plan',text:''});if(x.text!==val)keep({...x,text:val})}
  else if(field==='review'){const x=registro(key,{k:'review',steps:[],notes:''});if(x.notes!==val)keep({...x,notes:val})}
  else if(field==='obs'){const x=get(id);if(x&&(x.obs||'')!==val)keep({...x,ex:false,obs:val})}
  else if(field==='steptext'){const x=get(id);if(!x)return;const s=stepsOf(x).map(p=>({...p}));if(s[i]&&s[i].t!==val){s[i].t=val;keep({...x,ex:false,steps:s})}}
}
/* backup vem de fora: texto precisa ser texto e lista precisa ser lista, senão a tela quebra */
const CAMPOS_TEXTO=['title','name','text','notes','date','due','time','start','end','doneAt','since','who','proj','tag','work','obs','why','avoid','plan','system','momento','level','role','parent','goal','amanha','bom','mood','menu'];
function limparImportado(x){
  const o={...x};
  for(const k of CAMPOS_TEXTO)if(k in o&&typeof o[k]!=='string')o[k]=String(o[k]??'');
  for(const k of ['steps','prios','works','areas'])if(k in o){
    if(!Array.isArray(o[k]))delete o[k];
    else if(o.k!=='review'&&k!=='prios')o[k]=o[k].filter(v=>v&&typeof v==='object');
  }
  if('log' in o&&(!o.log||typeof o.log!=='object'||Array.isArray(o.log)))o.log={};
  return o;
}
const timers=new Map();
const TEXT=['prio','plan','review','obs','steptext','day','gps'];
view.addEventListener('input',e=>{
  const el=e.target;if(!TEXT.includes(el.dataset.field))return;
  clearTimeout(timers.get(el.id)?.[0]);
  timers.set(el.id,[setTimeout(()=>{timers.delete(el.id);saveField(el)},900),el]);
});
view.addEventListener('change',async e=>{
  const el=e.target,{field,id}=el.dataset;if(!field)return;
  if(TEXT.includes(field)){clearTimeout(timers.get(el.id)?.[0]);timers.delete(el.id);saveField(el)}
  else if(field==='work'){const x=get(id);if(x)put({...x,work:el.value})}
  else if(field==='quad'){const x=get(id);if(x)put({...x,quad:+el.value||0})}
  else if(field==='pct'){const x=get(id);if(x)put({...x,pct:+el.value})}
  else if(field==='import'&&el.files[0]){
    if(!ready)return toast('Aguarde a sincronização terminar.');
    try{
      const data=JSON.parse(await el.files[0].text());
      const list=data.items.filter(x=>x&&typeof x.k==='string'&&/^[\w.-]{1,80}$/.test(x.id)&&!/^\.+$/.test(x.id)&&(x.k!=='deadline'||typeof x.due==='string'));
      list.forEach(x=>write(x.id,limparImportado(x)));el.value='';render();toast(list.length+' itens importados.');
    }catch(err){toast('Arquivo inválido. Use um backup do Meu Rumo.')}
  }
});
view.addEventListener('submit',e=>{
  e.preventDefault();
  const f=e.target,kind=f.dataset.form,v=n=>($(n)?.value||'').trim(),base={id:uid()};
  let o;
  if(kind==='event')o={...base,k:'event',title:v('ev-title'),time:v('ev-time'),date:today()};
  if(kind==='block')o={...base,k:'block',title:v('bl-title'),date:v('bl-day'),start:v('bl-start'),end:v('bl-end'),work:v('bl-work')};
  if(kind==='task')o={...base,k:'task',title:v('tk-title'),quad:+v('tk-quad'),due:v('tk-due'),proj:v('tk-proj'),tag:v('tk-tag'),goal:v('tk-goal')};
  if(kind==='goal')o={...base,k:'goal',title:v('gl-title'),level:v('gl-level'),year:+v('gl-year'),parent:v('gl-parent'),role:v('gl-role'),start:today(),pct:0};
  if(kind==='wait')o={...base,k:'wait',title:v('wt-title'),who:v('wt-who'),since:today(),done:false};
  if(kind==='habit')o={...base,k:'habit',name:v('hb-name'),momento:v('hb-mom'),log:{}};
  if(kind==='action'){const type=f.elements.kind.value,when=v('ac-date');o={...base,k:type,title:v('ac-title'),work:f.elements.work?.value||'',time:v('ac-time'),[type==='deadline'?'due':'date']:when};if(!when)return}
  if(kind==='step'){
    const x=get(f.dataset.id),input=f.querySelector('input'),text=input.value.trim();if(!x||!text)return;
    if(!ready)return toast('Aguarde a sincronização terminar.');
    input.value='';put({...x,ex:false,steps:[...stepsOf(x),{t:text,done:false}]});return;
  }
  if(kind==='area'){
    const name=v('ar-name');if(!name)return;
    if(!ready)return toast('Aguarde a sincronização terminar.');
    $('ar-name').value='';put({...cfg(),areas:[...(cfg().areas||[]),{id:uid(),name,s:0}]});return;
  }
  if(kind==='work'){
    const name=v('nw-name');if(!name)return;
    if(!ready)return toast('Aguarde a sincronização terminar.');
    const id=uid(),usadas=works().map((w,i)=>Number.isInteger(w.c)?w.c:i%6),c=[0,1,2,3,4,5].find(n=>!usadas.includes(n))??works().length%6;$('nw-name').value='';st.work=id;st.newTab=false;put({...cfg(),works:[...works(),{id,name,c}]});return;
  }
  if(!o||!(o.title||o.name))return;
  // "HH:MM" se compara como texto; o que foi digitado fica no formulário para corrigir
  if(kind==='block'&&o.end&&o.end<=o.start)return toast('O fim precisa ser depois do começo.');
  if(!ready)return toast('Aguarde a sincronização terminar.');
  f.querySelectorAll('[data-draft]').forEach(x=>{if(x.matches('input:not([type=number])'))x.value=''});
  if(kind==='action'){st.open=o.id;if(st.work&&o.work!==st.work)st.work=''}
  put(o);
});
$('capture').addEventListener('submit',e=>{
  e.preventDefault();const title=$('cap').value.trim();if(!title)return;
  if(put({id:uid(),k:'task',title,quad:0})){$('cap').value='';toast('Anotado na caixa de entrada.')}
});
function tique(){
  if(diaPintado&&diaPintado!==today())render();
  if(!pomo.end)return;
  if(pomoLeft()>0){renderPomo();return}
  const foco=pomo.mode==='foco';
  if(foco&&!ready&&Date.now()-pomo.end<20000)return;
  try{const s=JSON.parse(localStorage.getItem('meu-rumo-pomo')||'null');if(s&&s.end!==pomo.end){Object.assign(pomo,s);render();return}}catch(e){}
  const fim=iso(new Date(pomo.end)),dur=pomo.dur||cfg().focus;
  toast(foco?'Foco concluído. Faça uma pausa.':'Pausa encerrada. Volte ao foco.');
  pomo.mode=foco?'pausa':'foco';pomo.end=0;pomo.left=0;savePomo();
  if(foco&&ready){const x=diaDe(fim);put({...x,ex:false,focusMin:(x.focusMin||0)+dur,sessions:(x.sessions||0)+1})}else render();
}
setInterval(tique,500);
$('ppanel').addEventListener('change',e=>{
  const{field}=e.target.dataset;if(!field)return;
  const n=Math.min(120,Math.max(1,Math.round(+e.target.value)||1));
  if(!pomo.end){pomo.left=0;savePomo()}
  put({...cfg(),[field]:n});
});
addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('ppanel').hidden){showPomo(false);$('pbtn').focus()}});
addEventListener('hashchange',()=>{st.armed=null;st.goal=null;showPomo(false);limpar(view);entrar();render();scrollTo(0,0)});
render();boot();atalho();
})();
// menu flutuante e barra: abre, fecha e, no arco, segue o dedo (soltar abre a opção)
(()=>{const btn=document.getElementById('vermenu'),nav=document.getElementById('nav'),corpo=document.body,raiz=document.documentElement;
const ORDEM=['trabalho','habitos','metas','tarefas','semana','hoje'];
let gesto=null,engole=false;
const abrir=sim=>{corpo.classList.toggle('menu-oculto',!sim);btn.setAttribute('aria-expanded',sim)};
const marcar=k=>{for(const a of nav.children)a.classList.toggle('sel',a.hash==='#'+k)};
// endereço vazio ou desconhecido é o Início; nos Ajustes nada fica marcado
const atual=()=>{const h=location.hash.slice(1);marcar(ORDEM.includes(h)?h:h==='config'?'':'hoje')};
const sob=e=>{const r=btn.getBoundingClientRect(),x=(e.clientX-r.left-r.width/2)*(raiz.dataset.lado==='dir'?-1:1),y=r.top+r.height/2-e.clientY,d=Math.hypot(x,y),a=Math.atan2(y,x)*180/Math.PI;
  return d>55&&d<290&&a>-16&&a<106?ORDEM[Math.max(0,Math.min(5,Math.round(a/18)))]:null};
btn.addEventListener('click',()=>{abrir(corpo.classList.contains('menu-oculto'));atual()});
document.addEventListener('click',e=>{if(e.target.closest('#nav a')||!e.target.closest('#nav,#vermenu'))abrir(false)},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')abrir(false)});
addEventListener('pointerdown',e=>{if(raiz.dataset.nav!=='arco'||!e.isPrimary||e.button>0)return;
  const noArco=nav.contains(e.target);if(!noArco&&!btn.contains(e.target))return;
  gesto={id:e.pointerId,x:e.clientX,y:e.clientY,desliza:false};if(noArco){const k=sob(e);if(k)marcar(k)}});
addEventListener('pointermove',e=>{if(!gesto||e.pointerId!==gesto.id)return;
  if(!gesto.desliza){if(Math.hypot(e.clientX-gesto.x,e.clientY-gesto.y)<10)return;gesto.desliza=true;if(corpo.classList.contains('menu-oculto'))btn.click()}
  const k=sob(e);k?marcar(k):atual()},{passive:true});
addEventListener('pointerup',e=>{if(!gesto||e.pointerId!==gesto.id)return;const deslizou=gesto.desliza;gesto=null;if(!deslizou)return;
  const k=sob(e);k?nav.querySelector(`a[href="#${k}"]`).click():atual();
  engole=true;setTimeout(()=>engole=false,60)});
addEventListener('pointercancel',()=>{gesto=null;atual()});
addEventListener('click',e=>{if(engole){engole=false;e.preventDefault();e.stopPropagation()}},true);
nav.addEventListener('dragstart',e=>e.preventDefault());
addEventListener('hashchange',atual);
const rolou=()=>corpo.classList.toggle('rolou',scrollY>2);
addEventListener('scroll',rolou,{passive:true});
abrir(false);atual();rolou();})();
