// O MOTOR: lê a configuração, desenha o chat e o painel. Normalmente não precisa mexer aqui.

const $ = (id) => document.getElementById(id);
const IDIOMAS = ["es", "ca", "pt", "en"];
const TIPOS = ["dental", "estetica", "fisio"];

// ---------- Configuração: config.js + URL ----------

const clinica = { ...CONFIG.clinica };
let idioma = CONFIG.idioma;
let idiomaPanel = CONFIG.idiomaPanel;
const oferta = { ...CONFIG.oferta };
let modoCliente = false; // link enviado à clínica: esconde "Personalizar"

function leerURL() {
  const url = new URLSearchParams(location.search);
  const texto = (clave) => (url.get(clave) || "").trim();
  const uno = (clave, lista, defecto) => (lista.includes(texto(clave)) ? texto(clave) : defecto);

  clinica.nombre = texto("clinica").slice(0, 40) || clinica.nombre;
  clinica.tipo = uno("tipo", TIPOS, clinica.tipo);
  clinica.telefono = texto("tel").slice(0, 20) || clinica.telefono;
  const color = texto("color").replace("#", "");
  if (/^[0-9a-f]{6}$/i.test(color)) clinica.color = color;
  if (texto("senal")) clinica.senal = !["no", "0", "false"].includes(texto("senal").toLowerCase());
  if (Number(texto("importe")) > 0) clinica.importe = Number(texto("importe"));
  if (["no", "0"].includes(texto("precio").toLowerCase())) oferta.mostrarPrecio = false;
  else if (Number(texto("precio")) > 0) Object.assign(oferta, { precio: Number(texto("precio")), mostrarPrecio: true });
  modoCliente = texto("cliente") === "si";
  idioma = uno("idioma", IDIOMAS, idioma);
  idiomaPanel = uno("panel", IDIOMAS, idiomaPanel);
}

function enlacePersonalizado() {
  const datos = new URLSearchParams({
    clinica: clinica.nombre,
    tipo: clinica.tipo,
    color: clinica.color,
    tel: clinica.telefono,
    senal: clinica.senal ? "si" : "no",
    importe: clinica.importe,
    idioma,
    panel: idiomaPanel,
    precio: oferta.mostrarPrecio ? oferta.precio : "no",
    cliente: "si",
  });
  return location.href.split(/[?#]/)[0] + "?" + datos;
}

// ---------- Datas ----------

// A conversa é no próximo sábado, para os horários oferecidos nunca ficarem no passado.
const sabado = new Date();
sabado.setHours(12, 0, 0, 0);
sabado.setDate(sabado.getDate() + ((6 - sabado.getDay() + 7) % 7));

function fecha(enDias, opciones, lengua) {
  const dia = new Date(sabado);
  dia.setDate(dia.getDate() + enDias);
  const texto = dia.toLocaleDateString(TEXTOS[lengua].formatoFecha, opciones);
  return lengua === "pt" ? texto : texto.replace(",", "");
}

const FECHA_LARGA = { weekday: "long", day: "numeric", month: "long" };

function horaMasMinutos(hora, minutos) {
  const [h, m] = hora.split(":").map(Number);
  const total = h * 60 + m + minutos;
  return String(Math.floor(total / 60) % 24).padStart(2, "0") + ":" + String(total % 60).padStart(2, "0");
}

// ---------- Textos ----------

// Preenche {clinica}, {dia}, etc. A tradução é feita ao desenhar: por isso
// trocar de idioma traduz também o que já foi dito.
function rellenar(plantilla, datos = {}, lengua = idioma) {
  const t = TEXTOS[lengua];
  const valores = {
    clinica: clinica.nombre,
    tel: clinica.telefono,
    importe: clinica.importe,
    servicio: t.servicio[clinica.tipo],
    servicioCorto: t.servicioCorto[clinica.tipo],
    ahora: fecha(0, { weekday: "long" }, lengua) + " " + CONFIG.horaInicio,
    nombre: datos.nombre,
    nombreCorto: datos.nombre?.split(" ")[0],
    telefono: datos.telefono || t.mismoNumero,
    espera: CONFIG.listaEspera.nombre,
    minutos: CONFIG.listaEspera.minutos,
    contacto: oferta.contacto,
    mensualUna: euros(oferta.mensualUna, lengua),
    mensualVarias: euros(oferta.mensualVarias, lengua),
  };
  if (datos.cita) {
    valores.dia = fecha(datos.cita.enDias, FECHA_LARGA, lengua);
    valores.hora = datos.cita.hora;
  }
  return plantilla.replace(/\{(\w+)\}/g, (_, clave) => valores[clave]);
}

// texto: na língua da conversa (a nota de voz é sempre em catalão).
// narrar: na língua escolhida em cima (carimbos e botões de quem apresenta).
const lenguaChat = () => estado.lengua || idioma;
const texto = (clave, datos) => rellenar(TEXTOS[lenguaChat()][clave], datos, lenguaChat());
const narrar = (clave, datos) => rellenar(TEXTOS[idioma][clave], datos);
const euros = (cantidad, lengua) => (lengua === "en" ? `€${cantidad}` : `${cantidad} €`);
const mayuscula = (s) => s.charAt(0).toUpperCase() + s.slice(1);

function crear(etiqueta, clase, contenido) {
  const nodo = document.createElement(etiqueta);
  if (clase) nodo.className = clase;
  if (contenido !== undefined) nodo.textContent = contenido;
  return nodo;
}

// ---------- Conversa ----------

let estado;
let ejecucion = 0; // muda a cada reinício; a conversa antiga para sozinha

function crearChat(miEjecucion) {
  const vigente = () => miEjecucion === ejecucion;
  const esperar = (ms) =>
    new Promise((seguir) => setTimeout(() => vigente() && seguir(), ms));

  const decir = (mensaje) => {
    if (mensaje.de === "paciente") estado.minutos++;
    estado.mensajes.push({ ...mensaje, hora: horaMasMinutos(estado.reloj, estado.minutos) });
    dibujarChat(true);
  };

  return {
    clinica,

    async asistente(clave, datos, extra) {
      estado.escribiendo = true;
      dibujarChat();
      await esperar(CONFIG.pausa);
      estado.escribiendo = false;
      decir({ de: "asistente", clave, datos, ...extra });
      await esperar(CONFIG.pausa / 3);
    },

    enlace(clave, accion) {
      return this.asistente(clave, {}, { clase: "enlace", accion });
    },

    nota(clave) {
      estado.mensajes.push({ nota: clave });
      dibujarChat(true);
    },

    async notaDeVoz(clave, datos) {
      decir({ de: "paciente", clase: "voz", clave, datos });
      const mensaje = estado.mensajes.at(-1);
      await esperar(CONFIG.pausa * 3);
      mensaje.transcrita = true;
      dibujarChat();
    },

    // Passa para o telemóvel de outro paciente, com a conversa vazia.
    cambiarMovil(lengua) {
      estado.mensajes = [];
      estado.lengua = lengua || null;
    },

    async opciones(lista) {
      const elegida = await new Promise((resolver) => {
        estado.opciones = lista.map((opcion) => ({ ...opcion, elegir: () => vigente() && resolver(opcion) }));
        dibujarChat();
      });
      estado.opciones = [];
      if (elegida.silencioso) dibujarChat();
      else decir({ de: "paciente", clave: elegida.texto, datos: elegida.datos });
      return elegida.valor || elegida.texto;
    },

    async pedirTexto(claveEjemplo) {
      const escrito = await new Promise((resolver) => {
        estado.enviarTexto = (valor) => vigente() && resolver(valor);
        estado.opciones = [{ texto: claveEjemplo, elegir: () => estado.enviarTexto(texto(claveEjemplo)) }];
        dibujarChat();
        if (matchMedia("(min-width: 900px)").matches) $("entrada").focus();
      });
      estado.opciones = [];
      estado.enviarTexto = null;
      $("entrada").value = "";
      decir({ de: "paciente", literal: escrito });
      return escrito;
    },

    async pagar() {
      const pagado = await new Promise((resolver) => {
        estado.pago = (resultado) => vigente() && resolver(resultado);
        dibujarChat();
      });
      estado.pago = null;
      dibujarChat();
      return pagado;
    },

    async saltar(enDias, hora, nota, datos) {
      estado.reloj = hora;
      estado.minutos = 0;
      estado.ultimoDia = enDias;
      estado.notificacion = null;
      dibujarNotificacion();
      estado.mensajes.push({ sello: { enDias, hora, nota, datos } });
      dibujarChat(true);
      await esperar(CONFIG.pausa);
    },

    async avisar(clave, datos) {
      estado.notificacion = { clave, datos };
      dibujarNotificacion();
      await esperar(CONFIG.pausa * 2);
    },

    sumar(contador, datos) {
      estado.contadores[contador]++;
      estado.lineas[contador] = datos || {};
      estado.ultimo = contador;
      estado.avisos++;
      dibujarPanel();
      document.querySelector(".sube").scrollIntoView({ block: "nearest", behavior: "smooth" });
      estado.ultimo = null;
    },
  };
}

async function empezar() {
  ejecucion++;
  estado = {
    mensajes: [{ sello: { enDias: 0, hora: CONFIG.horaInicio, nota: "cerrado" } }],
    lengua: null, // só preenchida quando a conversa tem língua fixa
    opciones: [],
    escribiendo: false,
    enviarTexto: null,
    pago: null,
    reloj: CONFIG.horaInicio,
    ultimoDia: null,
    notificacion: null,
    minutos: -1, // a primeira mensagem do paciente sai exatamente na horaInicio
    contadores: { ...CONFIG.contadores },
    lineas: {},
    ultimo: null,
    avisos: 0,
  };
  $("entrada").value = "";
  for (const id of ["resumen", "oferta"]) if ($(id).open) $(id).close();
  dibujarTodo();
  const miEjecucion = ejecucion;
  const hayResumen = await flujoDemo(crearChat(miEjecucion));
  if (miEjecucion !== ejecucion) return;
  estado.opciones = [
    hayResumen
      ? { texto: "verResumen", elegir: abrirResumen, narrador: true }
      : { texto: "verOferta", elegir: abrirOferta, narrador: true },
    { texto: "reiniciar", elegir: empezar, narrador: true },
  ];
  dibujarChat();
}

// ---------- Desenho ----------

function sello({ enDias, hora, nota, datos }) {
  const nodo = crear("div", "sello");
  const dia = mayuscula(fecha(enDias, { weekday: "long" }, idioma));
  nodo.append(crear("strong", "", `${dia}, ${hora}`), crear("span", "", narrar(nota, datos)));
  return nodo;
}

// Áudio com ondas; depois a transcrição e o que o assistente entendeu.
function notaDeVoz(mensaje) {
  const nodo = crear("div", "burbuja paciente voz" + (mensaje.transcrita ? "" : " escuchando"));
  const audio = crear("div", "audio");
  const ondas = crear("div", "ondas");
  for (let i = 0; i < 30; i++) {
    const onda = crear("i");
    onda.style.height = 6 + Math.abs(Math.sin(i * 1.7) + Math.sin(i * 0.6)) * 11 + "px";
    onda.style.animationDelay = i * 0.04 + "s";
    ondas.append(onda);
  }
  audio.append(crear("span", "microfono", "🎤"), ondas, crear("span", "", CONFIG.notaDeVoz.duracion));
  nodo.append(audio);

  const caja = crear("div", "transcripcion");
  if (!mensaje.transcrita) {
    caja.append(crear("strong", "", narrar("transcribiendo")));
  } else {
    const etiquetas = crear("div", "etiquetas");
    for (const clave of ["entendidoCambio", "entendidoCita", "entendidoManana"]) {
      etiquetas.append(crear("span", "", "✓ " + mayuscula(narrar(clave, mensaje.datos))));
    }
    const cita = crear("q", "", texto(mensaje.clave, mensaje.datos));
    cita.lang = lenguaChat();
    caja.append(crear("strong", "", narrar("transcripcion")), cita, crear("strong", "", narrar("entendido")), etiquetas);
  }
  nodo.append(caja, crear("time", "", mensaje.hora));
  return nodo;
}

function burbuja(mensaje) {
  if (mensaje.sello) return sello(mensaje.sello);
  if (mensaje.nota) return crear("div", "nota", "✓ " + narrar(mensaje.nota));
  if (mensaje.clase === "voz") return notaDeVoz(mensaje);
  const nodo = crear("div", "burbuja " + mensaje.de);
  const contenido = mensaje.literal ?? texto(mensaje.clave, mensaje.datos);

  if (mensaje.clase === "enlace") {
    const enlace = crear("button", "enlace", contenido);
    const accion = estado.opciones.find((opcion) => opcion.texto === mensaje.accion);
    enlace.disabled = !accion;
    if (accion) enlace.onclick = accion.elegir;
    nodo.append(enlace);
  } else if (mensaje.literal !== undefined) {
    nodo.append(contenido);
  } else {
    // *negrito*
    contenido.split("*").forEach((parte, i) => nodo.append(i % 2 ? crear("strong", "", parte) : parte));
  }
  nodo.append(crear("time", "", mensaje.hora));
  return nodo;
}

function dibujarChat(hayNuevo) {
  const chat = $("mensajes");
  chat.replaceChildren(...estado.mensajes.map(burbuja));
  if (hayNuevo) chat.lastChild.classList.add("nuevo");
  if (estado.escribiendo) {
    const puntos = crear("div", "burbuja asistente puntos");
    puntos.append(crear("i"), crear("i"), crear("i"));
    chat.append(puntos);
  }

  $("opciones").replaceChildren(
    ...estado.opciones.map((opcion) => {
      const boton = crear("button", "", mayuscula((opcion.narrador ? narrar : texto)(opcion.texto, opcion.datos)));
      boton.onclick = opcion.elegir;
      return boton;
    })
  );

  $("estado").textContent = texto(estado.escribiendo ? "escribiendo" : "estado");
  $("entrada").disabled = $("enviar").disabled = !estado.enviarTexto;
  $("entrada").placeholder = texto(estado.enviarTexto ? "escribe" : "eligeRespuesta");
  $("entrada").setAttribute("aria-label", texto("escribe"));
  $("enviar").setAttribute("aria-label", texto("enviar"));

  $("pago").hidden = !estado.pago;
  $("pago-titulo").textContent = texto("pagoTitulo");
  $("pago-clinica").textContent = clinica.nombre;
  $("pago-importe").textContent = euros(clinica.importe, idioma);
  $("pago-simulado").textContent = texto("pagoSimulado");
  $("pago-boton").textContent = texto("pagoBoton");
  $("pago-volver").textContent = texto("pagoVolver");

  chat.scrollTop = chat.scrollHeight;
}

function dibujarPanel() {
  const t = TEXTOS[idiomaPanel];
  $("panel").lang = idiomaPanel;
  $("panel-titulo").textContent = t.panelTitulo;
  $("panel-mes").textContent = t.panelMes;
  $("panel-ejemplo").textContent = t.datosEjemplo;
  $("ver-chat").textContent = t.pestanaChat;
  $("ver-panel").textContent = t.pestanaPanel;
  if (estado.avisos) $("ver-panel").append(crear("span", "aviso", "+" + estado.avisos));

  const claves = Object.keys(estado.contadores).filter((clave) => clave !== "senales" || clinica.senal);
  $("contadores").replaceChildren(
    ...claves.map((clave) => {
      const datos = estado.lineas[clave];
      const tarjeta = crear("article", "contador");
      if (datos) tarjeta.classList.add("activo");
      if (estado.ultimo === clave) tarjeta.classList.add("sube");
      const numero = crear("div", "numero", estado.contadores[clave]);
      if (datos) numero.append(crear("span", "mas", "+1"));
      tarjeta.append(numero, crear("h3", "", t.contador[clave]));
      if (datos) tarjeta.append(crear("p", "", rellenar(t.linea[clave], datos, idiomaPanel)));
      return tarjeta;
    })
  );
}

function dibujarNotificacion() {
  const aviso = estado.notificacion;
  $("notificacion").hidden = !aviso;
  if (!aviso) return;
  const t = TEXTOS[idiomaPanel];
  $("notificacion").lang = idiomaPanel;
  $("notificacion").classList.toggle("hecho", aviso.clave === "huecoAceptado");
  $("notificacion-titulo").textContent = rellenar(t[aviso.clave], aviso.datos, idiomaPanel);
  $("notificacion-detalle").textContent = rellenar(t[aviso.clave + "Detalle"], aviso.datos, idiomaPanel);
}

// ---------- Resumo de segunda-feira ----------

function abrirResumen() {
  estado.notificacion = null;
  dibujarNotificacion();
  dibujarResumen();
  $("resumen").showModal();
  $("resumen").scrollTop = 0;
}

function dibujarResumen() {
  if (estado.ultimoDia === null) return;
  const t = TEXTOS[idiomaPanel];
  const largo = (enDias) => fecha(enDias, FECHA_LARGA, idiomaPanel);
  // A primeira segunda-feira depois do último dia da demo (enDias 2 é uma segunda).
  let lunes = 2;
  while (lunes <= estado.ultimoDia) lunes += 7;

  $("resumen").lang = idiomaPanel;
  $("resumen-fecha").textContent = mayuscula(largo(lunes)) + " · " + CONFIG.resumen.hora;
  $("resumen-titulo").textContent = rellenar(t.resumenTitulo, {}, idiomaPanel);
  $("resumen-periodo").textContent = t.resumenPeriodo.replace("{desde}", largo(0)).replace("{hasta}", largo(lunes - 1));
  $("resumen-ejemplo").textContent = t.datosEjemplo;

  // Exemplo de config.js + o que subiu nesta demo
  const total = (clave) => CONFIG.resumen[clave] + estado.contadores[clave] - CONFIG.contadores[clave];
  const cifras = [
    [total("fueraHorario"), t.resumenFuera],
    [total("confirmaciones"), t.resumenConfirmaciones],
    [total("huecos"), t.resumenHuecos],
    [total("noShows"), t.resumenNoShows],
    [total("resenas"), t.contador.resenas],
    [total("voz"), t.contador.voz],
  ];
  if (clinica.senal) cifras.push([euros(total("senales") * clinica.importe, idiomaPanel), t.resumenSenales]);
  $("resumen-cifras").replaceChildren(
    ...cifras.map(([numero, nombre]) => {
      const cifra = crear("div", "cifra");
      cifra.append(crear("strong", "", numero), crear("span", "", nombre));
      return cifra;
    })
  );

  $("resumen-detalle").textContent = t.resumenDetalle;
  $("resumen-lineas").replaceChildren(
    ...Object.keys(estado.lineas).map((clave) =>
      crear("li", "", mayuscula(rellenar(t.linea[clave], estado.lineas[clave], idiomaPanel)))
    )
  );
  $("resumen-cerrar").textContent = t.resumenCerrar;
  $("resumen-oferta").textContent = t.verOferta;
}

// ---------- Tela final ----------

function abrirOferta() {
  if ($("resumen").open) $("resumen").close();
  $("oferta").showModal();
  $("oferta").scrollTop = 0;
}

function enlaceContacto() {
  const tieneNombre = clinica.nombre !== CONFIG.clinica.nombre;
  const plantilla = TEXTOS.es[tieneNombre ? "contactoMensaje" : "contactoMensajeSinNombre"];
  const mensaje = encodeURIComponent(rellenar(plantilla, {}, "es"));
  const numero = oferta.whatsapp.replace(/\D/g, "");
  if (numero) return `https://wa.me/${numero}?text=${mensaje}`;
  if (oferta.email) return `mailto:${oferta.email}?subject=${encodeURIComponent(clinica.nombre)}&body=${mensaje}`;
  return "";
}

function dibujarOferta() {
  const t = TEXTOS[idiomaPanel];
  $("oferta").lang = idiomaPanel;
  $("oferta-titulo").textContent = rellenar(t.ofertaTitulo, {}, idiomaPanel);
  $("oferta-plazo").textContent = t.ofertaPlazo;
  $("oferta-pasos").replaceChildren(
    ...t.ofertaPasos.map(([dia, que]) => {
      const paso = crear("li");
      paso.append(crear("strong", "", dia), crear("span", "", que));
      return paso;
    })
  );
  $("oferta-incluye-titulo").textContent = t.ofertaIncluyeTitulo;
  const incluye = clinica.senal ? [...t.ofertaIncluye, t.ofertaSenal] : t.ofertaIncluye;
  $("oferta-incluye").replaceChildren(...incluye.map((linea) => crear("li", "", linea)));

  $("piloto-titulo").textContent = t.pilotoTitulo;
  $("piloto-precio").hidden = !oferta.mostrarPrecio;
  $("piloto-precio").replaceChildren(euros(oferta.precio, idiomaPanel), crear("small", "", " " + t.pilotoIva));
  const condiciones = oferta.mostrarPrecio
    ? [t.pilotoIncluye, rellenar(t.pilotoDespues, {}, idiomaPanel), t.pilotoPermanencia]
    : [t.pilotoIncluye, t.pilotoDespuesSinPrecio, t.pilotoSinPrecio];
  $("piloto-condiciones").replaceChildren(...condiciones.map((linea) => crear("p", "", linea)));

  const enlace = enlaceContacto();
  $("contacto").textContent = enlace ? rellenar(t.contactoBoton, {}, idiomaPanel) : "⚠ " + t.contactoFalta;
  $("contacto").classList.toggle("falta", !enlace);
  if (enlace) $("contacto").href = enlace;
  $("oferta-cerrar").textContent = t.resumenCerrar;
  $("oferta-reiniciar").textContent = t.reiniciar;
  $("ver-oferta").textContent = t.verOferta;
}

function dibujarMarca() {
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(clinica.color.slice(i, i + 2), 16));
  const claro = (r * 299 + g * 587 + b * 114) / 1000 > 150;
  document.documentElement.style.setProperty("--marca", "#" + clinica.color);
  document.documentElement.style.setProperty("--sobre-marca", claro ? "#111b21" : "#ffffff");
  document.documentElement.lang = idioma;
  document.title = clinica.nombre + " · Demo WhatsApp";
  $("nombre").textContent = clinica.nombre;
  $("avatar").textContent = clinica.nombre.split(/\s+/).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
  document.querySelectorAll("#idiomas button").forEach((boton) => {
    boton.setAttribute("aria-pressed", boton.dataset.idioma === idioma);
  });
  $("c-enlace").value = enlacePersonalizado();
}

function dibujarTodo() {
  dibujarMarca();
  dibujarChat();
  dibujarPanel();
  dibujarNotificacion();
  dibujarResumen();
  dibujarOferta();
}

// ---------- Botões e barra "Personalizar" ----------

function conectarBarra() {
  $("c-nombre").value = clinica.nombre;
  $("c-tipo").value = clinica.tipo;
  $("c-color").value = "#" + clinica.color;
  $("c-senal").checked = clinica.senal;
  $("c-importe").value = clinica.importe;
  $("c-tel").value = clinica.telefono;
  $("c-precio").checked = oferta.mostrarPrecio;
  $("c-panel").value = idiomaPanel;

  $("c-nombre").oninput = (e) => { clinica.nombre = e.target.value.trim() || CONFIG.clinica.nombre; dibujarTodo(); };
  $("c-color").oninput = (e) => { clinica.color = e.target.value.slice(1); dibujarTodo(); };
  $("c-tel").oninput = (e) => { clinica.telefono = e.target.value.trim() || CONFIG.clinica.telefono; dibujarTodo(); };
  $("c-panel").onchange = (e) => { idiomaPanel = e.target.value; dibujarTodo(); };
  $("c-precio").onchange = (e) => { oferta.mostrarPrecio = e.target.checked; dibujarTodo(); };
  // Estes mudam o roteiro, por isso a conversa recomeça.
  $("c-tipo").onchange = (e) => { clinica.tipo = e.target.value; empezar(); };
  $("c-senal").onchange = (e) => { clinica.senal = e.target.checked; empezar(); };
  $("c-importe").onchange = (e) => {
    clinica.importe = Number(e.target.value) > 0 ? Number(e.target.value) : CONFIG.clinica.importe;
    e.target.value = clinica.importe;
    empezar();
  };
  $("c-copiar").onclick = () => {
    $("c-enlace").select();
    const copiado = document.execCommand("copy");
    $("c-copiar").textContent = copiado ? "Copiado ✓" : "Usa Ctrl+C";
    setTimeout(() => ($("c-copiar").textContent = "Copiar enlace"), 1500);
  };
}

function verPestana(cual) {
  document.body.dataset.vista = cual;
  $("ver-chat").setAttribute("aria-pressed", cual === "chat");
  $("ver-panel").setAttribute("aria-pressed", cual === "panel");
  if (cual === "panel") estado.avisos = 0;
  dibujarPanel();
}

leerURL();
$("personalizar").hidden = modoCliente;
$("ver-oferta").hidden = !modoCliente;
conectarBarra();
document.querySelectorAll("#idiomas button").forEach((boton) => {
  boton.onclick = () => { idioma = boton.dataset.idioma; dibujarTodo(); };
});
$("reiniciar").onclick = empezar;
$("oferta-reiniciar").onclick = empezar;
$("oferta-cerrar").onclick = () => $("oferta").close();
$("ver-oferta").onclick = $("resumen-oferta").onclick = abrirOferta;
$("resumen-cerrar").onclick = () => $("resumen").close();
$("ver-chat").onclick = () => verPestana("chat");
$("ver-panel").onclick = () => verPestana("panel");
$("pago-boton").onclick = () => estado.pago?.(true);
$("pago-volver").onclick = () => estado.pago?.(false);
$("formulario").onsubmit = (e) => {
  e.preventDefault();
  const valor = $("entrada").value.trim();
  if (valor) estado.enviarTexto?.(valor);
};
empezar();
