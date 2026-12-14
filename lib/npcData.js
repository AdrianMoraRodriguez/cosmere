// Listas del generador de PNJ (fantasía genérica, sin ambientación concreta).
// El DM puede sustituir cualquiera por una tabla de su campaña.
//
// · Los textos con {o|a} concuerdan con el género del nombre: «desconfiad{o|a}».
// · Cada lista es una «bolsa»: no repite nada hasta haberlo sacado todo.
// · Personalidad y aspecto a veces combinan dos entradas, así que las
//   variantes posibles son muchas más que las líneas de cada lista.

export const NPC_FIELDS = [
  { id: 'nombre', label: 'Nombre' },
  { id: 'aspecto', label: 'Aspecto' },
  { id: 'rasgo', label: 'Personalidad' },
  { id: 'manera', label: 'Forma de hablar' },
  { id: 'ocupacion', label: 'Ocupación' },
  { id: 'motivacion', label: 'Quiere' },
  { id: 'miedo', label: 'Teme' },
  { id: 'secreto', label: 'Secreto' },
];

const split = text => text.split(/\s*[;\n]\s*/).map(s => s.trim()).filter(Boolean);

// ── Nombres ──────────────────────────────────────────────────────────────────

const NOMBRES_F = split(`
  Bruna; Dalia; Fiora; Helena; Jessa; Lyra; Nadia; Petra; Rhea; Talia; Vera; Ximena; Zaira; Brisa; Doria; Fenna;
  Hesper; Isolda; Kira; Maelis; Nerys; Perla; Selene; Ursa; Wren; Aelith; Amaranta; Anwen; Ariadna; Aurora; Belisa;
  Berenice; Brianda; Calixta; Carmela; Casilda; Celestia; Cira; Clarisa; Corinna; Dafne; Delfina; Edda; Elvira;
  Emeline; Eskarne; Estela; Eulalia; Fabiola; Floreal; Gala; Galena; Ginebra; Greta; Guiomar; Hebe; Hilda; Ilsa;
  Imelda; Inés; Irati; Iseo; Jimena; Junia; Kalia; Lavinia; Leocadia; Liane; Lorena; Lucrecia; Ludmila; Maeve;
  Malva; Marcela; Mireia; Morgana; Nausica; Nimue; Noelia; Odila; Olvido; Oriana; Ofelia; Petronila; Quiteria;
  Ramona; Rosalind; Sabela; Salomé; Serafina; Sibila; Sigrid; Silvana; Tamsin; Tecla; Teodora; Tirsa; Urraca;
  Valquiria; Velia; Violante; Wilma; Yolanda; Ysolde; Zenobia; Zoraida; Adelaida; Ágata; Alba; Brígida; Ciana;
  Eira; Frida; Gwen; Hanne; Iria; Ivette; Leira; Mab; Nela; Orla; Runa; Sena; Tova; Yara
`);

const NOMBRES_M = split(`
  Aldric; Cassian; Edmund; Gareth; Ilian; Kael; Marek; Orsin; Quillon; Soren; Ulric; Wendell; Yorick; Aurelio;
  Corvin; Elian; Gildas; Jorvik; Lucan; Osric; Rowan; Tobías; Varo; Abelard; Ademar; Alarico; Anselmo; Arnulfo;
  Bastian; Beltrán; Bertrand; Borja; Brandán; Caleb; Cedric; Ciprián; Conrado; Darian; Desiderio; Dorian; Eamon;
  Ebro; Eldric; Emeric; Ernesto; Evander; Fabián; Faramund; Fausto; Fermín; Florián; Galvan; Gaspar; Gerold;
  Godric; Gonzalo; Gregor; Guido; Hadrian; Halvard; Hernán; Hugo; Ignacio; Ilario; Isidro; Ivo; Jacobo; Jarek;
  Jasper; Joaquín; Kasimir; Lanzo; Leandro; Leoric; Lorcan; Lotario; Macario; Malcom; Mateo; Mauro; Meric; Nemesio;
  Nicanor; Norberto; Oberón; Octavio; Odo; Oliver; Orlando; Pelayo; Percival; Quintín; Rafael; Ramiro; Raúl;
  Remigio; Roderic; Rolando; Rufus; Sancho; Saúl; Sebastián; Silvestre; Tancredo; Teobaldo; Tiberio; Torvald;
  Ulises; Valerian; Vidal; Wolfram; Ximeno; Zacarías; Agustín; Bram; Cael; Dag; Eiric; Finn; Gunnar; Haakon; Iker;
  Leif; Milo; Nils; Oren; Piotr; Ragnar; Sven; Teo; Vito
`);

const APELLIDOS = split(`
  Ashford; Brezal; Cuervonegro; del Vado; Escarcha; Fuentehonda; Grisán; Hierro; de Iriarte; Juncal; Lobato;
  Marisma; Nieblas; Olmedo; Peñalta; Quintana; Robledo; Salvatierra; Torres; Umbría; Valdés; Zarzal; Piedrafría;
  Ventisca; Carmesí; Rocamora; Altamira; Sauce; Brasa; Montenegro; Acebal; de Albarracín; Alcornoque; Arenal;
  Barranco; Bermejo; Blackwood; Bosquehondo; Brumal; Calderón; Cardo; de Castroviejo; Ceniza; Cienfuegos; Colmenar;
  Cortezo; Cuesta; Dunmore; Encina; Espino; Fairbrook; Fresnedo; Galván; Garza; Graywater; Halcón; Hollow;
  de la Hoz; Hojarasca; Lagunas; Lanza; Llano; Losada; Malpaso; Manantial; Mardones; Medianoche; Mirlo; Moraleda;
  Nogal; Oakhart; Orbaneja; Orilla; Páramo; Pedregal; Peñafiel; Pinar; Pozuelo; Quebrada; Rastrojo; Ravenhill;
  Ribera; Rivas; Rocafort; Romero; Roquedal; Ruiseñor; Sabina; Salcedo; Sangrebrava; Sotomayor; Stonebridge;
  Tejeda; Thornwood; Tormentas; Trigal; Valcárcel; Valleoscuro; Vega; Villalobos; Windmere; Zorzal; Alba; Ámbar;
  Cobre; Estaño; Plata; Lumbre; Escarlata; Grajo; Lince; Tejón; Raposo; Cierzo; Bruma; Rocío; Escudero; Herrador;
  Molinero; Pastor; Tejedor; Barquero; Carbonero; de Puertoviejo; de Tres Cruces; del Molino; de Peñarrota;
  Ojosgrises; Manoslargas; Pocapena; Buenaventura; Malasombra
`);

const APODOS = split(`
  el Tuerto|la Tuerta; el Viejo|la Vieja; el Rojo|la Roja; Medio Oro; el Callado|la Callada; Tres Dedos;
  el Zurdo|la Zurda; Pies Ligeros; el Cuervo|la Cuerva; Mano de Plata; el Manco|la Manca; el Santo|la Santa;
  el Lento|la Lenta; Dos Caras; el Afortunado|la Afortunada; Sin Sombra
`);

const FEMALE = new Set(NOMBRES_F.map(n => n.toLowerCase()));
const MALE = new Set(NOMBRES_M.map(n => n.toLowerCase()));

// ── Aspecto ──────────────────────────────────────────────────────────────────

const ASPECTOS = split(`
  una cicatriz que le cruza la ceja; ropas caras pero remendadas; manos manchadas de tinta; ojos de distinto color;
  un tatuaje que intenta ocultar; siempre lleva guantes; la cabeza afeitada y una barba trenzada; cojea levemente;
  joyas que no le pegan; huele a humo y a especias; muy alt{o|a} y encorvad{o|a}; pecas y pelo rojo alborotado;
  una mirada que no parpadea; ropa de luto; un parche en el ojo; uñas mordidas hasta la carne;
  sonrisa con un diente de oro; piel curtida por el sol; impecable, ni una arruga; lleva un amuleto que toca a menudo;
  voz demasiado grave para su tamaño; pelo canoso prematuro; botas de viaje gastadas; una quemadura antigua en la mano;
  le falta la punta de una oreja; trenzas larguísimas con cuentas de hueso; nariz rota más de una vez;
  manos enormes y callosas; dedos llenos de anillos baratos; un ojo nublado; la piel llena de marcas de viruela;
  siempre va descalz{o|a}; lleva un sombrero ridículamente grande; capa de viaje con el escudo arrancado;
  un pájaro que le acompaña a todas partes; tose a menudo; ojeras profundas de no dormir;
  una sonrisa encantadora que no llega a los ojos; viste de colores chillones; muy delgad{o|a}, casi frágil;
  corpulent{o|a}, con brazos de leñador; una mancha de nacimiento en la mejilla; lleva la cara pintada con ceniza;
  pelo blanco como la nieve; dientes afilados a propósito; mueve las manos sin parar; un tic en el ojo izquierdo;
  huele a perfume caro; huele a pescado; ropa de otra época; lleva un bastón que no parece necesitar;
  siempre con una pipa apagada en la boca; lleva un libro bajo el brazo; la ropa salpicada de pintura;
  un collar de dientes; las orejas llenas de aros; una cicatriz de soga en el cuello; tatuajes de marinero;
  pelo recogido con agujas de plata; mejillas sonrosadas y risa fácil; piel gris, como de enfermo; brazo en cabestrillo;
  muy bajit{o|a}, con mucho carácter; ropas de noble, pero sucias; sombrero de ala ancha calado hasta los ojos;
  una herida reciente mal vendada; muy elegante, con bastón de empuñadura de plata; manos temblorosas;
  barba o melena descuidada con briznas de paja; mira siempre por encima del hombro; un ojo de cristal;
  lleva siempre algo de comer en la mano; uniforme viejo de un ejército que ya no existe; ropas de peregrino;
  la piel tostada y los ojos muy claros; cubiert{o|a} de polvo de harina; pelo cortado a cuchillo;
  orejas de soplillo; un lunar exagerado junto a la boca; una cicatriz en forma de estrella en la frente;
  dedos manchados de tabaco; postura de militar; mirada perdida, como si soñara despiert{o|a};
  un medallón con un retrato dentro; pendiente en forma de llave; ropa que le queda grande;
  ropa demasiado ajustada; los labios agrietados por el frío; manchas de sangre seca en las mangas;
  muy guap{o|a} y lo sabe; aspecto completamente olvidable; quemaduras de sol en la nariz; las uñas pintadas de negro;
  siempre lleva la capucha puesta; un perro viejo a sus pies; olor a hierbas medicinales; cicatrices de garras en el brazo;
  la ropa llena de bolsillos; una pluma en el sombrero; la cara muy redonda, de niño; arrugas de reír mucho;
  ceño permanentemente fruncido; un diente de menos al sonreír; mechón blanco en el pelo oscuro;
  un brazalete de cuero con runas; manos finas de quien nunca ha trabajado; espalda llena de cicatrices de látigo;
  el pelo teñido de un color imposible; habla con la boca llena; lleva un cuchillo a la vista, por si acaso;
  muy pálid{o|a}, evita el sol; la ropa huele a moho; lleva gafas de cristal grueso; una cicatriz que le cierra media sonrisa
`);
const DETALLES = split(`
  y un anillo de sello en el meñique; y siempre tiene frío; y las manos siempre en los bolsillos; y una risa ronca;
  y un ligero olor a vino; y un llavero que tintinea al andar; y mira mucho al suelo; y unas botas nuevas que chirrían;
  y un rosario de cuentas de madera; y la mirada muy viva; y muchas prisas; y un tatuaje en el dorso de la mano
`);

// ── Personalidad ─────────────────────────────────────────────────────────────

const RASGOS = split(`
  desconfiad{o|a}; generos{o|a} hasta el exceso; orgullos{o|a}; cobarde pero leal; curios{o|a}; cínic{o|a};
  supersticios{o|a}; ambicios{o|a}; amable con los niños, frí{o|a} con los adultos; mentiros{o|a} compulsiv{o|a};
  honrad{o|a} hasta la terquedad; impaciente; melancólic{o|a}; bromista; paranoic{o|a}; devot{o|a}; calculador{|a};
  tímid{o|a}; fanfarrón|fanfarrona; protector{|a}; resentid{o|a}; optimista sin remedio; perfeccionista; despistad{o|a};
  rencoros{o|a}; vanidos{o|a}; tacañ{o|a}; envidios{o|a}; leal hasta la muerte; servicial; hablador{|a}; callad{o|a};
  temerari{o|a}; prudente; sarcástic{o|a}; ingenu{o|a}; astut{o|a}; perezos{o|a}; trabajador{|a}; cotilla;
  dramátic{o|a}; estoic{o|a}; nervios{o|a}; tranquil{o|a}; arrogante; humilde; caprichos{o|a}; sensat{o|a};
  romántic{o|a}; pragmátic{o|a}; soñador{|a}; gruñón|gruñona; alegre; triste sin motivo aparente; coléric{o|a};
  paciente; obstinad{o|a}; indecis{o|a}; carismátic{o|a}; torpe en sociedad; galante; brusc{o|a}; adulador{|a};
  justiciero|justiciera; hipócrita; sincer{o|a} hasta la crueldad; compasiv{o|a}; vengativ{o|a}; agradecid{o|a};
  desagradecid{o|a}; ordenad{o|a}; caótic{o|a}; ritualista; fatalista; competitiv{o|a}; generos{o|a} con extraños;
  posesiv{o|a}; celos{o|a}; independiente; dependiente de los demás; aventurer{o|a}; casero|casera; glotón|glotona;
  austero|austera; amante del lujo; jugador{|a} empedernid{o|a}; bebedor{|a}; abstemi{o|a} y orgullos{o|a} de ello;
  cult{o|a} y pedante; analfabet{o|a} y list{o|a}; místic{o|a}; escéptic{o|a}; patriota; apátrida; nostálgic{o|a};
  rebelde; sumis{o|a}; mandón|mandona; manipulador{|a}; inocente; maliciosamente divertid{o|a}; teatral;
  discret{o|a}; indiscret{o|a}; protector{|a} con los animales; cruel con los débiles; valiente; temeros{o|a} de todo;
  hospitalari{o|a}; hurañ{o|a}; coqueto|coqueta; frí{o|a} y profesional; impulsiv{o|a}; metódic{o|a}
`);

// ── Forma de hablar ──────────────────────────────────────────────────────────

const MANERAS = split(`
  habla muy rápido; susurra como si le escucharan; cita refranes constantemente; nunca mira a los ojos;
  tutea a todo el mundo; usa palabras rebuscadas mal; se ríe de sus propias bromas; hace preguntas en vez de responder;
  tartamudea cuando miente; habla de sí en tercera persona; acento de otra región; interrumpe siempre;
  silencios largos antes de responder; gesticula mucho; suspira a menudo; muy formal, casi ceremonios{o|a};
  habla a gritos, como si todos fueran sordos; termina las frases de los demás; repite la última palabra que oye;
  canturrea entre frase y frase; usa diminutivos para todo; jura por santos que nadie conoce; habla en verso cuando se emociona;
  mezcla palabras de otro idioma; nunca dice «no» directamente; responde con anécdotas interminables;
  pide perdón por todo; se toca la nariz cuando piensa; habla muy despacio, midiendo cada palabra;
  usa motes para todo el mundo; exagera cada cifra; nunca recuerda los nombres; habla con su mascota más que con la gente;
  baja la voz para decir cosas obvias; se ríe en los momentos más inoportunos; usa jerga de ladrones; habla como un sermón;
  hace ruidos con la lengua al pensar; cuenta con los dedos mientras habla; mira al techo para recordar;
  da la razón a todo y luego hace lo que quiere; contesta con otra pregunta; empieza todo con «Bueno, pues…»;
  remata cada frase con «¿sabes?»; tiene la voz ronca de gritar en el mercado; habla con la boca medio tapada;
  se acerca demasiado al hablar; se aleja cuando le hablan; nunca termina las frases; tiene un vocabulario de marinero;
  habla con una cortesía exagerada; se queja de todo antes de ayudar; cambia de tema cuando se pone nervios{o|a};
  tiene una risa aguda y contagiosa; cita a un maestro que nadie conoce; usa metáforas de cocina;
  habla de la muerte con naturalidad; llama «criatura» a todo el mundo; usa títulos nobiliarios inventados;
  imita voces al contar historias; deletrea las palabras importantes; mastica algo mientras habla;
  habla mirando sus papeles; tiene una voz bellísima y lo sabe; murmura cuentas en voz baja;
  pregunta el precio de todo; habla en clave sobre «el asunto»; se santigua cada dos frases;
  comenta el tiempo sin parar; mezcla nombres y fechas; dice siempre la verdad, aunque duela;
  alarga las vocales al hablar; tiene un acento noble que intenta ocultar; tiene un acento rural que exagera;
  usa refranes al revés; habla muy bajito, hay que inclinarse para oírle; se frota las manos al negociar;
  no soporta el silencio y lo llena con cualquier cosa; da las gracias por todo, incluso por los insultos;
  habla con un deje cantarín; habla como si dictara una carta; usa el «vos» con todo el mundo; nunca usa nombres, solo «tú»;
  se presenta con todos sus títulos cada vez; hace reverencias exageradas; habla con frases de libro de caballerías;
  se ríe por la nariz; tose antes de decir algo importante; habla de los PJ como si no estuvieran delante;
  llama a todos por su oficio; pone voz de misterio para todo; habla con los ojos cerrados; repite «sin duda» sin parar;
  cuenta chistes malos y espera aplausos; se le traba la lengua con las erres; mezcla insultos con piropos;
  no para de quejarse de su espalda; se lamenta de que «antes todo era mejor»; habla con mucha calma, demasiada;
  se pone muy nervios{o|a} con las preguntas directas; responde siempre con un refrán y un guiño; habla en susurros teatrales
`);

// ── Ocupación ────────────────────────────────────────────────────────────────

const OCUPACIONES = split(`
  herrer{o|a}; posader{o|a}; contrabandista; escriba; guardia de la ciudad; curander{o|a}; mercader de especias;
  cazador{|a}; sacerdote|sacerdotisa; ladrón retirado|ladrona retirada; noble arruinad{o|a}; barquer{o|a}; alquimista;
  soldado desertor|soldado desertora; bardo|barda; prestamista; cartógraf{o|a}; enterrador{|a}; espía; granjer{o|a};
  mensajer{o|a}; juez|jueza; mercenari{o|a}; monje errante|monja errante; panader{o|a}; carpinter{o|a}; pescador{|a};
  tabernero|tabernera; molinero|molinera; pastor{|a}; leñador{|a}; minero|minera; tejedor{|a}; sastre|sastra;
  zapater{o|a}; curtidor{|a}; boticari{o|a}; barbero|barbera; cirujan{o|a} de campaña; partero|partera;
  bibliotecari{o|a}; archiver{o|a}; recaudador{|a} de impuestos; alguacil; carcelero|carcelera; verdugo|verduga;
  heraldo|heralda; cochero|cochera; moz{o|a} de cuadra; domador{|a} de caballos; criador{|a} de perros;
  apicultor{|a}; vinatero|vinatera; cervecer{o|a}; cociner{o|a} de una casa noble; criado|criada;
  mayordom{o|a}; preceptor|institutriz; escudero|escudera; caballer{o|a} sin señor; capitán de barco|capitana de barco;
  marinero|marinera; pirata retirad{o|a}; farero|farera; constructor{|a} de puentes; canter{o|a}; vidriero|vidriera;
  orfebre; joyero|joyera; prestidigitador{|a}; titiritero|titiritera; acróbata; adivin{o|a}; vendedor{|a} de reliquias falsas;
  coleccionista de curiosidades; buscador{|a} de tesoros; guía de montaña; trampero|trampera; peletero|peletera;
  explorador{|a}; traductor{|a}; diplomátic{o|a} de poca monta; abogad{o|a}; notari{o|a}; prestamista de empeños;
  usurer{o|a}; banquer{o|a}; comerciante de esclavos arrepentid{o|a}; mendig{o|a}; buhoner{o|a}; ropavejero|ropavejera;
  cazarrecompensas; asesin{o|a} a sueldo retirad{o|a}; falsificador{|a}; perista; tahúr|tahúra; luchador{|a} de foso;
  gladiador{|a}; instructor{|a} de esgrima; armer{o|a}; flechero|flechera; maestr{o|a} de obras; arquitect{o|a};
  pintor{|a} de retratos; escultor{|a}; poeta|poetisa; actor|actriz; músico callejero|música callejera; cantante de ópera;
  astrólog{o|a}; astrónom{o|a}; erudit{o|a}; profesor{|a}; estudiante eterno|estudiante eterna; novicio|novicia;
  ermitaño|ermitaña; peregrin{o|a}; predicador{|a} ambulante; inquisidor{|a}; templario|templaria; sepulturero|sepulturera;
  guardabosques; guardián de un faro|guardiana de un faro; cuidador{|a} de un cementerio; cartero|cartera; correo a caballo;
  moz{o|a} de carga; estibador{|a}; aguador{|a}; deshollinador{|a}; carbonero|carbonera; herbolari{o|a};
  envenenador{|a} discret{o|a}; curander{o|a} de animales; ganader{o|a}; lechero|lechera; quesero|quesera;
  dueñ{o|a} de un burdel; dueñ{o|a} de una casa de apuestas; prestamista de la mafia local; recadero|recadera
`);

// ── Quiere ───────────────────────────────────────────────────────────────────

const MOTIVACIONES = split(`
  saldar una deuda antes de que sea tarde; vengar a un familiar; salir de la ciudad sin que nadie lo sepa;
  encontrar a alguien que desapareció; demostrar que vale más de lo que creen; proteger un lugar sagrado;
  hacerse rico rápido; recuperar algo que le robaron; ganarse el perdón de alguien; ascender en su gremio;
  descubrir la verdad sobre su origen; que le dejen en paz; casarse por amor y no por conveniencia;
  romper un juramento sin perder el honor; conseguir una cura; derrocar a quien manda; abrir su propio negocio;
  volver a casa después de muchos años; enterrar a alguien como es debido; aprender a leer; ver el mar antes de morir;
  limpiar el nombre de su familia; recuperar las tierras de su abuelo; encontrar un maestro que le enseñe;
  pagar la dote de su hermana; escapar de un matrimonio concertado; que su hijo no siga sus pasos;
  conseguir un título nobiliario; ganar un torneo; escribir la gran obra de su vida; reunir a su antigua banda;
  sacar a alguien de la cárcel; encontrar el arma que mató a su padre; ser recordad{o|a} cuando muera;
  conseguir un barco propio; cumplir la última voluntad de un amigo; convencer a todos de que el peligro es real;
  vender un objeto maldito sin que se note; ganarse la confianza de los PJ para usarlos; conocer a un héroe de leyenda;
  encontrar un amor perdido; montar una revuelta; destruir un libro peligroso; aprender magia; olvidar algo que hizo;
  que su gremio le readmita; encontrar a su gemel{o|a}; probar su inocencia; tener una vida tranquila de una vez;
  conseguir comida para su aldea este invierno; ver caer a su rival; vengarse de un antiguo socio;
  cobrar una recompensa; recuperar a su perro; ganar una apuesta absurda; sobrevivir al próximo invierno;
  reconstruir su taller quemado; romper una maldición familiar; descubrir quién le traicionó; que le respeten de verdad;
  dejar la bebida; encontrar un lugar al que pertenecer; proteger a su aprendiz; terminar un mapa de toda la región;
  cumplir una promesa de infancia; viajar a otro continente; salvar el negocio familiar; demostrar que los dioses no existen;
  demostrar que los dioses existen; reunir dinero para un rescate; descubrir qué hay al otro lado de la montaña;
  ser admitid{o|a} en una orden; que nadie descubra su pasado; liberar a alguien de una deuda; conseguir el perdón de los dioses;
  atrapar al monstruo que acecha el camino; ganarse un lugar en la corte; cobrarse un favor antiguo;
  vender todo lo que tiene y empezar de cero; encontrar una reliquia de su familia; que su hija sea feliz;
  que el gremio de ladrones le deje en paz; ganar suficiente para retirarse al campo; encontrar al autor de un libro;
  ganarse el favor de un mago poderoso; que el señor local caiga en desgracia; encontrar una planta que solo crece en ruinas;
  apadrinar a un huérfano; volver a ver a su maestro antes de que muera; conseguir que publiquen sus poemas;
  que nadie pase hambre en su calle; ver arder el castillo que le arrebataron; encontrar una ciudad perdida;
  descubrir qué le pasó a su hermano en la guerra; conseguir la llave de la biblioteca prohibida; entrar en una academia;
  quitarse un tatuaje que le delata; recuperar su espada; poner fin a una enemistad entre familias;
  que su pueblo se olvide de un escándalo; encontrar quien le enseñe a luchar; vivir una gran aventura, aunque sea una
`);

// ── Teme ─────────────────────────────────────────────────────────────────────

const MIEDOS = split(`
  que descubran quién es; el agua profunda; volver a ser pobre; la oscuridad; perder a su familia; la magia; envejecer;
  quedarse sol{o|a}; a una persona concreta; el fuego; fracasar en público; las alturas; a los muertos; a la ley;
  que su secreto salga a la luz; los espacios cerrados; las arañas; los perros; los caballos; las tormentas;
  los hechiceros; los médicos; la sangre; las multitudes; el silencio; los espejos; las profecías;
  a su propio padre; a su propia madre; a los niños; a los nobles; a los soldados; a la Iglesia; a los extranjeros;
  a los elfos y a cualquier cosa no humana; morir sin dejar nada; que le olviden; equivocarse otra vez; la enfermedad;
  volverse loc{o|a}; dormir y no despertar; los bosques de noche; los barcos; el hambre; ser una carga;
  que le traicionen de nuevo; las deudas; el invierno; las serpientes; los insectos; a los dioses;
  a un demonio con el que hizo un trato; a su antiguo maestro; a su propia ira; a la bebida; a los fantasmas;
  a la gente que le recuerda a alguien; a los cuervos; a las cuevas; al mar abierto; a la guerra;
  que alguien lea su diario; que le reconozcan por la calle; perder la vista; perder las manos; a los cementerios;
  a las brujas; a la luna llena; a los ríos; a las campanas; a los gatos negros; a su propio reflejo;
  a que le quiten su negocio; a hablar en público; a tomar decisiones; a que le encierren; a quedarse sin trabajo;
  a hacerse viej{o|a} sin haber hecho nada; a los venenos; a las maldiciones; a los recaudadores; a los ruidos de noche;
  a los hechizos de memoria; a quedarse ciego; a las alcantarillas; a que su hijo descubra la verdad; a los barcos fantasma;
  a las tabernas llenas; a los mercaderes de esclavos; a una canción concreta; a la nieve; a los incendios;
  a que se acabe el dinero del mes; a que le pidan explicaciones; a los jueces; a los lobos; a la soledad del camino;
  a los dragones, aunque nunca ha visto uno; a la verdad; a ser feliz y perderlo todo; a sus sueños
`);

// ── Secreto ──────────────────────────────────────────────────────────────────

const SECRETOS = split(`
  trabaja para el enemigo; tiene un hijo que nadie conoce; robó el dinero con el que abrió su negocio;
  mató a alguien en defensa propia y lo ocultó; es de sangre noble; debe dinero a gente peligrosa;
  sabe dónde está un tesoro, pero no puede llegar; está enferm{o|a} y no se lo ha dicho a nadie;
  escribe cartas anónimas al gobernante; es un impostor: la persona verdadera murió|es una impostora: la persona verdadera murió;
  pertenece a una secta; está enamorad{o|a} de alguien prohibido; vio algo que no debía; puede usar magia y lo esconde;
  traicionó a sus antiguos compañeros; conoce a uno de los PJ de antes; es un desertor buscado|es una desertora buscada;
  tiene otra familia en otra ciudad; envenenó a su antiguo jefe; falsifica documentos por las noches;
  guarda en su sótano algo que no debería existir; es hij{o|a} ilegítim{o|a} del señor local; no sabe leer y lo disimula;
  vende información a los dos bandos; hizo un pacto con una criatura del bosque; ya ha muerto una vez;
  es la persona a la que todos buscan; esconde a un fugitivo en su casa; tiene una pierna de madera y nadie lo sabe;
  oye voces que le dicen qué hacer; su verdadero nombre está en un cartel de «se busca»; le pagaron por vigilar a los PJ;
  provocó el incendio que arrasó el barrio; perdió en el juego la herencia de su familia; es un fantasma y no lo sabe;
  colecciona algo macabro; está planeando huir esta misma noche; sabe quién mató al anterior alcalde;
  robó un objeto sagrado del templo; se hace pasar por viud{o|a} pero su pareja vive; trabaja para un dragón;
  tiene una deuda de sangre con una familia noble; le persigue un cazador de recompensas;
  la carta que lleva encima podría empezar una guerra; vive de una pensión de alguien que lleva años muert{o|a};
  tiene un gemelo idéntico que comete crímenes|tiene una gemela idéntica que comete crímenes; abandonó a su familia hace años;
  hizo trampas para ganar su puesto; conoce un pasadizo secreto bajo la ciudad; fue sacerdote y renegó|fue sacerdotisa y renegó;
  aún escribe a un amor de juventud que se casó con otra persona; es la persona que tiene la otra mitad de un mapa;
  sabe que el pozo del pueblo está envenenado; denunció a su mejor amigo a la guardia; tiene un tatuaje de una banda criminal;
  cambió a un bebé al nacer; esconde un huevo de criatura mágica; su licantropía empieza a notarse;
  roba pequeñas cosas sin poder evitarlo; cree que es la reencarnación de un rey antiguo; su negocio es una tapadera;
  lleva años envenenando poco a poco a alguien; firmó un contrato que no entendió; es más viej{o|a} de lo que parece, mucho más;
  sabe hablar con los animales; perdió una apuesta y debe un favor terrible; protegió a un asesino por amor;
  tiene la llave de una cripta sellada; fue quien abrió la puerta a los invasores; guarda las cenizas de alguien en una caja;
  su mascota es un espía de otra persona; está escribiendo un libro sobre los PJ; es informante de la guardia;
  tiene una segunda identidad como bandolero enmascarado|tiene una segunda identidad como bandolera enmascarada;
  su matrimonio es una farsa pactada; sabe dónde está enterrado el antiguo rey; es quien escribe las pasquinadas contra el alcalde;
  le debe la vida a un monstruo; su abuela fue una bruja quemada en la plaza; tiene un diario con los secretos de medio pueblo;
  le pagan por perder combates; en realidad es analfabet{o|a} y todos sus contratos los lee su aprendiz;
  vende las sobras de la cocina noble como manjares; hizo un juramento de silencio que está a punto de romper;
  esconde monedas falsas en su colchón; es quien guía a los saqueadores hasta las granjas;
  está cavando un túnel bajo su casa; desea en secreto que su señor muera; cree que uno de los PJ es su hij{o|a} perdid{o|a};
  sabe que el héroe local es un fraude; tiene una cicatriz de un ritual prohibido; guarda la corona robada de un reino vecino;
  le chantajean con una carta de amor; tiene un pacto con el gremio de asesinos; es inmune a los venenos y no sabe por qué;
  ha visto el futuro y no le gusta; sueña cada noche con un lugar que no conoce; sabe quién es el verdadero heredero;
  fue quien envenenó el ganado del vecino; está perdidamente enamorad{o|a} de un PJ
`);

// ── Bolsas (sin repetir hasta agotar) ────────────────────────────────────────

const bags = new Map();
function draw(key, list) {
  let bag = bags.get(key);
  if (!bag || !bag.length) {
    bag = [...list];
    for (let i = bag.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [bag[i], bag[j]] = [bag[j], bag[i]]; }
    bags.set(key, bag);
  }
  return bag.pop();
}

// Género a partir del nombre (para nombres de tablas propias, uno fijo por nombre).
function genderOf(name) {
  const first = String(name || '').trim().split(/\s+/)[0]?.toLowerCase() || '';
  if (FEMALE.has(first)) return 'f';
  if (MALE.has(first)) return 'm';
  let h = 0;
  for (const ch of first) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 2 ? 'f' : 'm';
}

// Concordancia con el género:
//   «fanfarrón|fanfarrona» → alternativas completas (masculino|femenino);
//   «desconfiad{o|a}», «calculador{|a}» → terminaciones dentro de la palabra.
function agree(text, g) {
  const parts = [];
  let depth = 0;
  let cur = '';
  for (const ch of text) {
    if (ch === '{') depth++;
    if (ch === '}') depth--;
    if (ch === '|' && depth === 0) { parts.push(cur); cur = ''; continue; }
    cur += ch;
  }
  parts.push(cur);
  const chosen = parts.length > 1 ? parts[g === 'f' ? 1 : 0] : parts[0];
  return chosen.replace(/\{([^|}]*)\|([^}]*)\}/g, (_, m, f) => (g === 'f' ? f : m)).trim();
}

const chance = p => Math.random() < p;

export const BUILTIN_NPC = {
  nombre: () => {
    const female = chance(0.5);
    const first = draw(female ? 'nf' : 'nm', female ? NOMBRES_F : NOMBRES_M);
    if (chance(0.08)) return `${first} ${agree(draw('apodo', APODOS), female ? 'f' : 'm')}`;
    return `${first} ${draw('apellido', APELLIDOS)}`;
  },
  aspecto: npc => {
    const g = genderOf(npc?.nombre);
    const base = agree(draw('aspecto', ASPECTOS), g);
    return chance(0.3) ? `${base} ${draw('detalle', DETALLES)}` : base;
  },
  rasgo: npc => {
    const g = genderOf(npc?.nombre);
    const a = agree(draw('rasgo', RASGOS), g);
    if (!chance(0.35)) return a;
    const b = agree(draw('rasgo', RASGOS), g);
    return b === a ? a : `${a}, pero ${b}`;
  },
  manera: npc => agree(draw('manera', MANERAS), genderOf(npc?.nombre)),
  ocupacion: npc => agree(draw('ocupacion', OCUPACIONES), genderOf(npc?.nombre)),
  motivacion: npc => agree(draw('motivacion', MOTIVACIONES), genderOf(npc?.nombre)),
  miedo: npc => agree(draw('miedo', MIEDOS), genderOf(npc?.nombre)),
  secreto: npc => agree(draw('secreto', SECRETOS), genderOf(npc?.nombre)),
};

// Para comprobar el tamaño de las listas.
export const NPC_LIST_SIZES = {
  nombres: NOMBRES_F.length + NOMBRES_M.length, apellidos: APELLIDOS.length, aspectos: ASPECTOS.length,
  rasgos: RASGOS.length, maneras: MANERAS.length, ocupaciones: OCUPACIONES.length,
  motivaciones: MOTIVACIONES.length, miedos: MIEDOS.length, secretos: SECRETOS.length,
};

// Texto de la página del PNJ (con la misma estructura que la plantilla).
export function npcPage(npc) {
  return `> [!info] Datos
> **Ocupación:** ${npc.ocupacion || ''}
> **Ubicación habitual:**
> **Estado:** Vivo

## Descripción
${npc.aspecto ? `${npc.aspecto[0].toUpperCase()}${npc.aspecto.slice(1)}.` : ''} ${npc.manera ? `${npc.manera[0].toUpperCase()}${npc.manera.slice(1)}.` : ''}

## Personalidad
${npc.rasgo ? `${npc.rasgo[0].toUpperCase()}${npc.rasgo.slice(1)}.` : ''}
- **Quiere:** ${npc.motivacion || ''}
- **Teme:** ${npc.miedo || ''}

## Historia con el grupo
-

<dm-section>
**Secreto:** ${npc.secreto || ''}
</dm-section>
`;
}
