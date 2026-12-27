// O ROTEIRO, de cima para baixo. Os nomes entre aspas são chaves de textos.js.
//   chat.asistente("x")  -> o assistente diz o texto "x"
//   chat.opciones([...]) -> mostra botões e espera o paciente escolher
//   chat.pedirTexto("x") -> espera o paciente escrever ("x" é a sugestão clicável)
//   chat.sumar("x")      -> sobe o contador "x" do painel, com a linha explicativa
//   chat.saltar(dia, hora, "x") -> avança no tempo e põe um carimbo na conversa
//   chat.avisar("x")     -> notificação que a clínica recebe
//   chat.enlace("x", "y") -> link clicável que faz o mesmo que o botão "y"
//   silencioso: não aparece como mensagem do paciente | narrador: botão de quem apresenta

// A demo inteira. Devolve true se no fim há resumo de segunda-feira para mostrar.
async function flujoDemo(chat) {
  const reserva = await flujoCita(chat);
  if (!reserva) return false; // era uma urgência
  await chat.opciones([{ texto: "avanzar", silencioso: true, narrador: true }]);
  const visitante = await flujoRecordatorio(chat, reserva);

  await chat.opciones([{ texto: "avanzarVisita", silencioso: true, narrador: true }]);
  await flujoResena(chat, { cita: reserva.cita, nombre: visitante }, visitante !== reserva.nombre);

  await chat.opciones([{ texto: "avanzarVoz", silencioso: true, narrador: true }]);
  await flujoVoz(chat, reserva.cita.enDias + 1);
  return true;
}

// ---------- Fluxo 1: marcação fora de horário ----------

async function flujoCita(chat) {
  const inicio = await chat.opciones([{ texto: "pedirCita" }, { texto: "tengoDolor" }]);

  // Dor ou urgência: nunca avalia sintomas, passa para uma pessoa.
  if (inicio === "tengoDolor") {
    await chat.asistente("urgencia");
    await chat.asistente("urgenciaAviso");
    chat.sumar("derivadas");
    return null;
  }

  await chat.asistente("saludo");
  const cita = await elegirHueco(chat);

  await chat.asistente("pideNombre", { cita });
  const nombre = await chat.pedirTexto("ejemploNombre");

  await chat.asistente("pideTelefono", { nombre });
  const telefono = await elegirTelefono(chat);

  const datos = { cita, nombre, telefono };
  await chat.asistente("resumen", datos);
  chat.sumar("fueraHorario", datos);

  if (chat.clinica.senal) datos.senalPagada = await ofrecerSenal(chat, datos);

  await chat.asistente("despedida", datos);
  return datos;
}

// Oferece sempre 3 horários concretos; "ver otros" mostra os 3 seguintes.
async function elegirHueco(chat) {
  const libres = CONFIG.agenda.filter((hueco) => hueco.libre);
  let desde = 0;
  while (true) {
    await chat.asistente(desde === 0 ? "huecos" : "masHuecos");
    const botones = libres
      .slice(desde, desde + 3)
      .map((cita) => ({ texto: "hueco", datos: { cita }, valor: cita }));
    if (libres.length > 3) botones.push({ texto: "otrosHorarios" });

    const elegido = await chat.opciones(botones);
    if (elegido !== "otrosHorarios") return elegido;
    desde = desde + 3 < libres.length ? desde + 3 : 0;
  }
}

// Devolve null se for o mesmo número do WhatsApp.
async function elegirTelefono(chat) {
  const respuesta = await chat.opciones([{ texto: "siMismo" }, { texto: "otroNumero" }]);
  if (respuesta === "siMismo") return null;

  await chat.asistente("cualNumero");
  while (true) {
    const numero = await chat.pedirTexto("ejemploTelefono");
    if (numero.replace(/\D/g, "").length >= 9) return numero;
    await chat.asistente("numeroMal");
  }
}

async function ofrecerSenal(chat, datos) {
  await chat.asistente("ofreceSenal");
  await chat.enlace("enlacePago", "pagar");
  while (true) {
    const respuesta = await chat.opciones([{ texto: "pagar", silencioso: true }, { texto: "noPagar" }]);
    if (respuesta === "noPagar") {
      await chat.asistente("sinSenal");
      return false;
    }
    if (await chat.pagar()) {
      await chat.asistente("pagoRecibido");
      chat.sumar("senales", datos);
      return true;
    }
  }
}

// ---------- Fluxo 2: lembrete 24 h, remarcação e lista de espera ----------

// Devolve o nome de quem acaba por ir à consulta nessa hora.
async function flujoRecordatorio(chat, reserva) {
  const { cita, nombre } = reserva;
  await chat.saltar(cita.enDias - 1, cita.hora, "vispera");
  await chat.asistente("recordatorio", reserva);

  // Toque 1
  const respuesta = await chat.opciones([{ texto: "confirmo" }, { texto: "cambiar" }]);
  if (respuesta === "confirmo") {
    await chat.asistente("confirmado", reserva);
    chat.sumar("confirmaciones", reserva);
    return nombre;
  }

  // Toque 2: escolhe a nova hora e fica feito, sem pedir os dados de novo
  await chat.asistente("ofreceCambio");
  const nueva = await chat.opciones(
    huecosDespuesDe(cita).map((hueco) => ({ texto: "hueco", datos: { cita: hueco }, valor: hueco }))
  );
  await chat.asistente("cambiada", { nombre, cita: nueva });
  if (reserva.senalPagada) await chat.asistente("senalSigue");

  // A hora que ficou livre vai para a lista de espera
  await chat.avisar("huecoLibre", { cita });
  await chat.avisar("huecoAceptado", { cita });
  chat.sumar("huecos", { cita });
  chat.sumar("noShows", reserva);
  return CONFIG.listaEspera.nombre;
}

// Os 3 primeiros horários livres depois do dia da cita. A agenda repete-se cada semana.
function huecosDespuesDe(cita) {
  return libresDespuesDe(cita).slice(0, 3);
}

function libresDespuesDe(cita) {
  return [0, 7, 14, 21, 28]
    .flatMap((semana) => CONFIG.agenda.map((hueco) => ({ ...hueco, enDias: hueco.enDias + semana })))
    .filter((hueco) => hueco.libre && hueco.enDias > cita.enDias)
    .sort((a, b) => a.enDias - b.enDias || a.hora.localeCompare(b.hora));
}

// ---------- Fluxo 3: review no Google ----------

// Pede-se a TODOS os pacientes, sem perguntar antes se ficaram satisfeitos:
// filtrar por satisfação viola as políticas do Google.
async function flujoResena(chat, visita, otroMovil) {
  const hora = horaMasMinutos(visita.cita.hora, 60);
  if (otroMovil) chat.cambiarMovil();
  await chat.saltar(visita.cita.enDias, hora, otroMovil ? "trasVisitaOtra" : "trasVisita", visita);

  await chat.asistente("pideResena", visita);
  await chat.enlace("enlaceResena", "dejarResena");
  await chat.opciones([{ texto: "dejarResena", silencioso: true }]);
  chat.nota("resenaHecha");
  chat.sumar("resenas", visita);
}

// ---------- Nota de voz em catalão ----------

async function flujoVoz(chat, enDias) {
  const { nombre, hora } = CONFIG.notaDeVoz;
  const [cita, ...opciones] = mananasDespuesDe(enDias + 1);

  chat.cambiarMovil("ca"); // esta conversa é sempre em catalão
  await chat.saltar(enDias, hora, "movilVoz", { nombre });
  await chat.notaDeVoz("audio", { nombre, cita });
  await chat.opciones([{ texto: "verRespuesta", silencioso: true, narrador: true }]);

  await chat.asistente("audioRespuesta", { nombre, cita });
  const nueva = await chat.opciones(
    opciones.slice(0, 3).map((hueco) => ({ texto: "hueco", datos: { cita: hueco }, valor: hueco }))
  );
  await chat.asistente("audioCambiada", { nombre, cita: nueva });
  chat.sumar("voz", { nombre, cita: nueva });
}

// Só de manhã e um horário por dia: é o que a paciente pede no áudio.
function mananasDespuesDe(enDias) {
  return libresDespuesDe({ enDias })
    .filter((hueco) => hueco.hora < "13:00")
    .filter((hueco, i, lista) => i === 0 || hueco.enDias !== lista[i - 1].enDias);
}
