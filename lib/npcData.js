// Listas del generador de PNJ (fantasía genérica, sin ambientación concreta).
// El DM puede sustituir cualquiera por una tabla de su campaña.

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

const NOMBRES = [
  'Aldric', 'Bruna', 'Cassian', 'Dalia', 'Edmund', 'Fiora', 'Gareth', 'Helena', 'Ilian', 'Jessa', 'Kael', 'Lyra',
  'Marek', 'Nadia', 'Orsin', 'Petra', 'Quillon', 'Rhea', 'Soren', 'Talia', 'Ulric', 'Vera', 'Wendell', 'Ximena',
  'Yorick', 'Zaira', 'Aurelio', 'Brisa', 'Corvin', 'Doria', 'Elian', 'Fenna', 'Gildas', 'Hesper', 'Isolda', 'Jorvik',
  'Kira', 'Lucan', 'Maelis', 'Nerys', 'Osric', 'Perla', 'Rowan', 'Selene', 'Tobías', 'Ursa', 'Varo', 'Wren',
];
const APELLIDOS = [
  'Ashford', 'Brezal', 'Cuervonegro', 'del Vado', 'Escarcha', 'Fuentehonda', 'Grisán', 'Hierro', 'de Iriarte', 'Juncal',
  'Lobato', 'Marisma', 'Nieblas', 'Olmedo', 'Peñalta', 'Quintana', 'Robledo', 'Salvatierra', 'Torres', 'Umbría',
  'Valdés', 'Zarzal', 'Piedrafría', 'Ventisca', 'Carmesí', 'Rocamora', 'Altamira', 'Sauce', 'Brasa', 'Montenegro',
];
const ASPECTOS = [
  'una cicatriz que le cruza la ceja', 'ropas caras pero remendadas', 'manos manchadas de tinta', 'ojos de distinto color',
  'un tatuaje que intenta ocultar', 'siempre lleva guantes', 'la cabeza afeitada y una barba trenzada', 'cojea levemente',
  'joyas que no le pegan', 'huele a humo y a especias', 'muy alto y encorvado', 'pecas y pelo rojo alborotado',
  'una mirada que no parpadea', 'ropa de luto', 'un parche en el ojo', 'uñas mordidas hasta la carne',
  'sonrisa con un diente de oro', 'piel curtida por el sol', 'impecable, ni una arruga', 'lleva un amuleto que toca a menudo',
  'voz demasiado grave para su tamaño', 'pelo canoso prematuro', 'botas de viaje gastadas', 'una quemadura antigua en la mano',
];
const RASGOS = [
  'desconfiado', 'generoso hasta el exceso', 'orgulloso', 'cobarde pero leal', 'curioso', 'cínico', 'supersticioso',
  'ambicioso', 'amable con los niños, frío con los adultos', 'mentiroso compulsivo', 'honrado hasta la terquedad',
  'impaciente', 'melancólico', 'bromista', 'paranoico', 'devoto', 'calculador', 'tímido', 'fanfarrón', 'protector',
  'resentido', 'optimista sin remedio', 'perfeccionista', 'despistado',
];
const MANERAS = [
  'habla muy rápido', 'susurra como si le escucharan', 'cita refranes constantemente', 'nunca mira a los ojos',
  'tutea a todo el mundo', 'usa palabras rebuscadas mal', 'se ríe de sus propias bromas', 'hace preguntas en vez de responder',
  'tartamudea cuando miente', 'habla de sí en tercera persona', 'acento de otra región', 'interrumpe siempre',
  'silencios largos antes de responder', 'gesticula mucho', 'suspira a menudo', 'muy formal, casi ceremonioso',
];
const OCUPACIONES = [
  'herrero', 'posadera', 'contrabandista', 'escriba', 'guardia de la ciudad', 'curandera', 'mercader de especias',
  'cazador', 'sacerdote', 'ladrona retirada', 'noble arruinado', 'barquera', 'alquimista', 'soldado desertor',
  'bardo', 'prestamista', 'cartógrafa', 'enterrador', 'espía', 'granjera', 'mensajero', 'juez', 'mercenaria', 'monje errante',
];
const MOTIVACIONES = [
  'saldar una deuda antes de que sea tarde', 'vengar a un familiar', 'salir de la ciudad sin que nadie lo sepa',
  'encontrar a alguien que desapareció', 'demostrar que vale más de lo que creen', 'proteger un lugar sagrado',
  'hacerse rico rápido', 'recuperar algo que le robaron', 'ganarse el perdón de alguien', 'ascender en su gremio',
  'descubrir la verdad sobre su origen', 'que le dejen en paz', 'casarse por amor y no por conveniencia',
  'romper un juramento sin perder el honor', 'conseguir una cura', 'derrocar a quien manda',
];
const MIEDOS = [
  'que descubran quién es', 'el agua profunda', 'volver a ser pobre', 'la oscuridad', 'perder a su familia',
  'la magia', 'envejecer', 'quedarse solo', 'a una persona concreta', 'el fuego', 'fracasar en público',
  'las alturas', 'a los muertos', 'a la ley', 'que su secreto salga a la luz',
];
const SECRETOS = [
  'trabaja para el enemigo', 'tiene un hijo que nadie conoce', 'robó el dinero con el que abrió su negocio',
  'mató a alguien en defensa propia y lo ocultó', 'es de sangre noble', 'debe dinero a gente peligrosa',
  'sabe dónde está un tesoro, pero no puede llegar', 'está enfermo y no se lo ha dicho a nadie',
  'escribe cartas anónimas al gobernante', 'es un impostor: el verdadero murió', 'pertenece a una secta',
  'está enamorado de alguien prohibido', 'vio algo que no debía', 'puede usar magia y lo esconde',
  'traicionó a sus antiguos compañeros', 'conoce a uno de los PJ de antes',
];

const pick = list => list[Math.floor(Math.random() * list.length)];

export const BUILTIN_NPC = {
  nombre: () => `${pick(NOMBRES)} ${pick(APELLIDOS)}`,
  aspecto: () => pick(ASPECTOS),
  rasgo: () => pick(RASGOS),
  manera: () => pick(MANERAS),
  ocupacion: () => pick(OCUPACIONES),
  motivacion: () => pick(MOTIVACIONES),
  miedo: () => pick(MIEDOS),
  secreto: () => pick(SECRETOS),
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
