// Tema que ve cada usuario dentro de una campaña.
//
// Cada uno elige el suyo entre los temas generales y los que el DM creó para
// esa campaña. Se guarda en este navegador, por campaña. Por defecto, Arcanum.

import { useCallback, useEffect, useState } from 'react';
import { DEFAULT_PRESET, MOVED_TO_CAMPAIGN, PRESETS, applyVars, buildVars, isValidChoice, varsForChoice } from '../lib/themes';

const choiceKey = id => `arcanum-theme:${id}`;

export function useCampaignTheme(campaign) {
  const campaignId = campaign?.id;
  const campaignThemes = campaign?.themes || [];
  const [stored, setStored] = useState(DEFAULT_PRESET);

  useEffect(() => {
    if (!campaignId) return;
    try {
      // En Caminapiedras se respeta el tema que cada uno tenía en la web antigua.
      const legacy = campaignId === 'archivo' ? localStorage.getItem('wiki-theme') : null;
      setStored(localStorage.getItem(choiceKey(campaignId)) || legacy || DEFAULT_PRESET);
    } catch { setStored(DEFAULT_PRESET); }
  }, [campaignId]);

  // Quien tenía elegido uno de los temas del Cosmere sigue con él (ahora es
  // de la campaña). Si el DM borró el tema que tenías, vuelves a Arcanum.
  const wanted = MOVED_TO_CAMPAIGN.includes(stored) ? `c:${stored}` : stored;
  const choice = isValidChoice(wanted, campaignThemes) ? wanted : DEFAULT_PRESET;

  const themesJson = JSON.stringify(campaignThemes);
  useEffect(() => {
    if (campaignId) applyVars(varsForChoice(choice, campaignThemes), campaignId);
  }, [campaignId, choice, themesJson]); // eslint-disable-line react-hooks/exhaustive-deps

  const setChoice = useCallback(value => {
    setStored(value);
    try { localStorage.setItem(choiceKey(campaignId), value); } catch {}
  }, [campaignId]);

  return { choice, setChoice };
}

// Fuera de las campañas (lista de campañas, cuenta…) siempre se ve Arcanum.
export function applyAppTheme() {
  applyVars(buildVars(PRESETS[DEFAULT_PRESET]));
}
