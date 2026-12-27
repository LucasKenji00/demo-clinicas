// ESTE É O ARQUIVO QUE VOCÊ EDITA.
// Tudo em "clinica" também pode ser mudado pela URL ou pela barra "Personalizar".

const CONFIG = {
  clinica: {
    nombre: "Clínica Demo",      // URL: ?clinica=Dental+Lesseps
    tipo: "dental",              // URL: &tipo=dental | estetica | fisio
    color: "0a7d6b",             // URL: &color=0a7d6b (sem #)
    telefono: "93 000 00 00",    // URL: &tel=93+000+00+00 (número fictício)
    senal: true,                 // URL: &senal=si | no
    importe: 15,                 // URL: &importe=15 (euros)
  },

  idioma: "es",                  // conversa: es | ca | pt | en   URL: &idioma=ca
  idiomaPanel: "es",             // painel do dono               URL: &panel=ca

  // A conversa acontece sempre num sábado a esta hora (clínica fechada).
  horaInicio: "21:47",

  // Pausa do "escribiendo...", em milésimos de segundo. Menor = demo mais rápida.
  pausa: 700,

  // Agenda fictícia. "enDias" conta a partir do sábado da conversa:
  // 7 = sábado seguinte, 2 = segunda, 3 = terça, 5 = quinta.
  // O assistente oferece os livres de 3 em 3, nesta ordem.
  agenda: [
    { enDias: 7, hora: "09:30", libre: false },
    { enDias: 7, hora: "10:00", libre: true },
    { enDias: 7, hora: "10:45", libre: false },
    { enDias: 7, hora: "11:30", libre: true },
    { enDias: 7, hora: "12:30", libre: true },
    { enDias: 2, hora: "09:30", libre: true },
    { enDias: 3, hora: "13:15", libre: true },
    { enDias: 5, hora: "10:15", libre: true },
  ],

  // Quem aceita a vaga que a Laura liberta, e em quantos minutos (fictício).
  listaEspera: { nombre: "Marta Soler", minutos: 4 },

  // Quem manda a nota de voz, sempre em catalão (fictícia).
  notaDeVoz: { nombre: "Carme Puig", hora: "20:40", duracion: "0:12" },

  // Tela final.
  oferta: {
    precio: 490,                 // piloto (implantação + 30 dias), em euros, sem IVA
    mensualUna: 149,             // por mês depois do piloto, uma agenda, sem IVA
    mensualVarias: 249,          // por mês depois do piloto, várias agendas, sem IVA
    mostrarPrecio: true,         // URL: &precio=no esconde | &precio=590 muda o valor
    contacto: "Lucas",
    whatsapp: "34627644096",     // com prefixo do país e sem +
    email: "",                   // usado só se o whatsapp estiver vazio
  },

  // Resumo de segunda-feira: números de exemplo ANTES do que acontece na demo.
  resumen: {
    hora: "08:30",
    fueraHorario: 4,
    confirmaciones: 9,
    huecos: 1,
    noShows: 2,
    resenas: 3,
    voz: 2,
    senales: 2,
  },

  // Números iniciais do painel (dados de exemplo).
  contadores: {
    fueraHorario: 11,
    senales: 8,
    confirmaciones: 34,
    noShows: 5,
    huecos: 4,
    resenas: 9,
    voz: 6,
    derivadas: 3,
  },
};
