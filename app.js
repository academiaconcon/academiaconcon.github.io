// =====================================================================
//  Academia Formativa de Fútbol Concón — App (código abierto, licencia MIT)
//  JavaScript sin compilación: se sube tal cual a GitHub Pages / Netlify.
// =====================================================================
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';
import CONFIG from './config.js';

const CONFIGURADO = !CONFIG.SUPABASE_URL.includes('TU-PROYECTO') && !CONFIG.SUPABASE_ANON_KEY.includes('PEGA-AQUI');
const sb = CONFIGURADO ? createClient(CONFIG.SUPABASE_URL, CONFIG.SUPABASE_ANON_KEY) : null;

const S = { user: null, perfil: null, categorias: [], staff: [] };
const view = document.getElementById('view');
const nav = document.getElementById('nav');

const ESTADOS = [
  { k: 'presente', l: 'P', t: 'Presente' },
  { k: 'atraso', l: 'T', t: 'Atraso' },
  { k: 'ausente', l: 'A', t: 'Ausente' },
  { k: 'justificado', l: 'J', t: 'Justificado' },
];
const ETQ_ESTADO = Object.fromEntries(ESTADOS.map(e => [e.k, e.t]));
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];

// ---------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const esStaff = () => ['profe', 'admin'].includes(S.perfil?.rol);
const esAdmin = () => S.perfil?.rol === 'admin';
const isoLocal = d => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const hoy = () => isoLocal(new Date());
const mesActual = () => hoy().slice(0, 7);
const fechaD = iso => new Date(iso + 'T12:00:00');
const fmtFecha = (iso, larga) => fechaD(iso).toLocaleDateString('es-CL', larga
  ? { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }
  : { weekday: 'short', day: 'numeric', month: 'short' });
const fmtHora = ts => new Date(ts).toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
const hhmm = t => (t || '').slice(0, 5);
const cat = id => S.categorias.find(c => c.id === id);
const nomCat = id => cat(id)?.nombre || 'Sin categoría';
const nombreAlumno = a => `${a.nombres} ${a.apellidos}`;
const pct = (a, b) => (b ? Math.round((a / b) * 100) : null);

function edad(fn) {
  const n = fechaD(fn), h = new Date();
  let e = h.getFullYear() - n.getFullYear();
  if (h.getMonth() < n.getMonth() || (h.getMonth() === n.getMonth() && h.getDate() < n.getDate())) e--;
  return e;
}
function categoriaPorFecha(fn) {
  if (!fn) return null;
  const y = Number(fn.slice(0, 4));
  return S.categorias.find(c => c.activa && y >= c.anio_desde && y <= c.anio_hasta) || null;
}
function limpiarRut(r) { return String(r || '').replace(/[^0-9kK]/g, '').toUpperCase(); }
function rutValido(r) {
  const c = limpiarRut(r);
  if (c.length < 2) return false;
  const cuerpo = c.slice(0, -1), dv = c.slice(-1);
  let suma = 0, m = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) { suma += Number(cuerpo[i]) * m; m = m === 7 ? 2 : m + 1; }
  const res = 11 - (suma % 11);
  return dv === (res === 11 ? '0' : res === 10 ? 'K' : String(res));
}
function normalizarRut(r) { const c = limpiarRut(r); return c ? `${c.slice(0, -1)}-${c.slice(-1)}` : ''; }
function fmtRut(r) {
  const c = limpiarRut(r); if (!c) return '';
  return c.slice(0, -1).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + '-' + c.slice(-1);
}
function waLink(tel) {
  let d = String(tel || '').replace(/\D/g, '');
  if (!d) return null;
  if (d.length === 9) d = '56' + d;
  return `https://wa.me/${d}`;
}

let toastT;
function toast(msg, mal = false) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.className = 'toast ver' + (mal ? ' mal' : '');
  clearTimeout(toastT); toastT = setTimeout(() => (t.className = 'toast'), 3200);
}
function traducir(e) {
  const m = e?.message || String(e);
  if (/Invalid login credentials/i.test(m)) return 'Correo o clave incorrectos.';
  if (/Email not confirmed/i.test(m)) return 'Debes confirmar tu correo: revisa tu bandeja (y spam).';
  if (/already registered/i.test(m)) return 'Ese correo ya tiene una cuenta. Usa “Olvidé mi clave” si no la recuerdas.';
  if (/Password should be at least/i.test(m)) return 'La clave debe tener al menos 6 caracteres.';
  if (/alumnos_rut_unico/i.test(m)) return 'Ya existe un alumno inscrito con ese RUT.';
  if (/row-level security|permission denied/i.test(m)) return 'No tienes permiso para hacer esto.';
  if (/fetch|network/i.test(m)) return 'Sin conexión. Inténtalo de nuevo.';
  if (/rate limit/i.test(m)) return 'Demasiados intentos. Espera un minuto.';
  return m;
}
async function q(promesa) {
  const { data, error } = await promesa;
  if (error) throw error;
  return data;
}
function form2obj(f) {
  const o = {};
  new FormData(f).forEach((v, k) => { o[k] = typeof v === 'string' ? v.trim() : v; });
  f.querySelectorAll('input[type=checkbox][name]').forEach(c => { if (!c.dataset.multi) o[c.name] = c.checked; });
  return o;
}
const opcionesCat = (sel, conVacio = true) =>
  (conVacio ? `<option value="">— Elegir —</option>` : '') +
  S.categorias.filter(c => c.activa || c.id === sel)
    .map(c => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.nombre)}${c.descripcion ? ' · ' + esc(c.descripcion) : ''}</option>`).join('');
const opcionesStaff = sel => `<option value="">— Sin asignar —</option>` +
  S.staff.map(p => `<option value="${p.id}" ${p.id === sel ? 'selected' : ''}>${esc(p.nombre || p.email)}</option>`).join('');

function descargar(nombre, contenido, tipo = 'text/csv;charset=utf-8') {
  const blob = new Blob([tipo.startsWith('text/csv') ? '﻿' + contenido : contenido], { type: tipo });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
const celda = v => { const s = String(v ?? ''); return /[;"\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const csv = filas => filas.map(f => f.map(celda).join(';')).join('\r\n');

// ---------------------------------------------------------------------
// Sesión de usuario
// ---------------------------------------------------------------------
async function cargarUsuario(session) {
  S.user = session?.user || null;
  S.perfil = null;
  if (!S.user) return;
  S.perfil = await q(sb.from('profiles').select('*').eq('id', S.user.id).maybeSingle());
  await recargarCategorias();
  if (esStaff()) S.staff = await q(sb.from('profiles').select('id,nombre,email,rol').in('rol', ['profe', 'admin']).order('nombre'));
}
async function recargarCategorias() {
  S.categorias = await q(sb.from('categorias').select('*').order('orden').order('nombre'));
}

// ---------------------------------------------------------------------
// Cola sin conexión para la asistencia (la cancha a veces no tiene señal)
// ---------------------------------------------------------------------
const COLA = 'academia_cola_asistencia';
const leerCola = () => { try { return JSON.parse(localStorage.getItem(COLA) || '[]'); } catch { return []; } };
const guardarCola = c => localStorage.setItem(COLA, JSON.stringify(c));
function encolar(reg) {
  const c = leerCola().filter(x => !(x.sesion_id === reg.sesion_id && x.alumno_id === reg.alumno_id));
  c.push(reg); guardarCola(c);
}
async function vaciarCola() {
  const c = leerCola();
  if (!c.length || !navigator.onLine || !S.user) return;
  const { error } = await sb.from('asistencias').upsert(c, { onConflict: 'sesion_id,alumno_id' });
  if (!error) {
    guardarCola([]);
    toast(`Se sincronizaron ${c.length} marcas de asistencia guardadas sin conexión.`);
    document.querySelectorAll('.pendiente').forEach(el => el.remove());
  }
}
function estadoRed() { document.getElementById('estado-red').hidden = navigator.onLine; }
window.addEventListener('online', () => { estadoRed(); vaciarCola(); });
window.addEventListener('offline', estadoRed);

// ---------------------------------------------------------------------
// Fotos: reducir tamaño y estampar fecha/hora como verificación
// ---------------------------------------------------------------------
function cargarImagen(file) {
  return new Promise((ok, mal) => {
    const img = new Image();
    img.onload = () => ok(img);
    img.onerror = () => mal(new Error('No se pudo leer la imagen'));
    img.src = URL.createObjectURL(file);
  });
}
async function procesarFoto(file, texto) {
  const img = await cargarImagen(file);
  const max = 1600, esc_ = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const w = Math.round(img.naturalWidth * esc_), h = Math.round(img.naturalHeight * esc_);
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, w, h);
  URL.revokeObjectURL(img.src);
  const banda = Math.max(30, Math.round(h * 0.05));
  ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(0, h - banda, w, banda);
  ctx.fillStyle = '#fff'; ctx.textBaseline = 'middle';
  let fs = Math.round(banda * 0.48);
  ctx.font = `600 ${fs}px system-ui, sans-serif`;
  while (ctx.measureText(texto).width > w - 20 && fs > 9) { fs--; ctx.font = `600 ${fs}px system-ui, sans-serif`; }
  ctx.fillText(texto, 10, h - banda / 2);
  return new Promise(ok => c.toBlob(ok, 'image/jpeg', 0.82));
}

// ---------------------------------------------------------------------
// Enrutador
// ---------------------------------------------------------------------
let turno = 0;
const RUTAS_PUBLICAS = ['login', 'registro', 'recuperar'];

async function router() {
  const t = ++turno;
  const ctx = { vigente: () => t === turno };
  const partes = (location.hash.replace(/^#\/?/, '').split('?')[0] || 'inicio').split('/');
  const [r, p1, p2] = partes;

  if (!CONFIGURADO) return vSinConfig();
  if (!S.user && !RUTAS_PUBLICAS.includes(r) && r !== 'nueva-clave') { location.hash = '#/login'; return; }
  if (S.user && RUTAS_PUBLICAS.includes(r)) { location.hash = '#/inicio'; return; }
  pintarNav(r);
  document.body.classList.toggle('en-auth', !S.user || r === 'nueva-clave');
  view.innerHTML = '<p class="cargando">Cargando…</p>';
  window.scrollTo(0, 0);

  try {
    if (S.user && !S.perfil) return vSinPerfil();
    const staffOnly = ['alumnos', 'sesiones', 'sesion', 'planificaciones', 'exportar', 'admin'];
    if (staffOnly.includes(r) && !esStaff()) { location.hash = '#/inicio'; return; }

    switch (r) {
      case 'login': return vLogin();
      case 'registro': return vRegistro();
      case 'recuperar': return vRecuperar();
      case 'nueva-clave': return vNuevaClave();
      case 'inicio': return esStaff() ? vInicioStaff(ctx) : vInicioApoderado(ctx);
      case 'inscribir': return vFormAlumno(ctx, { modo: 'apoderado' });
      case 'alumnos': return p1 === 'nuevo' ? vFormAlumno(ctx, { modo: 'staff' }) : vAlumnos(ctx);
      case 'alumno': return p2 === 'editar' ? vFormAlumno(ctx, { id: p1 }) : vFicha(ctx, p1);
      case 'sesiones':
        if (p1 === 'nueva') return vFormSesion(ctx, {});
        if (p1 === 'lote') return vLote(ctx);
        return vSesiones(ctx);
      case 'sesion': return p2 === 'editar' ? vFormSesion(ctx, { id: p1 }) : vSesion(ctx, p1);
      case 'planificaciones': return vPlanificaciones(ctx);
      case 'exportar': return vExportar(ctx);
      case 'admin': return p1 === 'categorias' ? vCategorias(ctx) : vUsuarios(ctx);
      case 'cuenta': return vCuenta(ctx);
      default: location.hash = '#/inicio';
    }
  } catch (e) {
    console.error(e);
    if (ctx.vigente()) view.innerHTML = `<div class="alerta mal">${esc(traducir(e))}</div><button class="btn sec" onclick="location.reload()">Reintentar</button>`;
  }
}

function pintarNav(r) {
  if (!S.user || !S.perfil) { nav.hidden = true; return; }
  const items = esStaff()
    ? [['inicio', '🏠', 'Hoy'], ['sesiones', '📅', 'Sesiones'], ['alumnos', '👥', 'Alumnos'], ['planificaciones', '📁', 'Planif.'], ['cuenta', '☰', 'Más']]
    : [['inicio', '🏠', 'Inicio'], ['inscribir', '✍️', 'Inscribir'], ['cuenta', '👤', 'Cuenta']];
  const mapa = { sesion: 'sesiones', alumno: 'alumnos', exportar: 'cuenta', admin: 'cuenta' };
  const act = mapa[r] || r;
  nav.innerHTML = items.map(([k, i, l]) => `<a href="#/${k}" class="${k === act ? 'activo' : ''}"><span>${i}</span>${l}</a>`).join('');
  nav.hidden = false;
}

// ---------------------------------------------------------------------
// Vistas públicas
// ---------------------------------------------------------------------
function vSinConfig() {
  nav.hidden = true;
  view.innerHTML = `<div class="card"><h1>Falta configurar la app</h1>
    <p>Abre el archivo <b>config.js</b> y pega la URL y la “anon key” de tu proyecto Supabase.
    Los pasos están en <b>LEEME.md</b>.</p></div>`;
}
function vSinPerfil() {
  view.innerHTML = `<div class="card"><h1>Tu cuenta no tiene perfil</h1>
    <p>Esto pasa si la base de datos se configuró después de crear la cuenta. Pide al administrador que ejecute nuevamente <b>schema.sql</b>, o crea la cuenta otra vez.</p>
    <button class="btn" id="salir">Cerrar sesión</button></div>`;
  view.querySelector('#salir').onclick = () => sb.auth.signOut();
}
const cabeceraAuth = sub => `<div class="logo"><img src="icons/logo-deportes.jpg" alt="Oficina de Deportes Concón">
  <h1>Academia Formativa <span>de Fútbol Concón</span></h1><p>${sub}</p></div>`;
const pieAuth = `<p class="pie">Programa municipal · Oficina de Deportes de Concón<br><b>#concónviveactivo</b></p>`;

function vLogin() {
  view.innerHTML = `<div class="auth">${cabeceraAuth('Inscripciones, asistencia y fichas')}
    <form class="card" id="f">
      <div class="campo"><label>Correo</label><input name="email" type="email" autocomplete="email" required></div>
      <div class="campo"><label>Clave</label><input name="password" type="password" autocomplete="current-password" required></div>
      <button class="btn bloque grande">Entrar</button>
      <p style="text-align:center"><a href="#/recuperar">Olvidé mi clave</a></p>
    </form>
    <div class="card" style="text-align:center"><p>¿Primera vez? Apoderados y profesores crean su cuenta aquí:</p>
      <a class="btn sec bloque" href="#/registro">Crear cuenta</a></div>${pieAuth}</div>`;
  const f = view.querySelector('#f');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const b = f.querySelector('button'); b.disabled = true;
    const { email, password } = form2obj(f);
    const { error } = await sb.auth.signInWithPassword({ email, password });
    b.disabled = false;
    if (error) toast(traducir(error), true);
  };
}

function vRegistro() {
  view.innerHTML = `<div class="auth">${cabeceraAuth('Crear cuenta')}
    <form class="card" id="f">
      <div class="campo"><label>Nombre y apellido</label><input name="nombre" required autocomplete="name"></div>
      <div class="campo"><label>Teléfono (WhatsApp)</label><input name="telefono" type="tel" placeholder="9 1234 5678" required autocomplete="tel"></div>
      <div class="campo"><label>Correo</label><input name="email" type="email" required autocomplete="email"></div>
      <div class="campo"><label>Clave (mínimo 6 caracteres)</label><input name="password" type="password" minlength="6" required autocomplete="new-password"></div>
      <button class="btn bloque grande">Crear cuenta</button>
      <p class="ayuda">Los profesores también se registran aquí; luego el administrador les da acceso de profe.</p>
    </form>
    <p style="text-align:center"><a href="#/login">Ya tengo cuenta</a></p></div>`;
  const f = view.querySelector('#f');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const b = f.querySelector('button'); b.disabled = true;
    const d = form2obj(f);
    const { data, error } = await sb.auth.signUp({
      email: d.email, password: d.password,
      options: { data: { nombre: d.nombre, telefono: d.telefono }, emailRedirectTo: location.origin + location.pathname },
    });
    b.disabled = false;
    if (error) return toast(traducir(error), true);
    if (!data.session) {
      view.innerHTML = `<div class="auth"><div class="card"><h1>¡Revisa tu correo!</h1>
        <p>Te enviamos un enlace a <b>${esc(d.email)}</b> para confirmar la cuenta. Ábrelo desde este mismo teléfono y luego podrás inscribir a tu hijo o hija.</p>
        <a class="btn sec" href="#/login">Volver al inicio</a></div></div>`;
    }
  };
}

function vRecuperar() {
  view.innerHTML = `<div class="auth">${cabeceraAuth('Recuperar clave')}
    <form class="card" id="f"><div class="campo"><label>Correo de tu cuenta</label><input name="email" type="email" required></div>
    <button class="btn bloque">Enviar enlace</button></form>
    <p style="text-align:center"><a href="#/login">Volver</a></p></div>`;
  const f = view.querySelector('#f');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const { email } = form2obj(f);
    const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
    if (error) return toast(traducir(error), true);
    toast('Listo: revisa tu correo para crear una clave nueva.');
  };
}

function vNuevaClave() {
  nav.hidden = true;
  view.innerHTML = `<div class="auth">${cabeceraAuth('Nueva clave')}
    <form class="card" id="f"><div class="campo"><label>Clave nueva</label><input name="password" type="password" minlength="6" required></div>
    <button class="btn bloque">Guardar clave</button></form></div>`;
  const f = view.querySelector('#f');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const { error } = await sb.auth.updateUser({ password: form2obj(f).password });
    if (error) return toast(traducir(error), true);
    toast('Clave actualizada.'); location.hash = '#/inicio';
  };
}

// ---------------------------------------------------------------------
// Inicio
// ---------------------------------------------------------------------
async function vInicioApoderado(ctx) {
  const hijos = await q(sb.from('alumnos').select('*').eq('apoderado_id', S.user.id).order('nombres'));
  const ids = hijos.map(h => h.id);
  const res = ids.length ? await q(sb.from('resumen_asistencia').select('*').in('alumno_id', ids)) : [];
  const ses = ids.length ? await q(sb.from('sesiones').select('*').gte('fecha', hoy()).neq('estado', 'suspendida').order('fecha').order('hora_inicio').limit(8)) : [];
  if (!ctx.vigente()) return;
  const r = id => res.find(x => x.alumno_id === id);
  view.innerHTML = `<h1>Hola, ${esc((S.perfil.nombre || '').split(' ')[0] || 'apoderado/a')} 👋</h1>
    <h2>Mis hijos e hijas</h2>
    ${hijos.length ? `<ul class="lista">${hijos.map(h => {
      const x = r(h.id), p = x ? pct(x.asistidas, x.total) : null;
      return `<li><a class="fila" href="#/alumno/${h.id}"><span><b>${esc(nombreAlumno(h))}</b><br>
        <small>${esc(nomCat(h.categoria_id))} · ${edad(h.fecha_nacimiento)} años</small>
        ${h.estado === 'inactivo' ? ' <span class="tag mal">Inactivo</span>' : ''}</span>
        <span class="fila-der">${p === null ? '<small>Sin registros aún</small>' : `<b>${p}%</b><br><small>asistencia</small>`}</span></a></li>`;
    }).join('')}</ul>`
      : `<div class="vacio">Aún no inscribes a nadie.</div>`}
    <a class="btn bloque grande" href="#/inscribir" style="margin-top:.4rem">✍️ Inscribir ${hijos.length ? 'a otro hijo o hija' : 'a mi hijo o hija'}</a>
    ${ses.length ? `<h2>Próximos entrenamientos</h2><ul class="lista">${ses.map(s => `<li><b>${esc(nomCat(s.categoria_id))}</b> · ${fmtFecha(s.fecha)} · ${hhmm(s.hora_inicio)}–${hhmm(s.hora_fin)}<br><small>${esc(s.lugar)}</small></li>`).join('')}</ul>` : ''}`;
}

async function vInicioStaff(ctx) {
  const ses = await q(sb.from('sesiones').select('*').eq('fecha', hoy()).order('hora_inicio'));
  const resS = ses.length ? await q(sb.from('resumen_sesion').select('*').in('sesion_id', ses.map(s => s.id))) : [];
  const alumnos = await q(sb.from('alumnos').select('id,categoria_id,nombres,apellidos,created_at,estado').order('created_at', { ascending: false }));
  if (!ctx.vigente()) return;
  const activos = alumnos.filter(a => a.estado === 'activo');
  const porCat = S.categorias.filter(c => c.activa).map(c => [c, activos.filter(a => a.categoria_id === c.id).length]);
  view.innerHTML = `<h1>Hoy · ${fmtFecha(hoy(), true)}</h1>
    ${ses.length ? ses.map(s => {
      const x = resS.find(r => r.sesion_id === s.id) || { presentes: 0, marcados: 0, fotos: 0 };
      const inscritos = activos.filter(a => a.categoria_id === s.categoria_id).length;
      return `<a class="card link" href="#/sesion/${s.id}"><div class="encabezado"><div><h3>${esc(nomCat(s.categoria_id))}</h3>
        <small>${hhmm(s.hora_inicio)}–${hhmm(s.hora_fin)} · ${esc(s.lugar)}</small></div>${tagSesion(s)}</div>
        <p style="margin:.5rem 0">✅ ${x.presentes} presentes · ${x.marcados}/${inscritos} marcados · 📷 ${x.fotos}</p>
        <span class="btn bloque">Tomar asistencia</span></a>`;
    }).join('') : `<div class="vacio">No hay sesiones creadas para hoy.<div class="acciones" style="justify-content:center">
      <a class="btn" href="#/sesiones/nueva">+ Crear sesión de hoy</a><a class="btn sec" href="#/sesiones/lote">Crear calendario</a></div></div>`}
    <h2>Alumnos activos</h2>
    <div class="grid">${porCat.map(([c, n]) => `<a class="card link stat" href="#/alumnos?cat=${c.id}"><b>${n}</b>${esc(c.nombre)}</a>`).join('')}
      <div class="card stat"><b>${activos.length}</b>Total</div></div>
    <h2>Últimas inscripciones</h2>
    ${alumnos.length ? `<ul class="lista">${alumnos.slice(0, 5).map(a => `<li><a class="fila" href="#/alumno/${a.id}"><span><b>${esc(nombreAlumno(a))}</b><br><small>${esc(nomCat(a.categoria_id))}</small></span><small>${new Date(a.created_at).toLocaleDateString('es-CL')}</small></a></li>`).join('')}</ul>`
      : '<div class="vacio">Todavía no hay inscripciones. Comparte el enlace de la app con los apoderados.</div>'}`;
}
function tagSesion(s) {
  return s.estado === 'realizada' ? '<span class="tag ok">Realizada</span>'
    : s.estado === 'suspendida' ? '<span class="tag mal">Suspendida</span>' : '<span class="tag azul">Programada</span>';
}

// ---------------------------------------------------------------------
// Inscripción / edición de alumno (ficha)
// ---------------------------------------------------------------------
async function vFormAlumno(ctx, { modo, id }) {
  let a = null;
  if (id) {
    a = await q(sb.from('alumnos').select('*').eq('id', id).maybeSingle());
    if (!a) throw new Error('Alumno no encontrado');
  }
  if (!ctx.vigente()) return;
  const nuevo = !a;
  const deApoderado = nuevo ? modo === 'apoderado' : a.apoderado_id === S.user.id;
  const v = k => esc(a?.[k] ?? '');
  const ap = nuevo && deApoderado
    ? { apoderado_nombre: S.perfil.nombre, apoderado_telefono: S.perfil.telefono, apoderado_email: S.perfil.email || S.user.email } : a || {};
  view.innerHTML = `<h1>${nuevo ? 'Inscripción' : 'Editar ficha'}</h1>
    ${nuevo ? '<p class="muted">Toma 2 minutos. Los campos con * son obligatorios.</p>' : ''}
    <form id="f" novalidate>
      <fieldset><legend>Alumno o alumna</legend>
        <div class="dos"><div class="campo"><label>Nombres *</label><input name="nombres" required value="${v('nombres')}"></div>
        <div class="campo"><label>Apellidos *</label><input name="apellidos" required value="${v('apellidos')}"></div></div>
        <div class="dos"><div class="campo"><label>RUT</label><input name="rut" inputmode="text" placeholder="12.345.678-9" value="${esc(fmtRut(a?.rut))}"><div class="error-campo" id="e-rut"></div></div>
        <div class="campo"><label>Fecha de nacimiento *</label><input name="fecha_nacimiento" type="date" required value="${v('fecha_nacimiento')}"></div></div>
        <div class="dos"><div class="campo"><label>Categoría</label><select name="categoria_id">${opcionesCat(a?.categoria_id)}</select><div class="ayuda" id="ayuda-cat">Se elige sola según el año de nacimiento.</div></div>
        <div class="campo"><label>Sexo</label><select name="sexo"><option value="">—</option>${['F', 'M', 'Otro'].map(s => `<option ${a?.sexo === s ? 'selected' : ''}>${s}</option>`).join('')}</select></div></div>
        <div class="dos"><div class="campo"><label>Colegio</label><input name="colegio" value="${v('colegio')}"></div>
        <div class="campo"><label>Dirección / sector</label><input name="direccion" value="${v('direccion')}"></div></div>
      </fieldset>
      <fieldset><legend>Salud</legend>
        <div class="campo"><label>Previsión</label><select name="prevision">${['', 'Fonasa', 'Isapre', 'Otra', 'Ninguna'].map(s => `<option value="${s}" ${a?.prevision === s ? 'selected' : ''}>${s || '—'}</option>`).join('')}</select></div>
        <div class="campo"><label>Alergias, enfermedades o indicaciones importantes</label><textarea name="condiciones_salud" placeholder="Ej.: asma (usa inhalador), alergia a…">${v('condiciones_salud')}</textarea>
        <div class="ayuda">Solo la ven los profesores, para cuidar a tu hijo/a en la cancha.</div></div>
      </fieldset>
      <fieldset><legend>Apoderado/a y emergencia</legend>
        <div class="dos"><div class="campo"><label>Nombre apoderado/a *</label><input name="apoderado_nombre" required value="${esc(ap.apoderado_nombre || '')}"></div>
        <div class="campo"><label>Teléfono apoderado/a *</label><input name="apoderado_telefono" type="tel" required value="${esc(ap.apoderado_telefono || '')}"></div></div>
        <div class="campo"><label>Correo apoderado/a</label><input name="apoderado_email" type="email" value="${esc(ap.apoderado_email || '')}"></div>
        <div class="dos"><div class="campo"><label>Contacto de emergencia</label><input name="emergencia_nombre" value="${v('emergencia_nombre')}" placeholder="Nombre y parentesco"></div>
        <div class="campo"><label>Teléfono de emergencia</label><input name="emergencia_telefono" type="tel" value="${v('emergencia_telefono')}"></div></div>
      </fieldset>
      <fieldset><legend>Autorizaciones</legend>
        <label class="check"><input type="checkbox" name="acepta_datos" ${a?.acepta_datos ? 'checked' : ''}>
          <span>* Autorizo a la ${esc(CONFIG.ACADEMIA)} a guardar estos datos solo para la gestión de la academia (inscripción, asistencia y seguridad), y entiendo que puedo pedir corregirlos o eliminarlos.</span></label>
        <label class="check"><input type="checkbox" name="autoriza_imagen" ${a?.autoriza_imagen ? 'checked' : ''}>
          <span>Autorizo que mi hijo/a aparezca en las fotos grupales de los entrenamientos, usadas como respaldo de asistencia (no se publican).</span></label>
        ${esStaff() && !nuevo ? `<div class="campo"><label>Estado</label><select name="estado"><option value="activo" ${a.estado === 'activo' ? 'selected' : ''}>Activo</option><option value="inactivo" ${a.estado === 'inactivo' ? 'selected' : ''}>Inactivo</option></select></div>` : ''}
      </fieldset>
      <div id="errores"></div>
      <button class="btn bloque grande">${nuevo ? 'Inscribir' : 'Guardar cambios'}</button>
    </form>`;

  const f = view.querySelector('#f');
  const selCat = f.categoria_id;
  f.fecha_nacimiento.addEventListener('change', () => {
    const c = categoriaPorFecha(f.fecha_nacimiento.value);
    const ay = view.querySelector('#ayuda-cat');
    if (c) { selCat.value = c.id; ay.textContent = `Corresponde a ${c.nombre} (${edad(f.fecha_nacimiento.value)} años).`; }
    else if (f.fecha_nacimiento.value) ay.textContent = 'Este año de nacimiento no calza con ninguna categoría activa; elige una o consulta con el profesor.';
  });
  f.rut.addEventListener('blur', () => {
    const e = view.querySelector('#e-rut');
    if (!f.rut.value) { e.textContent = ''; return; }
    if (rutValido(f.rut.value)) { f.rut.value = fmtRut(f.rut.value); e.textContent = ''; } else e.textContent = 'RUT no válido, revísalo.';
  });

  f.onsubmit = async ev => {
    ev.preventDefault();
    const d = form2obj(f);
    const errs = [];
    if (!d.nombres || !d.apellidos) errs.push('Nombres y apellidos.');
    if (!d.fecha_nacimiento) errs.push('Fecha de nacimiento.');
    if (d.rut && !rutValido(d.rut)) errs.push('El RUT no es válido.');
    if (!d.apoderado_nombre || !d.apoderado_telefono) errs.push('Nombre y teléfono del apoderado/a.');
    if (!d.acepta_datos) errs.push('Debes aceptar el uso de los datos para inscribir.');
    view.querySelector('#errores').innerHTML = errs.length ? `<div class="alerta mal">Falta completar:<br>${errs.map(esc).join('<br>')}</div>` : '';
    if (errs.length) return;
    const fila = {
      ...d, rut: d.rut ? normalizarRut(d.rut) : null,
      categoria_id: d.categoria_id ? Number(d.categoria_id) : (categoriaPorFecha(d.fecha_nacimiento)?.id ?? null),
      sexo: d.sexo || null, prevision: d.prevision || null,
    };
    const b = f.querySelector('button.grande'); b.disabled = true;
    try {
      if (nuevo) {
        fila.apoderado_id = modo === 'apoderado' ? S.user.id : null;
        const nuevoA = await q(sb.from('alumnos').insert(fila).select().single());
        if (modo === 'apoderado') {
          view.innerHTML = `<div class="card"><h1>¡Inscripción lista! ⚽</h1>
            <p><b>${esc(nombreAlumno(nuevoA))}</b> quedó inscrito/a en <b>${esc(nomCat(nuevoA.categoria_id))}</b>.</p>
            <p>Entrenamientos: martes y jueves ${esc(CONFIG.HORA_INICIO)}–${esc(CONFIG.HORA_FIN)} en ${esc(CONFIG.LUGAR)} (confirma el calendario en el inicio de la app).</p>
            <div class="acciones"><a class="btn" href="#/inscribir" id="otro">Inscribir a un hermano/a</a><a class="btn sec" href="#/inicio">Ir al inicio</a></div></div>`;
          view.querySelector('#otro').onclick = e => { e.preventDefault(); router(); };
        } else { toast('Alumno inscrito.'); location.hash = `#/alumno/${nuevoA.id}`; }
      } else {
        await q(sb.from('alumnos').update(fila).eq('id', a.id));
        toast('Ficha actualizada.'); location.hash = `#/alumno/${a.id}`;
      }
    } catch (e) { toast(traducir(e), true); b.disabled = false; }
  };
}

// ---------------------------------------------------------------------
// Ficha del alumno
// ---------------------------------------------------------------------
async function vFicha(ctx, id) {
  const a = await q(sb.from('alumnos').select('*').eq('id', id).maybeSingle());
  if (!a) throw new Error('Alumno no encontrado');
  const [res, hist, obs] = await Promise.all([
    q(sb.from('resumen_asistencia').select('*').eq('alumno_id', id).maybeSingle()),
    q(sb.from('asistencias').select('estado,hora_registro,sesiones(fecha,hora_inicio)').eq('alumno_id', id).order('hora_registro', { ascending: false }).limit(40)),
    q(sb.from('observaciones').select('*, profiles:autor_id(nombre)').eq('alumno_id', id).order('fecha', { ascending: false })),
  ]);
  if (!ctx.vigente()) return;
  const p = res ? pct(res.asistidas, res.total) : null;
  const wa = waLink(a.apoderado_telefono);
  const dato = (l, v) => v ? `<tr><th>${l}</th><td>${v}</td></tr>` : '';
  view.innerHTML = `<div class="encabezado"><div><h1>${esc(nombreAlumno(a))}</h1>
      <p class="muted" style="margin-top:-.5rem">${esc(nomCat(a.categoria_id))} · ${edad(a.fecha_nacimiento)} años
      ${a.estado === 'inactivo' ? ' <span class="tag mal">Inactivo</span>' : ''}
      ${a.autoriza_imagen ? '' : ' <span class="tag warn">📵 Sin autorización de imagen</span>'}</p></div>
      <a class="btn sec chico" href="#/alumno/${a.id}/editar">✏️ Editar</a></div>
    <div class="grid">
      <div class="card stat"><b>${p === null ? '—' : p + '%'}</b>Asistencia</div>
      <div class="card stat"><b>${res?.asistidas ?? 0}</b>Asistidas</div>
      <div class="card stat"><b>${res?.atrasos ?? 0}</b>Atrasos</div>
      <div class="card stat"><b>${res?.ausencias ?? 0}</b>Ausencias</div>
    </div>
    ${a.condiciones_salud ? `<div class="alerta"><b>⚕️ Salud:</b> ${esc(a.condiciones_salud)}</div>` : ''}
    <h2>Datos</h2>
    <div class="scroll-x"><table class="tabla">
      ${dato('RUT', esc(fmtRut(a.rut)))}${dato('Nacimiento', fmtFecha(a.fecha_nacimiento, true))}${dato('Sexo', esc(a.sexo))}
      ${dato('Colegio', esc(a.colegio))}${dato('Dirección', esc(a.direccion))}${dato('Previsión', esc(a.prevision))}
      ${dato('Apoderado/a', esc(a.apoderado_nombre))}
      ${dato('Teléfono', a.apoderado_telefono ? `<a href="tel:${esc(a.apoderado_telefono)}">${esc(a.apoderado_telefono)}</a>${wa ? ` · <a href="${wa}" target="_blank" rel="noopener">WhatsApp</a>` : ''}` : '')}
      ${dato('Correo', esc(a.apoderado_email))}
      ${dato('Emergencia', a.emergencia_nombre || a.emergencia_telefono ? `${esc(a.emergencia_nombre)} <a href="tel:${esc(a.emergencia_telefono)}">${esc(a.emergencia_telefono)}</a>` : '')}
      ${dato('Inscripción', new Date(a.created_at).toLocaleDateString('es-CL'))}
    </table></div>

    <h2>Observaciones del profesor</h2>
    ${esStaff() ? `<form id="fo" class="card">
      <div class="dos"><div class="campo"><label>Tipo</label><select name="tipo">
        <option value="tecnica">Técnica</option><option value="tactica">Táctica</option><option value="fisica">Física</option><option value="actitud">Actitud</option><option value="general" selected>General</option></select></div>
      <div class="campo"><label>Fecha</label><input type="date" name="fecha" value="${hoy()}"></div></div>
      <div class="campo"><textarea name="texto" required placeholder="Ej.: mejora en control orientado con pierna no hábil"></textarea></div>
      <label class="check"><input type="checkbox" name="visible_apoderado"><span>Visible para el apoderado/a</span></label>
      <button class="btn chico">Agregar observación</button></form>` : ''}
    ${obs.length ? `<ul class="lista">${obs.map(o => `<li><small>${fmtFecha(o.fecha)} · ${esc(o.tipo)} · ${esc(o.profiles?.nombre || '')}
      ${esStaff() ? (o.visible_apoderado ? ' · <span class="tag ok">visible</span>' : ' · <span class="tag">interna</span>') : ''}</small>
      <div class="pre">${esc(o.texto)}</div>
      ${esStaff() ? `<button class="btn chico peligro" data-borrar-obs="${o.id}" style="margin-top:.4rem">Borrar</button>` : ''}</li>`).join('')}</ul>`
      : '<div class="vacio">Sin observaciones todavía.</div>'}

    <h2>Historial de asistencia</h2>
    ${hist.length ? `<ul class="lista">${hist.filter(h => h.sesiones).sort((x, y) => y.sesiones.fecha.localeCompare(x.sesiones.fecha)).map(h => `<li class="asis-row">
      <span>${fmtFecha(h.sesiones.fecha)} <small>${hhmm(h.sesiones.hora_inicio)}</small></span>
      <span><span class="tag ${h.estado === 'presente' ? 'ok' : h.estado === 'atraso' ? 'warn' : h.estado === 'ausente' ? 'mal' : 'azul'}">${ETQ_ESTADO[h.estado]}</span>
      <small> ${fmtHora(h.hora_registro)}</small></span></li>`).join('')}</ul>`
      : '<div class="vacio">Aún no hay asistencia registrada.</div>'}
    ${esAdmin() ? `<div class="acciones" style="margin-top:1.5rem"><button class="btn chico peligro" id="borrar">Eliminar ficha definitivamente</button></div>` : ''}`;

  const fo = view.querySelector('#fo');
  if (fo) fo.onsubmit = async ev => {
    ev.preventDefault();
    const d = form2obj(fo);
    try { await q(sb.from('observaciones').insert({ ...d, alumno_id: id })); toast('Observación guardada.'); router(); }
    catch (e) { toast(traducir(e), true); }
  };
  view.querySelectorAll('[data-borrar-obs]').forEach(b => b.onclick = async () => {
    if (!confirm('¿Borrar esta observación?')) return;
    try { await q(sb.from('observaciones').delete().eq('id', b.dataset.borrarObs)); router(); } catch (e) { toast(traducir(e), true); }
  });
  const bb = view.querySelector('#borrar');
  if (bb) bb.onclick = async () => {
    if (!confirm(`Se eliminará la ficha de ${nombreAlumno(a)} y TODO su historial de asistencia. Esto no se puede deshacer. Si solo dejó de venir, mejor márcalo como “Inactivo”.\n\n¿Eliminar definitivamente?`)) return;
    try { await q(sb.from('alumnos').delete().eq('id', a.id)); toast('Ficha eliminada.'); location.hash = '#/alumnos'; } catch (e) { toast(traducir(e), true); }
  };
}

// ---------------------------------------------------------------------
// Lista de alumnos (staff)
// ---------------------------------------------------------------------
async function vAlumnos(ctx) {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const [alumnos, res] = await Promise.all([
    q(sb.from('alumnos').select('*').order('apellidos').order('nombres')),
    q(sb.from('resumen_asistencia').select('*')),
  ]);
  if (!ctx.vigente()) return;
  const r = Object.fromEntries(res.map(x => [x.alumno_id, x]));
  view.innerHTML = `<div class="encabezado"><h1>Alumnos</h1><a class="btn chico" href="#/alumnos/nuevo">+ Inscribir</a></div>
    <div class="barra"><input class="crece" id="buscar" type="search" placeholder="Buscar por nombre o RUT">
      <select id="fcat" style="width:auto"><option value="">Todas las categorías</option>${S.categorias.map(c => `<option value="${c.id}" ${String(c.id) === params.get('cat') ? 'selected' : ''}>${esc(c.nombre)}</option>`).join('')}<option value="sin">Sin categoría</option></select>
      <select id="fest" style="width:auto"><option value="activo">Activos</option><option value="inactivo">Inactivos</option><option value="">Todos</option></select></div>
    <p class="muted" id="conteo"></p><ul class="lista" id="lista"></ul>`;
  const pintar = () => {
    const t = view.querySelector('#buscar').value.toLowerCase().trim();
    const tc = limpiarRut(t);
    const fc = view.querySelector('#fcat').value, fe = view.querySelector('#fest').value;
    const l = alumnos.filter(a =>
      (!fe || a.estado === fe) &&
      (!fc || (fc === 'sin' ? !a.categoria_id : String(a.categoria_id) === fc)) &&
      (!t || nombreAlumno(a).toLowerCase().includes(t) || (tc.length > 3 && limpiarRut(a.rut).includes(tc))));
    view.querySelector('#conteo').textContent = `${l.length} alumno(s)`;
    view.querySelector('#lista').innerHTML = l.length ? l.map(a => {
      const x = r[a.id], p = x ? pct(x.asistidas, x.total) : null;
      return `<li><a class="fila" href="#/alumno/${a.id}"><span><b>${esc(a.apellidos)}, ${esc(a.nombres)}</b><br>
        <small>${esc(nomCat(a.categoria_id))} · ${edad(a.fecha_nacimiento)} años ${a.condiciones_salud ? '· ⚕️' : ''} ${a.autoriza_imagen ? '' : '· 📵'}</small></span>
        <span class="fila-der">${p === null ? '<small>—</small>' : `<b>${p}%</b>`}</span></a></li>`;
    }).join('') : '<div class="vacio">No hay alumnos con ese filtro.</div>';
  };
  ['buscar', 'fcat', 'fest'].forEach(i => view.querySelector('#' + i).addEventListener('input', pintar));
  pintar();
}

// ---------------------------------------------------------------------
// Sesiones de entrenamiento
// ---------------------------------------------------------------------
async function vSesiones(ctx) {
  const params = new URLSearchParams(location.hash.split('?')[1] || '');
  const mes = params.get('mes') || mesActual();
  const [y, m] = mes.split('-').map(Number);
  const fin = isoLocal(new Date(y, m, 0));
  const ses = await q(sb.from('sesiones').select('*').gte('fecha', `${mes}-01`).lte('fecha', fin).order('fecha').order('hora_inicio'));
  const res = ses.length ? await q(sb.from('resumen_sesion').select('*').in('sesion_id', ses.map(s => s.id))) : [];
  if (!ctx.vigente()) return;
  const r = Object.fromEntries(res.map(x => [x.sesion_id, x]));
  view.innerHTML = `<div class="encabezado"><h1>Sesiones</h1>
      <div class="acciones" style="margin:0"><a class="btn chico" href="#/sesiones/nueva">+ Nueva</a><a class="btn chico sec" href="#/sesiones/lote">Calendario</a></div></div>
    <div class="barra"><input type="month" id="mes" value="${mes}" style="width:auto">
      <select id="fcat" style="width:auto"><option value="">Todas</option>${S.categorias.map(c => `<option value="${c.id}">${esc(c.nombre)}</option>`).join('')}</select></div>
    <div id="lista"></div>`;
  view.querySelector('#mes').onchange = e => { location.hash = `#/sesiones?mes=${e.target.value}`; };
  const pintar = () => {
    const fc = view.querySelector('#fcat').value;
    const l = ses.filter(s => !fc || String(s.categoria_id) === fc);
    if (!l.length) { view.querySelector('#lista').innerHTML = `<div class="vacio">No hay sesiones este mes. Usa “Calendario” para crear todas las de martes y jueves de una vez.</div>`; return; }
    let html = '', dia = '';
    for (const s of l) {
      if (s.fecha !== dia) { if (dia) html += '</ul>'; dia = s.fecha; html += `<div class="dia">${fmtFecha(s.fecha, true)}${s.fecha === hoy() ? ' · HOY' : ''}</div><ul class="lista">`; }
      const x = r[s.id] || {};
      html += `<li><a class="fila" href="#/sesion/${s.id}"><span><b>${esc(nomCat(s.categoria_id))}</b> ${tagSesion(s)}<br>
        <small>${hhmm(s.hora_inicio)}–${hhmm(s.hora_fin)}${s.objetivo ? ' · ' + esc(s.objetivo) : ''}</small></span>
        <span class="fila-der"><b>${x.presentes ?? 0}</b> <small>pres.</small><br><small>📷 ${x.fotos ?? 0}</small></span></a></li>`;
    }
    view.querySelector('#lista').innerHTML = html + '</ul>';
  };
  view.querySelector('#fcat').onchange = pintar;
  pintar();
}

const PLANTILLA = `CALENTAMIENTO (15'):
-

PARTE PRINCIPAL (70'):
- Ejercicio 1:
- Ejercicio 2:
- Juego reducido:

VUELTA A LA CALMA (15'):
-

MATERIALES:
`;

async function vFormSesion(ctx, { id }) {
  let s = null;
  if (id) s = await q(sb.from('sesiones').select('*').eq('id', id).maybeSingle());
  const planif = await q(sb.from('planificaciones').select('id,titulo,mes,categoria_id').order('created_at', { ascending: false }).limit(100));
  if (!ctx.vigente()) return;
  const v = k => esc(s?.[k] ?? '');
  view.innerHTML = `<h1>${s ? 'Editar sesión' : 'Nueva sesión de entrenamiento'}</h1>
    <form id="f">
      <fieldset><legend>Cuándo y dónde</legend>
        <div class="dos"><div class="campo"><label>Categoría *</label><select name="categoria_id" required>${opcionesCat(s?.categoria_id)}</select></div>
        <div class="campo"><label>Fecha *</label><input type="date" name="fecha" required value="${s?.fecha || hoy()}"></div></div>
        <div class="dos"><div class="campo"><label>Inicio</label><input type="time" name="hora_inicio" value="${hhmm(s?.hora_inicio) || CONFIG.HORA_INICIO}"></div>
        <div class="campo"><label>Término</label><input type="time" name="hora_fin" value="${hhmm(s?.hora_fin) || CONFIG.HORA_FIN}"></div></div>
        <div class="dos"><div class="campo"><label>Lugar</label><input name="lugar" value="${esc(s?.lugar || CONFIG.LUGAR)}"></div>
        <div class="campo"><label>Profesor a cargo</label><select name="profe_id">${opcionesStaff(s ? s.profe_id : S.user.id)}</select></div></div>
      </fieldset>
      <fieldset><legend>Contenido</legend>
        <div class="campo"><label>Objetivo de la sesión</label><input name="objetivo" value="${v('objetivo')}" placeholder="Ej.: control orientado y primer toque"></div>
        <div class="campo"><label>Ejercicios y contenidos <button type="button" class="btn chico sec" id="plantilla" style="margin-left:.4rem">Usar estructura</button></label>
          <textarea name="contenidos" rows="10">${v('contenidos')}</textarea></div>
        <div class="campo"><label>Planificación vinculada</label><select name="planificacion_id"><option value="">— Ninguna —</option>
          ${planif.map(p => `<option value="${p.id}" ${p.id === s?.planificacion_id ? 'selected' : ''}>${esc(p.titulo)}${p.mes ? ' · ' + p.mes : ''}${p.categoria_id ? ' · ' + esc(nomCat(p.categoria_id)) : ''}</option>`).join('')}</select>
          <div class="ayuda">Sube archivos en la pestaña “Planif.”.</div></div>
        ${s ? `<div class="campo"><label>Estado</label><select name="estado">${['programada', 'realizada', 'suspendida'].map(e => `<option ${s.estado === e ? 'selected' : ''}>${e}</option>`).join('')}</select></div>` : ''}
      </fieldset>
      <button class="btn bloque grande">${s ? 'Guardar' : 'Crear sesión'}</button>
      ${s ? '<div class="acciones"><button type="button" class="btn peligro chico" id="borrar">Eliminar sesión</button></div>' : ''}
    </form>`;
  const f = view.querySelector('#f');
  view.querySelector('#plantilla').onclick = () => { if (!f.contenidos.value.trim() || confirm('¿Reemplazar el texto actual por la estructura?')) f.contenidos.value = PLANTILLA; };
  f.onsubmit = async ev => {
    ev.preventDefault();
    const d = form2obj(f);
    if (!d.categoria_id) return toast('Elige la categoría.', true);
    const fila = { ...d, categoria_id: Number(d.categoria_id), profe_id: d.profe_id || null, planificacion_id: d.planificacion_id || null };
    try {
      if (s) { await q(sb.from('sesiones').update(fila).eq('id', s.id)); toast('Sesión guardada.'); location.hash = `#/sesion/${s.id}`; }
      else { const n = await q(sb.from('sesiones').insert(fila).select().single()); toast('Sesión creada.'); location.hash = `#/sesion/${n.id}`; }
    } catch (e) { toast(traducir(e), true); }
  };
  const bb = view.querySelector('#borrar');
  if (bb) bb.onclick = async () => {
    if (!confirm('Se eliminará la sesión con su asistencia y fotos registradas. Si no se hizo, mejor márcala como “suspendida”. ¿Eliminar definitivamente?')) return;
    try {
      const fotos = await q(sb.from('fotos_sesion').select('path').eq('sesion_id', s.id));
      if (fotos.length) await sb.storage.from('fotos-sesiones').remove(fotos.map(x => x.path));
      await q(sb.from('sesiones').delete().eq('id', s.id)); toast('Sesión eliminada.'); location.hash = '#/sesiones';
    } catch (e) { toast(traducir(e), true); }
  };
}

async function vLote(ctx) {
  if (!ctx.vigente()) return;
  const y = new Date().getFullYear();
  const desde = new Date().getMonth() >= 10 ? `${y + 1}-01-01` : hoy(); // en nov/dic propone enero siguiente
  const hasta = isoLocal(new Date(Number(desde.slice(0, 4)), Number(desde.slice(5, 7)), 0));
  view.innerHTML = `<h1>Crear calendario de sesiones</h1>
    <p class="muted">Crea de una vez todas las sesiones de un período. Las fechas que ya tengan sesión para esa categoría se saltan.</p>
    <form id="f">
      <fieldset><legend>Categorías</legend><div class="dias">${S.categorias.filter(c => c.activa).map(c => `<label><input type="checkbox" data-multi="1" name="cats" value="${c.id}" checked>${esc(c.nombre)}</label>`).join('')}</div><br></fieldset>
      <fieldset><legend>Período y días</legend>
        <div class="dos"><div class="campo"><label>Desde</label><input type="date" name="desde" value="${desde}" required></div>
        <div class="campo"><label>Hasta</label><input type="date" name="hasta" value="${hasta}" required></div></div>
        <div class="campo"><label>Días</label><div class="dias">${[1, 2, 3, 4, 5, 6, 0].map(d => `<label><input type="checkbox" data-multi="1" name="dias" value="${d}" ${CONFIG.DIAS_ENTRENAMIENTO.includes(d) ? 'checked' : ''}>${DIAS[d]}</label>`).join('')}</div></div>
        <div class="dos"><div class="campo"><label>Inicio</label><input type="time" name="hora_inicio" value="${CONFIG.HORA_INICIO}"></div>
        <div class="campo"><label>Término</label><input type="time" name="hora_fin" value="${CONFIG.HORA_FIN}"></div></div>
        <div class="dos"><div class="campo"><label>Lugar</label><input name="lugar" value="${esc(CONFIG.LUGAR)}"></div>
        <div class="campo"><label>Profesor a cargo</label><select name="profe_id">${opcionesStaff(null)}</select></div></div>
      </fieldset>
      <div class="alerta" id="vista">Elige categorías y días.</div>
      <button class="btn bloque grande">Crear sesiones</button>
    </form>`;
  const f = view.querySelector('#f');
  const calcular = () => {
    const cats = [...f.querySelectorAll('[name=cats]:checked')].map(c => Number(c.value));
    const dias = [...f.querySelectorAll('[name=dias]:checked')].map(c => Number(c.value));
    const fechas = [];
    if (f.desde.value && f.hasta.value && f.desde.value <= f.hasta.value) {
      for (let d = fechaD(f.desde.value); isoLocal(d) <= f.hasta.value; d.setDate(d.getDate() + 1)) {
        if (dias.includes(d.getDay())) fechas.push(isoLocal(d));
        if (fechas.length > 400) break;
      }
    }
    view.querySelector('#vista').textContent = `${fechas.length} fecha(s) × ${cats.length} categoría(s) = hasta ${fechas.length * cats.length} sesiones.`;
    return { cats, fechas };
  };
  f.addEventListener('input', calcular); calcular();
  f.onsubmit = async ev => {
    ev.preventDefault();
    const { cats, fechas } = calcular();
    if (!cats.length || !fechas.length) return toast('No hay sesiones para crear.', true);
    const d = form2obj(f);
    const b = f.querySelector('button'); b.disabled = true;
    try {
      const existentes = await q(sb.from('sesiones').select('categoria_id,fecha').in('categoria_id', cats).gte('fecha', fechas[0]).lte('fecha', fechas[fechas.length - 1]));
      const ya = new Set(existentes.map(e => `${e.categoria_id}|${e.fecha}`));
      const filas = [];
      for (const c of cats) for (const fe of fechas) if (!ya.has(`${c}|${fe}`))
        filas.push({ categoria_id: c, fecha: fe, hora_inicio: d.hora_inicio, hora_fin: d.hora_fin, lugar: d.lugar, profe_id: d.profe_id || null });
      if (filas.length) await q(sb.from('sesiones').insert(filas));
      toast(`Se crearon ${filas.length} sesiones${ya.size ? ` (${ya.size} ya existían)` : ''}.`);
      location.hash = `#/sesiones?mes=${fechas[0].slice(0, 7)}`;
    } catch (e) { toast(traducir(e), true); b.disabled = false; }
  };
}

// ---------------------------------------------------------------------
// Sesión: asistencia al minuto + fotos de verificación
// ---------------------------------------------------------------------
async function vSesion(ctx, id) {
  const s = await q(sb.from('sesiones').select('*').eq('id', id).maybeSingle());
  if (!s) throw new Error('Sesión no encontrada');
  const [alumnosCat, marcas, fotos, plan] = await Promise.all([
    q(sb.from('alumnos').select('id,nombres,apellidos,autoriza_imagen,condiciones_salud,estado,categoria_id').eq('categoria_id', s.categoria_id).order('apellidos').order('nombres')),
    q(sb.from('asistencias').select('*').eq('sesion_id', id)),
    q(sb.from('fotos_sesion').select('*').eq('sesion_id', id).order('created_at')),
    s.planificacion_id ? q(sb.from('planificaciones').select('*').eq('id', s.planificacion_id).maybeSingle()) : null,
  ]);
  // alumnos que tienen marca en esta sesión aunque hoy estén inactivos o en otra categoría
  const idsMarcados = marcas.map(m => m.alumno_id).filter(i => !alumnosCat.some(a => a.id === i));
  const extra = idsMarcados.length ? await q(sb.from('alumnos').select('id,nombres,apellidos,autoriza_imagen,condiciones_salud,estado,categoria_id').in('id', idsMarcados)) : [];
  if (!ctx.vigente()) return;

  const lista = [...alumnosCat.filter(a => a.estado === 'activo' || marcas.some(m => m.alumno_id === a.id)), ...extra];
  const M = Object.fromEntries(marcas.map(m => [m.alumno_id, m]));
  for (const p of leerCola().filter(c => c.sesion_id === id)) M[p.alumno_id] = { ...p, pendiente: true };
  const profe = S.staff.find(p => p.id === s.profe_id);

  view.innerHTML = `<div class="encabezado"><div><h1 style="margin-bottom:.1rem">${esc(nomCat(s.categoria_id))} ${tagSesion(s)}</h1>
      <p class="muted" style="margin-top:0">${fmtFecha(s.fecha, true)} · ${hhmm(s.hora_inicio)}–${hhmm(s.hora_fin)}<br>${esc(s.lugar)}${profe ? ' · Prof. ' + esc(profe.nombre) : ''}</p></div>
      <a class="btn sec chico" href="#/sesion/${s.id}/editar">✏️ Editar</a></div>
    ${s.objetivo || s.contenidos || plan ? `<details class="card"><summary><b>Objetivo y contenidos</b>${s.objetivo ? ': ' + esc(s.objetivo) : ''}</summary>
      ${s.contenidos ? `<div class="pre" style="margin-top:.6rem">${esc(s.contenidos)}</div>` : ''}
      ${plan ? `<p>📎 <a href="#" id="ver-plan">${esc(plan.titulo)}</a></p>` : ''}</details>` : ''}

    <h2>Asistencia</h2>
    <div class="contadores">${ESTADOS.map(e => `<div><b id="c-${e.k}">0</b>${e.t}</div>`).join('')}<div><b id="c-sin">0</b>Sin marcar</div></div>
    <div class="barra"><input class="crece" type="search" id="buscar" placeholder="Buscar alumno">
      <button class="btn chico sec" id="todos">Sin marcar → Presente</button></div>
    ${lista.length ? `<ul class="lista" id="lista">${lista.map(a => filaAsis(a, M[a.id], s)).join('')}</ul>`
      : `<div class="vacio">No hay alumnos activos en ${esc(nomCat(s.categoria_id))}. <a href="#/alumnos/nuevo">Inscribir alumno</a></div>`}

    <h2>Fotos de verificación</h2>
    <p class="muted" style="margin-top:-.4rem">Foto grupal del entrenamiento. Se le estampa fecha, hora y categoría.
      ${lista.some(a => !a.autoriza_imagen) ? '<br>📵 Hay alumnos sin autorización de imagen: déjalos fuera del encuadre.' : ''}</p>
    <div class="fotos" id="fotos"></div>
    <label class="btn bloque sec" style="margin-top:.6rem">📷 Tomar o subir foto<input type="file" id="foto" accept="image/*" capture="environment" multiple hidden></label>

    <div class="acciones" style="margin-top:1.4rem">
      ${s.estado !== 'realizada' ? '<button class="btn bloque grande" id="cerrar">✔ Finalizar sesión</button>' : '<button class="btn sec bloque" id="reabrir">Reabrir sesión</button>'}
    </div>`;

  const contar = () => {
    const c = { presente: 0, atraso: 0, ausente: 0, justificado: 0, sin: 0 };
    lista.forEach(a => { c[M[a.id]?.estado || 'sin']++; });
    Object.entries(c).forEach(([k, n]) => { const el = view.querySelector('#c-' + k); if (el) el.textContent = n; });
    return c;
  };
  contar();

  async function marcar(alumnoId, estado) {
    const reg = { sesion_id: id, alumno_id: alumnoId, estado, hora_registro: new Date().toISOString(), registrado_por: S.user.id };
    M[alumnoId] = reg;
    const li = view.querySelector(`li[data-id="${alumnoId}"]`);
    if (li) li.outerHTML = filaAsis(lista.find(a => a.id === alumnoId), { ...reg, guardando: true }, s);
    contar();
    const { error } = await sb.from('asistencias').upsert(reg, { onConflict: 'sesion_id,alumno_id' });
    const li2 = view.querySelector(`li[data-id="${alumnoId}"]`);
    if (error) {
      if (!navigator.onLine || /fetch|network/i.test(error.message)) {
        encolar(reg); M[alumnoId] = { ...reg, pendiente: true };
        if (li2) li2.outerHTML = filaAsis(lista.find(a => a.id === alumnoId), M[alumnoId], s);
        toast('Sin señal: la marca quedó guardada en el teléfono y se enviará sola.');
      } else { toast(traducir(error), true); }
    } else if (li2) li2.outerHTML = filaAsis(lista.find(a => a.id === alumnoId), reg, s);
    return !error;
  }

  const ul = view.querySelector('#lista');
  if (ul) ul.addEventListener('click', ev => {
    const b = ev.target.closest('button[data-estado]');
    if (!b) return;
    marcar(b.closest('li').dataset.id, b.dataset.estado);
  });
  view.querySelector('#buscar').addEventListener('input', e => {
    const t = e.target.value.toLowerCase();
    view.querySelectorAll('#lista > li').forEach(li => { li.hidden = t && !li.dataset.nombre.includes(t); });
  });
  view.querySelector('#todos').onclick = async () => {
    const sin = lista.filter(a => !M[a.id]);
    if (!sin.length) return toast('Todos ya están marcados.');
    if (!confirm(`¿Marcar ${sin.length} alumno(s) sin registro como Presentes?`)) return;
    for (const a of sin) await marcar(a.id, 'presente');
  };
  const vp = view.querySelector('#ver-plan');
  if (vp) vp.onclick = async e => { e.preventDefault(); abrirArchivo('planificaciones', plan.path); };

  // Fotos
  const pintarFotos = async () => {
    const cont = view.querySelector('#fotos');
    if (!fotos.length) { cont.innerHTML = '<div class="vacio" style="grid-column:1/-1">Aún no hay fotos de esta sesión.</div>'; return; }
    const { data } = await sb.storage.from('fotos-sesiones').createSignedUrls(fotos.map(f => f.path), 3600);
    const url = Object.fromEntries((data || []).map(d => [d.path, d.signedUrl]));
    cont.innerHTML = fotos.map(f => `<div class="foto"><a href="${esc(url[f.path] || '#')}" target="_blank" rel="noopener"><img src="${esc(url[f.path] || '')}" alt="Foto de la sesión" loading="lazy"></a>
      <button data-borrar-foto="${f.id}" title="Borrar foto">✕</button></div>`).join('');
    cont.querySelectorAll('[data-borrar-foto]').forEach(b => b.onclick = async () => {
      if (!confirm('¿Borrar esta foto?')) return;
      const f = fotos.find(x => x.id === b.dataset.borrarFoto);
      try {
        await sb.storage.from('fotos-sesiones').remove([f.path]);
        await q(sb.from('fotos_sesion').delete().eq('id', f.id));
        fotos.splice(fotos.indexOf(f), 1); pintarFotos();
      } catch (e) { toast(traducir(e), true); }
    });
  };
  pintarFotos();
  view.querySelector('#foto').onchange = async ev => {
    const files = [...ev.target.files]; ev.target.value = '';
    for (const file of files) {
      toast('Subiendo foto…');
      try {
        const ahora = new Date();
        const texto = `${CONFIG.ACADEMIA} · ${nomCat(s.categoria_id)} · ${ahora.toLocaleDateString('es-CL')} ${ahora.toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' })} · ${S.perfil.nombre || ''}`;
        const blob = await procesarFoto(file, texto);
        const path = `${s.fecha.slice(0, 7)}/${s.id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
        const { error } = await sb.storage.from('fotos-sesiones').upload(path, blob, { contentType: 'image/jpeg' });
        if (error) throw error;
        const fila = await q(sb.from('fotos_sesion').insert({ sesion_id: s.id, path }).select().single());
        fotos.push(fila); await pintarFotos(); toast('Foto guardada.');
      } catch (e) { toast('No se pudo subir la foto: ' + traducir(e), true); }
    }
  };

  // Cerrar / reabrir
  const bc = view.querySelector('#cerrar');
  if (bc) bc.onclick = async () => {
    const c = contar();
    let msg = '¿Finalizar la sesión?';
    if (!fotos.length) msg = 'Aún no hay foto de verificación.\n\n' + msg;
    if (c.sin) msg += `\n\n${c.sin} alumno(s) sin marcar quedarán como AUSENTES.`;
    if (!confirm(msg)) return;
    bc.disabled = true;
    for (const a of lista.filter(a => !M[a.id])) await marcar(a.id, 'ausente');
    try {
      await q(sb.from('sesiones').update({ estado: 'realizada', cerrada_en: new Date().toISOString() }).eq('id', s.id));
      toast('Sesión finalizada.'); router();
    } catch (e) { toast(traducir(e), true); bc.disabled = false; }
  };
  const br = view.querySelector('#reabrir');
  if (br) br.onclick = async () => {
    try { await q(sb.from('sesiones').update({ estado: 'programada', cerrada_en: null }).eq('id', s.id)); router(); } catch (e) { toast(traducir(e), true); }
  };
}

function filaAsis(a, m, s) {
  const otraCat = a.categoria_id !== s.categoria_id;
  const estadoTxt = m ? `${ETQ_ESTADO[m.estado]} · ${fmtHora(m.hora_registro)}${m.pendiente ? ' <span class="pendiente">⏳ por enviar</span>' : m.guardando ? ' …' : ''}` : '';
  return `<li class="asis-row" data-id="${a.id}" data-nombre="${esc(nombreAlumno(a).toLowerCase())}">
    <div class="asis-nombre"><a href="#/alumno/${a.id}">${esc(a.apellidos)}, ${esc(a.nombres)}</a>
      ${a.autoriza_imagen ? '' : ' <span title="Sin autorización de imagen">📵</span>'}
      ${a.condiciones_salud ? ` <span title="${esc(a.condiciones_salud)}">⚕️</span>` : ''}
      ${otraCat ? ' <span class="tag">otra cat.</span>' : ''}
      <span class="asis-hora">${estadoTxt}</span></div>
    <div class="asis-btns">${ESTADOS.map(e => `<button class="eb ${e.k} ${m?.estado === e.k ? 'on' : ''}" data-estado="${e.k}" title="${e.t}" aria-label="${e.t}">${e.l}</button>`).join('')}</div></li>`;
}

async function abrirArchivo(bucket, path) {
  const w = window.open('', '_blank');
  const { data, error } = await sb.storage.from(bucket).createSignedUrl(path, 600);
  if (error) { if (w) w.close(); return toast(traducir(error), true); }
  if (w) w.location = data.signedUrl; else location.href = data.signedUrl;
}

// ---------------------------------------------------------------------
// Planificaciones
// ---------------------------------------------------------------------
async function vPlanificaciones(ctx) {
  const lista = await q(sb.from('planificaciones').select('*, profiles:subida_por(nombre)').order('mes', { ascending: false, nullsFirst: false }).order('created_at', { ascending: false }));
  if (!ctx.vigente()) return;
  view.innerHTML = `<h1>Planificaciones</h1>
    <details class="card" ${lista.length ? '' : 'open'}><summary><b>+ Subir planificación</b></summary>
    <form id="f" style="margin-top:.7rem">
      <div class="campo"><label>Título *</label><input name="titulo" required placeholder="Ej.: Control del balón Sub-10 · Enero"></div>
      <div class="dos"><div class="campo"><label>Tipo</label><select name="tipo"><option value="mensual">Mensual</option><option value="semanal">Semanal</option><option value="sesion">De sesión</option><option value="anual">Anual</option><option value="otro">Otro</option></select></div>
      <div class="campo"><label>Mes</label><input type="month" name="mes" value="${mesActual()}"></div></div>
      <div class="campo"><label>Categoría</label><select name="categoria_id"><option value="">Todas</option>${opcionesCat(null, false)}</select></div>
      <div class="campo"><label>Descripción</label><textarea name="descripcion" rows="3" placeholder="Fundamento, objetivos, observaciones…"></textarea></div>
      <div class="campo"><label>Archivo * (PDF, Word, Excel, PowerPoint o imagen · máx. 20 MB)</label><input type="file" name="archivo" required accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,image/*"></div>
      <button class="btn">Subir</button></form></details>
    <div class="barra"><input class="crece" id="buscar" type="search" placeholder="Buscar"><select id="fcat" style="width:auto"><option value="">Todas las categorías</option>${opcionesCat(null, false)}</select></div>
    <ul class="lista" id="lista"></ul>`;
  const pintar = () => {
    const t = view.querySelector('#buscar').value.toLowerCase(), fc = view.querySelector('#fcat').value;
    const l = lista.filter(p => (!fc || String(p.categoria_id) === fc || !p.categoria_id) && (!t || (p.titulo + ' ' + (p.descripcion || '')).toLowerCase().includes(t)));
    view.querySelector('#lista').innerHTML = l.length ? l.map(p => `<li><div class="encabezado"><div><b>${esc(p.titulo)}</b><br>
      <small>${esc(p.tipo)}${p.mes ? ' · ' + p.mes : ''} · ${p.categoria_id ? esc(nomCat(p.categoria_id)) : 'Todas'} · ${esc(p.profiles?.nombre || '')}</small>
      ${p.descripcion ? `<div class="pre muted" style="font-size:.9rem">${esc(p.descripcion)}</div>` : ''}</div>
      <div class="acciones" style="margin:0"><button class="btn chico" data-abrir="${p.id}">Abrir</button><button class="btn chico peligro" data-borrar="${p.id}">✕</button></div></div></li>`).join('')
      : '<div class="vacio">No hay planificaciones subidas.</div>';
  };
  view.querySelector('#buscar').oninput = pintar; view.querySelector('#fcat').onchange = pintar; pintar();
  view.querySelector('#lista').addEventListener('click', async ev => {
    const ab = ev.target.closest('[data-abrir]'), bo = ev.target.closest('[data-borrar]');
    if (ab) abrirArchivo('planificaciones', lista.find(p => p.id === ab.dataset.abrir).path);
    if (bo) {
      const p = lista.find(x => x.id === bo.dataset.borrar);
      if (!confirm(`¿Eliminar “${p.titulo}”? El archivo se borra definitivamente.`)) return;
      try { await sb.storage.from('planificaciones').remove([p.path]); await q(sb.from('planificaciones').delete().eq('id', p.id)); toast('Eliminada.'); router(); }
      catch (e) { toast(traducir(e), true); }
    }
  });
  const f = view.querySelector('#f');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const file = f.archivo.files[0];
    if (!file) return toast('Elige un archivo.', true);
    if (file.size > 20 * 1024 * 1024) return toast('El archivo supera 20 MB.', true);
    const d = form2obj(f);
    const b = f.querySelector('button'); b.disabled = true; b.textContent = 'Subiendo…';
    try {
      const limpio = file.name.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-zA-Z0-9._-]+/g, '_');
      const path = `${d.mes || 'general'}/${Date.now()}-${limpio}`;
      const { error } = await sb.storage.from('planificaciones').upload(path, file, { contentType: file.type || 'application/octet-stream' });
      if (error) throw error;
      await q(sb.from('planificaciones').insert({ titulo: d.titulo, tipo: d.tipo, mes: d.mes || null, categoria_id: d.categoria_id ? Number(d.categoria_id) : null, descripcion: d.descripcion || null, path, nombre_archivo: file.name }));
      toast('Planificación subida.'); router();
    } catch (e) { toast(traducir(e), true); b.disabled = false; b.textContent = 'Subir'; }
  };
}

// ---------------------------------------------------------------------
// Exportar planillas (Excel)
// ---------------------------------------------------------------------
async function vExportar(ctx) {
  if (!ctx.vigente()) return;
  view.innerHTML = `<h1>Exportar a Excel</h1>
    <form class="card" id="fp"><h3>Planilla mensual de asistencia</h3>
      <p class="muted">Una fila por alumno y una columna por sesión (P, T, A, J) con el % del mes. Sirve para informes y rendiciones.</p>
      <div class="dos"><div class="campo"><label>Mes</label><input type="month" name="mes" value="${mesActual()}"></div>
      <div class="campo"><label>Categoría</label><select name="categoria_id">${opcionesCat(S.categorias[0]?.id, false)}</select></div></div>
      <button class="btn">Descargar planilla</button></form>
    <form class="card" id="fd"><h3>Detalle con hora exacta de cada marca</h3>
      <div class="dos"><div class="campo"><label>Desde</label><input type="date" name="desde" value="${mesActual()}-01"></div>
      <div class="campo"><label>Hasta</label><input type="date" name="hasta" value="${hoy()}"></div></div>
      <button class="btn">Descargar detalle</button></form>
    <div class="card"><h3>Listado de alumnos</h3><p class="muted">Fichas completas con datos de contacto y autorizaciones.</p><button class="btn" id="alumnos">Descargar alumnos</button></div>`;

  view.querySelector('#fp').onsubmit = async ev => {
    ev.preventDefault();
    const { mes, categoria_id } = form2obj(ev.target);
    const [y, m] = mes.split('-').map(Number);
    try {
      const ses = await q(sb.from('sesiones').select('id,fecha,hora_inicio,estado').eq('categoria_id', categoria_id).gte('fecha', `${mes}-01`).lte('fecha', isoLocal(new Date(y, m, 0))).neq('estado', 'suspendida').order('fecha').order('hora_inicio'));
      const al = await q(sb.from('alumnos').select('id,nombres,apellidos,rut,estado').eq('categoria_id', categoria_id).order('apellidos'));
      const asis = ses.length ? await traerTodo(sb.from('asistencias').select('sesion_id,alumno_id,estado').in('sesion_id', ses.map(s => s.id)).order('id')) : [];
      const M = {}; asis.forEach(a => { M[a.sesion_id + a.alumno_id] = a.estado; });
      const cod = { presente: 'P', atraso: 'T', ausente: 'A', justificado: 'J' };
      const filas = [[`${CONFIG.ACADEMIA} — Asistencia ${nomCat(Number(categoria_id))} — ${mes}`], [],
        ['Alumno', 'RUT', ...ses.map(s => fechaD(s.fecha).toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit' })), 'Asistidas', 'Registradas', '% asistencia']];
      for (const a of al) {
        const cel = ses.map(s => cod[M[s.id + a.id]] || '');
        if (a.estado === 'inactivo' && cel.every(c => !c)) continue;
        const asistidas = cel.filter(c => c === 'P' || c === 'T').length, reg = cel.filter(Boolean).length;
        filas.push([`${a.apellidos}, ${a.nombres}`, fmtRut(a.rut), ...cel, asistidas, reg, reg ? pct(asistidas, reg) + '%' : '']);
      }
      filas.push([], ['P = presente · T = atraso · A = ausente · J = justificado']);
      descargar(`asistencia_${nomCat(Number(categoria_id))}_${mes}.csv`, csv(filas));
    } catch (e) { toast(traducir(e), true); }
  };

  view.querySelector('#fd').onsubmit = async ev => {
    ev.preventDefault();
    const { desde, hasta } = form2obj(ev.target);
    try {
      const datos = await traerTodo(sb.from('asistencias')
        .select('estado,hora_registro,alumnos(nombres,apellidos,rut),sesiones!inner(fecha,hora_inicio,categoria_id),profiles:registrado_por(nombre)')
        .gte('sesiones.fecha', desde).lte('sesiones.fecha', hasta).order('id'));
      datos.sort((a, b) => (a.sesiones.fecha + a.sesiones.hora_inicio).localeCompare(b.sesiones.fecha + b.sesiones.hora_inicio));
      const filas = [['Fecha sesión', 'Hora sesión', 'Categoría', 'Alumno', 'RUT', 'Estado', 'Marcado a las', 'Marcado por']];
      datos.forEach(d => filas.push([d.sesiones.fecha, hhmm(d.sesiones.hora_inicio), nomCat(d.sesiones.categoria_id),
        d.alumnos ? `${d.alumnos.apellidos}, ${d.alumnos.nombres}` : '', fmtRut(d.alumnos?.rut), ETQ_ESTADO[d.estado],
        new Date(d.hora_registro).toLocaleString('es-CL'), d.profiles?.nombre || '']));
      descargar(`asistencia_detalle_${desde}_a_${hasta}.csv`, csv(filas));
    } catch (e) { toast(traducir(e), true); }
  };

  view.querySelector('#alumnos').onclick = async () => {
    try {
      const al = await q(sb.from('alumnos').select('*').order('apellidos'));
      const cols = [['apellidos', 'Apellidos'], ['nombres', 'Nombres'], ['rut', 'RUT'], ['fecha_nacimiento', 'Nacimiento'], ['categoria', 'Categoría'], ['sexo', 'Sexo'], ['colegio', 'Colegio'],
        ['direccion', 'Dirección'], ['prevision', 'Previsión'], ['condiciones_salud', 'Salud'], ['apoderado_nombre', 'Apoderado'], ['apoderado_telefono', 'Teléfono'],
        ['apoderado_email', 'Correo'], ['emergencia_nombre', 'Emergencia'], ['emergencia_telefono', 'Tel. emergencia'], ['autoriza_imagen', 'Autoriza imagen'], ['estado', 'Estado'], ['created_at', 'Inscripción']];
      const filas = [cols.map(c => c[1]), ...al.map(a => cols.map(([k]) =>
        k === 'categoria' ? nomCat(a.categoria_id) : k === 'rut' ? fmtRut(a.rut) : k === 'autoriza_imagen' ? (a.autoriza_imagen ? 'Sí' : 'No')
          : k === 'created_at' ? new Date(a.created_at).toLocaleDateString('es-CL') : a[k]))];
      descargar(`alumnos_${hoy()}.csv`, csv(filas));
    } catch (e) { toast(traducir(e), true); }
  };
}
async function traerTodo(consulta) {
  const todo = []; const paso = 1000;
  for (let i = 0; ; i += paso) {
    const lote = await q(consulta.range(i, i + paso - 1));
    todo.push(...lote);
    if (lote.length < paso) return todo;
  }
}

// ---------------------------------------------------------------------
// Administración
// ---------------------------------------------------------------------
async function vUsuarios(ctx) {
  if (!esAdmin()) { location.hash = '#/cuenta'; return; }
  const us = await q(sb.from('profiles').select('*').order('rol').order('nombre'));
  if (!ctx.vigente()) return;
  view.innerHTML = `<h1>Usuarios y permisos</h1>
    <p class="muted">Todos se registran como apoderados. Aquí das acceso de <b>profe</b> (toma asistencia, sesiones, fichas) o <b>admin</b> (además usuarios y categorías).</p>
    <input type="search" id="buscar" placeholder="Buscar por nombre o correo" style="margin-bottom:.7rem">
    <ul class="lista">${us.map(u => `<li class="asis-row" data-n="${esc(((u.nombre || '') + ' ' + (u.email || '')).toLowerCase())}"><span><b>${esc(u.nombre || '(sin nombre)')}</b><br><small>${esc(u.email || '')} ${u.telefono ? '· ' + esc(u.telefono) : ''}</small></span>
      <select data-id="${u.id}" style="width:auto" ${u.id === S.user.id ? 'disabled title="No puedes cambiar tu propio rol"' : ''}>${['apoderado', 'profe', 'admin'].map(r => `<option ${u.rol === r ? 'selected' : ''}>${r}</option>`).join('')}</select></li>`).join('')}</ul>`;
  view.querySelector('#buscar').oninput = e => view.querySelectorAll('li[data-n]').forEach(li => { li.hidden = !li.dataset.n.includes(e.target.value.toLowerCase()); });
  view.querySelectorAll('select[data-id]').forEach(sel => sel.onchange = async () => {
    try { await q(sb.from('profiles').update({ rol: sel.value }).eq('id', sel.dataset.id)); toast('Permiso actualizado.'); }
    catch (e) { toast(traducir(e), true); }
  });
}

async function vCategorias(ctx) {
  if (!esAdmin()) { location.hash = '#/cuenta'; return; }
  await recargarCategorias();
  if (!ctx.vigente()) return;
  const fila = c => `<form class="card" data-id="${c?.id || ''}">
    <div class="dos"><div class="campo"><label>Nombre</label><input name="nombre" required value="${esc(c?.nombre || '')}" placeholder="Sub-10"></div>
    <div class="campo"><label>Descripción</label><input name="descripcion" value="${esc(c?.descripcion || '')}" placeholder="8 a 10 años"></div></div>
    <div class="dos"><div class="campo"><label>Nacidos desde (año)</label><input type="number" name="anio_desde" required value="${c?.anio_desde || ''}"></div>
    <div class="campo"><label>Nacidos hasta (año)</label><input type="number" name="anio_hasta" required value="${c?.anio_hasta || ''}"></div></div>
    <div class="dos"><div class="campo"><label>Orden</label><input type="number" name="orden" value="${c?.orden ?? 0}"></div>
    <label class="check" style="align-self:end"><input type="checkbox" name="activa" ${c?.activa !== false ? 'checked' : ''}><span>Activa</span></label></div>
    <button class="btn chico">${c ? 'Guardar' : 'Agregar categoría'}</button></form>`;
  view.innerHTML = `<h1>Categorías</h1>
    <p class="muted">La categoría se asigna sola al inscribir según el año de nacimiento. Actualiza los años al comenzar cada temporada.</p>
    ${S.categorias.map(fila).join('')}<h2>Nueva categoría</h2>${fila(null)}`;
  view.querySelectorAll('form').forEach(f => f.onsubmit = async ev => {
    ev.preventDefault();
    const d = form2obj(f);
    const datos = { ...d, anio_desde: Number(d.anio_desde), anio_hasta: Number(d.anio_hasta), orden: Number(d.orden || 0) };
    if (datos.anio_desde > datos.anio_hasta) return toast('“Desde” debe ser un año menor o igual que “hasta”.', true);
    try {
      if (f.dataset.id) await q(sb.from('categorias').update(datos).eq('id', f.dataset.id));
      else await q(sb.from('categorias').insert(datos));
      toast('Categoría guardada.'); await recargarCategorias(); router();
    } catch (e) { toast(traducir(e), true); }
  });
}

// ---------------------------------------------------------------------
// Cuenta / Más
// ---------------------------------------------------------------------
async function vCuenta(ctx) {
  if (!ctx.vigente()) return;
  const enlace = location.origin + location.pathname;
  view.innerHTML = `<h1>${esStaff() ? 'Más opciones' : 'Mi cuenta'}</h1>
    ${esStaff() ? `<ul class="lista">
      <li><a class="fila" href="#/exportar"><span>📊 <b>Exportar a Excel</b><br><small>Planilla mensual, detalle con horas, listado de alumnos</small></span>›</a></li>
      ${esAdmin() ? `<li><a class="fila" href="#/admin/usuarios"><span>🔑 <b>Usuarios y permisos</b><br><small>Dar acceso de profesor</small></span>›</a></li>
      <li><a class="fila" href="#/admin/categorias"><span>🏷️ <b>Categorías</b><br><small>Años de nacimiento por categoría</small></span>›</a></li>` : ''}
    </ul>
    <div class="card"><h3>Enlace de inscripción para apoderados</h3><p class="muted">Compártelo por WhatsApp: crean su cuenta e inscriben a sus hijos.</p>
      <input readonly value="${esc(enlace)}" id="enlace"><div class="acciones"><button class="btn chico" id="copiar">Copiar</button>
      <a class="btn chico sec" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(`Inscripciones ${CONFIG.ACADEMIA}: crea tu cuenta e inscribe a tu hijo/a aquí 👉 ${enlace}`)}">Enviar por WhatsApp</a></div></div>` : ''}
    <form class="card" id="f"><h3>Mis datos</h3>
      <div class="campo"><label>Nombre</label><input name="nombre" value="${esc(S.perfil.nombre)}" required></div>
      <div class="campo"><label>Teléfono</label><input name="telefono" type="tel" value="${esc(S.perfil.telefono || '')}"></div>
      <p class="muted">Correo: ${esc(S.user.email)} · Rol: <b>${esc(S.perfil.rol)}</b></p>
      <button class="btn chico">Guardar</button></form>
    <div class="card"><h3>Instalar en el teléfono</h3>
      <p><b>Android (Chrome):</b> menú ⋮ → “Instalar app” o “Agregar a pantalla principal”.<br>
      <b>iPhone (Safari):</b> botón Compartir → “Agregar a pantalla de inicio”.</p></div>
    <button class="btn peligro bloque" id="salir">Cerrar sesión</button>`;
  const f = view.querySelector('#f');
  f.onsubmit = async ev => {
    ev.preventDefault();
    const d = form2obj(f);
    try { await q(sb.from('profiles').update({ nombre: d.nombre, telefono: d.telefono }).eq('id', S.user.id)); S.perfil = { ...S.perfil, ...d }; toast('Datos guardados.'); }
    catch (e) { toast(traducir(e), true); }
  };
  const cp = view.querySelector('#copiar');
  if (cp) cp.onclick = () => { navigator.clipboard?.writeText(enlace).then(() => toast('Enlace copiado.')); };
  view.querySelector('#salir').onclick = async () => { await sb.auth.signOut(); location.hash = '#/login'; };
}

// ---------------------------------------------------------------------
// Arranque
// ---------------------------------------------------------------------
let instalarEvt = null;
window.addEventListener('beforeinstallprompt', e => {
  e.preventDefault(); instalarEvt = e;
  const b = document.getElementById('btn-instalar'); b.hidden = false;
  b.onclick = async () => { instalarEvt.prompt(); await instalarEvt.userChoice; b.hidden = true; };
});
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
estadoRed();
window.addEventListener('hashchange', router);

if (!CONFIGURADO) router();
else {
  let primera = true;
  sb.auth.onAuthStateChange((evento, session) => {
    // Se difiere para no bloquear el cliente de Supabase dentro del callback
    setTimeout(async () => {
      if (evento === 'PASSWORD_RECOVERY') { await cargarUsuario(session).catch(console.error); location.hash = '#/nueva-clave'; return router(); }
      if (evento === 'TOKEN_REFRESHED' || (evento === 'SIGNED_IN' && !primera && S.user?.id === session?.user?.id)) return;
      try { await cargarUsuario(session); } catch (e) { console.error(e); toast(traducir(e), true); }
      primera = false;
      if (S.user) vaciarCola();
      router();
    }, 0);
  });
}
