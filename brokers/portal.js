/* Portal de brokers Eglobal. La clave de abajo es pública: cada persona solo ve lo suyo porque la base lo controla. */
const SUPABASE_URL = "https://nlioxvhfteunvcypuncw.supabase.co";
const SUPABASE_KEY = "sb_publishable_yuuewkatzDeoSEOPZXFt3A_y5oVfSoY";
const SITIO = location.origin + "/brokers/";
const CORREO = "contacto@eglobalinmobiliaria.cl";

const hashInicial = location.hash;
const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { flowType: "implicit", persistSession: true, detectSessionInUrl: true } });
const $ = (s, e = document) => e.querySelector(s);
const esc = (t) => String(t ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const app = $("#v-app"), info = $("#v-info"), bSesion = $("#b-sesion");
const TZ = "America/Santiago";
const fechaHora = (f) => new Intl.DateTimeFormat("es-CL", { timeZone: TZ, weekday: "long", day: "numeric", month: "long", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(f));
const fechaCorta = (f) => new Intl.DateTimeFormat("es-CL", { timeZone: TZ, day: "2-digit", month: "2-digit", year: "numeric" }).format(new Date(f));
const diaTexto = (d) => new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", weekday: "short", day: "numeric", month: "short" }).format(new Date(d + "T12:00:00Z"));
const ETAPAS = { registrado: "Registrado", contactado: "En conversación", reunion: "Con reunión", reserva: "Reservó", escritura: "Firmó escritura", pagada: "Comisión pagada", descartado: "No sigue", no_valido: "No válido" };
const claseEtapa = (e) => (["reserva", "escritura", "pagada"].includes(e) ? "ok" : ["descartado", "no_valido"].includes(e) ? "fin" : "");
const linkPersonal = (codigo) => location.origin + "/r/?c=" + codigo;
const mensajeCompartir = (codigo, nombre) => `Hola${nombre ? " " + nombre.split(" ")[0] : ""}, me acordé de que estabas viendo comprar depto. Trabajo con Eglobal, que tiene más de 300 proyectos nuevos y ayuda con el crédito. Escríbeles por aquí y te orientan sin costo: ${linkPersonal(codigo)}\n\nTe cuento altiro que, si compras con ellos, yo recibo una comisión.`;

let publico = null, estado = null, sesion = null, recuperando = false, vistaAdmin = null, avisoLogin = "";

/* ---------- Ayudas ---------- */
async function rpc(nombre, args) {
  const { data, error } = await sb.rpc(nombre, args);
  if (!error) return data;
  if (error.code === "28000" || error.code === "PGRST301" || error.code === "PGRST303") { await sb.auth.signOut({ scope: "local" }); throw new Error("Tu sesión terminó. Vuelve a entrar."); }
  throw new Error(error.code === "P0001" || error.code === "42501" ? error.message : "No pudimos conectarnos. Inténtalo de nuevo en un momento.");
}
function errorAuth(e) {
  return ({
    invalid_credentials: "El correo o la clave no coinciden.",
    email_not_confirmed: "Todavía no activas tu cuenta. Abre el link que te enviamos por correo.",
    weak_password: "Elige una clave más larga o menos común.",
    same_password: "La clave nueva debe ser distinta a la anterior.",
    over_email_send_rate_limit: "Enviamos muchos correos seguidos. Espera unos minutos e inténtalo de nuevo.",
    over_request_rate_limit: "Hubo muchos intentos seguidos. Espera unos minutos.",
    email_address_invalid: "Revisa tu correo, parece que está mal escrito.",
    validation_failed: "Revisa tu correo, parece que está mal escrito.",
  })[e.code] || `No pudimos completar este paso. Inténtalo de nuevo o escríbenos a ${CORREO}.`;
}
function pintar(html) {
  info.hidden = true; app.hidden = false; app.innerHTML = html;
  const t = $("h1,h2", app); if (t) { t.tabIndex = -1; t.style.outline = "none"; t.focus({ preventScroll: true }); }
  scrollTo(0, 0);
}
function mensaje(donde, texto, tipo = "mal") {
  let m = $(".msj[data-m]", donde);
  if (!m) { m = document.createElement("div"); m.dataset.m = "1"; m.setAttribute("role", "status"); donde.append(m); }
  m.className = "msj " + tipo; m.textContent = texto;
}
function alEnviar(form, fn) {
  form.addEventListener("submit", async (ev) => {
    ev.preventDefault();
    const b = $("button[type=submit]", form); b.disabled = true;
    $(".msj[data-m]", form)?.remove();
    try { await fn(Object.fromEntries(new FormData(form)), form); } catch (e) { mensaje(form, e.message); }
    b.disabled = false;
  });
}
function textoAcuerdo(t) {
  let html = "", lista = false;
  for (const l of t.split("\n")) {
    const item = l.startsWith("- ");
    if (lista && !item) { html += "</ul>"; lista = false; }
    if (item) { if (!lista) { html += "<ul>"; lista = true; } html += `<li>${esc(l.slice(2))}</li>`; }
    else html += l.startsWith("## ") ? `<h4>${esc(l.slice(3))}</h4>` : l.trim() ? `<p>${esc(l)}</p>` : "";
  }
  return html + (lista ? "</ul>" : "");
}
async function copiar(texto, boton) {
  const antes = boton.textContent;
  try { await navigator.clipboard.writeText(texto); boton.textContent = "Copiado"; } catch { boton.textContent = "Mantén presionado el link para copiarlo"; }
  setTimeout(() => { boton.textContent = antes; }, 2500);
}

/* ---------- Crear cuenta, entrar y recuperar clave ---------- */
function vistaCrear(rol) {
  const corredor = rol === "corredor", prueba = new URLSearchParams(location.search).has("prueba");
  if (!publico?.abierto && !prueba) {
    return pintar(`<div class="angosta"><h2>${publico ? "Abrimos las inscripciones muy pronto" : "No pudimos conectarnos"}</h2>
      <p class="bajada">${publico ? "Estamos afinando los últimos detalles de la red. Escríbenos y te avisamos apenas puedas crear tu cuenta." : "Revisa tu conexión y recarga la página. Si sigue igual, escríbenos."}</p>
      <div class="acciones" style="margin-top:24px"><a class="btn azul" href="mailto:${CORREO}?subject=${encodeURIComponent(corredor ? "Quiero ser broker" : "Quiero referir a alguien")}">Escribir a Eglobal</a><a class="btn linea" href="#">Volver</a></div></div>`);
  }
  pintar(`<div class="angosta"><h2>${corredor ? "Crea tu cuenta de broker" : "Crea tu cuenta para referir"}</h2>
    <p class="bajada">${corredor ? "Después de activarla completas tus datos y agendas tu entrevista online de 30 minutos." : "Después de activarla completas tus datos y ya puedes presentarnos a alguien."}</p>
    <form novalidate>
      <div><label for="correo">Correo</label><input id="correo" name="correo" type="email" autocomplete="email" required></div>
      <div><label for="clave">Clave <small>(mínimo 8 caracteres)</small></label><input id="clave" name="clave" type="password" autocomplete="new-password" minlength="8" required></div>
      <div><label for="clave2">Repite la clave</label><input id="clave2" name="clave2" type="password" autocomplete="new-password" required></div>
      <button class="btn azul" type="submit">Crear cuenta</button>
    </form>
    <p style="margin-top:20px">¿Ya tienes cuenta? <a href="#entrar">Entrar</a></p></div>`);
  alEnviar($("form", app), async (d) => {
    const correo = d.correo.trim().toLowerCase();
    if (!/^\S+@\S+\.\S+$/.test(correo)) throw new Error("Escribe tu correo completo.");
    if (d.clave.length < 8) throw new Error("La clave debe tener al menos 8 caracteres.");
    if (d.clave !== d.clave2) throw new Error("Las dos claves no son iguales.");
    const { data, error } = await sb.auth.signUp({ email: correo, password: d.clave, options: { emailRedirectTo: SITIO, data: { rol } } });
    if (error) throw new Error(error.code === "user_already_exists" ? "Ese correo ya tiene una cuenta. Entra con tu clave." : errorAuth(error));
    if (!data.session) vistaRevisaCorreo(correo);
  });
}
function vistaRevisaCorreo(correo) {
  pintar(`<div class="angosta"><h2>Revisa tu correo</h2>
    <p class="bajada">Enviamos un link a <b>${esc(correo)}</b>. Ábrelo para activar tu cuenta. Si no lo ves en unos minutos, mira en spam.</p>
    <p class="bajada">Si ya tenías una cuenta con ese correo, no te llegará otro link: <a href="#entrar">entra con tu clave</a>.</p>
    <form><button class="btn linea" type="submit">Enviar el link de nuevo</button></form></div>`);
  alEnviar($("form", app), async (_, f) => {
    const { error } = await sb.auth.resend({ type: "signup", email: correo, options: { emailRedirectTo: SITIO } });
    if (error) throw new Error(errorAuth(error));
    mensaje(f, "Listo, lo enviamos de nuevo.", "ok");
  });
}
function vistaEntrar() {
  pintar(`<div class="angosta"><h2>Entra a tu cuenta</h2>
    ${avisoLogin ? `<p class="msj" style="margin-top:18px">${esc(avisoLogin)}</p>` : ""}
    <form novalidate>
      <div><label for="correo">Correo</label><input id="correo" name="correo" type="email" autocomplete="email" required></div>
      <div><label for="clave">Clave</label><input id="clave" name="clave" type="password" autocomplete="current-password" required></div>
      <button class="btn azul" type="submit">Entrar</button>
    </form>
    <p style="margin-top:20px"><a href="#recuperar">Olvidé mi clave</a></p><p style="margin-top:8px">¿Todavía no tienes cuenta? <a href="#">Conoce cómo participar</a></p></div>`);
  avisoLogin = "";
  alEnviar($("form", app), async (d) => {
    const { error } = await sb.auth.signInWithPassword({ email: d.correo.trim(), password: d.clave });
    if (error) throw new Error(errorAuth(error));
  });
}
function vistaRecuperar() {
  pintar(`<div class="angosta"><h2>Recupera tu clave</h2><p class="bajada">Te enviamos un link para crear una nueva.</p>
    <form novalidate><div><label for="correo">Correo</label><input id="correo" name="correo" type="email" autocomplete="email" required></div><button class="btn azul" type="submit">Enviar link</button></form></div>`);
  alEnviar($("form", app), async (d, f) => {
    const { error } = await sb.auth.resetPasswordForEmail(d.correo.trim(), { redirectTo: SITIO });
    if (error) throw new Error(errorAuth(error));
    mensaje(f, "Si ese correo tiene una cuenta, te llegará un link en unos minutos.", "ok");
  });
}
function vistaClaveNueva() {
  pintar(`<div class="angosta"><h2>Crea tu clave nueva</h2>
    <form novalidate><div><label for="clave">Clave nueva <small>(mínimo 8 caracteres)</small></label><input id="clave" name="clave" type="password" autocomplete="new-password" required></div><button class="btn azul" type="submit">Guardar clave</button></form></div>`);
  alEnviar($("form", app), async (d) => {
    if (d.clave.length < 8) throw new Error("La clave debe tener al menos 8 caracteres.");
    const { error } = await sb.auth.updateUser({ password: d.clave });
    if (error) throw new Error(errorAuth(error));
    recuperando = false; await cargar();
  });
}

/* ---------- Datos y acuerdo ---------- */
function vistaDatos() {
  if (!estado.puede_inscribirse) return pintar(`<div class="angosta"><h2>Tu cuenta está activa</h2><p class="bajada">Abrimos las inscripciones muy pronto. Te pediremos tus datos cuando vuelvas a entrar.</p></div>`);
  const rol = sesion.user.user_metadata?.rol === "corredor" ? "corredor" : "referidor";
  const op = (n, v, t, marcado) => `<label class="op"><input type="radio" name="${n}" value="${v}" ${marcado ? "checked" : ""} required><span>${t}</span></label>`;
  const casilla = (n, t) => `<label class="op"><input type="checkbox" name="${n}"><span>${t}</span></label>`;
  pintar(`<div class="angosta"><h2>Completa tus datos</h2><p class="bajada">Es el último paso antes de entrar a tu sesión.</p>
    <form novalidate>
      <fieldset><legend>¿Cómo quieres participar?</legend>${op("rol", "referidor", "Solo referir, 0,5%", rol === "referidor")}${op("rol", "corredor", "Ser broker, 1%. También hago las visitas y gestiono el crédito (en el acuerdo, rol de Corredor)", rol === "corredor")}</fieldset>
      <div><label for="nombre">Nombre y apellido</label><input id="nombre" name="nombre" autocomplete="name"></div>
      <div class="fila"><div><label for="rut">RUT</label><input id="rut" name="rut" placeholder="12.345.678-5"></div><div><label for="telefono">WhatsApp</label><input id="telefono" name="telefono" type="tel" autocomplete="tel" placeholder="9 1234 5678"></div></div>
      <div><label for="comuna">Comuna donde vives</label><input id="comuna" name="comuna"></div>
      <fieldset><legend>¿Tienes experiencia en corretaje?</legend>${op("experiencia", "si", "Sí, trabajo en esto")}${op("experiencia", "algo", "Algo")}${op("experiencia", "no", "No")}</fieldset>
      <div><label for="red">¿A qué tipo de personas conoces que podrían comprar? <small>(opcional, sin nombres)</small></label><textarea id="red" name="red" maxlength="500"></textarea></div>
      <fieldset><legend>¿Qué documento entregarías para cobrar?</legend>${op("documento", "boleta", "Boleta de honorarios")}${op("documento", "factura", "Factura")}${op("documento", "ayuda", "Necesito ayuda con esto")}</fieldset>
      <details><summary>Inscribo una empresa</summary><div class="fila" style="padding-bottom:16px"><div><label for="empresa">Razón social</label><input id="empresa" name="empresa"></div><div><label for="empresa_rut">RUT de la empresa</label><input id="empresa_rut" name="empresa_rut"></div></div></details>
      <div><h3 style="margin-bottom:8px">Acuerdo comercial</h3><div class="acuerdo" tabindex="0" role="region" aria-label="Texto del acuerdo comercial">${textoAcuerdo(estado.acuerdo_vigente.texto)}</div></div>
      <div>${casilla("acepta_acuerdo", "Leí y acepto el Acuerdo comercial de la red de brokers Eglobal. Entiendo que esta aceptación equivale a mi firma.")}
      ${casilla("acepta_independencia", "Entiendo que participo de forma independiente, sin contrato de trabajo, y que solo recibo comisión si la venta se concreta.")}
      ${casilla("acepta_datos", `Autorizo a Eglobal a usar mis datos para administrar mi inscripción, contactarme por WhatsApp y correo sobre la red, y pagarme. Puedo pedir que los corrijan o eliminen en ${CORREO}.`)}</div>
      <button class="btn azul" type="submit">Aceptar e inscribirme</button>
    </form></div>`);
  alEnviar($("form", app), async (d) => {
    for (const c of ["acepta_acuerdo", "acepta_independencia", "acepta_datos"]) d[c] = d[c] === "on";
    d.version = estado.acuerdo_vigente.version;
    estado = await rpc("portal_inscribir", { p: d });
    vistaPanel();
  });
}

/* ---------- Sesión del broker ---------- */
function tarjetaEntrevista() {
  const e = estado.entrevista, futura = e && new Date(e.starts_at) > Date.now() - 30 * 60000;
  if (estado.broker.corredor !== "pendiente") return "";
  if (e && !futura) return `<section class="tarjeta"><h3>Estamos revisando tu inscripción como broker</h3><p class="bajada">Te avisamos por correo apenas esté lista. Mientras tanto participas como referidor.</p></section>`;
  return `<section class="tarjeta destaca" id="entrevista"><h3>${futura ? "Tu entrevista: " + esc(fechaHora(e.starts_at)) : "Agenda tu entrevista"}</h3>
    <p class="bajada">${futura ? "Es online y dura 30 minutos. Te llegará la invitación a tu correo." : "Es online, dura 30 minutos y sirve para aprobar tu rol de broker. Mientras tanto ya puedes referir con 0,5%."}</p>
    <div class="acciones" style="margin-top:16px">${futura && e.meet_link && /^https:\/\//.test(e.meet_link) ? `<a class="btn azul" href="${esc(e.meet_link)}" target="_blank" rel="noopener">Abrir Google Meet</a>` : ""}<button class="btn ${futura ? "linea" : "azul"}" type="button" id="b-horas">${futura ? "Cambiar hora" : "Ver horas disponibles"}</button></div><div id="horas" aria-live="polite"></div></section>`;
}
function filaReferido(r) {
  const activo = !["descartado", "no_valido", "pagada"].includes(r.etapa);
  return `<li><div><b>${esc(r.nombre)}</b><small>+${esc(r.telefono)} · registrado el ${fechaCorta(r.creado_at)}${activo ? " · válido hasta el " + fechaCorta(r.valido_hasta) : ""}</small>${r.interes ? `<small>${esc(r.interes)}</small>` : ""}
    ${r.etapa === "registrado" ? `<p style="margin-top:8px"><a class="btn wsp chico" target="_blank" rel="noopener" href="https://wa.me/${esc(r.telefono)}?text=${encodeURIComponent(mensajeCompartir(estado.broker.codigo, r.nombre))}">Enviarle tu link por WhatsApp</a></p>` : ""}</div>
    <span class="etapa ${claseEtapa(r.etapa)}">${ETAPAS[r.etapa]}</span></li>`;
}
function vistaPanel(aviso) {
  const b = estado.broker, link = linkPersonal(b.codigo);
  const rol = b.corredor === "aprobado" ? "Broker, 1% por venta" : "Referidor, 0,5% por venta";
  pintar(`<div class="caja panel">
    <div><h2>Hola, ${esc(b.nombre.split(" ")[0])}</h2><p class="bajada">${rol}. Aceptaste el acuerdo el ${fechaCorta(estado.acuerdo.aceptado_at)}.</p>
    ${estado.admin ? `<div class="acciones" style="margin-top:14px"><button class="btn linea chico" type="button" id="b-admin">Administrar la red</button></div>` : ""}</div>
    ${b.suspendido ? `<p class="msj">Tu cuenta está pausada. Escríbenos a ${CORREO}.</p>` : ""}
    ${aviso ? `<p class="msj ok" role="status">${esc(aviso)}</p>` : ""}
    ${b.suspendido ? "" : tarjetaEntrevista()}
    ${b.suspendido ? "" : `<div class="dos">
      <section class="tarjeta"><h3>Tu link personal</h3><p class="bajada">Quien nos escriba desde aquí llega con tu código, ${esc(b.codigo)}.</p><span class="link">${esc(link)}</span>
        <div class="acciones"><button class="btn azul chico" type="button" id="b-copiar">Copiar link</button><a class="btn wsp chico" target="_blank" rel="noopener" href="https://wa.me/?text=${encodeURIComponent(mensajeCompartir(b.codigo))}">Compartir por WhatsApp</a></div></section>
      <section class="tarjeta"><h3>Ingresa a una persona</h3>
        <form id="f-ref" novalidate style="margin-top:14px">
          <div><label for="r-nombre">Nombre y apellido</label><input id="r-nombre" name="nombre" autocomplete="off"></div>
          <div class="fila"><div><label for="r-tel">Teléfono</label><input id="r-tel" name="telefono" type="tel" autocomplete="off" placeholder="9 1234 5678"></div><div><label for="r-rut">RUT <small>(opcional)</small></label><input id="r-rut" name="rut" autocomplete="off"></div></div>
          <div><label for="r-int">¿Qué busca? <small>(opcional)</small></label><input id="r-int" name="interes" maxlength="300" autocomplete="off" placeholder="2 dormitorios en Ñuñoa"></div>
          <label class="op"><input type="checkbox" name="autoriza"><span>Esta persona me autorizó por escrito a entregar sus datos a Eglobal, y sabe que recibo una comisión si compra.</span></label>
          <button class="btn azul" type="submit">Ingresar persona</button>
        </form></section></div>`}
    <section class="tarjeta"><h3>Tus clientes${estado.referidos.length ? ` (${estado.referidos.length})` : ""}</h3>
      ${estado.referidos.length ? `<ul class="lista">${estado.referidos.map(filaReferido).join("")}</ul>` : `<p class="vacio">Todavía no tienes clientes. Piensa en 3 personas que hayan hablado de comprar o invertir y comparte tu link con ellas.</p>`}</section>
    ${b.corredor === "no" && !b.suspendido ? `<section class="tarjeta"><h3>¿Quieres ganar 1%?</h3><p class="bajada">Si además haces las visitas y gestionas el crédito, puedes pasar a broker con una entrevista de 30 minutos.</p><div class="acciones" style="margin-top:14px"><button class="btn linea" type="button" id="b-subir">Quiero ser broker</button></div></section>` : ""}
  </div>`);
  $("#b-admin")?.addEventListener("click", abrirAdmin);
  $("#b-copiar")?.addEventListener("click", (ev) => copiar(link, ev.currentTarget));
  $("#b-horas")?.addEventListener("click", verHoras);
  $("#b-subir")?.addEventListener("click", async (ev) => {
    const c = ev.currentTarget.closest("section");
    try { estado = await rpc("portal_pedir_corredor"); vistaPanel(); } catch (e) { mensaje(c, e.message); }
  });
  const f = $("#f-ref");
  if (f) alEnviar(f, async (d) => {
    d.autoriza = d.autoriza === "on";
    estado = await rpc("portal_agregar_referido", { p: d });
    vistaPanel(`${d.nombre.trim()} quedó en tu lista. Ahora envíale tu link por WhatsApp para que nos escriba y la atendamos.`);
  });
}
async function verHoras() {
  const z = $("#horas"); z.innerHTML = `<p class="bajada">Buscando horas…</p>`;
  let dias; try { dias = await rpc("portal_dias_entrevista"); } catch (e) { z.innerHTML = ""; return mensaje(z, e.message); }
  if (!dias.length) { z.innerHTML = `<p class="bajada">No quedan horas en los próximos días. Escríbenos a ${CORREO}.</p>`; return; }
  let sel = 0;
  const dibujar = () => {
    z.innerHTML = `<p style="margin-top:20px;font-weight:600">Elige el día</p><div class="chips">${dias.map((d, i) => `<button type="button" class="chip" data-d="${i}" aria-pressed="${i === sel}">${esc(diaTexto(d.fecha))}</button>`).join("")}</div>
      <p style="margin-top:16px;font-weight:600">Elige la hora <small class="ayuda">(hora de Chile)</small></p><div class="chips">${dias[sel].horas.map((h) => `<button type="button" class="chip" data-h="${h}">${h}</button>`).join("")}</div>`;
  };
  dibujar();
  z.onclick = async (ev) => {
    const b = ev.target.closest(".chip"); if (!b) return;
    if (b.dataset.d) { sel = +b.dataset.d; dibujar(); $(`[data-d="${sel}"]`, z).focus(); return; }
    z.querySelectorAll("button").forEach((x) => { x.disabled = true; });
    try { estado = await rpc("portal_agendar", { p_fecha: dias[sel].fecha, p_hora: b.dataset.h }); vistaPanel("Tu entrevista quedó agendada."); }
    catch (e) { await verHoras(); mensaje(z, e.message); }
  };
}

/* ---------- Administrador ---------- */
async function abrirAdmin() {
  try { vistaAdmin = await rpc("portal_admin_datos"); pintarAdmin("brokers"); } catch (e) { mensaje($(".panel", app) || app, e.message); }
}
function pintarAdmin(tab, aviso) {
  const { brokers, referidos } = vistaAdmin, R = { no: "Referidor", pendiente: "Broker por aprobar", aprobado: "Broker aprobado", rechazado: "Broker no aprobado" };
  const fb = (b) => `<li><div><b>${esc(b.nombre)}</b> <span class="etapa ${b.corredor === "aprobado" ? "ok" : ""}">${b.suspendido ? "Pausado" : R[b.corredor]}</span>
      <small>${esc(b.rut)} · <a href="https://wa.me/${esc(b.telefono)}" target="_blank" rel="noopener">+${esc(b.telefono)}</a> · ${esc(b.correo)} · ${esc(b.comuna)}</small>
      <small>Código ${esc(b.codigo)} · experiencia: ${esc({ si: "sí", algo: "algo", no: "no" }[b.experiencia])} · cobra con: ${esc({ boleta: "boleta", factura: "factura", ayuda: "necesita ayuda" }[b.documento])}${b.empresa ? " · " + esc(b.empresa) + " " + esc(b.empresa_rut) : ""} · acuerdo ${esc(b.acuerdo)}, ${fechaCorta(b.creado_at)}</small>
      ${b.red ? `<small>Su red: ${esc(b.red)}</small>` : ""}${b.entrevista ? `<small>Entrevista: ${esc(fechaHora(b.entrevista.starts_at))}</small>` : ""}</div>
    <div class="acciones">${b.corredor === "pendiente" ? `<button class="btn azul chico" data-b="${b.id}" data-a="aprobar">Aprobar</button><button class="btn linea chico" data-b="${b.id}" data-a="rechazar">No aprobar</button>` : b.corredor === "rechazado" ? `<button class="btn linea chico" data-b="${b.id}" data-a="aprobar">Aprobar</button>` : ""}<button class="btn linea chico" data-b="${b.id}" data-a="${b.suspendido ? "reactivar" : "suspender"}">${b.suspendido ? "Reactivar" : "Pausar"}</button></div></li>`;
  const fr = (r) => `<li><div><b>${esc(r.nombre)}</b><small><a href="https://wa.me/${esc(r.telefono)}" target="_blank" rel="noopener">+${esc(r.telefono)}</a>${r.rut ? " · " + esc(r.rut) : ""} · de ${esc(r.broker)} · ${fechaCorta(r.creado_at)}${r.origen === "link" ? " · llegó por su link" : ""}</small>${r.interes ? `<small>${esc(r.interes)}</small>` : ""}</div>
    <select data-r="${r.id}" aria-label="Etapa de ${esc(r.nombre)}">${Object.entries(ETAPAS).map(([k, v]) => `<option value="${k}" ${k === r.etapa ? "selected" : ""}>${v}</option>`).join("")}</select></li>`;
  pintar(`<div class="caja panel"><div><h2>Administrar la red</h2><p class="bajada">Cuando cambias la etapa de un cliente a reunión, reserva, escritura, pagada o no sigue, su broker recibe un correo.</p></div>
    <div class="tabs"><button class="chip" data-t="brokers" aria-pressed="${tab === "brokers"}">Brokers y referidores (${brokers.length})</button><button class="chip" data-t="referidos" aria-pressed="${tab === "referidos"}">Clientes (${referidos.length})</button>${estado.broker || estado.puede_inscribirse ? `<button class="chip" id="b-volver">${estado.broker ? "Ver mi sesión" : "Inscribirme para probar"}</button>` : ""}</div>
    ${aviso ? `<p class="msj ok" role="status">${esc(aviso)}</p>` : ""}
    <section class="tarjeta"><ul class="lista" style="margin-top:0">${(tab === "brokers" ? brokers.map(fb) : referidos.map(fr)).join("") || `<li class="vacio" style="border:0">Todavía no hay nadie aquí.</li>`}</ul></section></div>`);
  const z = $(".panel", app);
  $("#b-volver")?.addEventListener("click", () => (estado.broker ? cargar(true) : vistaDatos()));
  z.addEventListener("click", async (ev) => {
    const b = ev.target.closest("[data-t],[data-b]"); if (!b) return;
    if (b.dataset.t) return pintarAdmin(b.dataset.t);
    b.disabled = true;
    try { vistaAdmin = await rpc("portal_admin_broker", { p_id: b.dataset.b, p_accion: b.dataset.a }); pintarAdmin("brokers", "Guardado."); } catch (e) { b.disabled = false; mensaje(z, e.message); }
  });
  z.addEventListener("change", async (ev) => {
    const s = ev.target.closest("[data-r]"); if (!s) return;
    try { vistaAdmin = await rpc("portal_admin_referido", { p_id: s.dataset.r, p_etapa: s.value }); pintarAdmin("referidos", "Guardado."); } catch (e) { mensaje(z, e.message); }
  });
}

/* ---------- Navegación ---------- */
async function cargar(miSesion) {
  try { estado = await rpc("portal_mi_estado"); } catch (e) { avisoLogin = e.message; sesion = null; return ruta(); }
  if (estado.broker) vistaPanel(); else if (estado.admin && !miSesion) abrirAdmin(); else vistaDatos();
}
function ruta() {
  bSesion.hidden = false; bSesion.textContent = sesion ? "Cerrar sesión" : "Entrar";
  if (recuperando) return vistaClaveNueva();
  if (sesion) return cargar();
  const h = location.hash;
  if (h === "#crear-broker") return vistaCrear("corredor");
  if (h === "#crear-referidor") return vistaCrear("referidor");
  if (h === "#entrar") return vistaEntrar();
  if (h === "#recuperar") return vistaRecuperar();
  app.hidden = true; app.innerHTML = ""; info.hidden = false; scrollTo(0, 0);
}
bSesion.addEventListener("click", async () => {
  if (!sesion) { location.hash = "entrar"; return; }
  await sb.auth.signOut({ scope: "local" });
});
addEventListener("hashchange", () => { if (!sesion && !recuperando) ruta(); });

(async () => {
  const [p, s] = await Promise.all([rpc("portal_publico").catch(() => null), sb.auth.getSession()]);
  publico = p; sesion = s.data.session;
  if (/type=recovery/.test(hashInicial) && sesion) recuperando = true;
  if (/error_code=/.test(hashInicial) && !sesion) { avisoLogin = "Ese link ya se usó o venció. Si tu cuenta ya está activa, entra con tu clave. Si no, pide uno nuevo en \"Olvidé mi clave\"."; history.replaceState(null, "", location.pathname + "#entrar"); }
  else if (sesion && location.hash) history.replaceState(null, "", location.pathname + location.search);
  ruta();
  sb.auth.onAuthStateChange((ev, ns) => {
    const antes = sesion?.user?.id; sesion = ns;
    if (ev === "SIGNED_OUT") { estado = null; vistaAdmin = null; recuperando = false; if (location.hash) history.replaceState(null, "", location.pathname + location.search); setTimeout(ruta, 0); }
    else if (ev === "SIGNED_IN" && ns?.user?.id !== antes) { history.replaceState(null, "", location.pathname + location.search); setTimeout(ruta, 0); }
  });
})();
