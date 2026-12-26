/* ======================================================================
   SECCIÓN 1 — HERRAMIENTAS BÁSICAS
   Atajo $ para buscar elementos, formato de dinero ($ 1.000), iconos y categorías de gastos.
   ====================================================================== */
const $=s=>document.querySelector(s);
const fmt=n=>new Intl.NumberFormat("es-CO",{style:"currency",currency:"COP",maximumFractionDigits:0}).format(n||0);
const ICON={"Pago de deudas":"💳",Arriendo:"🏠",Servicios:"💡","Internet / Celular":"📱","Cuotas / Deudas":"💳",Seguros:"🛡️",Colegio:"🎒",Comida:"🍔",Transporte:"🚌",Mercado:"🛒",Salud:"💊",Ocio:"🎉",Ropa:"👕",Bolsillo:"👛",Meta:"🎯",Emergencia:"🆘",Otro:"📌"};
const CATS={fijo:["Arriendo","Servicios","Internet / Celular","Cuotas / Deudas","Seguros","Colegio","Otro"],diario:["Comida","Transporte","Mercado","Salud","Ocio","Ropa","Otro"],ahorro:["Bolsillo","Meta","Emergencia","Otro"]};
const TIPO={fijo:"Fijo",diario:"Diario",ahorro:"Ahorro"};
/* ======================================================================
   SECCIÓN 2 — LOGO
   Imagen del logo RN27 (ícono) y la función brand() que lo dibuja en la pantalla de entrada.
   ====================================================================== */
const LOGOICON="data:image/svg+xml;utf8,"+encodeURIComponent('<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#14b8a6"/><stop offset="1" stop-color="#0e7490"/></linearGradient></defs><rect width="120" height="120" rx="28" fill="url(#g)"/><rect x="28" y="66" width="18" height="22" rx="5" fill="#fff" opacity=".7"/><rect x="51" y="50" width="18" height="38" rx="5" fill="#fff" opacity=".85"/><rect x="74" y="32" width="18" height="56" rx="5" fill="#fff"/><circle cx="37" cy="38" r="14" fill="#fbbf24"/><circle cx="37" cy="38" r="9" fill="none" stroke="#b45309" stroke-width="2.5"/></svg>');
const brand=()=>h("div",{class:"logo"},h("img",{src:LOGOICON,width:84,height:84,alt:"RN27"}),h("div",{style:"font-size:32px;font-weight:800;letter-spacing:1px;margin-top:6px"},"RN27"),h("div",{class:"k",style:"letter-spacing:3px;font-size:11px;text-transform:uppercase;margin-bottom:8px"},"Gestión de Gasto"));
/* ======================================================================
   SECCIÓN 3 — ESTADO DE LA APP (S)
   Aquí se guarda todo lo que la app tiene en memoria: usuarios, gastos, salarios, mes elegido, pestaña activa.
   ====================================================================== */
const S={debts:[],payments:[],salaries:{},db:null,pAdmin:false,accts:{},items:[],me:null,tab:"inicio",month:new Date().toISOString().slice(0,7),ready:false,acctsLoaded:false};

/* ======================================================================
   SECCIÓN 4 — FUNCIONES DE APOYO
   h() crea elementos HTML; también: generador de claves, limpieza de usuario, guardado local de la sesión.
   ====================================================================== */
function h(tag,a,...kids){const e=document.createElement(tag);for(const k in(a||{})){const v=a[k];if(k==="class")e.className=v;else if(k.startsWith("on"))e.addEventListener(k.slice(2),v);else if(v!==false&&v!=null)e.setAttribute(k,v===true?"":v)}
 for(const c of kids.flat())if(c!=null&&c!==false)e.append(c.nodeType?c:document.createTextNode(c));return e}
const sha=async t=>{try{const b=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t));return[...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,"0")).join("")}catch(e){return btoa(unescape(encodeURIComponent(t)))}};
const rnd=n=>{const c="abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ23456789";const a=new Uint32Array(n);crypto.getRandomValues(a);return[...a].map(x=>c[x%c.length]).join("")};
const uid=()=>Date.now().toString(36)+rnd(4);
const clean=u=>u.toLowerCase().trim().replace(/[^a-z0-9_.-]/g,"");
const nameOf=u=>S.accts[u]?.name||u||"—";
const isAdmin=()=>S.me&&S.accts[S.me]?.role==="admin";
const store={get:k=>{try{return localStorage.getItem(k)}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch(e){}}};
/* ======================================================================
   SECCIÓN 5 — CONEXIÓN CON SUPABASE (BASE DE DATOS)
   Lee config.js, crea la conexión y traduce cada acción de la app (entrar, guardar gasto, crear usuario...) a Supabase. Cada bloque dice qué hace.
   ====================================================================== */
const CFG=window.RN27_CONFIG||{};
const SB=(window.supabase&&CFG.SUPABASE_URL&&CFG.SUPABASE_ANON_KEY&&!/TU-PROYECTO/.test(CFG.SUPABASE_URL))?window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY):null;
const mail=u=>u+"@"+(CFG.EMAIL_DOMAIN||"gmail.com");
const tr=m=>/Invalid login/i.test(m)?"Usuario o contraseña incorrectos. Si la olvidaste, pídele una nueva al administrador.":/already registered/i.test(m)?"Ese usuario ya existe.":/rate limit/i.test(m)?"Demasiados intentos. Espera unos minutos.":/at least 6|should be at least/i.test(m)?"La contraseña debe tener mínimo 6 caracteres.":m;
const E=r=>{if(r.error)throw new Error(tr(r.error.message||"Error"));return r.data};
const CONFIRM="En Supabase desactiva «Confirm email» (Authentication → Sign In / Providers → Email) y vuelve a intentar.";
let ME=null;
async function getMe(force){
 if(ME&&!force)return ME;
 const{data:{session}}=await SB.auth.getSession();if(!session)throw new Error("Sesión vencida. Entra de nuevo.");
 const r=E(await SB.from("profiles").select("username,name,role").eq("id",session.user.id).maybeSingle());
 if(!r)throw new Error("Esta cuenta no tiene acceso a la app.");ME=r;return r}
const nextMonth=s=>{const d=new Date(s+"-01T12:00:00");d.setMonth(d.getMonth()+1);return d.toISOString().slice(0,7)+"-01"};
const API={token:null,async call(method,path,body){
 if(!SB){
  if(!CFG.SUPABASE_URL||!CFG.SUPABASE_ANON_KEY)throw new Error("No se encontró config.js o está vacío. Verifica que el archivo config.js esté subido junto a index.html en GitHub.");
  if(/TU-PROYECTO|TU-ANON/.test(CFG.SUPABASE_URL+CFG.SUPABASE_ANON_KEY))throw new Error("config.js todavía tiene los valores de ejemplo. Pega tu Project URL y tu clave anon public de Supabase y guarda el archivo en GitHub.");
  throw new Error("No se pudo cargar la librería de Supabase. Revisa tu internet o si algún bloqueador la está bloqueando (cdn.jsdelivr.net).");}
 body=body||{};const k=method+" "+path;let m;

 // ¿Hay que crear el primer administrador?
 if(k==="GET status")return{needSetup:E(await SB.rpc("needs_setup"))};

 // Crear la cuenta del administrador (primera vez)
 if(k==="POST setup"){const u=body.username;let r=await SB.auth.signUp({email:mail(u),password:body.password});
  if(r.error&&/already registered/i.test(r.error.message))r=await SB.auth.signInWithPassword({email:mail(u),password:body.password});
  E(r);if(!r.data.session)throw new Error(CONFIRM);
  E(await SB.rpc("claim_admin",{p_username:u,p_name:body.name}));ME=null;return{token:"sb",username:u}}

 // Entrar con usuario y contraseña
 if(k==="POST login"){E(await SB.auth.signInWithPassword({email:mail(body.username),password:body.password}));ME=null;
  try{const me=await getMe(true);return{token:"sb",username:me.username}}catch(e){await SB.auth.signOut();throw e}}

 // Salir
 if(k==="POST logout"){ME=null;await SB.auth.signOut();return{ok:true}}

 // Datos de la persona que tiene la sesión
 if(k==="GET me")return await getMe();


 // Deudas: listar deudas y pagos del usuario
 if(k==="GET debts")return{debts:E(await SB.from("debts").select("*").order("created")),payments:E(await SB.from("debt_payments").select("*").order("date",{ascending:false}))};
 // Deudas: crear una deuda nueva
 if(k==="POST debts"){const me=await getMe();E(await SB.from("debts").insert({uid:me.username,name:body.name,kind:body.kind,total:body.total,cuota:body.cuota}));return{ok:true}}
 // Deudas: registrar un pago
 if(k==="POST debt-payments"){const me=await getMe();E(await SB.from("debt_payments").insert({uid:me.username,debt_id:body.debt_id,amount:body.amount,date:body.date,note:body.note||null}));return{ok:true}}
 // Deudas: eliminar una deuda (con todos sus pagos) o un pago
 if(m=path.match(/^debts\/([\w-]+)$/)){if(method==="DELETE"){E(await SB.from("debts").delete().eq("id",m[1]));return{ok:true}}}
 if(m=path.match(/^debt-payments\/([\w-]+)$/)){if(method==="DELETE"){E(await SB.from("debt_payments").delete().eq("id",m[1]));return{ok:true}}}
 // Salario: listar los salarios guardados del usuario
 if(k==="GET salaries")return{list:E(await SB.from("salaries").select("month,amount"))};
 // Salario: guardar o cambiar el salario de un mes
 if(k==="PUT salary"){const me=await getMe();E(await SB.from("salaries").upsert({uid:me.username,month:body.month,amount:body.amount},{onConflict:"uid,month"}));return{ok:true}}
 // (Admin) ver claves temporales
 if(k==="GET temp-passwords"){const r=E(await SB.rpc("admin_temp_passwords"));return{list:r||[]}}

 // Lista de usuarios (nombre y rol)
 if(k==="GET users")return{users:E(await SB.from("profiles").select("username,name,role").order("created"))};

 // Descargar los gastos del usuario
 if(k==="GET items"){let all=[],from=0;for(;;){const r=E(await SB.from("items").select("*").order("date",{ascending:false}).order("id").range(from,from+999));all=all.concat(r);if(r.length<1000)break;from+=1000}
  return{items:all.map(x=>({id:x.id,type:x.type,desc:x.descr,amount:Number(x.amount),date:x.date,cat:x.cat,uid:x.uid,paid:!!x.paid,ts:Date.parse(x.ts)||0}))}}

 // Guardar un gasto nuevo
 if(k==="POST items"){const me=await getMe();E(await SB.from("items").insert({type:body.type,descr:body.desc,amount:body.amount,date:body.date,cat:body.cat,uid:me.username}));return{ok:true}}

 // Copiar los fijos de un mes a otro
 if(k==="POST items/copy-fixed"){const me=await getMe(),a=body.from,b=body.to;
  const src=E(await SB.from("items").select("*").eq("type","fijo").gte("date",a+"-01").lt("date",nextMonth(a)));
  const ex=E(await SB.from("items").select("descr,amount").eq("type","fijo").gte("date",b+"-01").lt("date",nextMonth(b)));
  const last=new Date(+b.slice(0,4),+b.slice(5),0).getDate();
  const rows=src.filter(r=>!ex.some(e=>e.descr===r.descr&&Number(e.amount)===Number(r.amount))).map(r=>({type:"fijo",descr:r.descr,amount:r.amount,date:b+"-"+String(Math.min(+r.date.slice(8,10),last)).padStart(2,"0"),cat:r.cat,uid:me.username}));
  if(rows.length)E(await SB.from("items").insert(rows));return{copied:rows.length}}

 // Marcar como pagado / eliminar un gasto
 if(m=path.match(/^items\/([\w-]+)$/)){
  if(method==="PATCH"){E(await SB.from("items").update({paid:!!body.paid}).eq("id",m[1]));return{ok:true}}
  if(method==="DELETE"){const r=E(await SB.from("items").delete().eq("id",m[1]).select());if(!r.length)throw new Error("No puedes eliminar registros de otra persona.");return{ok:true}}}

 // (Admin) crear un usuario
 if(k==="POST users"){
  const t=window.supabase.createClient(CFG.SUPABASE_URL,CFG.SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false,storageKey:"rn27-tmp"}});
  const r=await t.auth.signUp({email:mail(body.username),password:body.password});E(r);
  if(!r.data.user||(r.data.user.identities&&r.data.user.identities.length===0))throw new Error("Ese usuario ya existe.");
  if(!r.data.session)throw new Error(CONFIRM);
  E(await SB.rpc("add_profile",{p_id:r.data.user.id,p_username:body.username,p_name:body.name,p_role:body.role,p_temp:body.password}));return{ok:true}}

 // (Admin) cambiar la contraseña de un usuario
 if(m=path.match(/^users\/([a-z0-9_.-]+)\/password$/)){if(method==="PUT"){E(await SB.rpc("admin_set_password",{p_username:m[1],p_password:body.password}));return{ok:true}}}

 // (Admin) eliminar un usuario
 if(m=path.match(/^users\/([a-z0-9_.-]+)$/)){if(method==="DELETE"){E(await SB.rpc("delete_user",{p_username:m[1]}));return{ok:true}}}

 // Cambiar mi propia contraseña
 if(k==="POST me/password"){const me=await getMe();
  const c=await SB.auth.signInWithPassword({email:mail(me.username),password:body.current});if(c.error)throw new Error("La contraseña actual no coincide.");
  E(await SB.auth.updateUser({password:body.password}));return{ok:true}}
 throw new Error("Operación no disponible")}};
/* ======================================================================
   SECCIÓN 6 — ARRANQUE, SESIÓN Y ACTUALIZACIÓN DE DATOS
   refresh() descarga los datos; init() arranca la app; doAuth()/logout() manejan la sesión.
   ====================================================================== */
async function act(fn){try{await fn();await refresh();render()}catch(e){alert(e.message)}}
const mk=async(pw)=>{const salt=rnd(12);return{salt,hash:await sha(salt+pw)}};

async function refresh(){const[u,i]=await Promise.all([API.call("GET","users"),API.call("GET","items")]);S.accts={};u.users.forEach(x=>S.accts[x.username]={name:x.name,role:x.role});S.items=i.items;
 S.debts=[];S.payments=[];try{const dd=await API.call("GET","debts");S.debts=dd.debts;S.payments=dd.payments}catch(e){}
 S.salaries={};try{(await API.call("GET","salaries")).list.forEach(x=>S.salaries[x.month]=Number(x.amount))}catch(e){}
 S.temps={};if(S.accts[S.me]&&S.accts[S.me].role==="admin"){try{(await API.call("GET","temp-passwords")).list.forEach(x=>S.temps[x.username]=x.temp_password)}catch(e){}}}
async function doAuth(res){S.notice="";store.set(LAST_KEY,String(Date.now()));API.token=res.token;store.set("t",res.token);S.me=res.username;S.needSetup=false;await refresh();render()}
async function init(){
 try{S.needSetup=(await API.call("GET","status")).needSetup}catch(e){$("#app").replaceChildren(h("div",{class:"card empty"},h("span",{},"🔌"),"No hay conexión con la base de datos. "+e.message));return}
 API.token=store.get("t");
 // Si pasó más tiempo que el permitido desde la última actividad, la sesión guardada ya no sirve
 const lastAct=Number(store.get(LAST_KEY));
 if(API.token&&lastAct&&Date.now()-lastAct>IDLE_MS){API.token=null;store.set("t",null);try{await SB.auth.signOut()}catch(e){}S.notice="Tu sesión se cerró por inactividad."}
 if(API.token){try{S.me=(await API.call("GET","me")).username;await refresh()}catch(e){API.token=null;store.set("t",null);S.me=null}}
 S.acctsLoaded=true;render();
 startIdleWatch();
 setInterval(async()=>{if(S.me&&!document.hidden&&!$("#modal").classList.contains("open")){try{await refresh();render()}catch(e){}}},6000);
}
function logout(msg){API.call("POST","logout").catch(()=>{});API.token=null;store.set("t",null);S.me=null;S.tab="inicio";S.notice=msg||"";render()}

/* ======================================================================
   SECCIÓN 7 — VENTANA EMERGENTE (MODAL)
   openModal() abre la hoja inferior; closeModal() la cierra.
   ====================================================================== */
function openModal(content){const m=$("#modal");m.replaceChildren(h("div",{class:"sheet"},content));m.classList.add("open");m.onclick=e=>{if(e.target===m)closeModal()}}
function closeModal(){const m=$("#modal");m.classList.remove("open");m.replaceChildren()}

/* ======================================================================
   SECCIÓN 8 — PANTALLA PRINCIPAL
   render() dibuja la app según la pestaña; monthNav() son las flechas de mes.
   ====================================================================== */
function render(){
 const app=$("#app");
 if(!S.acctsLoaded)return;
 if(S.needSetup)return app.replaceChildren(viewSetup());
 if(!S.me)return app.replaceChildren(viewLogin());
 const tabs=[["inicio","🏠","Inicio"],["fijo","📅","Fijos"],["diario","🧾","Diarios"],["ahorro","🐷","Ahorros"],["deuda","💳","Deudas"],["mas","⚙️","Más"]];
 let body=S.tab==="inicio"?viewHome():S.tab==="mas"?viewMore():S.tab==="deuda"?viewDebts():viewType(S.tab);
 app.replaceChildren(
  h("div",{class:"top"},h("img",{src:LOGOICON,width:40,height:40,alt:"RN27"}),h("div",{style:"flex:1"},h("div",{class:"k"},"Hola 👋"),h("h1",{style:"font-size:22px"},nameOf(S.me))),monthNav()),
  body,
  h("button",{class:"fab",onclick:()=>S.tab==="deuda"?openDebt():openAdd(S.tab in CATS?S.tab:"diario"),"aria-label":"Agregar"},"+"),
  h("nav",{},h("div",{},tabs.map(([k,i,l])=>h("button",{class:S.tab===k?"on":"",onclick:()=>{S.tab=k;render();window.scrollTo(0,0)}},h("span",{},i),l))))
 );
}

function monthNav(){
 const shift=n=>{const d=new Date(S.month+"-01T12:00:00");d.setMonth(d.getMonth()+n);S.month=d.toISOString().slice(0,7);render()};
 const label=new Date(S.month+"-01T12:00:00").toLocaleDateString("es-CO",{month:"long",year:"numeric"});
 return h("div",{class:"month"},h("button",{onclick:()=>shift(-1),"aria-label":"Mes anterior"},"‹"),h("b",{},label.charAt(0).toUpperCase()+label.slice(1)),h("button",{onclick:()=>shift(1),"aria-label":"Mes siguiente"},"›"));
}

/* ======================================================================
   SECCIÓN 9 — CREAR ADMINISTRADOR Y ENTRAR
   viewSetup() = primera vez (crear admin); viewLogin() = pantalla de usuario y contraseña.
   ====================================================================== */
function viewSetup(){
  const n=h("input",{placeholder:"Tu nombre (ej. Carlos)"}),u=h("input",{placeholder:"Usuario (ej. carlos)",autocapitalize:"none"}),p=h("input",{type:"text",value:rnd(8)}),err=h("div",{class:"err"});
 return h("div",{class:"card login"},brand(),h("h2",{},"Crear administrador"),h("p",{class:"k"},"Esta será la primera cuenta. Después podrás crear las de los demás."),
  fld("Nombre",n),fld("Usuario",u),fld("Contraseña (puedes cambiarla)",p),err,
  h("button",{class:"pri",onclick:async()=>{const id=clean(u.value);if(!n.value.trim()||id.length<3||p.value.length<6){err.textContent="Completa todo: usuario de 3+ letras y contraseña de 6+ caracteres.";return}
   try{await doAuth(await API.call("POST","setup",{name:n.value.trim(),username:id,password:p.value}))}catch(e){err.textContent=e.message}}},"Crear y entrar"));
}
function fld(l,i){return h("div",{class:"fld"},h("label",{},l),i)}

function viewLogin(){
 const u=h("input",{placeholder:"Usuario",autocapitalize:"none",autocomplete:"username"}),p=h("input",{type:"password",placeholder:"Contraseña",autocomplete:"current-password"}),err=h("div",{class:"err"});
 const go=async()=>{try{await doAuth(await API.call("POST","login",{username:clean(u.value),password:p.value}))}catch(e){err.textContent=e.message}};
 [u,p].forEach(i=>i.addEventListener("keydown",e=>{if(e.key==="Enter")go()}));
 return h("div",{class:"card login"},brand(),h("p",{class:"k"},"Entra con tu usuario y contraseña"),S.notice?h("div",{class:"notice"},S.notice):null,fld("Usuario",u),fld("Contraseña",p),err,h("button",{class:"pri",onclick:go},"Entrar"));
}

/* ======================================================================
   SECCIÓN 10 — INICIO (RESUMEN DEL MES)
   Totales del mes, gastos por categoría, fijos pendientes y últimos movimientos.
   ====================================================================== */
const inMonth=i=>(i.date||"").slice(0,7)===S.month;
const sum=t=>S.items.filter(i=>i.type===t&&inMonth(i)).reduce((a,i)=>a+Number(i.amount||0),0);
function viewHome(){
 const f=sum("fijo"),d=sum("diario"),a=sum("ahorro");
 const cats={};S.items.filter(i=>inMonth(i)&&i.type!=="ahorro").forEach(i=>cats[i.cat]=(cats[i.cat]||0)+Number(i.amount||0));
 if(debtPaidIn(S.month)>0)cats["Pago de deudas"]=debtPaidIn(S.month);
 const cl=Object.entries(cats).sort((x,y)=>y[1]-x[1]),mx=cl[0]?.[1]||1;
 const pend=S.items.filter(i=>i.type==="fijo"&&inMonth(i)&&!i.paid);
 const recent=S.items.filter(inMonth).sort((a,b)=>b.ts-a.ts).slice(0,5);
 return h("div",{},
  heroCard(f,d,a),
  pend.length?h("div",{class:"card"},h("b",{},"⏰ Fijos pendientes de pago"),h("div",{class:"k"},pend.length+" por pagar · "+fmt(pend.reduce((s,i)=>s+Number(i.amount),0)))):null,
  h("div",{class:"card"},h("h2",{},"En qué se va la plata"),
   cl.length?cl.map(([c,v])=>h("div",{style:"margin-bottom:10px"},h("div",{style:"display:flex;justify-content:space-between"},h("span",{},(ICON[c]||"📌")+" "+c),h("b",{},fmt(v))),h("div",{class:"bar"},h("i",{style:"width:"+Math.round(v/mx*100)+"%"})))):empty("📊","Aún no hay gastos este mes")),
  h("div",{class:"card"},h("h2",{},"Últimos movimientos"),recent.length?recent.map(rowOf):empty("✨","Toca el + para agregar el primero")));
}
const chip=(k,v)=>h("div",{class:"chip"},k,h("b",{},v));
const empty=(i,t)=>h("div",{class:"empty"},h("span",{},i),t);

/* ======================================================================
   SECCIÓN 11 — LISTAS DE FIJOS, DIARIOS Y AHORROS
   rowOf() dibuja una fila; viewType() la lista de cada pestaña; copyFixed() copia los fijos del mes anterior.
   ====================================================================== */
function rowOf(i,actions){
 const sav=i.type==="ahorro";
 return h("div",{class:"item"},h("div",{class:"ic"},ICON[i.cat]||"📌"),
  h("div",{class:"grow"},h("b",{},(i.paid?"✅ ":"")+i.desc),h("span",{class:"k"},new Date(i.date+"T12:00:00").toLocaleDateString("es-CO",{day:"numeric",month:"short"})+(actions?"":" · "+TIPO[i.type]))),
  h("div",{style:"text-align:right"},h("div",{class:"amt "+(sav?"pos":"neg")},(sav?"+":"-")+fmt(i.amount)),
   actions?h("div",{style:"display:flex;gap:6px;margin-top:5px;justify-content:flex-end"},
    i.type==="fijo"?h("button",{class:"sm",onclick:()=>act(()=>API.call("PATCH","items/"+i.id,{paid:!i.paid}))},i.paid?"Deshacer":"Pagar"):null,
    (i.uid===S.me||isAdmin())?h("button",{class:"sm ghost danger",onclick:()=>{if(confirm("¿Eliminar este registro?"))act(()=>API.call("DELETE","items/"+i.id))}},"🗑"):null):null));
}

function viewType(t){
 const list=S.items.filter(i=>i.type===t&&inMonth(i)).sort((a,b)=>(b.date||"").localeCompare(a.date||"")||b.ts-a.ts);
 const total=list.reduce((a,i)=>a+Number(i.amount),0);
 const title={fijo:"Gastos fijos",diario:"Gastos diarios",ahorro:"Mis ahorros"}[t];
 return h("div",{},
  h("div",{class:"card"},h("div",{class:"k"},title+" del mes"),h("div",{class:"big "+(t==="ahorro"?"pos":"neg")},fmt(total)),
   t==="fijo"?h("button",{class:"sm",style:"margin-top:10px",onclick:copyFixed},"📋 Copiar fijos del mes anterior"):null),
  h("div",{class:"card"},list.length?list.map(i=>rowOf(i,true)):empty({fijo:"📅",diario:"🧾",ahorro:"🐷"}[t],"Nada registrado este mes. ¡Toca el + !")));
}
async function copyFixed(){
 const d=new Date(S.month+"-01T12:00:00");d.setMonth(d.getMonth()-1);const prev=d.toISOString().slice(0,7);
 const src=S.items.filter(i=>i.type==="fijo"&&(i.date||"").slice(0,7)===prev);
 if(!src.length)return alert("No hay gastos fijos en el mes anterior.");
 if(!confirm("¿Copiar "+src.length+" gastos fijos a este mes?"))return;
 await act(()=>API.call("POST","items/copy-fixed",{from:prev,to:S.month}))
}

/* ======================================================================
   SECCIÓN 12 — AGREGAR MOVIMIENTO (BOTÓN +)
   openAdd() abre el formulario para registrar un fijo, diario o ahorro.
   ====================================================================== */
function openAdd(type){
 let t=type,cat=CATS[t][0];
 const amt=h("input",{class:"amtin",type:"number",inputmode:"numeric",placeholder:"$ 0"}),desc=h("input",{placeholder:"¿En qué? (ej. Almuerzo)"});
 const today=new Date().toISOString().slice(0,10),date=h("input",{type:"date",value:S.month===today.slice(0,7)?today:S.month+"-01"});
 const seg=h("div",{class:"seg"}),cats=h("div",{class:"cats"}),err=h("div",{class:"err"});
 const draw=()=>{seg.replaceChildren(...Object.keys(TIPO).map(k=>h("button",{class:k===t?"on":"",onclick:()=>{t=k;cat=CATS[k][0];draw()}},{fijo:"📅 Fijo",diario:"🧾 Diario",ahorro:"🐷 Ahorro"}[k])));
  cats.replaceChildren(...CATS[t].map(c=>h("button",{class:c===cat?"on":"",onclick:()=>{cat=c;draw()}},(ICON[c]||"")+" "+c)))};
 draw();
 openModal(h("div",{},h("h2",{},"Agregar movimiento"),seg,amt,h("div",{style:"height:10px"}),desc,cats,fld("Fecha",date),err,
  h("div",{class:"row2"},h("button",{class:"ghost",onclick:closeModal},"Cancelar"),h("button",{class:"pri",onclick:async()=>{
   const v=Number(amt.value);if(!(v>0)||!desc.value.trim()){err.textContent="Escribe el valor y una descripción.";return}
   try{await API.call("POST","items",{type:t,desc:desc.value.trim(),amount:v,date:date.value,cat});await refresh()}catch(e){err.textContent=e.message;return}
   S.tab=t;closeModal();render()}},"Guardar"))));
 setTimeout(()=>amt.focus(),50);
}

/* ======================================================================
   SECCIÓN 13 — MÁS: MI CUENTA Y PANEL DE ADMINISTRADOR
   viewMore(), crear usuario, cambiar claves, ver clave temporal, cambiar mi contraseña.
   ====================================================================== */
function viewMore(){
 const me=S.accts[S.me];
 const out=h("div",{},
  h("div",{class:"card"},h("h2",{},"Mi cuenta"),h("div",{class:"item"},h("div",{class:"ic"},"👤"),h("div",{class:"grow"},h("b",{},me.name),h("span",{class:"k"},"@"+S.me+(me.role==="admin"?" · Administrador":"")))),
   h("div",{class:"row2",style:"margin-top:10px"},h("button",{onclick:openChangePw},"🔑 Cambiar contraseña"),h("button",{class:"ghost",onclick:logout},"Salir"))));
 if(isAdmin()){
  out.append(h("div",{class:"card"},h("h2",{},"👥 Usuarios"),
   Object.entries(S.accts).map(([u,a])=>h("div",{class:"item"},h("div",{class:"ic"},a.role==="admin"?"⭐":"🙂"),h("div",{class:"grow"},h("b",{},a.name),h("span",{class:"k"},"@"+u+(a.role==="admin"?" · Admin":"")),S.temps&&S.temps[u]?h("button",{class:"sm",style:"margin-top:6px;display:block",onclick:()=>showTemp(a.name,u,S.temps[u])},"🔑 Ver clave temporal"):h("span",{class:"k",style:"display:block"},"Clave propia (privada)")),
    h("button",{class:"sm",onclick:()=>openReset(u)},"Cambiar clave"),
    u!==S.me?h("button",{class:"sm ghost danger",onclick:async()=>{if(confirm("¿Eliminar el usuario "+a.name+"? Sus registros se conservan."))await act(()=>API.call("DELETE","users/"+u))}},"🗑"):null)),
   h("button",{class:"pri",style:"margin-top:12px",onclick:openCreate},"➕ Crear usuario")),
   h("div",{class:"card k"},"Entrégale a cada persona su usuario, su contraseña y el enlace de la app."));
 }
 return out;
}

function pwBox(value){const i=h("input",{type:"text",value,autocapitalize:"none"});const dice=h("button",{class:"sm",onclick:()=>{i.value=rnd(8)},title:"Generar otra"},"🎲");return{i,row:h("div",{class:"row2"},i,dice)}}

function openCreate(){
 const n=h("input",{placeholder:"Nombre (ej. María)"}),u=h("input",{placeholder:"usuario (ej. maria)",autocapitalize:"none"}),pb=pwBox(rnd(8)),role=h("select",{},h("option",{value:"user"},"Usuario"),h("option",{value:"admin"},"Administrador")),err=h("div",{class:"err"});
 openModal(h("div",{},h("h2",{},"Crear usuario"),fld("Nombre",n),fld("Usuario",u),fld("Contraseña generada (puedes editarla)",pb.row),fld("Rol",role),err,
  h("div",{class:"row2"},h("button",{class:"ghost",onclick:closeModal},"Cancelar"),h("button",{class:"pri",onclick:async()=>{
   const id=clean(u.value);if(!n.value.trim()||id.length<3||pb.i.value.length<6){err.textContent="Nombre, usuario de 3+ letras y contraseña de 6+ caracteres.";return}
   if(S.accts[id]){err.textContent="Ese usuario ya existe.";return}
   const pw=pb.i.value;try{await API.call("POST","users",{name:n.value.trim(),username:id,password:pw,role:role.value});await refresh();render()}catch(e){err.textContent=e.message;return}
   showCreds(n.value.trim(),id,pw)}},"Crear"))));
}
function showCreds(name,user,pw){
 const txt="Usuario: "+user+"\nContraseña: "+pw;
 openModal(h("div",{style:"text-align:center"},h("h2",{},"✅ Listo, "+name),h("p",{class:"k"},"Entrégale estos datos. Quedará guardada aquí, solo para ti, hasta que la persona la cambie."),h("div",{class:"pw"},user),h("div",{class:"pw"},pw),
  h("div",{class:"row2"},h("button",{onclick:async e=>{try{await navigator.clipboard.writeText(txt);e.target.textContent="¡Copiado!"}catch(x){e.target.textContent="Cópialo a mano"}}},"📋 Copiar"),h("button",{class:"pri",onclick:closeModal},"Cerrar"))));
}
function showTemp(name,user,pw){
 const txt="Usuario: "+user+"\nContraseña: "+pw;
 openModal(h("div",{style:"text-align:center"},h("h2",{},"🔑 Clave temporal de "+name),h("p",{class:"k"},"Vigente hasta que la persona cambie su contraseña. Después desaparece y queda privada."),h("div",{class:"pw"},user),h("div",{class:"pw"},pw),
  h("div",{class:"row2"},h("button",{onclick:async e=>{try{await navigator.clipboard.writeText(txt);e.target.textContent="¡Copiado!"}catch(x){e.target.textContent="Cópialo a mano"}}},"📋 Copiar"),h("button",{class:"pri",onclick:closeModal},"Cerrar"))));
}
function openReset(u){
 const pb=pwBox(rnd(8)),err=h("div",{class:"err"}),a=S.accts[u];
 openModal(h("div",{},h("h2",{},"Nueva contraseña para "+a.name),h("p",{class:"k"},"Usa la generada o escribe la que prefieras."),pb.row,err,
  h("div",{class:"row2",style:"margin-top:10px"},h("button",{class:"ghost",onclick:closeModal},"Cancelar"),h("button",{class:"pri",onclick:async()=>{
   if(pb.i.value.length<6){err.textContent="Mínimo 6 caracteres.";return}
   const pw=pb.i.value;try{await API.call("PUT","users/"+u+"/password",{password:pw});await refresh();render()}catch(e){err.textContent=e.message;return}showCreds(a.name,u,pw)}},"Guardar"))));
}
function openChangePw(){
 const a=S.accts[S.me],cur=h("input",{type:"password",placeholder:"Contraseña actual"}),n1=h("input",{type:"password",placeholder:"Nueva contraseña (6+)"}),n2=h("input",{type:"password",placeholder:"Repite la nueva"}),err=h("div",{class:"err"});
 openModal(h("div",{},h("h2",{},"Cambiar contraseña"),fld("Actual",cur),fld("Nueva",n1),fld("Repetir",n2),err,
  h("div",{class:"row2"},h("button",{class:"ghost",onclick:closeModal},"Cancelar"),h("button",{class:"pri",onclick:async()=>{
   if(n1.value.length<6){err.textContent="Mínimo 6 caracteres.";return}
   if(n1.value!==n2.value){err.textContent="Las contraseñas no coinciden.";return}
   try{await API.call("POST","me/password",{current:cur.value,password:n1.value})}catch(e){err.textContent=e.message;return}closeModal();alert("Contraseña cambiada ✅")}},"Guardar"))));
}
/* ======================================================================
   SECCIÓN 14 — SALARIO (nuevo)
   Fórmula:  Te queda = Salario − Fijos − Diarios − Ahorros − Pagos de deudas
   salaryFor() busca el salario del mes (o el último que registraste antes).
   heroCard() dibuja la tarjeta verde. openSalary() abre la ventana para editarlo.
   ====================================================================== */
function salaryFor(month){
 if(month in S.salaries){const v=S.salaries[month];return v>0?v:null}
 const prev=Object.keys(S.salaries).filter(k=>k<month).sort().pop();
 if(!prev)return null;const v=S.salaries[prev];return v>0?v:null}

function heroCard(f,d,a){
 const sal=salaryFor(S.month);
 const p=debtPaidIn(S.month);
 const chips=h("div",{class:"chips"},chip("📅 Fijos",fmt(f)),chip("🧾 Diarios",fmt(d)),chip("🐷 Ahorrado",fmt(a)),S.debts.length?chip("💳 Deudas",fmt(p)):null);
 if(!sal)return h("div",{class:"card hero"},h("div",{class:"k"},"Gastado este mes"),h("div",{class:"big"},fmt(f+d+p)),chips,h("button",{class:"salbtn",onclick:openSalary},"💵 Registrar mi salario"));
 const used=f+d+a+p,left=sal-used,pct=Math.min(100,Math.round(used/sal*100));
 return h("div",{class:"card hero"},
  h("div",{class:"herotop"},h("div",{class:"k"},"Te queda este mes"),h("button",{class:"salbtn",onclick:openSalary},"✏️ Salario")),
  h("div",{class:"big"+(left<0?" over":"")},fmt(left)),
  h("div",{class:"k"},"Salario "+fmt(sal)+" · usado "+pct+"%"),
  h("div",{class:"hbar"},h("i",{style:"width:"+pct+"%"})),
  chips,
  left<0?h("div",{class:"warn"},"⚠️ Te pasaste "+fmt(-left)+" de tu salario"):null)}

function openSalary(){
 const cur=salaryFor(S.month);
 const inp=h("input",{class:"amtin",type:"number",inputmode:"numeric",placeholder:"$ 0",value:cur||""}),err=h("div",{class:"err"});
 const label=new Date(S.month+"-01T12:00:00").toLocaleDateString("es-CO",{month:"long",year:"numeric"});
 const save=async v=>{try{await API.call("PUT","salary",{month:S.month,amount:v});await refresh()}catch(e){err.textContent=e.message;return}closeModal();render()};
 openModal(h("div",{},h("h2",{},"💵 Mi salario"),
  h("p",{class:"k"},"Salario mensual desde "+label+". Se aplica a este mes y a los siguientes hasta que lo cambies. Te queda = salario − fijos − diarios − ahorros − pagos de deudas."),
  inp,err,
  h("div",{class:"row2"},h("button",{class:"ghost",onclick:closeModal},"Cancelar"),h("button",{class:"pri",onclick:()=>{const v=Number(inp.value);if(!(v>0)){err.textContent="Escribe un valor mayor a 0.";return}save(v)}},"Guardar")),
  cur?h("p",{style:"text-align:center"},h("button",{class:"sm ghost danger",onclick:()=>{if(confirm("¿Quitar el salario desde este mes?"))save(0)}},"Quitar salario")):null));
 setTimeout(()=>inp.focus(),50)}

/* ======================================================================
   SECCIÓN 15 — DEUDAS (tarjetas de crédito, préstamos bancarios)
   Cada deuda tiene un valor total. Cada pago que registras lo va descontando:
        Debes = Total de la deuda − suma de pagos
   Los pagos del mes también se restan de "Te queda este mes" en Inicio.
   viewDebts() = pestaña; debtCard() = cada deuda; openDebt() = crear deuda;
   openPay() = registrar un pago; openHistory() = ver / borrar pagos.
   ====================================================================== */
const KIND={tarjeta:["💳","Tarjeta de crédito","Tarjeta"],prestamo:["🏦","Préstamo bancario","Préstamo"],otro:["📌","Otra deuda","Otra"]};
const paidOf=id=>S.payments.filter(p=>p.debt_id===id).reduce((a,p)=>a+Number(p.amount),0);
const debtPaidIn=m=>S.payments.filter(p=>(p.date||"").slice(0,7)===m&&S.debts.some(d=>d.id===p.debt_id)).reduce((a,p)=>a+Number(p.amount),0);

function viewDebts(){
 const total=S.debts.reduce((a,d)=>a+Number(d.total),0),paid=S.debts.reduce((a,d)=>a+paidOf(d.id),0);
 const pct=total?Math.min(100,Math.round(paid/total*100)):0;
 return h("div",{},
  h("div",{class:"card hero"},h("div",{class:"k"},"Total que debes"),h("div",{class:"big"},fmt(Math.max(0,total-paid))),
   h("div",{class:"k"},"Pagado "+fmt(paid)+" de "+fmt(total)+" · "+pct+"%"),h("div",{class:"hbar"},h("i",{style:"width:"+pct+"%"}))),
  S.debts.length?S.debts.map(debtCard):h("div",{class:"card"},empty("💳","Aún no tienes deudas registradas. Toca el + para agregar una.")));
}

function debtCard(d){
 const paid=paidOf(d.id),total=Number(d.total),left=Math.max(0,total-paid),pct=Math.min(100,Math.round(paid/total*100)),done=left<=0;
 const[ic,lb]=KIND[d.kind]||KIND.otro;
 return h("div",{class:"card"},
  h("div",{class:"item",style:"border:0;padding-top:0"},h("div",{class:"ic"},ic),
   h("div",{class:"grow"},h("b",{},d.name),h("span",{class:"k"},lb+(d.cuota?" · Cuota "+fmt(d.cuota):""))),
   h("div",{style:"text-align:right"},h("div",{class:"k"},done?"Pagada":"Debes"),h("div",{class:"amt "+(done?"pos":"neg")},done?"✅ $ 0":fmt(left)))),
  h("div",{class:"bar"},h("i",{style:"width:"+pct+"%"})),
  h("div",{class:"k",style:"margin:6px 0 10px"},"Pagado "+fmt(paid)+" de "+fmt(total)+" ("+pct+"%)"),
  h("div",{class:"debtbtns"},
   done?null:h("button",{class:"pri",onclick:()=>openPay(d)},"💵 Pagar"),
   h("button",{onclick:()=>openHistory(d)},"📜 Historial"),
   h("button",{class:"ghost danger small",onclick:()=>{if(confirm("¿Eliminar la deuda «"+d.name+"» y todos sus pagos?"))act(()=>API.call("DELETE","debts/"+d.id))}},"🗑")));
}

function openDebt(){
 let kind="tarjeta";
 const name=h("input",{placeholder:"Nombre (ej. Tarjeta Bancolombia)"}),total=h("input",{class:"amtin",type:"number",inputmode:"numeric",placeholder:"$ 0"}),
  cuota=h("input",{type:"number",inputmode:"numeric",placeholder:"Cuota mensual (opcional)"}),err=h("div",{class:"err"}),seg=h("div",{class:"seg"});
 const draw=()=>seg.replaceChildren(...Object.entries(KIND).map(([k,v])=>h("button",{class:k===kind?"on":"",onclick:()=>{kind=k;draw()}},v[0]+" "+v[2])));
 draw();
 openModal(h("div",{},h("h2",{},"Agregar deuda"),seg,
  h("div",{class:"k",style:"text-align:center"},"¿Cuánto debes hoy en total?"),total,h("div",{style:"height:10px"}),name,h("div",{style:"height:10px"}),cuota,err,
  h("div",{class:"row2",style:"margin-top:10px"},h("button",{class:"ghost",onclick:closeModal},"Cancelar"),h("button",{class:"pri",onclick:async()=>{
   const t=Number(total.value),c=cuota.value?Number(cuota.value):null;
   if(!name.value.trim()||!(t>0)){err.textContent="Escribe el nombre y cuánto debes.";return}
   if(c!==null&&!(c>0)){err.textContent="La cuota debe ser mayor a 0.";return}
   try{await API.call("POST","debts",{name:name.value.trim(),kind,total:t,cuota:c});await refresh()}catch(e){err.textContent=e.message;return}
   S.tab="deuda";closeModal();render()}},"Guardar"))));
 setTimeout(()=>total.focus(),50);
}

function openPay(d){
 const left=Math.max(0,Number(d.total)-paidOf(d.id));
 const today=new Date().toISOString().slice(0,10);
 const amt=h("input",{class:"amtin",type:"number",inputmode:"numeric",placeholder:"$ 0",value:Math.min(Number(d.cuota)||left,left)||""}),
  date=h("input",{type:"date",value:today}),note=h("input",{placeholder:"Nota (opcional)"}),err=h("div",{class:"err"});
 openModal(h("div",{},h("h2",{},"Pagar: "+d.name),h("p",{class:"k"},"Debes "+fmt(left)+". El pago se descuenta de la deuda y de tu salario del mes."),
  amt,h("div",{style:"height:10px"}),fld("Fecha del pago",date),note,err,
  h("div",{class:"row2",style:"margin-top:10px"},h("button",{class:"ghost",onclick:closeModal},"Cancelar"),h("button",{class:"pri",onclick:async()=>{
   const v=Number(amt.value);
   if(!(v>0)){err.textContent="Escribe el valor del pago.";return}
   if(v>left+0.001){err.textContent="El pago supera lo que debes ("+fmt(left)+").";return}
   try{await API.call("POST","debt-payments",{debt_id:d.id,amount:v,date:date.value,note:note.value.trim()});await refresh()}catch(e){err.textContent=e.message;return}
   closeModal();render()}},"Registrar pago"))));
 setTimeout(()=>amt.focus(),50);
}

function openHistory(d){
 const box=h("div",{});
 const draw=()=>{
  const list=S.payments.filter(p=>p.debt_id===d.id).sort((a,b)=>(b.date||"").localeCompare(a.date||""));
  box.replaceChildren(h("h2",{},"Pagos de "+d.name),
   ...(list.length?list.map(p=>h("div",{class:"item"},h("div",{class:"ic"},"💵"),
    h("div",{class:"grow"},h("b",{},fmt(p.amount)),h("span",{class:"k"},new Date(p.date+"T12:00:00").toLocaleDateString("es-CO",{day:"numeric",month:"short",year:"numeric"})+(p.note?" · "+p.note:""))),
    h("button",{class:"sm ghost danger",onclick:async()=>{if(!confirm("¿Eliminar este pago? La deuda volverá a subir."))return;try{await API.call("DELETE","debt-payments/"+p.id);await refresh();render();draw()}catch(e){alert(e.message)}}},"🗑"))):[empty("📜","Aún no hay pagos.")]),
   h("div",{style:"margin-top:12px"},h("button",{class:"pri",onclick:closeModal},"Cerrar")));
 };
 draw();openModal(box);
}

/* ======================================================================
   SECCIÓN 16 — CIERRE AUTOMÁTICO DE SESIÓN POR INACTIVIDAD
   Si no tocas la app durante SESSION_MINUTES (por defecto 15), te avisa y
   cierra la sesión. Se cambia en config.js:  SESSION_MINUTES: 15
   startIdleWatch() vigila la actividad; idleTick() corre cada segundo;
   showIdleWarning() muestra el aviso "¿Sigues ahí?" con cuenta regresiva.
   ====================================================================== */
const IDLE_MIN=Number(CFG.SESSION_MINUTES)>0?Number(CFG.SESSION_MINUTES):15;
const IDLE_MS=IDLE_MIN*60000, WARN_MS=Math.min(60000,IDLE_MS/3);
const LAST_KEY="rn27_last_activity";
let lastTouch=0,idleStarted=false;

function touch(){                       // se llama cuando la persona usa la app
 if(!S.me||S.idleWarn)return;           // durante el aviso solo cuenta el botón "Seguir conectado"
 const n=Date.now();if(n-lastTouch<1000)return;
 lastTouch=n;store.set(LAST_KEY,String(n));
}
function keepAlive(){S.idleWarn=false;lastTouch=0;store.set(LAST_KEY,String(Date.now()));closeModal()}

function showIdleWarning(){
 S.idleWarn=true;
 const sec=h("b",{},"");S.idleSec=sec;
 openModal(h("div",{style:"text-align:center"},h("h2",{},"⏳ ¿Sigues ahí?"),
  h("p",{class:"k"},"Por seguridad, tu sesión se cerrará por inactividad en ",sec," segundos."),
  h("div",{class:"row2",style:"margin-top:12px"},h("button",{class:"ghost",onclick:()=>{S.idleWarn=false;closeModal();logout()}},"Salir ahora"),h("button",{class:"pri",onclick:keepAlive},"Seguir conectado"))));
}

function idleTick(){
 if(!S.me)return;
 const last=Number(store.get(LAST_KEY))||Date.now(),idle=Date.now()-last;
 if(idle>=IDLE_MS){S.idleWarn=false;closeModal();logout("Tu sesión se cerró por inactividad.");return}
 if(S.idleWarn&&!$("#modal").classList.contains("open")){keepAlive();return}   // cerró el aviso tocando fuera = sigue activo
 if(idle>=IDLE_MS-WARN_MS&&!S.idleWarn)showIdleWarning();
 if(S.idleWarn&&S.idleSec)S.idleSec.textContent=Math.max(0,Math.ceil((IDLE_MS-idle)/1000));
}

function startIdleWatch(){
 if(idleStarted)return;idleStarted=true;
 if(!store.get(LAST_KEY))store.set(LAST_KEY,String(Date.now()));
 ["click","keydown","touchstart","scroll","mousemove"].forEach(ev=>window.addEventListener(ev,touch,{passive:true,capture:true}));
 document.addEventListener("visibilitychange",()=>{if(!document.hidden)idleTick()});
 setInterval(idleTick,1000);
}

/* ======================================================================
   ARRANQUE — esta línea enciende la app
   ====================================================================== */
init();
