// Plantillas de página para el editor. Además de estas, cualquier página
// dentro de la carpeta "Plantillas/" de la campaña sirve de plantilla (como en
// Obsidian). Variables: {{title}}, {{date}} y {{time}}.

export const TEMPLATE_FOLDER = 'Plantillas';

export const BUILTIN_TEMPLATES = [
  {
    id: 'pnj',
    name: '🧑 Personaje (PNJ)',
    content: `![[retrato.png|300]]

> [!info] Datos
> **Raza / ascendencia:** 
> **Ocupación:** 
> **Afiliación:** 
> **Ubicación habitual:** 
> **Estado:** Vivo

## Descripción
Aspecto, forma de hablar, rasgos que se recuerdan.

## Personalidad
- **Quiere:** 
- **Teme:** 
- **Secreto:** 

## Relaciones
- [[ ]] — 

## Historia con el grupo
- 

<dm-section>
**Lo que oculta:** 
**Ganchos:** 
**Estadísticas:** 
</dm-section>
`,
  },
  {
    id: 'lugar',
    name: '🏰 Lugar',
    content: `![[mapa.png]]

> [!info] Datos
> **Región:** 
> **Tipo:** Ciudad / Ruina / Fortaleza…
> **Gobierno:** 
> **Población:** 

## Descripción
Qué se ve, se oye y se huele al llegar.

## Lugares de interés
- **** — 

## Personajes
- [[ ]] — 

## Rumores
1. 
2. 

<dm-section>
**La verdad sobre este lugar:** 
**Encuentros posibles:** 
</dm-section>
`,
  },
  {
    id: 'faccion',
    name: '⚔️ Facción u organización',
    content: `> [!info] Datos
> **Líder:** [[ ]]
> **Sede:** [[ ]]
> **Símbolo:** 
> **Actitud hacia el grupo:** Neutral

## Objetivos
- 

## Miembros destacados
- [[ ]] — 

## Aliados y enemigos
- **Aliados:** 
- **Enemigos:** 

## Historia


<dm-section>
**Planes secretos:** 
**Recursos:** 
</dm-section>
`,
  },
  {
    id: 'objeto',
    name: '💎 Objeto',
    content: `![[objeto.png|250]]

> [!info] Datos
> **Tipo:** 
> **Rareza:** 
> **Portador actual:** [[ ]]

## Descripción


## Propiedades
- 

## Historia


<dm-section>
**Poder oculto / maldición:** 
</dm-section>
`,
  },
  {
    id: 'criatura',
    name: '🐉 Criatura o enemigo',
    content: `![[criatura.png|300]]

> [!warning] Peligro
> **Nivel de amenaza:** 
> **Hábitat:** 

## Descripción


## Comportamiento


## Debilidades conocidas
- 

<dm-section>
**Estadísticas:** 
**Tácticas:** 
**Botín:** 
</dm-section>
`,
  },
  {
    id: 'sesion',
    name: '📜 Diario de sesión',
    content: `> [!note] Sesión
> **Fecha:** {{date}}
> **Jugadores:** 

## Anteriormente…


## Lo que pasó
- 

## Personajes importantes
- [[ ]]

## Botín y recompensas
- 

## Cabos sueltos
- [ ] 

<dm-section>
**Notas para la próxima sesión:** 
</dm-section>
`,
  },
  {
    id: 'evento',
    name: '⏳ Acontecimiento histórico',
    content: `> [!info] Datos
> **Fecha:** 
> **Lugar:** [[ ]]
> **Implicados:** [[ ]]

## Qué ocurrió


## Consecuencias
- 

<dm-section>
**Lo que nadie sabe:** 
</dm-section>
`,
  },
];

export function fillTemplate(text, { title = '' } = {}) {
  const now = new Date();
  return String(text || '')
    .replace(/\{\{\s*title\s*\}\}/gi, title)
    .replace(/\{\{\s*date\s*\}\}/gi, now.toLocaleDateString('es-ES'))
    .replace(/\{\{\s*time\s*\}\}/gi, now.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }));
}

export function isTemplatePage(slug) {
  return slug.toLowerCase().startsWith(`${TEMPLATE_FOLDER.toLowerCase()}/`);
}
