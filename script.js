const SUPABASE_URL = 'https://xyxafkxerbckohfrauhj.supabase.co';
const SUPABASE_KEY = 'sb_publishable_r1jmKtvcbLS3clxnzGdmog_mw3Pb72i';

const supabaseClient = window.supabase ? window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, { auth: { storage: window.sessionStorage } }) : null;

const $ = id => document.getElementById(id);
const ADMIN_SECCIONES = ["reportes","sucursales","usuarios","compras","productos","categorias","listas","proveedores","historial","configuracion"];
const MEDIOS = [["EFECTIVO","Efectivo"],["TRANSFERENCIA","Transferencia"],["TARJETA","Tarjeta"],["OTROS","Otros"]];
const TITULOS = {reportes:"Reportes",sucursales:"Sucursales",pedidos:"Pedidos","registros-movimientos":"Registros · Movimientos de sucursal","registros-ventas":"Registros · Lista de ventas","registros-productos":"Registros · Productos vendidos",facturacion:"Facturación ARCA",reparto:"Salidas de reparto","caja-apertura":"Caja · Apertura","caja-arqueo":"Caja · Arqueo","caja-movimientos":"Caja · Ingresos / Retiros","caja-cierre":"Caja · Cierre","caja-historial":"Caja · Historial",envios:"Envíos a sucursales",ventas:"Ventas",caja:"Caja",stock:"Stock",entregas:"Entregas",registros:"Registro de ventas",clientes:"Clientes",compras:"Compras a proveedores",productos:"Administrar productos",categorias:"Categorías",listas:"Listas de precios",proveedores:"Proveedores",gastos:"Gastos",usuarios:"Usuarios",historial:"Historial de archivos",ayuda:"Ayuda",configuracion:"Configuración"};
let tokenSesion = "";
let usuarioActual = null;
let categoriaActual = "Todas";
let carritosVenta = [{id:1, numero:1, items:[], cliente:"", descValor:"", descTipo:"MONTO", enviando:false, error:false}], carritoActivoId = 1, siguienteCarritoVentaId = 2; let carrito = carritosVenta[0].items;
let totalCobro = 0;
let enviando = false;
let datosForrajera = {productos:[],categorias:[],clientes:[],proveedores:[],listas:[],sucursales:[],stock:[],caja:null,resumen:null};
let datosTabla = {};
/* ---------- Utilidades ---------- */
function formatearDinero(valor) {
return new Intl.NumberFormat("es-AR",{style:"currency",currency:"ARS",minimumFractionDigits:2}).format(Number(valor) || 0);
}
function fmtCant(valor) {
return new Intl.NumberFormat("es-AR",{maximumFractionDigits:3}).format(Number(valor) || 0);
}
function redondear(n, dec) {
const f = Math.pow(10, dec === undefined ? 2 : dec);
return Math.round((Number(n) + Number.EPSILON) * f) / f;
}
function escaparHTML(valor) {
return String(valor === undefined || valor === null ? "" : valor).replace(/[&<>"']/g, function(letra) {
return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#039;"}[letra];
});
}
function esActivo(v) {
return v === true || ["TRUE","SI","SÍ","1"].indexOf(String(v).toUpperCase()) >= 0;
}
function mostrarAviso(mensaje, tipo) {
let t = $("toastAviso");
if (!t) { t = document.createElement("div"); t.id = "toastAviso"; t.className = "toast-aviso"; document.body.appendChild(t); }
t.classList.toggle("error", tipo === "error");
t.textContent = mensaje || "Listo";
t.style.display = "block";
clearTimeout(window._toastTimer);
window._toastTimer = setTimeout(function() { t.style.display = "none"; }, tipo === "error" ? 5000 : 3500);
}
function api(nombre) {
const args = Array.prototype.slice.call(arguments, 1);
return new Promise(function(resolver, rechazar) {
google.script.run
.withSuccessHandler(function(r) {
if (r && r.ok === false && /sesión venció/i.test(r.mensaje || "")) {
volverAlLogin();
mostrarAviso(r.mensaje, "error");
rechazar(new Error(r.mensaje));
return;
}
resolver(r);
})
.withFailureHandler(function(e) { rechazar(new Error((e && e.message) || "Error al conectar con el servidor.")); })
[nombre].apply(null, args);
});
}
async function apiOk() {
const r = await api.apply(null, arguments);
if (!r || r.ok === false) throw new Error((r && r.mensaje) || "No se pudo completar la operación.");
return r;
}
/* ---------- Inicio y cierre de sesión ---------- */
function mostrarSesionPreparacion() {
  const formulario = $("loginForm");
  formulario.style.display = "none";
  $("password").value = "";
  let panel = $("accesoEnPreparacion");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "accesoEnPreparacion";
    panel.innerHTML = '<p>Acceso verificado. Las funciones comerciales están en proceso de migración y todavía no están disponibles.</p><div class="message" id="mensajeCerrarSesion"></div><button class="secondary-btn" id="cerrarSesionPreparacion" type="button">Cerrar sesión</button>';
    formulario.after(panel);
    $("cerrarSesionPreparacion").addEventListener("click", async function() {
      const boton = $("cerrarSesionPreparacion");
      boton.disabled = true;
      try {
        const resultado = await supabaseClient.auth.signOut();
        if (resultado.error) throw resultado.error;
        panel.remove();
        formulario.style.display = "";
        $("loginMessage").textContent = "";
      } catch (error) {
        $("mensajeCerrarSesion").textContent = "No se pudo cerrar la sesión. Intentá nuevamente.";
      } finally {
        boton.disabled = false;
      }
    });
  }
}
async function ingresar(event) {
  event.preventDefault();
  const boton = $("loginButton");
  const mensaje = $("loginMessage");
  mensaje.textContent = "";
  if (!supabaseClient) {
    mensaje.textContent = "No se pudo cargar el servicio de acceso. Recargá la página.";
    return;
  }
  boton.disabled = true;
  boton.textContent = "INGRESANDO...";
  try {
    const respuesta = await fetch(SUPABASE_URL + "/functions/v1/acceso-usuario", {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: SUPABASE_KEY },
      body: JSON.stringify({ usuario: $("usuario").value.trim(), password: $("password").value })
    });
    const resultado = await respuesta.json();
    if (!respuesta.ok) throw new Error(resultado.error || "No se pudo iniciar sesión.");
    const sesion = await supabaseClient.auth.setSession({ access_token: resultado.access_token, refresh_token: resultado.refresh_token });
    if (sesion.error) throw sesion.error;
    mostrarSesionPreparacion();
  } catch (error) {
    mensaje.textContent = error instanceof TypeError ? "No se pudo conectar al servicio de acceso." : error.message;
  } finally {
    boton.disabled = false;
    boton.textContent = "INGRESAR AL SISTEMA";
  }
}
function iniciarAplicacion() {
$("loginScreen").style.display = "none";
$("appScreen").style.display = "block";
const nombre = usuarioActual.nombre || usuarioActual.usuario || "Usuario";
$("userName").textContent = nombre;
$("userRole").textContent = esAdministrador() ? "Administrador" : (String(usuarioActual.rol).toUpperCase() === "REPARTO" ? "Reparto" : "Vendedor");
$("userAvatar").textContent = nombre.charAt(0).toUpperCase();
aplicarPermisosVisuales();
abrirSeccion(esRepartidor() ? "reparto" : "ventas", document.querySelector('[data-page="' + (esRepartidor() ? "reparto" : "ventas") + '"]'));
cargarPanelInicial();
setTimeout(function() { if (!esRepartidor()) $("productSearch").focus(); }, 100);
}
function esAdministrador() {
return !!usuarioActual && String(usuarioActual.rol || "").toUpperCase() === "ADMIN";
}
function aplicarPermisosVisuales() {
document.querySelectorAll("[data-admin='true']").forEach(function(elemento) {
elemento.style.display = esAdministrador() ? "flex" : "none";
});
if (esRepartidor()) {
document.querySelectorAll(".nav-item").forEach(function(b) {
if (SECCIONES_REPARTO.indexOf(b.getAttribute("data-page")) < 0) b.style.display = "none";
});
document.querySelectorAll(".sidebar-group").forEach(function(g) {
if (!Array.prototype.some.call(g.querySelectorAll(".nav-item"), function(b) { return b.style.display !== "none"; })) g.style.display = "none";
});
}
}
const SECCIONES_REPARTO = ["ventas", "pedidos", "reparto", "ayuda"];
function esRepartidor() { return !!usuarioActual && String(usuarioActual.rol || "").toUpperCase() === "REPARTO"; }
function salir() {
if (!tokenSesion) { volverAlLogin(); return; }
google.script.run
.withSuccessHandler(volverAlLogin)
.withFailureHandler(function(error) {
mostrarAviso("No se pudo cerrar la sesión: " + (error && error.message ? error.message : "Error desconocido"), "error");
})
.cerrarSesionForrajera(tokenSesion);
}
function volverAlLogin() {
tokenSesion = "";
usuarioActual = null;
carrito = [];
carritosVenta=[{id:1,numero:1,items:[],cliente:"",descValor:"",descTipo:"MONTO",enviando:false,error:false}];carritoActivoId=1;siguienteCarritoVentaId=2;carrito=carritosVenta[0].items;enviando=false;sessionStorage.removeItem("forrajera_token");
$("appScreen").style.display = "none";
$("loginScreen").style.display = "flex";
$("password").value = "";
}
/* ---------- Navegación ---------- */
function alternarSubmenuCaja() { $("subCaja").classList.toggle("open"); }
function alternarSubmenu(id) { $(id).classList.toggle("open"); }
function alternarGrupoMenu(boton) {
const grupo = boton.closest(".sidebar-group");
const estabaAbierto = grupo.classList.contains("open");
document.querySelectorAll(".sidebar-group").forEach(function(g) { g.classList.remove("open"); });
if (!estabaAbierto) grupo.classList.add("open");
}
function alternarMenu() {
const sidebar = $("sidebar");
if (window.innerWidth <= 850) {
sidebar.classList.toggle("mobile-open");
$("mobileOverlay").classList.toggle("show");
} else {
sidebar.classList.toggle("collapsed");
$("mainContent").classList.toggle("expanded");
}
}
function cerrarMenuMovil() {
$("sidebar").classList.remove("mobile-open");
$("mobileOverlay").classList.remove("show");
}
function abrirSeccion(nombre, boton) {
if ((ADMIN_SECCIONES.indexOf(nombre) >= 0 && !esAdministrador()) || (esRepartidor() && SECCIONES_REPARTO.indexOf(nombre) < 0)) {
mostrarAviso("No tenés permiso para acceder a esta sección.", "error");
return;
}
document.querySelectorAll(".page-section").forEach(function(x) { x.classList.add("hidden"); });
document.querySelectorAll(".nav-item").forEach(function(x) { x.classList.remove("active"); });
boton = boton || document.querySelector('[data-page="' + nombre + '"]');
if (boton) {
boton.classList.add("active");
const grupo = boton.closest(".sidebar-group");
if (grupo && !grupo.classList.contains("open")) alternarGrupoMenu(grupo.querySelector(".group-toggle"));
}
$("topTitle").textContent = TITULOS[nombre] || nombre;
if (nombre.indexOf("caja-") === 0) $("subCaja").classList.add("open");
if (nombre.indexOf("registros-") === 0) $("subRegistros").classList.add("open");
if (["productos", "categorias", "listas", "stock"].indexOf(nombre) >= 0) $("subProductos").classList.add("open");
const panel = $("moduloOperativo");
panel.style.display = "none";
panel.innerHTML = "";
if (nombre === "ventas") {
$("page-ventas").classList.remove("hidden");
filtrarProductos();
} else if (nombre === "configuracion") {
$("page-configuracion").classList.remove("hidden");
renderConfiguracion();
} else if (nombre === "ayuda") {
$("page-ayuda").classList.remove("hidden");
} else if (nombre.indexOf("caja-") === 0) { cajaTab = nombre.slice(5); renderCaja(); }
else if (nombre.indexOf("registros-") === 0) renderRegistro(nombre.slice(10));
else if (nombre === "pedidos") renderPedidos();
else if (nombre === "reportes") renderReportes();
else if (nombre === "envios") renderEnvios();
else if (nombre === "reparto") renderReparto();
else if (nombre === "facturacion") renderFacturacion();
else if (nombre === "stock") renderStock();
else if (nombre === "compras") renderCompras();
else if (definiciones[nombre]) renderModulo(nombre);
cerrarMenuMovil();
}
/* ---------- Formularios modales (reemplazan a prompt/alert) ---------- */
let formCfg = null;
function campoHTML(c) {
const id = "f_" + c.k;
const v = c.valor === undefined || c.valor === null ? "" : c.valor;
let control;
if (c.tipo === "select") {
control = '<select id="' + id + '">' + (c.opciones || []).map(function(o) {
return '<option value="' + escaparHTML(o[0]) + '"' + (String(o[0]) === String(v) ? " selected" : "") + ">" + escaparHTML(o[1]) + "</option>";
}).join("") + "</select>";
} else if (c.tipo === "textarea") {
control = '<textarea id="' + id + '" rows="2">' + escaparHTML(v) + "</textarea>";
} else {
const numero = c.tipo === "number";
control = '<input id="' + id + '" type="' + (c.tipo === "password" ? "password" : numero ? "number" : "text") + '"' +
(numero ? ' step="' + (c.paso || "any") + '" min="' + (c.min !== undefined ? c.min : 0) + '" inputmode="decimal"' : "") +
' value="' + escaparHTML(v) + '" placeholder="' + escaparHTML(c.placeholder || "") + '" autocomplete="off">';
}
return '<div class="form-field ' + (c.full ? "full" : "") + '"><label for="' + id + '">' + escaparHTML(c.l) + (c.req ? " *" : "") + "</label>" + control +
(c.ayuda ? '<small class="muted">' + escaparHTML(c.ayuda) + "</small>" : "") + "</div>";
}
function leerFormulario(campos) {
const valores = {};
campos.forEach(function(c) {
const el = $("f_" + c.k);
if (!el) return;
let v = el.value.trim();
if (c.tipo === "number") {
if (v !== "") {
v = Number(v);
if (!isFinite(v)) throw new Error("Valor inválido en: " + c.l);
if (v < (c.min !== undefined ? c.min : 0)) throw new Error("El valor de «" + c.l + "» es demasiado bajo.");
}
}
if (c.req && (v === "" || v === undefined)) throw new Error("Completá el campo: " + c.l);
valores[c.k] = v;
});
return valores;
}
function abrirFormulario(cfg) {
formCfg = cfg;
$("formModalTitle").textContent = cfg.titulo;
$("formModalSub").textContent = cfg.subtitulo || "";
$("formModalSub").style.display = cfg.subtitulo ? "block" : "none";
$("formModalBox").classList.toggle("wide", !!cfg.ancho);
$("formModalBody").innerHTML = ((cfg.campos || []).length ? '<div class="form-grid">' + cfg.campos.map(campoHTML).join("") + "</div>" : "") + (cfg.extra || "");
$("formModalError").textContent = "";
const guardar = $("formModalSave");
guardar.textContent = cfg.textoGuardar || "Guardar";
guardar.disabled = false;
guardar.style.display = cfg.sinGuardar ? "none" : "";
$("formModal").classList.add("show");
if (cfg.alMontar) cfg.alMontar($("formModalBody"));
const primero = $("formModalBody").querySelector("input:not([readonly]),select,textarea");
if (primero) primero.focus();
}
function cerrarFormulario() {
if (formCfg && formCfg.alCerrar) formCfg.alCerrar();
$("formModal").classList.remove("show");
formCfg = null;
}
async function guardarFormularioModal() {
const cfg = formCfg;
if (!cfg || cfg.ocupado) return;
let valores;
try { valores = leerFormulario(cfg.campos || []); }
catch (e) { $("formModalError").textContent = e.message; return; }
const boton = $("formModalSave");
cfg.ocupado = true;
boton.disabled = true;
boton.textContent = "Guardando...";
$("formModalError").textContent = "";
try {
const cerrar = await cfg.onGuardar(valores);
if (cerrar !== false) cerrarFormulario();
} catch (e) {
$("formModalError").textContent = e.message || "No se pudo guardar.";
} finally {
cfg.ocupado = false;
boton.disabled = false;
boton.textContent = cfg.textoGuardar || "Guardar";
}
}
function crearEnlaceArchivo(r, tipo) {
if (!r || typeof r.base64 !== "string" || !r.base64 || typeof r.nombre !== "string" || !r.nombre) throw new Error("El servidor no devolvió un archivo válido.");
const bytes = Uint8Array.from(atob(r.base64), function(c) { return c.charCodeAt(0); });
const enlace = document.createElement("a");
enlace.href = URL.createObjectURL(new Blob([bytes], {type:tipo}));
enlace.download = r.nombre;
enlace.target = "_blank";
enlace.textContent = "Descargar " + r.nombre;
return enlace;
}
async function abrirExportarLista() {
try {
const datos = await apiOk("obtenerPanelForrajera", tokenSesion);
const productos = datos.productos || [], listas = datos.listas || [];
if (!productos.length) throw new Error("No hay productos activos para descargar.");
const opciones = listas.map(function(l) { return '<option value="' + escaparHTML(l.idLista) + '">' + escaparHTML(l.nombre) + '</option>'; }).join("");
const filas = productos.map(function(p) { return '<label class="precio-producto" style="display:flex;align-items:center;gap:8px;padding:8px;border-bottom:1px solid #eee"><input type="checkbox" value="' + escaparHTML(p.idProducto) + '" checked><span>' + escaparHTML(p.nombre) + ' (' + escaparHTML(p.unidad || "unidad") + ')</span></label>'; }).join("");
let limpiar = function() {};
const cfg = {titulo:"Descargar lista de precios", subtitulo:"Elegí la lista y los productos que querés incluir.", ancho:true, sinGuardar:true,
extra:'<div id="exportarPrecios"><fieldset style="border:0;padding:0;margin:0"><label>Lista de precios <select id="precioLista" style="width:100%;margin:8px 0 12px"><option value="">General</option>' + opciones + '</select></label><div class="search-box"><input id="precioBuscar" placeholder="Buscar productos..."></div><div style="display:flex;gap:8px;flex-wrap:wrap;margin:10px 0"><button type="button" class="secondary-btn" id="precioTodos">Seleccionar visibles</button><button type="button" class="secondary-btn" id="precioNinguno">Quitar visibles</button><span id="precioCuenta"></span></div><div id="precioProductos" style="max-height:280px;overflow:auto;border:1px solid #ddd;border-radius:8px">' + filas + '</div><div style="display:flex;gap:8px;flex-wrap:wrap;margin-top:16px"><button type="button" class="primary-btn" id="precioPDF">Preparar PDF</button><button type="button" class="secondary-btn" id="precioCSV">Preparar CSV para Excel</button></div></fieldset><div id="precioEnlaces" style="margin-top:12px"></div></div>',
alMontar:function(body) {
const box = body.querySelector("#exportarPrecios"), fieldset = box.querySelector("fieldset"), lista = box.querySelector("#precioLista"), resultados = box.querySelector("#precioEnlaces"), rows = Array.from(box.querySelectorAll(".precio-producto")), cuenta = box.querySelector("#precioCuenta");
limpiar = function() { resultados.querySelectorAll("a").forEach(function(a) { URL.revokeObjectURL(a.href); }); resultados.textContent = ""; };
function contar() { cuenta.textContent = rows.filter(function(row) { return row.querySelector("input").checked; }).length + " de " + rows.length + " seleccionados"; }
function cambio() { limpiar(); contar(); $("formModalError").textContent = ""; }
lista.addEventListener("change", cambio);
rows.forEach(function(row) { row.querySelector("input").addEventListener("change", cambio); });
box.querySelector("#precioBuscar").addEventListener("input", function(event) { const busqueda = event.target.value.trim().toLocaleLowerCase(); rows.forEach(function(row) { row.style.display = row.textContent.toLocaleLowerCase().includes(busqueda) ? "flex" : "none"; }); });
function marcar(valor) { rows.forEach(function(row) { if (row.style.display !== "none") row.querySelector("input").checked = valor; }); cambio(); }
box.querySelector("#precioTodos").addEventListener("click", function() { marcar(true); });
box.querySelector("#precioNinguno").addEventListener("click", function() { marcar(false); });
async function preparar(formato) {
const ids = rows.filter(function(row) { return row.querySelector("input").checked; }).map(function(row) { return row.querySelector("input").value; });
if (!ids.length) { $("formModalError").textContent = "Seleccioná al menos un producto."; return; }
fieldset.disabled = true;
$("formModalError").textContent = "";
try {
const r = await apiOk("exportarListaPreciosForrajera", tokenSesion, lista.value, ids, formato);
if (formCfg !== cfg) return;
const anterior = resultados.querySelector('[data-formato="' + formato + '"]');
if (anterior) { URL.revokeObjectURL(anterior.href); anterior.remove(); }
const enlace = crearEnlaceArchivo(r, formato === "pdf" ? "application/pdf" : "text/csv;charset=utf-8");
enlace.dataset.formato = formato;
enlace.style.display = "block";
enlace.style.marginTop = "8px";
resultados.appendChild(enlace);
} catch (e) { if (formCfg === cfg) $("formModalError").textContent = e.message || "No se pudo preparar la descarga."; }
finally { fieldset.disabled = false; }
}
box.querySelector("#precioPDF").addEventListener("click", function() { preparar("pdf"); });
box.querySelector("#precioCSV").addEventListener("click", function() { preparar("csv"); });
contar();
}, alCerrar:function() { limpiar(); }
};
abrirFormulario(cfg);
} catch (e) { mostrarAviso(e.message || "No se pudo cargar la lista de precios.", "error"); }
}
async function descargarManual(tipo, boton) {
boton.disabled = true;
boton.textContent = "Preparando PDF...";
try {
const r = await apiOk("obtenerManualForrajera", tokenSesion, tipo);
const anterior = boton.parentElement.querySelector(".manual-descarga");
if (anterior) { URL.revokeObjectURL(anterior.href); anterior.remove(); }
const enlace = crearEnlaceArchivo(r, "application/pdf");
enlace.className = "manual-descarga";
enlace.style.display = "block";
enlace.style.marginTop = "12px";
enlace.textContent = "Descargar " + r.nombre;
boton.parentElement.appendChild(enlace);
mostrarAviso("PDF preparado. Tocá el enlace para descargarlo.");
} catch (e) { mostrarAviso(e.message || "No se pudo generar el PDF.", "error"); }
finally { boton.disabled = false; boton.textContent = "Preparar PDF"; }
}
function confirmarAccion(titulo, mensaje, textoBoton, accion) {
abrirFormulario({
titulo: titulo,
extra: '<p style="line-height:1.5">' + escaparHTML(mensaje) + "</p>",
textoGuardar: textoBoton,
onGuardar: async function() { await accion(); }
});
}
document.addEventListener("keydown", function(e) {
if (!$("formModal").classList.contains("show")) return;
if (e.key === "Escape") cerrarFormulario();
else if (e.key === "Enter" && e.target.tagName !== "TEXTAREA" && e.target.tagName !== "BUTTON") { e.preventDefault(); guardarFormularioModal(); }
});
/* ---------- Datos iniciales ---------- */
async function cargarPanelInicial() {
try {
const r = await apiOk("obtenerPanelForrajera", tokenSesion);
datosForrajera = r; datosForrajera.stockPorProducto = new Map((r.stock || []).map(function(s) { return [String(s.idProducto), s]; }));
renderCategorias();
filtrarProductos();
actualizarEstadoCaja();
renderStats();
renderClientesSelect(); dibujarCarritosVenta(); dibujarCarrito();
const suc = (r.sucursales || []).find(function(s) { return String(s.idSucursal) === String(usuarioActual.idSucursal); });
$("sucursalLabel").textContent = suc ? suc.nombre : usuarioActual.idSucursal;
} catch (e) {
mostrarAviso(e.message, "error");
$("productGrid").innerHTML = '<div class="empty-products">No se pudo cargar el catálogo.<br><button class="secondary-btn" style="margin-top:10px" onclick="cargarPanelInicial()">Reintentar</button></div>';
}
}
function actualizarEstadoCaja() {
const c = datosForrajera.caja;
$("cashStatus").textContent = c ? "Caja abierta" : "Caja cerrada";
}
function renderStats() {
const r = datosForrajera.resumen || {ventas:0,cantidadVentas:0,gastos:0};
const c = datosForrajera.caja;
$("ventasStats").innerHTML =
'<div class="stat-card"><div class="stat-label">Ventas de hoy</div><div class="stat-value">' + formatearDinero(r.ventas) + '</div><small class="muted">' + r.cantidadVentas + " operaciones</small></div>" +
'<div class="stat-card"><div class="stat-label">Gastos de hoy</div><div class="stat-value">' + formatearDinero(r.gastos) + "</div></div>" +
'<div class="stat-card"><div class="stat-label">Caja</div><div class="stat-value">' + (c ? "Abierta" : "Cerrada") + "</div><small class=\"muted\">" +
(c ? "Desde " + escaparHTML(c.horaApertura) : '<a href="#" onclick="abrirSeccion(\'caja-apertura\');return false">Abrir caja</a>') + "</small></div>";
}
function renderClientesSelect() {
const actual = $("cartCliente").value;
$("cartCliente").innerHTML = '<option value="">Consumidor final</option>' +
(datosForrajera.clientes || []).map(function(c) {
return '<option value="' + escaparHTML(c.idCliente) + '">' + escaparHTML(c.nombre) + "</option>";
}).join("");
$("cartCliente").value = actual;
}
/* ---------- Ventas: catálogo ---------- */
function alternarCategorias() { $("categoryPanel").classList.toggle("closed"); }
function renderCategorias() {
const cats = [["Todas","Todas"]].concat((datosForrajera.categorias || []).map(function(c) { return [c.idCategoria, c.nombre]; }));
$("categoryPanel").innerHTML = cats.map(function(c) {
return '<button class="category-chip ' + (String(c[0]) === String(categoriaActual) ? "active" : "") + '" data-cat="' + escaparHTML(c[0]) + '">' + escaparHTML(c[1]) + "</button>";
}).join("");
}
function esPesable(p) {
const u = String(p.unidad || "").toLowerCase();
return u === "kg" || u.indexOf("kilo") >= 0;
}
function stockDe(p) {
if (!esRepartidor() && !esActivo(p.controlStock)) return null;
return datosForrajera.stockPorProducto.get(String(p.idProducto)) || {cantidad:0, stockMinimo:0};
}
function productosFiltrados() {
const q = ($("productSearch").value || "").toLowerCase().trim();
return (datosForrajera.productos || []).filter(function(p) {
const coincide = !q || (p._textoBusqueda || (p._textoBusqueda = [p.nombre, p.codigo, p.descripcion].join(" ").toLowerCase())).indexOf(q) >= 0;
return coincide && (categoriaActual === "Todas" || String(p.idCategoria) === String(categoriaActual));
});
}
function filtrarProductos() {
const lista = productosFiltrados();
const grid = $("productGrid");
if (!(datosForrajera.productos || []).length) {
grid.innerHTML = '<div class="empty-products"><strong>Todavía no hay productos</strong><p>' + (esAdministrador() ? "Cargalos en Administración → Administrar productos." : "Pedile al administrador que cargue el catálogo.") + "</p></div>";
return;
}
grid.innerHTML = lista.length ? lista.map(function(p) {
const st = stockDe(p);
const sinStock = st && Number(st.cantidad) <= 0;
const bajo = st && Number(st.cantidad) <= Number(st.stockMinimo || 0);
const badge = st ? '<div class="stock-badge ' + (bajo ? "low" : "") + '">Stock: ' + fmtCant(st.cantidad) + " " + escaparHTML(p.unidad || "") + "</div>" : "";
return '<article class="product-card"><div class="product-symbol">' + (p.tipoProducto === "GAS" ? "🔥" : "📦") + "</div>" +
'<div class="product-name">' + escaparHTML(p.nombre) + "</div>" +
'<div class="product-detail">' + escaparHTML(p.codigo || p.unidad || "") + "</div>" +
'<div class="product-price">' + formatearDinero(p.precioVenta) + (esPesable(p) ? " /kg" : "") + "</div>" + badge +
'<button class="add-product" data-id="' + escaparHTML(p.idProducto) + '"' + (sinStock ? " disabled" : "") + ">" + (sinStock ? "SIN STOCK" : "AGREGAR") + "</button></article>";
}).join("") : '<div class="empty-products">No hay productos que coincidan con la búsqueda.</div>';
}
function buscarEnter(e) {
if (e.key !== "Enter") return;
e.preventDefault();
const q = e.target.value.trim().toLowerCase();
if (!q) return;
const exacto = (datosForrajera.productos || []).find(function(p) { return String(p.codigo).toLowerCase() === q; });
const coincidencias = productosFiltrados();
const p = exacto || (coincidencias.length === 1 ? coincidencias[0] : null);
if (!p) { mostrarAviso("Escribí más para encontrar un único producto."); return; }
e.target.value = "";
elegirProducto(p.idProducto);
filtrarProductos();
}
function elegirProducto(id) {
const p = (datosForrajera.productos || []).find(function(x) { return String(x.idProducto) === String(id); });
if (!p) return;
if (esPesable(p)) { formKilos(p); return; }
try { agregarAlCarrito(p, 1); } catch (e) { mostrarAviso(e.message, "error"); }
}
function precioParaCliente(p) {
const base = Number(p.precioVenta) || 0;
const c = (datosForrajera.clientes || []).find(function(x) { return String(x.idCliente) === String($("cartCliente").value); });
if (!c || !c.listaPrecio) return base;
const l = (datosForrajera.listas || []).find(function(x) { return String(x.nombre) === String(c.listaPrecio) && esActivo(x.activa); });
return l ? redondear(base * (1 + (Number(l.porcentaje) || 0) / 100)) : base;
}
function esGasProd(p) { return !!p && p.tipoProducto === "GAS"; }
function precioLinea(p, envase) {
const base = precioParaCliente(p);
return envase === "COMPRADO" ? redondear(base + (Number(p.precioEnvase) || 0)) : base;
}
function cambiarEnvase(id, modo) {
const item = carrito.find(function(x) { return x.id === id; });
const p = (datosForrajera.productos || []).find(function(x) { return String(x.idProducto) === String(id); });
if (!item || !p) return;
item.envase = modo;
item.precio = precioLinea(p, modo);
dibujarCarrito();
}
function recalcularPrecios() {
carrito.forEach(function(i) {
const p = (datosForrajera.productos || []).find(function(x) { return String(x.idProducto) === String(i.id); });
if (!p) return;
i.precio = precioLinea(p, i.envase);
if (i.partes && i.precio > 0) {
i.partes.forEach(function(parte) {
if (parte.importeFijo !== undefined) parte.cantidad = redondear(parte.importeFijo / i.precio, 3);
});
i.cantidad = redondear(i.partes.reduce(function(a, parte) { return a + parte.cantidad; }, 0), 3);
}
});
dibujarCarrito();
}
function agregarAlCarrito(p, cantidad, importeFijo) {
cantidad = redondear(cantidad, 3);
if (!(cantidad > 0)) throw new Error("Ingresá una cantidad válida.");
const existente = carrito.find(function(x) { return x.id === p.idProducto; });
const st = stockDe(p);
const total = (existente ? existente.cantidad : 0) + cantidad;
if (st && total > Number(st.cantidad) + 1e-9) throw new Error("Stock disponible de " + p.nombre + ": " + fmtCant(st.cantidad));
const parte = {cantidad:cantidad};
if (importeFijo !== undefined) parte.importeFijo = importeFijo;
if (existente) {
if (existente.partes || importeFijo !== undefined) {
if (!existente.partes) existente.partes = [{cantidad:existente.cantidad}];
existente.partes.push(parte);
}
existente.cantidad = redondear(total, 3);
} else {
const envase = esGasProd(p) ? "CAMBIO" : "";
const item = {id:p.idProducto, idProducto:p.idProducto, nombre:p.nombre, precio:precioLinea(p, envase), cantidad:cantidad, unidad:p.unidad || "unidad", envase:envase};
if (importeFijo !== undefined) item.partes = [parte];
carrito.push(item);
}
dibujarCarrito();
}
function formKilos(p0) {
const p = Object.assign({}, p0, {precioVenta:precioParaCliente(p0)});
const precio = Number(p.precioVenta);
let origen = "kilos";
abrirFormulario({
titulo:p.nombre,
subtitulo:"Precio: " + formatearDinero(precio) + " por kg",
campos:[
{k:"kilos", l:"Kilos", tipo:"number", req:true, min:0.001, valor:1},
{k:"importe", l:"Importe ($)", tipo:"number", req:true, min:0.01}
],
extra:'<div class="form-note" id="kgCalc"></div>',
textoGuardar:"Agregar al carrito",
alMontar:function() {
const kilos = $("f_kilos"), importe = $("f_importe"), nota = $("kgCalc");
function calcular(campo) {
origen = campo;
const entrada = campo === "kilos" ? kilos.value : importe.value;
const valor = Number(entrada);
if (!(precio > 0) || !isFinite(precio)) { nota.textContent = "El producto necesita un precio por kilo válido."; return; }
if (!entrada || !isFinite(valor) || valor <= 0) {
if (campo === "kilos") importe.value = ""; else kilos.value = "";
nota.textContent = "Ingresá kilos o importe para calcular la venta.";
return;
}
const kg = redondear(campo === "kilos" ? valor : valor / precio, 3);
const total = campo === "kilos" ? redondear(kg * precio) : valor;
if (campo === "kilos") importe.value = total; else kilos.value = kg;
nota.textContent = kg > 0 ? fmtCant(kg) + " kg = " + formatearDinero(total) + (campo === "importe" ? " (kilos redondeados al gramo)" : "") : "El importe es menor al equivalente de un gramo.";
}
kilos.addEventListener("input", function() { calcular("kilos"); });
importe.addEventListener("input", function() { calcular("importe"); });
calcular("kilos");
},
onGuardar:function(v) {
if (!(precio > 0) || !isFinite(precio)) throw new Error("El producto necesita un precio por kilo válido.");
if (origen === "importe" && Math.abs(v.importe - redondear(v.importe)) > 1e-8) throw new Error("Ingresá un importe con hasta dos decimales.");
agregarAlCarrito(p0, redondear(v.kilos, 3), origen === "importe" ? redondear(v.importe) : undefined);
}
});
}
/* ---------- Ventas: carrito ---------- */
function fijarCantidad(id, valor) {
const item = carrito.find(function(x) { return x.id === id; });
if (!item) return;
const cant = redondear(Number(valor), 3);
if (!(cant > 0)) { quitarProducto(id); return; }
const p = (datosForrajera.productos || []).find(function(x) { return String(x.idProducto) === String(id); });
const st = p ? stockDe(p) : null;
if (st && cant > Number(st.cantidad) + 1e-9) {
mostrarAviso("Stock disponible de " + item.nombre + ": " + fmtCant(st.cantidad), "error");
} else {
if (item.partes) mostrarAviso("Al cambiar los kilos se recalcula el importe según el precio por kilo.");
delete item.partes;
item.cantidad = cant;
}
dibujarCarrito();
}
function cambiarCantidad(id, signo) {
const item = carrito.find(function(x) { return x.id === id; });
if (!item) return;
const paso = ["kg"].indexOf(String(item.unidad).toLowerCase()) >= 0 ? 0.5 : 1;
fijarCantidad(id, item.cantidad + signo * paso);
}
function quitarProducto(id) {
carrito = carrito.filter(function(item) { return item.id !== id; });
dibujarCarrito();
}
function carritoActivoVenta(){return carritosVenta.find(function(c){return c.id===carritoActivoId;});} function guardarCarritoActivoVenta(){var c=carritoActivoVenta();if(!c)return;c.items=carrito;if($("cartCliente"))c.cliente=$("cartCliente").value;if($("descValor"))c.descValor=$("descValor").value;if($("descTipo"))c.descTipo=$("descTipo").value;} function dibujarCarritosVenta(){var tabs=$("cartTabs");if(!tabs)return;tabs.innerHTML=carritosVenta.map(function(c){var activo=c.id===carritoActivoId, estado=c.enviando?"Registrando...":c.error?"Revisar":"", cantidad=c.items.length;return '<div class="cart-tab-group"><button class="cart-tab'+(activo?' active':'')+'"'+(c.enviando?' disabled':'')+' onclick="activarCarritoVenta('+c.id+')">Venta '+c.numero+'<small>'+cantidad+' producto'+(cantidad===1?'':'s')+(estado?' · '+estado:'')+'</small></button><button class="cart-tab-close"'+(c.enviando?' disabled':'')+' onclick="cerrarCarritoVenta('+c.id+')" aria-label="Cerrar venta">×</button></div>';}).join("")+'<button class="cart-new" onclick="nuevoCarritoVenta()">+ Nueva</button>';var actual=carritoActivoVenta();if(actual)$("cartCount").textContent=actual.items.length+(actual.items.length===1?" producto":" productos");} function activarCarritoVenta(id){var destino=carritosVenta.find(function(c){return c.id===Number(id);});if(!destino||destino.enviando)return;guardarCarritoActivoVenta();carritoActivoId=destino.id;carrito=destino.items;enviando=destino.enviando;$("cartCliente").value=destino.cliente||"";$("descValor").value=destino.descValor||"";$("descTipo").value=destino.descTipo||"MONTO";dibujarCarrito();} function nuevoCarritoVenta(){guardarCarritoActivoVenta();var id=siguienteCarritoVentaId++, nuevo={id:id,numero:id,items:[],cliente:"",descValor:"",descTipo:"MONTO",enviando:false,error:false};carritosVenta.push(nuevo);carritoActivoId=id;carrito=nuevo.items;enviando=false;$("cartCliente").value="";$("descValor").value="";$("descTipo").value="MONTO";dibujarCarrito();} function cerrarCarritoVenta(id){var c=carritosVenta.find(function(x){return x.id===Number(id);});if(!c||c.enviando)return;if(c.items.length){confirmarAccion("Cerrar carrito","Se descartarán los productos de esta venta. ¿Continuar?","Sí, cerrar carrito",function(){eliminarCarritoVenta(id);});return;}eliminarCarritoVenta(id);} function eliminarCarritoVenta(id){var eraActivo=Number(id)===carritoActivoId;if(eraActivo)guardarCarritoActivoVenta();carritosVenta=carritosVenta.filter(function(c){return c.id!==Number(id);});if(!carritosVenta.length){var nuevoId=siguienteCarritoVentaId++;carritosVenta.push({id:nuevoId,numero:nuevoId,items:[],cliente:"",descValor:"",descTipo:"MONTO",enviando:false,error:false});}if(eraActivo)activarCarritoVenta(carritosVenta[0].id);else dibujarCarritosVenta();} function completarCarritoEnviado(c){carritosVenta=carritosVenta.filter(function(x){return x.id!==c.id;});dibujarCarritosVenta();} function vaciarCarrito(pedirConfirmacion) {
const limpiar = function() {
carrito = []; var actual=carritoActivoVenta();actual.items=carrito;actual.cliente="";actual.descValor="";actual.descTipo="MONTO";$("descTipo").value="MONTO";
$("descValor").value = "";
$("cartCliente").value = "";
dibujarCarrito();
};
if (pedirConfirmacion && carrito.length) {
confirmarAccion("Cancelar venta", "Se van a quitar todos los productos del carrito. ¿Continuar?", "Sí, cancelar venta", limpiar);
} else limpiar();
}
function lineaSubtotal(item) {
if (item.partes) return redondear(item.partes.reduce(function(total, parte) {
return total + (parte.importeFijo !== undefined ? parte.importeFijo : redondear(item.precio * parte.cantidad));
}, 0));
return redondear(item.precio * item.cantidad);
}
function calcularTotales() {
const subtotal = redondear(carrito.reduce(function(a, i) { return a + lineaSubtotal(i); }, 0));
const v = Math.max(Number($("descValor").value) || 0, 0);
let desc = $("descTipo").value === "PORC" ? subtotal * Math.min(v, 100) / 100 : v;
desc = redondear(Math.min(desc, subtotal));
return {subtotal:subtotal, descuento:desc, total:redondear(subtotal - desc)};
}
function dibujarCarrito() {
const contenedor = $("cartItems");
const unidades = carrito.length;
$("cartCount").textContent = unidades + (unidades === 1 ? " producto" : " productos");
if (!carrito.length) {
contenedor.innerHTML = '<div class="cart-empty"><div style="font-size:30px;margin-bottom:10px">🛒</div>Todavía no agregaste productos.</div>';
} else {
contenedor.innerHTML = carrito.map(function(item) {
const id = escaparHTML(item.id);
return '<div class="cart-item"><div class="cart-item-top"><span>' + escaparHTML(item.nombre) + "</span><strong>" + formatearDinero(lineaSubtotal(item)) + "</strong></div>" +
'<div class="cart-item-actions"><div class="qty-controls"><button onclick="cambiarCantidad(\'' + id + '\',-1)">−</button>' +
'<input class="qty-input" type="number" min="0" step="any" value="' + item.cantidad + '" onchange="fijarCantidad(\'' + id + '\',this.value)" title="Cantidad en ' + escaparHTML(item.unidad) + '">' +
'<button onclick="cambiarCantidad(\'' + id + '\',1)">+</button></div>' +
'<span class="muted small">' + escaparHTML(item.unidad) + " · " + formatearDinero(item.precio) + '</span><button class="remove-btn" onclick="quitarProducto(\'' + id + '\')">Quitar</button></div>' +
(item.envase ? '<div class="cart-item-actions" style="margin-top:6px"><span class="muted small">Envase:</span><select class="qty-input" style="width:auto" onchange="cambiarEnvase(\'' + id + '\',this.value)">' +
[["CAMBIO","Cambio (trae vacío)"],["COMPRADO","Comprado"],["PRESTADO","Prestado"]].map(function(o) { return '<option value="' + o[0] + '"' + (item.envase === o[0] ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select></div>" : "") + "</div>";
}).join("");
}
const t = calcularTotales();
$("cartSubtotal").textContent = formatearDinero(t.subtotal);
$("cartDiscount").textContent = t.descuento ? "−" + formatearDinero(t.descuento) : formatearDinero(0);
$("cartTotal").textContent = formatearDinero(t.total); var activo=carritoActivoVenta(); if(activo)activo.items=carrito; dibujarCarritosVenta();
}
/* ---------- Ventas: cobro ---------- */
function abrirCobro() {
if (!carrito.length) { mostrarAviso("Primero agregá productos al carrito.", "error"); return; }
if (carrito.some(function(i) { return i.envase === "PRESTADO"; }) && !$("cartCliente").value) { mostrarAviso("Para prestar un envase elegí el cliente.", "error"); return; }
if (carrito.some(function(i) { return i.envase && i.cantidad !== Math.floor(i.cantidad); })) { mostrarAviso("Las garrafas se venden en unidades enteras.", "error"); return; }
if (!datosForrajera.caja && !esRepartidor()) {
mostrarAviso("Primero tenés que abrir la caja para poder cobrar.", "error");
abrirSeccion("caja-apertura");
return;
}
const t = calcularTotales();
if (!(t.total > 0)) { mostrarAviso("El total de la venta debe ser mayor a cero.", "error"); return; }
totalCobro = t.total;
$("paymentTotal").value = formatearDinero(totalCobro);
$("paymentTotalLabel").textContent = formatearDinero(totalCobro);
$("paymentRows").innerHTML = "";
$("cashReceived").value = "";
agregarMedioPago(totalCobro);
$("paymentModal").classList.add("show");
const primero = document.querySelector(".payment-amount");
if (primero) { primero.focus(); primero.select(); }
}
function cerrarCobro() { $("paymentModal").classList.remove("show"); }
function agregarMedioPago(importe) {
const fila = document.createElement("div");
fila.className = "payment-row";
fila.innerHTML =
'<select class="payment-method" onchange="actualizarResumenPagos()">' + MEDIOS.map(function(m) { return '<option value="' + m[0] + '">' + m[1] + "</option>"; }).join("") + "</select>" +
'<input class="payment-amount" type="number" min="0" step="0.01" placeholder="Importe" oninput="actualizarResumenPagos()"' + (typeof importe === "number" ? ' value="' + importe + '"' : "") + ">" +
'<button class="remove-payment" onclick="this.parentElement.remove();actualizarResumenPagos()">×</button>';
$("paymentRows").appendChild(fila);
actualizarResumenPagos();
}
function obtenerPagos() {
return Array.from(document.querySelectorAll(".payment-row")).map(function(fila) {
return {medio:fila.querySelector(".payment-method").value, importe:redondear(fila.querySelector(".payment-amount").value)};
}).filter(function(pago) { return pago.importe > 0; });
}
function completarSaldo() {
const filas = document.querySelectorAll(".payment-row");
if (!filas.length) { agregarMedioPago(); return completarSaldo(); }
const ingresado = obtenerPagos().reduce(function(a, p) { return a + p.importe; }, 0);
const pendiente = redondear(totalCobro - ingresado);
const campo = filas[filas.length - 1].querySelector(".payment-amount");
campo.value = Math.max(0, redondear((Number(campo.value) || 0) + pendiente));
actualizarResumenPagos();
}
function actualizarResumenPagos() {
const pagos = obtenerPagos();
const ingresado = redondear(pagos.reduce(function(a, p) { return a + p.importe; }, 0));
const pendiente = redondear(totalCobro - ingresado);
$("paymentEntered").textContent = formatearDinero(ingresado);
$("paymentPending").textContent = formatearDinero(pendiente);
$("paymentPending").style.color = Math.abs(pendiente) < 0.005 ? "var(--green)" : "var(--red)";
$("confirmPayBtn").disabled = !(pagos.length && Math.abs(pendiente) < 0.005) || enviando;
const efectivo = pagos.filter(function(p) { return p.medio === "EFECTIVO"; }).reduce(function(a, p) { return a + p.importe; }, 0);
$("cashBox").style.display = efectivo > 0 ? "flex" : "none";
const recibido = Number($("cashReceived").value) || 0;
$("cashChange").textContent = efectivo > 0 && recibido > 0
? (recibido >= efectivo ? "Vuelto: " + formatearDinero(recibido - efectivo) : "Falta recibir: " + formatearDinero(efectivo - recibido)) : "";
}
async function confirmarCobro() {
if (enviando) return;
const pagos = obtenerPagos();
const ingresado = redondear(pagos.reduce(function(a, p) { return a + p.importe; }, 0));
if (!pagos.length) { mostrarAviso("Ingresá al menos un medio de pago.", "error"); return; }
if (Math.abs(ingresado - totalCobro) > 0.009) { mostrarAviso("Los medios de pago deben sumar exactamente el total.", "error"); return; }
const carritoEnviado = carritoActivoVenta(); guardarCarritoActivoVenta(); enviando = true;
const boton = $("confirmPayBtn");
boton.disabled = true;
boton.textContent = "REGISTRANDO...";
try {
const t = calcularTotales();
const solicitudVenta = apiOk("registrarVentaForrajera", tokenSesion, {
items: carrito.flatMap(function(x) {
return (x.partes || [{cantidad:x.cantidad}]).map(function(parte) {
const linea = {idProducto:x.idProducto, cantidad:parte.cantidad, envase:x.envase || ""};
if (parte.importeFijo !== undefined) linea.importeFijo = parte.importeFijo;
return linea;
});
}),
pagos: pagos,
descuento: t.descuento,
idCliente: $("cartCliente").value
});
const imprimir = $("imprimirTicket").checked; carritoEnviado.enviando=true; carritoEnviado.error=false; cerrarCobro(); nuevoCarritoVenta(); mostrarAviso("Registrando venta; ya podés preparar otra."); const r = await solicitudVenta;
completarCarritoEnviado(carritoEnviado);
mostrarAviso("Venta " + r.numero + " registrada por " + formatearDinero(r.total));
if (imprimir) imprimirTicketVenta(r);
cargarPanelInicial();
} catch (e) {
carritoEnviado.enviando=false;carritoEnviado.error=true;dibujarCarritosVenta();mostrarAviso(e.message, "error");
if (/stock|precio|disponible|coinciden/i.test(e.message)) cargarPanelInicial();
} finally {
enviando = false;
var carritoActual=carritoActivoVenta(); enviando=!!(carritoActual&&carritoActual.enviando); boton.textContent=enviando?"REGISTRANDO...":"CONFIRMAR COBRO";
actualizarResumenPagos();
}
}
function imprimirTicketVenta(v) {
const filas = v.items.map(function(x) {
return "<tr><td>" + escaparHTML(x.nombre) + (x.envase ? " (envase " + {CAMBIO:"en cambio", COMPRADO:"comprado", PRESTADO:"prestado"}[x.envase].toLowerCase() + ")" : "") + "<br><small>" + fmtCant(x.cantidad) + " " + escaparHTML(x.unidad) + " × " + formatearDinero(x.precio) + '</small></td><td style="text-align:right">' + formatearDinero(x.subtotal) + "</td></tr>";
}).join("");
const pagos = v.pagos.map(function(p) {
const m = MEDIOS.find(function(x) { return x[0] === p.medio; });
return "<p>" + (m ? m[1] : escaparHTML(p.medio)) + ": " + formatearDinero(p.importe) + "</p>";
}).join("");
const html = "<html><head><title>Ticket " + escaparHTML(v.numero) + "</title><style>body{font:13px Arial;padding:18px;color:#111}h2{text-align:center;margin:0 0 5px}p{text-align:center;margin:4px}table{width:100%;border-collapse:collapse;margin-top:18px}td{padding:8px 0;border-bottom:1px dashed #aaa}.total{font-size:18px;font-weight:bold;text-align:right;margin-top:18px}</head><body>" +
"<h2>FORRAJERÍA FERRE</h2><p>Comprobante no fiscal</p><hr><p>" + escaparHTML(v.etiqueta || "Venta") + ": " + escaparHTML(v.numero) + "</p><p>Cliente: " + escaparHTML(v.cliente || "Consumidor final") + "</p>" + (v.direccion ? "<p>Entrega: " + escaparHTML(v.direccion) + "</p>" : "") + "<p>" + escaparHTML(v.fecha + " " + v.hora) + "</p>" +
"<table>" + filas + "</table>" +
(v.descuento > 0 ? '<div class="total" style="font-size:13px;font-weight:normal">Subtotal: ' + formatearDinero(v.subtotal) + "<br>Descuento: −" + formatearDinero(v.descuento) + "</div>" : "") +
'<div class="total">TOTAL: ' + formatearDinero(v.total) + "</div>" + pagos + '<p style="margin-top:30px">¡Gracias por su compra!</p></body></html>';
const previo = $("ticketFrame");
if (previo) previo.remove();
const f = document.createElement("iframe");
f.id = "ticketFrame";
f.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0";
f.onload = function() {
try { f.contentWindow.focus(); f.contentWindow.print(); }
catch (e) { mostrarAviso("No se pudo abrir la impresión del ticket.", "error"); }
};
document.body.appendChild(f);
f.srcdoc = html;
}
/* ---------- Caja ---------- */
const BILLETES = [20000, 10000, 2000, 1000, 500, 200, 100, 50, 20, 10];
let cajaTab = "apertura";
function nombreSucursal(id) {
const s = (datosForrajera.sucursales || []).find(function(x) { return String(x.idSucursal) === String(id); });
return s ? s.nombre : id;
}
function cambiarTabCaja(tab) { cajaTab = tab; renderCaja(); }
async function renderCaja() {
const p = $("moduloOperativo");
p.style.display = "block";
p.innerHTML = '<div class="card">Cargando caja...</div>';
try {
const r = await apiOk("obtenerEstadoCajaForrajera", tokenSesion);
datosForrajera.caja = r.caja;
actualizarEstadoCaja();
const c = r.caja, t = r.totales;
const tabs = [["apertura","Apertura"],["arqueo","Arqueo"],["movimientos","Ingresos / Retiros"],["cierre","Cierre"],["historial","Historial"]];
let html = '<div class="card"><div class="page-heading"><div><h2>' + escaparHTML(TITULOS["caja-" + cajaTab] || "Caja") + '</h2><p>' + (c ? "Abierta · " + escaparHTML(c.numeroCaja) + " · " + escaparHTML(nombreSucursal(c.idSucursal)) : "Cerrada")       + "</p></div></div>";
const stat = function(l, v) { return '<div class="stat-card"><div class="stat-label">' + l + '</div><div class="stat-value">' + formatearDinero(v) + "</div></div>"; };
if (cajaTab === "apertura") {
if (c) {
html += '<p>Caja abierta desde las <b>' + escaparHTML(c.horaApertura) + "</b> por <b>" + escaparHTML(c.idUsuarioApertura) + "</b> (turno " + escaparHTML(c.turno) + ").</p>" +
'<div class="caja-grid">' + stat("Dinero inicial", c.dineroInicial) + stat("Ventas en efectivo", t.efectivo) + stat("Gastos en efectivo", t.egresos) + stat("Efectivo esperado", t.esperado) + "</div>";
} else {
html += '<p class="muted">La caja está cerrada. Para vender, abrila y contá el efectivo inicial.</p><button class="primary-btn" id="btnApertura" onclick="formAbrirCaja()">Abrir caja</button>';
}
} else if (cajaTab === "arqueo") {
if (!c) html += '<p class="muted">Abrí la caja para poder hacer un arqueo.</p>';
else {
html += '<p class="muted">Contá los billetes y monedas que hay en la caja. El total contado se mostrará a medida que cargues las cantidades.</p><div class="form-grid" style="max-width:640px">' +
BILLETES.map(function(b) { return campoHTML({k:"b_" + b, l:"$ " + b.toLocaleString("es-AR"), tipo:"number", min:0, paso:1, valor:""}); }).join("") +
campoHTML({k:"b_obs", l:"Observaciones", tipo:"textarea", full:true}) + "</div>" +
'<div class="form-note">Contado: <b id="arqContado">' + formatearDinero(0) + '</b></div>' +
'<div class="form-error" id="cajaError"></div><button class="primary-btn" id="btnArqueo" onclick="hacerArqueo()">Registrar arqueo</button>';
}
} else if (cajaTab === "movimientos") {
if (!c) html += '<p class="muted">Abrí la caja para registrar movimientos.</p>';
else html += '<p class="muted">Registrá efectivo que sacás de la caja (banco, proveedor, retiro) o que ponés (cambio, aporte). Se descuenta o suma del efectivo esperado.</p><div class="form-grid" style="max-width:640px">' +
campoHTML({k:"m_tipo", l:"Tipo", tipo:"select", opciones:[["RETIRO","Retiro de efectivo"],["INGRESO","Ingreso de efectivo"]], valor:"RETIRO"}) +
campoHTML({k:"m_importe", l:"Importe", tipo:"number", min:0.01, req:true}) +
campoHTML({k:"m_motivo", l:"Motivo", req:true, full:true, placeholder:"Ej: depósito en banco"}) +
'</div><div class="form-note">Efectivo esperado actual: <b>' + formatearDinero(t.esperado) + '</b></div><div class="form-error" id="cajaError"></div><button class="primary-btn" id="btnMov" onclick="hacerMovimiento()">Registrar movimiento</button>';
} else if (cajaTab === "cierre") {
if (!c) html += '<p class="muted">No hay una caja abierta para cerrar.</p>';
else html += '<div class="caja-grid">' + stat("Dinero inicial", c.dineroInicial) + stat("Ventas en efectivo", t.efectivo) + stat("Gastos en efectivo", t.egresos) + stat("Efectivo esperado", t.esperado) + "</div>" +
'<div class="caja-grid">' + stat("Transferencias", t.transferencia) + stat("Tarjetas", t.tarjeta) + stat("Otros medios", t.otros) + stat("Total vendido (" + t.cantidadVentas + ")", t.totalVentas) + "</div>" +
'<h3>Arqueos de esta caja</h3>' + tablaHTML(r.arqueos || [], [["hora","Hora"],["tipo","Tipo"],["idUsuario","Usuario"],["efectivoEsperado","Esperado",fmtDinero],["efectivoContado","Contado",fmtDinero],["diferencia","Diferencia",fmtDinero]]) +
'<h3>Ventas de esta caja</h3>' + tablaHTML(r.ventas || [], [["hora","Hora"],["numeroVenta","N°"],["nombreCliente","Cliente"],["idUsuario","Vendedor"],["total","Total",fmtDinero]]) +
'<h3>Gastos de esta caja</h3>' + tablaHTML(r.gastos || [], [["hora","Hora"],["concepto","Concepto"],["medioPago","Medio"],["idUsuario","Usuario"],["importe","Importe",fmtDinero]]) +
'<button class="primary-btn" onclick="formCerrarCaja()">Cerrar caja</button>';
} else {
html += '<div id="histCaja">Cargando...</div>';
}
p.innerHTML = html + "</div>";
if (cajaTab === "arqueo" && c) {
BILLETES.forEach(function(b) { $("f_b_" + b).addEventListener("input", function() { calcArqueo(); }); });
}
if (cajaTab === "historial") cargarHistorialCaja();
} catch (e) {
p.innerHTML = '<div class="card">' + escaparHTML(e.message) + "</div>";
}
}
function leerBilletes() {
const o = {};
BILLETES.forEach(function(b) { const n = Math.floor(Number($("f_b_" + b).value) || 0); if (n > 0) o[b] = n; });
return o;
}
function calcArqueo() {
const o = leerBilletes();
const total = Object.keys(o).reduce(function(a, k) { return a + Number(k) * o[k]; }, 0);
$("arqContado").textContent = formatearDinero(total);
}
async function hacerApertura() {
const b = $("btnApertura");
const v = Number($("f_a_dinero").value);
if ($("f_a_dinero").value === "" || !isFinite(v) || v < 0) { $("cajaError").textContent = "Ingresá un dinero inicial válido."; return; }
b.disabled = true;
try {
const r = await apiOk("abrirCajaForrajera", tokenSesion, {dineroInicial:v, turno:$("f_a_turno").value, observaciones:$("f_a_obs").value});
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderCaja();
} catch (e) { $("cajaError").textContent = e.message; b.disabled = false; }
}
async function hacerMovimiento() {
const b = $("btnMov");
const importe = Number($("f_m_importe").value);
if (!(importe > 0)) { $("cajaError").textContent = "Ingresá un importe mayor a cero."; return; }
if (!$("f_m_motivo").value.trim()) { $("cajaError").textContent = "Indicá el motivo."; return; }
b.disabled = true;
try {
const r = await apiOk("registrarMovimientoCajaForrajera", tokenSesion, {tipo:$("f_m_tipo").value, importe:importe, motivo:$("f_m_motivo").value});
mostrarAviso(r.mensaje);
cajaTab = "historial";
renderCaja();
} catch (e) { $("cajaError").textContent = e.message; b.disabled = false; }
}
async function hacerArqueo() {
const b = $("btnArqueo");
const billetes = leerBilletes();
if (!Object.keys(billetes).length) { $("cajaError").textContent = "Cargá al menos un billete o moneda."; return; }
b.disabled = true;
try {
const r = await apiOk("registrarArqueoForrajera", tokenSesion, {billetes:billetes, observaciones:$("f_b_obs").value});
mostrarAviso("Arqueo registrado. Contado: " + formatearDinero(r.contado));
cajaTab = "historial";
renderCaja();
} catch (e) { $("cajaError").textContent = e.message; b.disabled = false; }
}
function hoyISO() {
const d = new Date();
return d.getFullYear() + "-" + ("0" + (d.getMonth() + 1)).slice(-2) + "-" + ("0" + d.getDate()).slice(-2);
}
async function cargarHistorialCaja() {
const caja = $("histCaja");
const hoy = hoyISO();
caja.innerHTML = '<div class="table-tools"><label class="tt-campo"><span>Desde</span><input type="date" id="hcDesde" value="' + hoy + '"></label><label class="tt-campo"><span>Hasta</span><input type="date" id="hcHasta" value="' + hoy + '"></label><button class="secondary-btn" style="height:40px" onclick="filtrarHistorialCaja()">Ver</button></div><div id="histCajaDatos">Cargando...</div>';
try {
const [cj, aq, mv] = await Promise.all([apiOk("listarModuloForrajera", tokenSesion, "Cajas"), apiOk("listarModuloForrajera", tokenSesion, "Arqueos"), apiOk("listarModuloForrajera", tokenSesion, "MovimientosCaja")]);
datosTabla.histCaja = {cj:cj.datos || [], aq:aq.datos || [], mv:mv.datos || []};
filtrarHistorialCaja();
} catch (e) { caja.textContent = e.message; }
}
function filtrarHistorialCaja() {
const d = $("hcDesde").value, h = $("hcHasta").value;
const en = function(f) { f = String(f || "").slice(0, 10); return (!d || f >= d) && (!h || f <= h); };
const suc = function(v) { return escaparHTML(nombreSucursal(v)); };
const x = datosTabla.histCaja;
$("histCajaDatos").innerHTML = "<h3>Cajas</h3>" + tablaHTML(x.cj.filter(function(r) { return en(r.fechaApertura); }), [["fechaApertura","Fecha"],["idSucursal","Sucursal",suc],["turno","Turno"],["idUsuarioApertura","Abrió"],["dineroInicial","Inicial",fmtDinero],["efectivoEsperado","Esperado",fmtDinero],["efectivoContado","Contado",fmtDinero],["estado","Estado"]]) +
"<h3>Arqueos</h3>" + tablaHTML(x.aq.filter(function(r) { return en(r.fecha); }), [["fecha","Fecha"],["hora","Hora"],["idSucursal","Sucursal",suc],["idUsuario","Usuario"],["tipo","Tipo"],["efectivoEsperado","Esperado",fmtDinero],["efectivoContado","Contado",fmtDinero]]) +
"<h3>Ingresos y retiros</h3>" + tablaHTML(x.mv.filter(function(r) { return en(r.fecha); }), [["fecha","Fecha"],["hora","Hora"],["idSucursal","Sucursal",suc],["idUsuario","Usuario"],["tipo","Tipo"],["importe","Importe",fmtDinero],["motivo","Motivo"]]);
}
function formAbrirCaja() {
const totalApertura = function() {
const o = leerBilletes();
return Object.keys(o).reduce(function(a, k) { return a + Number(k) * o[k]; }, 0) + (Number($("f_suelto").value) || 0);
};
abrirFormulario({
titulo: "Abrir caja",
subtitulo: "Contá el efectivo con el que arranca la caja (arqueo de apertura).",
campos: BILLETES.map(function(b) { return {k:"b_" + b, l:"$ " + b.toLocaleString("es-AR"), tipo:"number", min:0, paso:1}; }).concat([
{k:"suelto", l:"Monedas / otros ($)", tipo:"number", min:0, valor:0},
{k:"turno", l:"Turno", tipo:"select", opciones:[["DIA","Día completo"],["MAÑANA","Mañana"],["TARDE","Tarde"]], valor:"DIA"},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
]),
extra: '<div class="form-note">Dinero inicial: <b id="aperTotal">' + formatearDinero(0) + "</b></div>",
alMontar: function() {
BILLETES.concat(["suelto"]).forEach(function(b) {
$("f_" + (b === "suelto" ? b : "b_" + b)).addEventListener("input", function() { $("aperTotal").textContent = formatearDinero(totalApertura()); });
});
},
textoGuardar: "Abrir caja",
onGuardar: async function(v) {
const r = await apiOk("abrirCajaForrajera", tokenSesion, {billetes:leerBilletes(), suelto:Number(v.suelto) || 0, turno:v.turno, observaciones:v.observaciones});
mostrarAviso(r.mensaje);
await cargarPanelInicial();
if (!$("page-ventas").classList.contains("hidden")) return;
renderCaja();
}
});
}
async function formCerrarCaja() {
try {
const r = await apiOk("obtenerEstadoCajaForrajera", tokenSesion);
if (!r.caja) { mostrarAviso("No hay una caja abierta.", "error"); renderCaja(); return; }
const esperado = r.totales.esperado, ua = r.ultimoArqueo;
abrirFormulario({
titulo: "Cierre de caja",
subtitulo: ua ? "Se completó con tu último arqueo (" + ua.hora + "). Corregilo si cambió." : "Contá el efectivo y cargá el total.",
campos: [
{k:"efectivoContado", l:"Efectivo contado", tipo:"number", req:true, valor: ua ? ua.contado : ""},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
],
extra: '<div class="form-note">Efectivo esperado: <b>' + formatearDinero(esperado) + '</b><br>Transferencias: ' + formatearDinero(r.totales.transferencia) + " · Tarjetas: " + formatearDinero(r.totales.tarjeta) + '<br><span id="difCaja"></span></div>',
textoGuardar: "Cerrar caja",
alMontar: function() {
$("f_efectivoContado").addEventListener("input", function() {
const dif = redondear((Number(this.value) || 0) - esperado);
$("difCaja").innerHTML = this.value === "" ? "" : "Diferencia: <b class=\"" + (dif < 0 ? "neg" : "pos") + "\">" + formatearDinero(dif) + "</b>";
});
$("f_efectivoContado").dispatchEvent(new Event("input"));
},
onGuardar: async function(v) {
const res = await apiOk("cerrarCajaForrajera", tokenSesion, v);
mostrarAviso(res.mensaje + " Diferencia: " + formatearDinero(res.diferencia));
await cargarPanelInicial();
renderCaja();
}
});
} catch (e) { mostrarAviso(e.message, "error"); }
}
/* ---------- Módulos con listado + formulario ---------- */
const estadoOp = [["true","Activo"],["false","Inactivo"]];
const opSucursalesTodas = function() { return (datosForrajera.sucursales || []).map(function(s) { return [s.idSucursal, s.nombre]; }); };
const opSucursales = function() { return (datosForrajera.sucursales || []).filter(function(s) { return s.activa === undefined || s.activa === "" || esActivo(s.activa); }).map(function(s) { return [s.idSucursal, s.nombre]; }); };
const fmtEstado = function(v) { return esActivo(v) ? '<span class="badge">Activo</span>' : '<span class="badge off">Inactivo</span>'; };
const fmtDinero = function(v) { return v === "" || v === undefined ? "" : formatearDinero(v); };
const fmtCategoria = function(v) {
const c = (datosForrajera.categorias || []).find(function(x) { return String(x.idCategoria) === String(v); });
return escaparHTML(c ? c.nombre : v);
};
const MEDIOS_OP = MEDIOS.map(function(m) { return [m[0], m[1]]; });
const definiciones = {
clientes: {titulo:"Clientes", singular:"cliente", hoja:"Clientes", idKey:"idCliente", guardar:"guardarRegistroForrajera",
ayuda:"Tus clientes y la lista de precios que tiene cada uno.",
cols:[["nombre","Nombre"],["telefono","Teléfono"],["documento","DNI / CUIT"],["direccion","Dirección"],["listaPrecio","Lista"],["activo","Estado",fmtEstado]],
campos:function() { return [
{k:"nombre", l:"Nombre y apellido", req:true},
{k:"telefono", l:"Teléfono"},
{k:"documento", l:"DNI / CUIT"},
{k:"direccion", l:"Dirección"},
{k:"listaPrecio", l:"Lista de precios", tipo:"select", opciones:[["","General"]].concat((datosForrajera.listas || []).map(function(l) { return [l.nombre, l.nombre]; }))},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
]; }},
proveedores: {titulo:"Proveedores", singular:"proveedor", hoja:"Proveedores", idKey:"idProveedor", guardar:"guardarRegistroForrajera",
ayuda:"Empresas a las que les comprás mercadería.",
cols:[["nombre","Nombre"],["telefono","Teléfono"],["documento","CUIT"],["email","Email"],["activo","Estado",fmtEstado]],
campos:function() { return [
{k:"nombre", l:"Nombre / razón social", req:true},
{k:"telefono", l:"Teléfono"},
{k:"documento", l:"CUIT"},
{k:"email", l:"Email"},
{k:"direccion", l:"Dirección", full:true},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
]; }},
productos: {titulo:"Productos", singular:"producto", hoja:"Productos", idKey:"idProducto", guardar:"guardarRegistroForrajera",
ayuda:"Catálogo de productos. El precio de venta se calcula solo si cargás costo y margen.",
cols:[["codigo","Código"],["nombre","Nombre"],["idCategoria","Categoría",fmtCategoria],["unidad","Unidad"],["precioCompra","Costo",fmtDinero],["precioVenta","Precio",fmtDinero],["controlStock","Stock"],["activo","Estado",fmtEstado]],
campos:function(editando, actual) { return [
{k:"nombre", l:"Nombre", req:true, full:true},
{k:"codigo", l:"Código de barras / interno"},
{k:"idCategoria", l:"Categoría", tipo:"select", opciones:[["","Sin categoría"]].concat((datosForrajera.categorias || []).map(function(c) { return [c.idCategoria, c.nombre]; }))},
{k:"unidad", l:"Se vende por", tipo:"select", opciones:[["unidad","Unidad"],["kg","Kilo"],["bolsa","Bolsa"],["litro","Litro"],["garrafa","Garrafa"]], valor:"unidad"},
{k:"tipoProducto", l:"Tipo", tipo:"select", opciones:[["NORMAL","Común"],["GAS","Gas (garrafas)"]], valor:"NORMAL"},
{k:"precioCompra", l:"Costo"},
{k:"margenPorcentaje", l:"Margen de ganancia %"},
{k:"precioVenta", l:"Precio de venta", req:true},
{k:"precioEnvase", l:"Precio del envase (solo gas)", tipo:"number", min:0,         ayuda:"Se suma al precio cuando el cliente compra el envase."},
{k:"controlStock", l:"Controlar stock", tipo:"select", opciones:[["SI","Sí"],["NO","No"]], valor:"SI"},
{k:"descripcion", l:"Descripción", tipo:"textarea", full:true}
].concat((datosForrajera.sucursales || []).map(function(s) {
const st = actual ? (datosTabla.stockAll || []).find(function(z) { return String(z.idProducto) === String(actual.idProducto) && String(z.idSucursal) === String(s.idSucursal); }) : null;
return {k:"stk_" + s.idSucursal, l:"Stock en " + s.nombre, tipo:"number", min:0, valor:st ? st.cantidad : "", ayuda:"Dejalo vacío para no tocar el stock."};
})); },
numericos:["precioCompra","margenPorcentaje","precioVenta","precioEnvase"],
alMontar:function() {
const c = $("f_precioCompra"), m = $("f_margenPorcentaje"), pv = $("f_precioVenta");
const calc = function() {
const costo = Number(c.value), mg = Number(m.value);
if (costo > 0 && m.value !== "" && mg >= 0) pv.value = redondear(costo * (1 + mg / 100));
};
c.addEventListener("input", calc);
m.addEventListener("input", calc);
}},
categorias: {titulo:"Categorías", singular:"categoría", hoja:"Categorias", idKey:"idCategoria", guardar:"guardarRegistroForrajera",
ayuda:"Agrupá tus productos (alimentos, gas, accesorios...).",
cols:[["nombre","Nombre"],["descripcion","Descripción"],["activa","Estado",fmtEstado]],
campos:function() { return [{k:"nombre", l:"Nombre", req:true, full:true}, {k:"descripcion", l:"Descripción", tipo:"textarea", full:true}]; }, estadoKey:"activa"},
listas: {titulo:"Listas de precios", singular:"lista", hoja:"ListasPrecios", idKey:"idLista", guardar:"guardarRegistroForrajera",
ayuda:"Variación porcentual sobre el precio general (ej. -10 para mayoristas).",
cols:[["nombre","Nombre"],["porcentaje","Variación %"],["activa","Estado",fmtEstado]],
campos:function() { return [{k:"nombre", l:"Nombre", req:true}, {k:"porcentaje", l:"Variación %", tipo:"number", min:-100, valor:0}]; }, estadoKey:"activa"},
sucursales: {titulo:"Sucursales", singular:"sucursal", hoja:"Sucursales", idKey:"idSucursal", guardar:"guardarRegistroForrajera",
ayuda:"Locales, depósitos y reparto. Una sucursal desactivada deja de aparecer al asignar usuarios y envíos, pero conserva su historial.",
cols:[["nombre","Nombre"],["direccion","Dirección"],["telefono","Teléfono"],["tipo","Tipo"],["activa","Estado",fmtEstado]],
campos:function() { return [
{k:"nombre", l:"Nombre", req:true, full:true},
{k:"direccion", l:"Dirección", full:true},
{k:"telefono", l:"Teléfono"},
{k:"tipo", l:"Tipo", tipo:"select", opciones:[["LOCAL","Local"],["DEPOSITO","Depósito"],["REPARTO","Reparto"]], valor:"LOCAL"}
]; }, estadoKey:"activa"},
gastos: {titulo:"Gastos", singular:"gasto", hoja:"Gastos", idKey:"idGasto", guardar:"registrarGastoForrajera", sinEdicion:true,
ayuda:"Egresos del negocio. Los gastos en efectivo se descuentan de la caja abierta.",
cols:[["fecha","Fecha"],["hora","Hora"],["concepto","Concepto"],["categoria","Categoría"],["medioPago","Medio"],["importe","Importe",fmtDinero],["idUsuario","Usuario"]],
campos:function() { return [
{k:"concepto", l:"Concepto", req:true, full:true},
{k:"categoria", l:"Categoría", tipo:"select", opciones:["GENERAL","MERCADERÍA","SERVICIOS","SUELDOS","TRANSPORTE","IMPUESTOS","MANTENIMIENTO","OTROS"].map(function(x) { return [x, x[0] + x.slice(1).toLowerCase()]; })},
{k:"medioPago", l:"Medio de pago", tipo:"select", opciones:MEDIOS_OP, valor:"EFECTIVO"},
{k:"importe", l:"Importe", tipo:"number", req:true, min:0.01},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
]; }},
usuarios: {titulo:"Usuarios", singular:"usuario", hoja:"Usuarios", idKey:"idUsuario", guardar:"guardarUsuarioForrajera",
ayuda:"Accesos al sistema. Los vendedores solo pueden vender, cobrar y cargar clientes o gastos.",
cols:[["usuario","Usuario"],["nombre","Nombre"],["rol","Rol"],["idSucursal","Sucursal"],["ultimoAcceso","Último acceso"],["activo","Estado",fmtEstado]],
campos:function(editando) { return [
{k:"usuario", l:"Usuario", req:true, ayuda:"3 a 30 caracteres: letras, números, punto o guion."},
{k:"nombre", l:"Nombre", req:true},
{k:"rol", l:"Rol", tipo:"select", opciones:[["VENDEDOR","Vendedor"],["REPARTO","Reparto"],["ADMIN","Administrador"]], valor:"VENDEDOR"},
{k:"idSucursal", l:"Sucursal", tipo:"select", opciones:opSucursales(), valor:usuarioActual.idSucursal},
{k:"password", l:editando ? "Nueva contraseña (opcional)" : "Contraseña", tipo:"password", req:!editando, ayuda:"Mínimo 10 caracteres."}
]; }, sinPrefijoNumerico:true},
registros: {titulo:"Registro de ventas", hoja:"Ventas", soloLectura:true,
ayuda:"Últimas ventas registradas.",
cols:[["fecha","Fecha"],["hora","Hora"],["numeroVenta","Venta"],["nombreCliente","Cliente"],["subtotal","Subtotal",fmtDinero],["descuento","Desc.",fmtDinero],["total","Total",fmtDinero],["estado","Estado"],["idUsuario","Usuario"]]},
historial: {titulo:"Historial de archivos", hoja:"ControlArchivos", soloLectura:true,
ayuda:"Archivos semanales generados (los domingos). Se abren desde Google Drive.",
cols:[["fechaArchivo","Fecha"],["nombreArchivo","Archivo"],["registrosArchivados","Registros"],      ["estado","Estado"],["url","Abrir"]]}
};
function celda(v) {
if (typeof v === "string" && /^https:\/\/(docs|drive)\.google\.com\//.test(v)) return '<a href="' + escaparHTML(v) + '" target="_blank" rel="noopener">Abrir</a>';
if (v === true) return "Sí";
if (v === false) return "No";
return escaparHTML(v);
}
function tablaHTML(filas, cols, acciones) {
if (!filas.length) return '<p class="muted">Todavía no hay registros.</p>';
return "<table><thead><tr>" + cols.map(function(c) { return "<th>" + escaparHTML(c[1]) + "</th>"; }).join("") + (acciones ? "<th></th>" : "") + "</tr></thead><tbody>" +
filas.map(function(r, i) {
return "<tr>" + cols.map(function(c) { return "<td>" + (c[2] ? c[2](r[c[0]], r) : celda(r[c[0]])) + "</td>"; }).join("") + (acciones ? '<td class="tbl-actions">' + acciones(r, i) + "</td>" : "") + "</tr>";
}).join("") + "</tbody></table>";
}
function renderModulo(tipo) {
const d = definiciones[tipo];
const panel = $("moduloOperativo");
panel.style.display = "block";
panel.innerHTML = '<div class="card"><div class="page-heading"><div><h2>' + d.titulo + "</h2><p>" + d.ayuda + "</p></div>" +
(tipo === "listas" ? '<button class="secondary-btn" onclick="abrirExportarLista()">Descargar lista</button>' : "") +
(d.soloLectura ? "" : '<button class="primary-btn" onclick="formRegistro(\'' + tipo + '\')">＋ Nuevo ' + d.singular + "</button>") + "</div>" +
'<div class="table-tools"><div class="search-box" style="flex:1;min-width:200px"><span>⌕</span><input id="filtro-' + tipo + '" placeholder="Buscar..." oninput="dibujarTabla(\'' + tipo + '\')"></div></div>' +
'<div class="table-wrap" id="tabla-' + tipo + '">Cargando...</div></div>';
cargarTabla(tipo);
}
async function cargarTabla(tipo) {
try {
const r = await apiOk("listarModuloForrajera", tokenSesion, definiciones[tipo].hoja);
datosTabla[tipo] = r.datos || [];
if (tipo === "productos") {
const s = await apiOk("listarModuloForrajera", tokenSesion, "Stock");
datosTabla.stockAll = s.datos || [];
}
dibujarTabla(tipo);
} catch (e) {
const caja = $("tabla-" + tipo);
if (caja) caja.textContent = e.message;
}
}
function dibujarTabla(tipo) {
const d = definiciones[tipo], caja = $("tabla-" + tipo);
if (!caja) return;
const q = ((($("filtro-" + tipo) || {}).value) || "").toLowerCase().trim();
const filas = (datosTabla[tipo] || []).filter(function(r) { return !q || Object.keys(r).map(function(k) { return r[k]; }).join(" ").toLowerCase().indexOf(q) >= 0; });
const editable = d.campos && !d.sinEdicion && !d.soloLectura;
const eliminable = esAdministrador() && ["productos","categorias","listas","usuarios","sucursales","clientes","proveedores"].indexOf(tipo) >= 0;
caja.innerHTML = tablaHTML(filas, d.cols, editable ? function(r) {
const editar = '<button onclick="formRegistro(\'' + tipo + "','" + escaparHTML(r[d.idKey]) + '\')">Editar</button>';
const indice = (datosTabla[tipo] || []).indexOf(r);
return editar + (eliminable ? ' <button onclick="confirmarEliminacion(\'' + tipo + '\',' + indice + ')">Eliminar</button>' : '');
} : null);
}
function confirmarEliminacion(tipo, indice) {
const d = definiciones[tipo], registro = (datosTabla[tipo] || [])[indice];
if (!d || !registro || !esAdministrador()) { mostrarAviso("No se encontró el registro o no tenés permiso.", "error"); return; }
const nombre = registro.nombre || registro.usuario || registro[d.idKey];
confirmarAccion("Eliminar " + d.singular, "¿Eliminar definitivamente «" + nombre + "»? Solo se permite si no tiene datos vinculados, incluidos los archivos históricos.", "Eliminar definitivamente", async function() {
const r = await apiOk("eliminarRegistroForrajera", tokenSesion, d.hoja, registro[d.idKey]);
mostrarAviso(r.mensaje);
await cargarTabla(tipo);
await cargarPanelInicial();
});
}
function formRegistro(tipo, id) {
const d = definiciones[tipo];
const actual = id ? (datosTabla[tipo] || []).find(function(r) { return String(r[d.idKey]) === String(id); }) : null;
const campos = d.campos(!!actual, actual);
campos.forEach(function(c) {
if (actual && actual[c.k] !== undefined && c.tipo !== "password") c.valor = actual[c.k];
if (c.tipo === "select" && actual && c.k !== "rol" && c.k !== "idSucursal") c.valor = actual[c.k] === undefined ? c.valor : actual[c.k];
});
if ((d.numericos || []).length) campos.forEach(function(c) { if (d.numericos.indexOf(c.k) >= 0) c.tipo = "number"; });
if (actual && (d.estadoKey || "activo") && d.cols.some(function(c) { return c[0] === (d.estadoKey || "activo"); })) {
campos.push({k:d.estadoKey || "activo", l:"Estado", tipo:"select", opciones:estadoOp, valor:esActivo(actual[d.estadoKey || "activo"]) ? "true" : "false"});
}
abrirFormulario({
titulo: (actual ? "Editar " : "Nuevo ") + d.singular,
subtitulo: "Completá los datos y guardá. Los campos con * son obligatorios.",
campos: campos,
ancho: true,
textoGuardar: actual ? "Guardar cambios" : "Guardar",
alMontar: d.alMontar,
onGuardar: async function(v) {
const obj = Object.assign({}, v);
if (actual) obj[d.idKey] = actual[d.idKey];
const r = d.guardar === "guardarRegistroForrajera"
? await apiOk(d.guardar, tokenSesion, d.hoja, obj)
: await apiOk(d.guardar, tokenSesion, obj);
mostrarAviso(r.mensaje || "Guardado.");
cargarTabla(tipo);
if (["productos","categorias","clientes","listas","proveedores","sucursales"].indexOf(tipo) >= 0) cargarPanelInicial();
}
});
}
/* ---------- Stock ---------- */
let stockSuc = "";
async function renderStock() {
const p = $("moduloOperativo");
p.style.display = "block";
p.innerHTML = '<div class="card">Cargando stock...</div>';
if (!esAdministrador() || !stockSuc) stockSuc = usuarioActual.idSucursal;
try {
const r = await apiOk("listarModuloForrajera", tokenSesion, "Stock");
const filas = (datosForrajera.productos || []).filter(function(x) { return esActivo(x.controlStock); }).map(function(prod) {
const s = (r.datos || []).find(function(z) { return String(z.idProducto) === String(prod.idProducto) && String(z.idSucursal) === String(stockSuc); });
return {idProducto:prod.idProducto, idSucursal:stockSuc, producto:prod.nombre, cantidad:s ? Number(s.cantidad) || 0 : 0, minimo:s ? Number(s.stockMinimo) || 0 : 0, unidad:prod.unidad || "", gas:prod.tipoProducto === "GAS", vacias:s ? Number(s.garrafasVacias) || 0 : 0};
}).sort(function(a, b) { return a.producto.localeCompare(b.producto); });
datosTabla.stock = filas;
const selector = esAdministrador() ? '<select onchange="stockSuc=this.value;renderStock()">' + opSucursalesTodas().map(function(o) { return '<option value="' + escaparHTML(o[0]) + '"' + (String(o[0]) === String(stockSuc) ? " selected" : "") + ">" + escaparHTML(o[1]) + "</option>"; }).join("") + "</select>" : "<b>" + escaparHTML(nombreSucursal(stockSuc)) + "</b>";
p.innerHTML = '<div class="card"><div class="page-heading"><div><h2>Control de stock</h2><p>Sucursal: ' + selector + ". Lo que no tiene stock asignado o enviado figura como sin stock.</p></div>" +
(esAdministrador() ? '<button class="primary-btn" onclick="formStock()">＋ Cargar / ajustar stock</button>' : "") + "</div>" +
'<div class="table-wrap">' + tablaHTML(filas, [
["producto","Producto"],
["cantidad","Cantidad",function(v, f) { return v <= 0 ? '<span class="muted">Sin stock</span>' : fmtCant(v) + " " + escaparHTML(f.unidad); }],
["minimo","Mínimo",function(v) { return fmtCant(v); }],
["vacias","Envases vacíos",function(v, f) { return f.gas ? fmtCant(v) : '<span class="muted">—</span>'; }],
["estado","Estado",function(v, f) { return f.cantidad <= 0 ? '<span class="badge off">Sin stock</span>' : f.cantidad <= f.minimo ? '<span class="badge off">Bajo</span>' : '<span class="badge">OK</span>'; }]
], esAdministrador() ? function(f, i) { return '<button onclick="formStock(' + i + ')">Ajustar</button>'; } : null) + "</div></div>" + await htmlEnvasesPrestados();
} catch (e) { p.innerHTML = '<div class="card">' + escaparHTML(e.message) + "</div>"; }
}
async function htmlEnvasesPrestados() {
const r = await apiOk("listarEnvasesPendientesForrajera", tokenSesion);
datosTabla.envases = r.datos || [];
if (!datosTabla.envases.length) return "";
return '<div class="card" style="margin-top:16px"><div class="page-heading"><div><h2>Envases prestados</h2><p>Garrafas vacías que los clientes todavía deben devolver.</p></div></div><div class="table-wrap">' +
tablaHTML(datosTabla.envases, [["nombreCliente","Cliente"],["producto","Producto"],["pendiente","Debe",function(v) { return fmtCant(v); }],["desde","Desde"]],
!esRepartidor() ? function(f, i) { return '<button onclick="formDevolverEnvase(' + i + ')">Devolvió</button>'; } : null) + "</div></div>";
}
function formDevolverEnvase(i) {
const e = datosTabla.envases[i];
abrirFormulario({
titulo: "Devolución de envases",
subtitulo: e.nombreCliente + " debe " + fmtCant(e.pendiente) + " envase(s) de " + e.producto + ".",
campos: [{k:"cantidad", l:"Envases que devuelve", tipo:"number", req:true, min:1, valor:e.pendiente}],
onGuardar: async function(v) {
const r = await apiOk("devolverEnvaseForrajera", tokenSesion, {idCliente:e.idCliente, idProducto:e.idProducto, cantidad:v.cantidad});
mostrarAviso(r.mensaje);
renderStock();
}
});
}
function formStock(indice) {
const fila = indice === undefined ? null : datosTabla.stock[indice];
abrirFormulario({
titulo: "Cargar / ajustar stock",
subtitulo: "Indicá la cantidad real que hay ahora. Queda registrado como un movimiento de ajuste.",
campos: [
{k:"idProducto", l:"Producto", tipo:"select", req:true, full:true, valor:fila ? fila.idProducto : "",
opciones:[["","Seleccionar..."]].concat((datosForrajera.productos || []).filter(function(x) { return esActivo(x.controlStock); }).map(function(x) { return [x.idProducto, x.nombre]; }))},
{k:"idSucursal", l:"Sucursal", tipo:"select", opciones:opSucursales(), valor:fila ? fila.idSucursal : usuarioActual.idSucursal},
{k:"cantidad", l:"Cantidad actual", tipo:"number", req:true, valor:fila && fila.cantidad !== null ? fila.cantidad : ""},
{k:"stockMinimo", l:"Stock mínimo (aviso)", tipo:"number", valor:fila ? fila.minimo : 0},
{k:"garrafasVacias", l:"Envases vacíos (solo gas)", tipo:"number", min:0, valor:fila && fila.gas ? fila.vacias : "", ayuda:"Dejalo vacío si no es gas o no querés tocarlo."}
],
ancho: true,
onGuardar: async function(v) {
const r = await apiOk("ajustarStockForrajera", tokenSesion, v);
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderStock();
}
});
}
/* ---------- Compras ---------- */
async function renderCompras() {
const p = $("moduloOperativo");
p.style.display = "block";
p.innerHTML = '<div class="card"><div class="page-heading"><div><h2>Compras a proveedores</h2><p>Al registrar una compra se actualiza el costo, el stock y (si querés) el precio de venta según el margen de cada producto.</p></div>' +
'<button class="primary-btn" onclick="formCompra()">＋ Nueva compra</button></div><div class="table-wrap" id="tabla-compras">Cargando...</div></div>';
try {
const r = await apiOk("listarModuloForrajera", tokenSesion, "Compras");
$("tabla-compras").innerHTML = tablaHTML(r.datos || [], [["fecha","Fecha"],["hora","Hora"],["proveedor","Proveedor"],["total","Total",fmtDinero],["idUsuario","Usuario"],["observaciones","Observaciones"]]);
} catch (e) { $("tabla-compras").textContent = e.message; }
}
function agregarLineaCompra() {
const fila = document.createElement("div");
fila.className = "line-row";
fila.innerHTML = '<select class="lc-prod"><option value="">Producto</option>' + (datosForrajera.productos || []).map(function(p) { return '<option value="' + escaparHTML(p.idProducto) + '">' + escaparHTML(p.nombre) + "</option>"; }).join("") + "</select>" +
'<input class="lc-cant" type="number" min="0" step="any" placeholder="Cantidad"><input class="lc-costo" type="number" min="0" step="any" placeholder="Costo unitario"><button class="remove-payment" type="button">×</button>';
fila.querySelector(".lc-prod").addEventListener("change", function() {
const prod = (datosForrajera.productos || []).find(function(x) { return String(x.idProducto) === this.value; }, this);
if (prod && prod.precioCompra && !fila.querySelector(".lc-costo").value) fila.querySelector(".lc-costo").value = prod.precioCompra;
totalCompra();
});
fila.querySelectorAll("input").forEach(function(i) { i.addEventListener("input", totalCompra); });
fila.querySelector("button").addEventListener("click", function() { fila.remove(); totalCompra(); });
$("lineasCompra").appendChild(fila);
}
function leerLineasCompra() {
return Array.from(document.querySelectorAll("#lineasCompra .line-row")).map(function(f) {
return {idProducto:f.querySelector(".lc-prod").value, cantidad:Number(f.querySelector(".lc-cant").value), costoUnitario:Number(f.querySelector(".lc-costo").value)};
});
}
function totalCompra() {
const t = leerLineasCompra().reduce(function(a, l) { return a + (l.cantidad > 0 && l.costoUnitario >= 0 ? l.cantidad * l.costoUnitario : 0); }, 0);
$("totalCompra").innerHTML = "Total de la compra: <b>" + formatearDinero(t) + "</b>";
}
function formCompra() {
if (!(datosForrajera.proveedores || []).length) { mostrarAviso("Primero cargá un proveedor en Administración → Proveedores.", "error"); return; }
abrirFormulario({
titulo: "Nueva compra",
subtitulo: "Elegí el proveedor y cargá los productos comprados.",
ancho: true,
campos: [
{k:"idProveedor", l:"Proveedor", tipo:"select", req:true, opciones:[["","Seleccionar..."]].concat(datosForrajera.proveedores.map(function(x) { return [x.idProveedor, x.nombre]; }))},
{k:"actualizarPrecio", l:"Actualizar precio de venta con el margen", tipo:"select", opciones:[["SI","Sí"],["NO","No"]], valor:"SI"},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
],
extra: '<div style="margin-top:14px"><label style="font-size:13px;font-weight:700">Productos comprados</label><div id="lineasCompra" style="margin-top:8px"></div>' +
'<button class="secondary-btn" type="button" onclick="agregarLineaCompra()">＋ Agregar producto</button><div class="form-note" id="totalCompra"></div></div>',
textoGuardar: "Registrar compra",
alMontar: function() { agregarLineaCompra(); totalCompra(); },
onGuardar: async function(v) {
const items = leerLineasCompra().filter(function(l) { return l.idProducto; });
if (!items.length) throw new Error("Agregá al menos un producto.");
if (items.some(function(l) { return !(l.cantidad > 0) || !(l.costoUnitario >= 0) || !isFinite(l.costoUnitario); })) throw new Error("Completá cantidad y costo en cada producto.");
const r = await apiOk("registrarCompraForrajera", tokenSesion, {idProveedor:v.idProveedor, actualizarPrecio:v.actualizarPrecio, observaciones:v.observaciones, items:items});
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderCompras();
}
});
}
/* ---------- Envíos entre sucursales ---------- */
let enviosCache = [];
async function renderEnvios() {
const p = $("moduloOperativo");
p.style.display = "block";
p.innerHTML = '<div class="card"><div class="page-heading"><div><h2>Envíos a sucursales</h2><p>La central envía mercadería: sale del stock de origen y entra al destino cuando la sucursal confirma la recepción.</p></div>' +
(esAdministrador() ? '<button class="primary-btn" onclick="formEnvio()">＋ Nuevo envío</button>' : "") + '</div>' + barraFechas("env", "dibujarEnvios()", "descargarEnvios()") + '<div class="table-wrap" id="tabla-envios">Cargando...</div></div>';
try {
const r = await apiOk("listarEnviosForrajera", tokenSesion);
enviosCache = r.datos || r.envios || [];
dibujarEnvios();
} catch (e) { $("tabla-envios").textContent = e.message; }
}
const COLS_ENVIOS = [
["numeroEnvio","Número"], ["fecha","Fecha"],
["idSucursalOrigen","Ruta",function(v, e) { return escaparHTML(nombreSucursal(e.idSucursalOrigen)) + " → " + escaparHTML(nombreSucursal(e.idSucursalDestino)); }],
["items","Productos",function(v) { return (v || []).map(function(i) { return escaparHTML(i.producto) + " (" + fmtCant(i.cantidad) + ")"; }).join(", "); }],
["estado","Estado",function(v) { return '<span class="badge' + (v === "EN_CAMINO" ? " off" : "") + '">' + escaparHTML(String(v).replace(/_/g, " ")) + "</span>"; }],
["idUsuario","Usuario"]
];
function descargarEnvios() {
descargarCSV("envios", [["numeroEnvio","Número"],["fecha","Fecha"],["origen","Origen"],["destino","Destino"],["productos","Productos"],["estado","Estado"],["idUsuario","Usuario"]],
filtrarPorFecha(enviosCache, "env").map(function(e) {
return Object.assign({}, e, {origen:nombreSucursal(e.idSucursalOrigen), destino:nombreSucursal(e.idSucursalDestino), productos:(e.items || []).map(function(i) { return i.producto + " (" + fmtCant(i.cantidad) + ")"; }).join(", ")});
}));
}
function dibujarEnvios() {
try {
$("tabla-envios").innerHTML = tablaHTML(filtrarPorFecha(enviosCache, "env"), COLS_ENVIOS, function(e) {
if (e.estado !== "EN_CAMINO") return "";
let b = "";
if (esAdministrador() || String(e.idSucursalDestino) === String(usuarioActual.idSucursal)) b += '<button onclick="formRecibirEnvio(\'' + escaparHTML(e.idEnvio) + '\')">Recibir</button>';
if (esAdministrador()) b += '<button onclick="cancelarEnvioUI(\'' + escaparHTML(e.idEnvio) + '\')">Cancelar</button>';
return b;
});
} catch (e) { $("tabla-envios").textContent = e.message; }
}
function leerLineasEnvio() {
return Array.from(document.querySelectorAll("#lineasEnvio .line-row")).map(function(f) {
return {idProducto:f.querySelector(".lc-prod").value, cantidad:Number(f.querySelector(".lc-cant").value)};
});
}
function agregarLineaEnvio() {
const fila = document.createElement("div");
fila.className = "line-row";
fila.innerHTML = '<select class="lc-prod"><option value="">Producto</option>' + (datosForrajera.productos || []).filter(function(x) { return esActivo(x.controlStock); }).map(function(p) { return '<option value="' + escaparHTML(p.idProducto) + '">' + escaparHTML(p.nombre) + "</option>"; }).join("") + "</select>" +
'<input class="lc-cant" type="number" min="0" step="any" placeholder="Cantidad"><button class="remove-payment" type="button">×</button>';
fila.querySelector("button").addEventListener("click", function() { fila.remove(); });
$("lineasEnvio").appendChild(fila);
}
function formEnvio() {
const otras = (datosForrajera.sucursales || []).filter(function(s) { return String(s.idSucursal) !== String(usuarioActual.idSucursal); });
if (!otras.length) { mostrarAviso("Necesitás al menos otra sucursal cargada para enviar mercadería.", "error"); return; }
abrirFormulario({
titulo: "Nuevo envío",
subtitulo: "Se descuenta del stock de origen ahora. El destino suma el stock al confirmar la recepción.",
ancho: true,
campos: [
{k:"idSucursalOrigen", l:"Origen", tipo:"select", opciones:opSucursales(), valor:usuarioActual.idSucursal},
{k:"idSucursalDestino", l:"Destino", tipo:"select", req:true, opciones:[["","Seleccionar..."]].concat(otras.map(function(s) { return [s.idSucursal, s.nombre]; }))},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
],
extra: '<div style="margin-top:14px"><label style="font-size:13px;font-weight:700">Productos a enviar</label><div id="lineasEnvio" style="margin-top:8px"></div><button class="secondary-btn" type="button" onclick="agregarLineaEnvio()">＋ Agregar producto</button></div>',
textoGuardar: "Enviar",
alMontar: agregarLineaEnvio,
onGuardar: async function(v) {
const items = leerLineasEnvio().filter(function(l) { return l.idProducto; });
if (!items.length) throw new Error("Agregá al menos un producto.");
if (items.some(function(l) { return !(l.cantidad > 0); })) throw new Error("Completá la cantidad en cada producto.");
const r = await apiOk("crearEnvioForrajera", tokenSesion, {idSucursalOrigen:v.idSucursalOrigen, idSucursalDestino:v.idSucursalDestino, observaciones:v.observaciones, items:items});
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderEnvios();
}
});
}
function formRecibirEnvio(idEnvio) {
const e = enviosCache.find(function(x) { return String(x.idEnvio) === String(idEnvio); });
if (!e) return;
abrirFormulario({
titulo: "Recibir envío " + e.numeroEnvio,
subtitulo: "Confirmá la cantidad que llegó de cada producto. Si difiere, queda registrada la diferencia.",
ancho: true,
campos: (e.items || []).map(function(i) {
return {k:"r_" + i.idProducto, l:i.producto + " (enviado: " + fmtCant(i.cantidad) + " " + (i.unidad || "") + ")", tipo:"number", valor:i.cantidad};
}).concat([{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}]),
textoGuardar: "Confirmar recepción",
onGuardar: async function(v) {
const items = {};
(e.items || []).forEach(function(i) { items[i.idProducto] = Number(v["r_" + i.idProducto]); });
const r = await apiOk("recibirEnvioForrajera", tokenSesion, {idEnvio:e.idEnvio, items:items, observaciones:v.observaciones});
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderEnvios();
}
});
}
function cancelarEnvioUI(idEnvio) {
confirmarAccion("Cancelar envío", "El stock vuelve a la sucursal de origen. ¿Continuar?", "Sí, cancelar envío", async function() {
const r = await apiOk("cancelarEnvioForrajera", tokenSesion, idEnvio);
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderEnvios();
});
}
/* ---------- Reparto ---------- */
let salidasCache = [];
async function renderReparto() {
const p = $("moduloOperativo");
p.style.display = "block";
p.innerHTML = '<div class="card"><div class="page-heading"><div><h2>Salidas de reparto</h2><p>La administradora asigna el stock con el que sale el repartidor. Al volver, el repartidor declara lo que trae; lo no devuelto queda registrado como vendido/entregado. Cada salida arranca de cero.</p></div>' +
(esAdministrador() ? '<button class="primary-btn" onclick="formSalidaReparto()">＋ Nueva salida</button>' : "") + '</div>' + barraFechas("rep", "dibujarReparto()", "descargarReparto()") + '<div class="table-wrap" id="tabla-reparto">Cargando...</div></div>';
try {
const r = await apiOk("listarSalidasRepartoForrajera", tokenSesion);
salidasCache = r.datos || [];
dibujarReparto();
} catch (e) { $("tabla-reparto").textContent = e.message; }
}
function descargarReparto() {
descargarCSV("salidas_reparto", [["numeroSalida","Número"],["fecha","Fecha"],["horaSalida","Salida"],["usuarioReparto","Repartidor"],["productos","Productos (salió → volvió)"],["estado","Estado"],["horaRetorno","Retorno"]],
filtrarPorFecha(salidasCache, "rep").map(function(s) {
return Object.assign({}, s, {productos:(s.items || []).map(function(i) { return i.producto + " (" + fmtCant(i.cantidadSalida) + (i.cantidadRetorno === "" ? "" : " → " + fmtCant(i.cantidadRetorno) + ", no volvió " + fmtCant(i.diferencia)) + ")"; }).join(", ")});
}));
}
function dibujarReparto() {
try {
$("tabla-reparto").innerHTML = tablaHTML(filtrarPorFecha(salidasCache, "rep"), [
["numeroSalida","Número"], ["fecha","Fecha"], ["horaSalida","Salida"], ["usuarioReparto","Repartidor"],
["items","Productos (salió → volvió)",function(v) { return (v || []).map(function(i) {
return escaparHTML(i.producto) + " (" + fmtCant(i.cantidadSalida) + (i.cantidadRetorno === "" ? "" : " → " + fmtCant(i.cantidadRetorno) + ", no volvió " + fmtCant(i.diferencia)) + ")"; }).join(", "); }],
["estado","Estado",function(v) { return '<span class="badge' + (v === "EN_RUTA" ? " off" : "") + '">' + escaparHTML(String(v).replace(/_/g, " ")) + "</span>"; }],
["totalVendido","Vendido",function(v, s) { return s.estado === "CERRADA" && v !== "" ? formatearDinero(v) : '<span class="muted">—</span>'; }],
["efectivoDeclarado","Efectivo entregado",function(v, s) {
if (s.estado !== "CERRADA" || v === "") return '<span class="muted">—</span>';
const d = Number(s.difEfectivo) || 0;
return formatearDinero(v) + '<br><small class="' + (d ? "" : "muted") + '">' + (d === 0 ? "Sin diferencia" : (d < 0 ? "Faltan " : "Sobran ") + formatearDinero(Math.abs(d))) + "</small>";
}],
], function(s) {
if (s.estado !== "EN_RUTA") return "";
if (!esAdministrador() && String(s.usuarioReparto) !== String(usuarioActual.usuario)) return "";
return '<button onclick="formRetornoReparto(\'' + escaparHTML(s.idSalida) + '\')">Declarar retorno</button>';
});
} catch (e) { $("tabla-reparto").textContent = e.message; }
}
function leerLineasSalida() {
return Array.from(document.querySelectorAll("#lineasSalida .line-row")).map(function(f) {
return {idProducto:f.querySelector(".lc-prod").value, cantidad:Number(f.querySelector(".lc-cant").value)};
});
}
function agregarLineaSalida() {
const fila = document.createElement("div");
fila.className = "line-row";
fila.innerHTML = '<select class="lc-prod"><option value="">Producto</option>' + (datosForrajera.productos || []).filter(function(x) { return esActivo(x.controlStock); }).map(function(p) { return '<option value="' + escaparHTML(p.idProducto) + '">' + escaparHTML(p.nombre) + "</option>"; }).join("") + "</select>" +
'<input class="lc-cant" type="number" min="0" step="any" placeholder="Cantidad"><button class="remove-payment" type="button">×</button>';
fila.querySelector("button").addEventListener("click", function() { fila.remove(); });
$("lineasSalida").appendChild(fila);
}
async function formSalidaReparto() {
let reps = [];
try { reps = (await apiOk("listarRepartidoresForrajera", tokenSesion)).datos || []; } catch (e) { mostrarAviso(e.message, "error"); return; }
if (!reps.length) { mostrarAviso("Primero creá un usuario con rol REPARTO en Usuarios.", "error"); return; }
abrirFormulario({
titulo: "Nueva salida de reparto",
subtitulo: "Se descuenta del stock de la sucursal ahora. Al volver, el repartidor declara lo que trae.",
ancho: true,
campos: [
{k:"usuarioReparto", l:"Repartidor", tipo:"select", req:true, opciones:reps.map(function(x) { return [x.usuario, x.nombre || x.usuario]; })},
{k:"observaciones", l:"Observaciones (ruta, vehículo)", tipo:"textarea", full:true}
],
extra: '<div style="margin-top:14px"><label style="font-size:13px;font-weight:700">Stock que se lleva</label><div id="lineasSalida" style="margin-top:8px"></div><button class="secondary-btn" type="button" onclick="agregarLineaSalida()">＋ Agregar producto</button></div>',
textoGuardar: "Registrar salida",
alMontar: agregarLineaSalida,
onGuardar: async function(v) {
const items = leerLineasSalida().filter(function(l) { return l.idProducto; });
if (!items.length) throw new Error("Agregá al menos un producto.");
if (items.some(function(l) { return !(l.cantidad > 0); })) throw new Error("Completá la cantidad en cada producto.");
const r = await apiOk("crearSalidaRepartoForrajera", tokenSesion, {usuarioReparto:v.usuarioReparto, observaciones:v.observaciones, items:items});
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderReparto();
}
});
}
function formRetornoReparto(idSalida) {
const s = salidasCache.find(function(x) { return String(x.idSalida) === String(idSalida); });
if (!s) return;
const infoAdmin = esAdministrador() && s.totalVendido !== undefined
? '<div class="form-note">Vendido/entregado: <b>' + formatearDinero(s.totalVendido) + "</b> · Efectivo a rendir: <b>" + formatearDinero(s.efectivoEsperado) + "</b> · Transferencias/otros: <b>" + formatearDinero(s.otrosMedios) + "</b></div>" : "";
abrirFormulario({
titulo: "Declarar retorno " + s.numeroSalida,
subtitulo: "Contá lo que te queda de cada producto (0 si vendiste todo) y el efectivo que entregás. Las ventas y entregas que cargaste ya se descontaron.",
ancho: true,
campos: (s.items || []).map(function(i) {
return {k:"r_" + i.idProducto, l:i.producto + " (salió: " + fmtCant(i.cantidadSalida) + " " + (i.unidad || "") + ")", tipo:"number", req:true};
}).concat([
{k:"efectivoDeclarado", l:"Efectivo que entrega ($)", tipo:"number", req:true, min:0, ayuda:"Solo el efectivo. Transferencias y tarjetas no se cuentan."},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
]),
extra: infoAdmin,
textoGuardar: "Confirmar retorno",
onGuardar: async function(v) {
const items = {};
(s.items || []).forEach(function(i) { items[i.idProducto] = v["r_" + i.idProducto]; });
const r = await apiOk("cerrarSalidaRepartoForrajera", tokenSesion, {idSalida:s.idSalida, items:items, efectivoDeclarado:v.efectivoDeclarado, observaciones:v.observaciones});
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderReparto();
}
});
}
/* ---------- Facturación ---------- */
let ventasFactCache = [];
async function renderFacturacion() {
const p = $("moduloOperativo");
p.style.display = "block";
p.innerHTML = '<div class="card"><div class="page-heading"><div><h2>Facturación ARCA</h2><p>Emití factura de una venta ya registrada. El ticket común se imprime desde Ventas.</p></div></div><div class="table-wrap" id="tabla-fact">Cargando...</div></div>';
try {
const r = await apiOk("listarVentasFacturacionForrajera", tokenSesion);
ventasFactCache = r.datos || [];
const activa = r.emisionActiva;
$("tabla-fact").innerHTML = (activa ? "" : '<p class="muted">La emisión está desactivada. La administradora la activa en Configuración → ARCA.</p>') + tablaHTML(ventasFactCache, [
["numeroVenta","Venta"], ["fecha","Fecha"], ["hora","Hora"], ["nombreCliente","Cliente"], ["total","Total",fmtDinero],
["comprobante","Factura",function(v, f) { return v ? escaparHTML(v) + '<br><small>CAE ' + escaparHTML(f.cae) + "</small>" : '<span class="muted">Sin facturar</span>'; }]
], function(v) { return !v.comprobante && activa ? '<button onclick="formFactura(\'' + escaparHTML(v.idVenta) + '\')">Facturar</button>' : ""; });
} catch (e) { $("tabla-fact").textContent = e.message; }
}
function formFactura(idVenta) {
const v = ventasFactCache.find(function(x) { return String(x.idVenta) === String(idVenta); });
if (!v) return;
abrirFormulario({
titulo: "Facturar venta " + v.numeroVenta,
subtitulo: "Total " + formatearDinero(v.total) + ". Consumidor final no necesita documento.",
campos: [
{k:"tipoComprobante", l:"Tipo de comprobante", tipo:"select", opciones:[["FACTURA B","Factura B"],["FACTURA A","Factura A (requiere CUIT)"],["FACTURA C","Factura C"]], valor:"FACTURA B"},
{k:"docTipo", l:"Documento del cliente", tipo:"select", opciones:[["99","Consumidor final"],["96","DNI"],["80","CUIT"],["86","CUIL"]], valor:"99"},
{k:"docNro", l:"Número de documento", tipo:"text"}
],
textoGuardar: "Emitir factura",
onGuardar: async function(f) {
const r = await apiOk("emitirFacturaForrajera", tokenSesion, {idVenta:v.idVenta, tipoComprobante:f.tipoComprobante, docTipo:f.docTipo, docNro:f.docNro});
mostrarAviso(r.mensaje);
renderFacturacion();
}
});
}
/* ---------- Registros descargables ---------- */
const REG_DEF = {
movimientos: {titulo:"Movimientos de sucursal", tipo:"MOVIMIENTOS", archivo:"movimientos",
cols:[["fecha","Fecha"],["hora","Hora"],["idSucursal","Sucursal",function(v) { return escaparHTML(nombreSucursal(v)); }],["idProducto","Producto",function(v) { const p = (datosForrajera.productos || []).find(function(x) { return x.idProducto === v; }); return escaparHTML(p ? p.nombre : v); }],["tipoMovimiento","Tipo"],["cantidadAnterior","Antes"],["cantidadMovimiento","Movimiento"],["cantidadNueva","Después"],["referencia","Referencia"],["idUsuario","Usuario"]]},
ventas: {titulo:"Lista de ventas", tipo:"VENTAS", archivo:"ventas",
cols:[["fecha","Fecha"],["hora","Hora"],["numeroVenta","Venta"],["idSucursal","Sucursal",function(v) { return escaparHTML(nombreSucursal(v)); }],["nombreCliente","Cliente"],["subtotal","Subtotal",fmtDinero],["descuento","Desc.",fmtDinero],["total","Total",fmtDinero],["estado","Estado"],["idUsuario","Usuario"]]},
productos: {titulo:"Productos vendidos", tipo:"PRODUCTOS", archivo:"productos_vendidos",
cols:[["producto","Producto"],["cantidad","Cantidad vendida"],["importe","Importe",fmtDinero]]}
};
let regActual = "ventas";
function renderRegistro(clave) {
regActual = clave;
const d = REG_DEF[clave], hoy = hoyISO();
const p = $("moduloOperativo");
p.style.display = "block";
p.innerHTML = '<div class="card"><div class="page-heading"><div><h2>' + d.titulo + '</h2><p>Elegí el período' + (esAdministrador() ? " y la sucursal" : "") + ", y descargá el listado en CSV (se abre en Excel).</p></div></div>" +
'<div class="table-tools">' + (esAdministrador() ? '<select id="regSuc"><option value="">Todas las sucursales</option>' + opSucursalesTodas().map(function(o) { return '<option value="' + escaparHTML(o[0]) + '">' + escaparHTML(o[1]) + "</option>"; }).join("") + "</select>" : "") +
'<label class="tt-campo"><span>Desde</span><input type="date" id="regDesde" value="' + hoy.slice(0, 8) + '01"></label><label class="tt-campo"><span>Hasta</span><input type="date" id="regHasta" value="' + hoy + '"></label>' +
'<button class="secondary-btn" style="height:40px" onclick="cargarRegistro()">Ver</button><button class="tt-btn" onclick="descargarRegistro()">⬇ Descargar Excel</button></div><div class="table-wrap" id="tablaRegistro">Cargando...</div></div>';
cargarRegistro();
}
async function cargarRegistro() {
const d = REG_DEF[regActual], caja = $("tablaRegistro");
caja.textContent = "Cargando...";
try {
const r = await apiOk("listadoReporteForrajera", tokenSesion, {tipo:d.tipo, idSucursal:esAdministrador() ? $("regSuc").value : "", desde:$("regDesde").value, hasta:$("regHasta").value});
datosTabla.registro = r.datos || [];
caja.innerHTML = tablaHTML(datosTabla.registro, d.cols, regActual === "ventas" && esAdministrador() ? function(v) {
return '<button onclick="anularVentaUI(\'' + escaparHTML(v.idVenta) + '\',\'' + escaparHTML(v.numeroVenta) + '\')">Anular</button>';
} : null);
} catch (e) { caja.textContent = e.message; }
}
function anularVentaUI(idVenta, numero) {
abrirFormulario({
titulo: "Anular venta " + numero,
subtitulo: "Se devuelve el stock y se descuenta de la caja. Solo se puede si la caja sigue abierta y no tiene factura emitida.",
campos: [{k:"motivo", l:"Motivo de la anulación", req:true}],
textoGuardar: "Anular venta",
onGuardar: async function(v) {
const r = await apiOk("anularVentaForrajera", tokenSesion, {idVenta:idVenta, motivo:v.motivo});
mostrarAviso(r.mensaje || "Venta anulada.");
cargarRegistro();
cargarPanelInicial();
}
});
}
/* ---------- Reportes ---------- */
async function renderReportes() {
const p = $("moduloOperativo"), hoy = hoyISO();
p.style.display = "block";
p.innerHTML = '<div class="card"><div class="page-heading"><div><h2>Reportes</h2><p>Resumen de ventas por sucursal y alertas del período.</p></div></div>' + barraFechas("rpt", "cargarReportes()", "descargarReporte()") + '<div id="rptDatos">Cargando...</div></div>';
cargarReportes();
}
let reporteActual = null;
async function cargarReportes() {
const caja = $("rptDatos");
caja.textContent = "Cargando...";
try {
const r = await apiOk("reporteAdminForrajera", tokenSesion, {desde:$("rptDesde").value, hasta:$("rptHasta").value});
reporteActual = r;
const totalGeneral = r.sucursales.reduce(function(a, s) { return a + s.total; }, 0);
const cantidad = r.sucursales.reduce(function(a, s) { return a + s.ventas; }, 0);
caja.innerHTML = '<div class="stats-strip"><div class="stat-card"><div class="stat-label">Total vendido</div><div class="stat-value">' + formatearDinero(totalGeneral) + '</div></div>' +
'<div class="stat-card"><div class="stat-label">Ventas</div><div class="stat-value">' + cantidad + "</div></div></div>" +
"<h3>Ventas por sucursal</h3>" + tablaHTML(r.sucursales, [["sucursal","Sucursal"],["ventas","Ventas"],["total","Total",fmtDinero],["efectivo","Efectivo",fmtDinero],["transferencia","Transferencia",fmtDinero],["tarjeta","Tarjeta",fmtDinero],["otros","Otros",fmtDinero]]) +
"<h3>Arqueos con diferencia</h3>" + (r.arqueosConDiferencia.length ? tablaHTML(r.arqueosConDiferencia, [["fecha","Fecha"],["hora","Hora"],["sucursal","Sucursal",function(v) { return escaparHTML(nombreSucursal(v)); }],["usuario","Usuario"],["tipo","Tipo"],["esperado","Esperado",fmtDinero],["contado","Contado",fmtDinero],["diferencia","Diferencia",fmtDinero]]) : '<p class="muted">Sin diferencias en el período.</p>') +
"<h3>Mercadería de reparto no devuelta</h3>" + (r.repartoNoDevuelto.length ? tablaHTML(r.repartoNoDevuelto, [["numero","Salida"],["repartidor","Repartidor"],["producto","Producto"],["salio","Salió"],["volvio","Volvió"],["noVolvio","No volvió"]]) : '<p class="muted">Todo lo que salió volvió o se registró.</p>') +
"<h3>Stock bajo</h3>" + (r.stockBajo.length ? tablaHTML(r.stockBajo, [["producto","Producto"],["sucursal","Sucursal",function(v) { return escaparHTML(nombreSucursal(v)); }],["cantidad","Cantidad"],["minimo","Mínimo"]]) : '<p class="muted">Ningún producto bajo el mínimo.</p>');
} catch (e) { caja.textContent = e.message; }
}
function descargarReporte() {
if (!reporteActual) return;
descargarCSV("reporte_ventas", [["sucursal","Sucursal"],["ventas","Ventas"],["total","Total"],["efectivo","Efectivo"],["transferencia","Transferencia"],["tarjeta","Tarjeta"],["otros","Otros"]], reporteActual.sucursales);
}
function descargarRegistro() {
const d = REG_DEF[regActual];
descargarCSV(d.archivo, d.cols.map(function(c) { return c; }), (datosTabla.registro || []).map(function(f) {
return Object.assign({}, f, {idSucursal:nombreSucursal(f.idSucursal)});
}));
}
function barraFechas(pre, alVer, alDescargar) {
const hoy = hoyISO();
return '<div class="table-tools"><label class="tt-campo"><span>Desde</span><input type="date" id="' + pre + 'Desde" value="' + hoy.slice(0, 8) + '01" onchange="' + alVer + '"></label>' +
'<label class="tt-campo"><span>Hasta</span><input type="date" id="' + pre + 'Hasta" value="' + hoy + '" onchange="' + alVer + '"></label>' +
'<button class="tt-btn" onclick="' + alDescargar + '">⬇ Descargar Excel</button></div>';
}
function filtrarPorFecha(filas, pre) {
const d = $(pre + "Desde").value, h = $(pre + "Hasta").value;
return filas.filter(function(r) { const f = String(r.fecha || "").slice(0, 10); return (!d || f >= d) && (!h || f <= h); });
}
function descargarCSV(archivo, cols, filas) {
if (!filas.length) { mostrarAviso("No hay datos para descargar.", "error"); return; }
const esc = function(v) { v = v === undefined || v === null ? "" : String(v); return /[";\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const lineas = [cols.map(function(c) { return esc(c[1]); }).join(";")].concat(filas.map(function(f) {
return cols.map(function(c) { return esc(f[c[0]]); }).join(";");
}));
const blob = new Blob(["\ufeff" + lineas.join("\r\n")], {type:"text/csv;charset=utf-8"});
const a = document.createElement("a");
a.href = URL.createObjectURL(blob);
a.download = archivo + "_" + hoyISO() + ".csv";
document.body.appendChild(a);
a.click();
setTimeout(function() { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
/* ---------- Pedidos ---------- */
let pedidosCache = [];
const ESTADO_PEDIDO = {PENDIENTE:"", ASIGNADO:"", ENTREGADO:"", CANCELADO:" off"};
async function renderPedidos() {
const p = $("moduloOperativo");
p.style.display = "block";
p.innerHTML = '<div class="card"><div class="page-heading"><div><h2>Pedidos</h2><p>Cargá pedidos de clientes, asignalos a un repartidor, cobralos en la entrega y generá el ticket o la factura ARCA.</p></div>' +
(String(usuarioActual.rol).toUpperCase() === "REPARTO" ? "" : '<button class="primary-btn" onclick="formPedido()">＋ Nuevo pedido</button>') + '</div><div class="table-wrap" id="tabla-pedidos">Cargando...</div></div>';
try {
const r = await apiOk("listarPedidosForrajera", tokenSesion);
pedidosCache = r.datos || [];
$("tabla-pedidos").innerHTML = tablaHTML(pedidosCache, [
["numeroPedido","Pedido"], ["fecha","Fecha"], ["nombreCliente","Cliente"], ["direccion","Dirección"], ["fechaEntrega","Entrega"],
["items","Productos",function(v) { return (v || []).map(function(i) { return escaparHTML(i.producto) + " (" + fmtCant(i.cantidad) + ")"; }).join(", "); }],
["total","Total",fmtDinero],
["estado","Estado",function(v) { return '<span class="badge' + (ESTADO_PEDIDO[v] || "") + '">' + escaparHTML(v) + "</span>"; }],
["usuarioReparto","Repartidor"]
], function(x) {
const id = escaparHTML(x.idPedido);
let b = '<button onclick="ticketPedido(\'' + id + '\')">Ticket</button>';
if (esAdministrador() && (x.estado === "PENDIENTE" || x.estado === "ASIGNADO")) b += '<button onclick="formAsignarPedido(\'' + id + '\')">Asignar</button>';
if (x.estado === "ASIGNADO") b += '<button onclick="formEntregarPedido(\'' + id + '\')">Entregar y cobrar</button>';
if (x.estado === "PENDIENTE" || x.estado === "ASIGNADO") b += '<button onclick="formCancelarPedido(\'' + id + '\')">Cancelar</button>';
if (x.estado === "ENTREGADO" && x.idVenta) b += '<button onclick="facturarPedido(\'' + id + '\')">Factura ARCA</button>';
return b;
});
} catch (e) { $("tabla-pedidos").textContent = e.message; }
}
function pedidoPorId(id) { return pedidosCache.find(function(x) { return String(x.idPedido) === String(id); }); }
function ticketPedido(id) {
const x = pedidoPorId(id);
if (!x) return;
imprimirTicketVenta({etiqueta:"Pedido", numero:x.numeroPedido, cliente:x.nombreCliente, direccion:x.direccion, fecha:String(x.fecha), hora:String(x.hora), subtotal:x.total, descuento:0, total:x.total, pagos:[],
items:(x.items || []).map(function(i) { return {nombre:i.producto, cantidad:i.cantidad, unidad:i.unidad, precio:i.precioUnitario, subtotal:i.subtotal}; })});
}
function facturarPedido(id) {
const x = pedidoPorId(id);
if (!x) return;
ventasFactCache = [{idVenta:x.idVenta, numeroVenta:x.numeroPedido, total:x.total}];
formFactura(x.idVenta);
}
function agregarLineaPedido() {
const fila = document.createElement("div");
fila.className = "line-row";
fila.innerHTML = '<select class="lc-prod"><option value="">Producto</option>' + (datosForrajera.productos || []).map(function(p) { return '<option value="' + escaparHTML(p.idProducto) + '">' + escaparHTML(p.nombre) + " — " + formatearDinero(p.precioVenta) + "</option>"; }).join("") + "</select>" +
'<input class="lc-cant" type="number" min="0" step="any" placeholder="Cantidad"><button class="remove-payment" type="button">×</button>';
fila.querySelector("button").addEventListener("click", function() { fila.remove(); });
$("lineasPedido").appendChild(fila);
}
function formPedido() {
abrirFormulario({
titulo: "Nuevo pedido",
subtitulo: "El precio se toma de la lista de precios del cliente.",
ancho: true,
campos: [
{k:"idCliente", l:"Cliente registrado", tipo:"select", opciones:[["","Otro / no registrado"]].concat((datosForrajera.clientes || []).map(function(c) { return [c.idCliente, c.nombre]; }))},
{k:"nombreCliente", l:"Nombre (si no está registrado)"},
{k:"telefono", l:"Teléfono"},
{k:"direccion", l:"Dirección de entrega", full:true},
{k:"fechaEntrega", l:"Fecha de entrega", placeholder:"AAAA-MM-DD"},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
],
extra: '<div style="margin-top:14px"><label style="font-size:13px;font-weight:700">Productos</label><div id="lineasPedido" style="margin-top:8px"></div><button class="secondary-btn" type="button" onclick="agregarLineaPedido()">＋ Agregar producto</button></div>',
alMontar: function() {
agregarLineaPedido();
$("f_idCliente").addEventListener("change", function() {
const c = (datosForrajera.clientes || []).find(function(z) { return String(z.idCliente) === this.value; }, this);
if (c) { $("f_direccion").value = c.direccion || ""; $("f_telefono").value = c.telefono || ""; }
});
},
textoGuardar: "Guardar pedido",
onGuardar: async function(v) {
const items = Array.from(document.querySelectorAll("#lineasPedido .line-row")).map(function(f) {
return {idProducto:f.querySelector(".lc-prod").value, cantidad:Number(f.querySelector(".lc-cant").value)};
}).filter(function(l) { return l.idProducto; });
if (!items.length || items.some(function(l) { return !(l.cantidad > 0); })) throw new Error("Agregá productos con cantidad.");
const r = await apiOk("crearPedidoForrajera", tokenSesion, Object.assign({}, v, {items:items}));
mostrarAviso(r.mensaje);
renderPedidos();
}
});
}
async function formAsignarPedido(id) {
const x = pedidoPorId(id);
try {
const u = await apiOk("listarModuloForrajera", tokenSesion, "Usuarios");
const reps = (u.datos || []).filter(function(z) { return String(z.rol).toUpperCase() === "REPARTO" && esActivo(z.activo); });
if (!reps.length) { mostrarAviso("No hay usuarios con rol Reparto.", "error"); return; }
abrirFormulario({
titulo: "Asignar pedido " + x.numeroPedido,
campos: [{k:"usuarioReparto", l:"Repartidor", tipo:"select", opciones:reps.map(function(z) { return [z.usuario, z.nombre || z.usuario]; }), valor:x.usuarioReparto}],
textoGuardar: "Asignar",
onGuardar: async function(v) {
const r = await apiOk("asignarPedidoForrajera", tokenSesion, {idPedido:id, usuarioReparto:v.usuarioReparto});
mostrarAviso(r.mensaje);
renderPedidos();
}
});
} catch (e) { mostrarAviso(e.message, "error"); }
}
function formEntregarPedido(id) {
const x = pedidoPorId(id);
abrirFormulario({
titulo: "Entregar " + x.numeroPedido,
subtitulo: "Total a cobrar: " + formatearDinero(x.total) + ". Se registra la venta y se descuenta el stock.",
campos: [
{k:"medio", l:"Medio de pago", tipo:"select", opciones:MEDIOS_OP, valor:"EFECTIVO"},
{k:"referencia", l:"Referencia (opcional)"},
{k:"observaciones", l:"Observaciones", tipo:"textarea", full:true}
],
textoGuardar: "Confirmar entrega",
onGuardar: async function(v) {
const r = await apiOk("entregarPedidoForrajera", tokenSesion, {idPedido:id, pagos:[{medio:v.medio, importe:Number(x.total), referencia:v.referencia}], observaciones:v.observaciones});
mostrarAviso(r.mensaje);
await cargarPanelInicial();
renderPedidos();
}
});
}
function formCancelarPedido(id) {
const x = pedidoPorId(id);
abrirFormulario({
titulo: "Cancelar " + x.numeroPedido,
campos: [{k:"motivo", l:"Motivo", req:true, full:true}],
textoGuardar: "Cancelar pedido",
onGuardar: async function(v) {
const r = await apiOk("cancelarPedidoForrajera", tokenSesion, {idPedido:id, motivo:v.motivo});
mostrarAviso(r.mensaje);
renderPedidos();
}
});
}
/* ---------- Configuración ARCA ---------- */
async function renderConfiguracion() {
const p = $("configuracionOperativa");
p.innerHTML = '<div class="card"><h2>Datos de facturación ARCA</h2><p class="muted">Podés guardar los datos ahora y completar certificados cuando los tengas. Guardarlos no habilita la emisión fiscal.</p>' +
'<div class="field"><label>CUIT</label><input id="arcaCuit" placeholder="30-12345678-9"></div>' +
'<div class="field"><label>Punto de venta</label><input id="arcaPto" type="number" placeholder="1"></div>' +
'<div class="field"><label>Ambiente</label><select id="arcaAmb"><option value="HOMOLOGACION">Prueba / homologación</option><option value="PRODUCCION">Producción</option></select></div>' +
'<div class="field"><label>Certificado digital (referencia)</label><input id="arcaCert" placeholder="Pendiente de configurar"></div>' +
'<div class="field"><label>Tipo de comprobante por defecto</label><select id="arcaTipo"><option value="FACTURA B">Factura B</option><option value="FACTURA A">Factura A</option><option value="FACTURA C">Factura C</option></select></div>' +
'<div class="field"><label>Condición frente al IVA del negocio</label><input id="arcaIvaCond" placeholder="Responsable Inscripto / Monotributo"></div>' +
'<div class="field"><label>Alícuota de IVA (%)</label><input id="arcaIva" type="number" placeholder="21"></div>' +
'<div class="field"><label>Dirección del servidor de facturación (https://...)</label><input id="arcaUrl" placeholder="https://facturacion.midominio.com/emitir"></div>' +
'<div class="field"><label>Clave del servidor de facturación</label><input id="arcaClave" type="password" placeholder="Dejar vacío para no cambiarla" autocomplete="off"></div>' +
'<div class="field"><label>Emisión de facturas</label><select id="arcaActiva"><option value="NO">Desactivada</option><option value="SI">Activada</option></select></div>' +
'<p class="muted small">El certificado y la clave privada viven solo en el servidor de facturación. Acá se guarda la clave de acceso a ese servidor, y no se vuelve a mostrar.</p>' +
'<p class="muted small">La clave privada nunca se guarda en la planilla.</p>' +
'<button class="primary-btn" onclick="guardarArcaUI()">Guardar configuración</button></div>';
try {
const r = await apiOk("listarModuloForrajera", tokenSesion, "ConfiguracionARCA");
const mapa = {};
(r.datos || []).forEach(function(x) { mapa[x.clave] = x.valor; });
if (mapa.CUIT) $("arcaCuit").value = mapa.CUIT;
if (mapa.PUNTO_VENTA) $("arcaPto").value = mapa.PUNTO_VENTA;
if (mapa.AMBIENTE) $("arcaAmb").value = mapa.AMBIENTE;
if (mapa.CERTIFICADO) $("arcaCert").value = mapa.CERTIFICADO;
if (mapa.TIPO_COMPROBANTE) $("arcaTipo").value = mapa.TIPO_COMPROBANTE;
if (mapa.CONDICION_IVA) $("arcaIvaCond").value = mapa.CONDICION_IVA;
if (mapa.IVA_ALICUOTA) $("arcaIva").value = mapa.IVA_ALICUOTA;
if (mapa.SERVIDOR_URL) $("arcaUrl").value = mapa.SERVIDOR_URL;
if (mapa.EMISION_ACTIVA) $("arcaActiva").value = mapa.EMISION_ACTIVA;
} catch (e) { mostrarAviso(e.message, "error"); }
}
async function guardarArcaUI() {
try {
const r = await apiOk("guardarConfiguracionArca", tokenSesion, {CUIT:$("arcaCuit").value, PUNTO_VENTA:$("arcaPto").value, AMBIENTE:$("arcaAmb").value, CERTIFICADO:$("arcaCert").value, TIPO_COMPROBANTE:$("arcaTipo").value, CONDICION_IVA:$("arcaIvaCond").value, IVA_ALICUOTA:$("arcaIva").value, SERVIDOR_URL:$("arcaUrl").value, SERVIDOR_CLAVE:$("arcaClave").value, EMISION_ACTIVA:$("arcaActiva").value});
$("arcaClave").value = "";
mostrarAviso(r.mensaje);
} catch (e) { mostrarAviso(e.message, "error"); }
}
/* ---------- Arranque ---------- */
$("categoryPanel").addEventListener("click", function(e) {
const b = e.target.closest(".category-chip");
if (!b) return;
categoriaActual = b.dataset.cat;
renderCategorias();
filtrarProductos();
});
$("productGrid").addEventListener("click", function(e) {
const b = e.target.closest(".add-product");
if (b && !b.disabled) elegirProducto(b.dataset.id);
});
window.addEventListener("load", async function() {
  dibujarCarrito();
  renderCategorias();
  sessionStorage.removeItem("forrajera_token");
  if (!supabaseClient) {
    $("loginMessage").textContent = "No se pudo cargar el servicio de acceso. Recargá la página.";
    return;
  }
  try {
    const resultado = await supabaseClient.auth.getSession();
    if (resultado.error) throw resultado.error;
    if (resultado.data.session) mostrarSesionPreparacion();
  } catch (error) {
    $("loginMessage").textContent = "No se pudo recuperar la sesión. Intentá ingresar nuevamente.";
  }
});
