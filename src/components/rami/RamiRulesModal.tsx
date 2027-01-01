import { BookOpen, CheckCircle2, Sparkles, X, XCircle } from 'lucide-react';
import { useEffect } from 'react';
import { useI18n } from '../../i18n/LanguageContext';

interface RamiRulesModalProps {
  open: boolean;
  openingThreshold: 30 | 51;
  targetScore: 100 | 200;
  onClose: () => void;
}

export function RamiRulesModal({
  open,
  openingThreshold,
  targetScore,
  onClose,
}: RamiRulesModalProps) {
  const { lang } = useI18n();

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, open]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-4"
      role="dialog"
      aria-modal="true"
      data-testid="rami-rules-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[85dvh] flex flex-col rounded-3xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-emerald-400" />
            <h2 className="text-sm font-black text-white">
              {lang === 'fr' ? 'Règles du Rami (Tierce Franche stricte)' : 'Rami Rules (Strict Pure Run)'}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={lang === 'fr' ? 'Fermer' : 'Close'}
            className="min-w-[38px] min-h-[38px] rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center text-slate-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs text-slate-200 leading-relaxed">
          <section className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1">
            <h3 className="font-black text-emerald-300 uppercase tracking-wide text-[11px]">
              {lang === 'fr'
                ? `Ouverture obligatoire : ${openingThreshold} pts + Tierce Franche`
                : `Required Opening: ${openingThreshold} pts + Strict Pure Run`}
            </h3>
            <p>
              {lang === 'fr'
                ? 'Pour votre première pose, vous devez réunir AU MOINS une tierce franche stricte (suite de 3+ cartes consécutives de même couleur, SANS aucun Joker dans cette combinaison) ET atteindre le total minimal.'
                : 'For your first meld, you MUST lay down at least one strict pure run (3+ consecutive cards of the same suit with ZERO Jokers inside that meld) AND reach the minimum point total.'}
            </p>
            <div className="pt-1 space-y-1 text-[11px]">
              <div className="flex items-center gap-1.5 text-emerald-300 font-bold">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>4♥ 5♥ 6♥ · A♠ 2♠ 3♠ · Q♣ K♣ A♣</span>
              </div>
              <div className="flex items-center gap-1.5 text-rose-300 font-bold">
                <XCircle className="w-3.5 h-3.5 shrink-0" />
                <span>
                  {lang === 'fr'
                    ? '4♥ 5♥ 6♥ 🃏 (Joker interdit dans la tierce franche) · K♠ A♠ 2♠ (boucle interdite)'
                    : '4♥ 5♥ 6♥ 🃏 (No Joker allowed inside the pure run) · K♠ A♠ 2♠ (no wrap)'}
                </span>
              </div>
            </div>
          </section>

          <section className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1">
            <h3 className="font-black text-amber-300 uppercase tracking-wide text-[11px]">
              {lang === 'fr' ? 'Valeurs des cartes (108 cartes)' : 'Card Values (108 Cards)'}
            </h3>
            <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
              <li>2 – 10 : {lang === 'fr' ? 'valeur faciale' : 'face value'}</li>
              <li>J, Q, K : 10 pts</li>
              <li>{lang === 'fr' ? 'As : 1 pt (A-2-3), 11 pts (Q-K-A ou resté en main)' : 'Ace: 1 pt (A-2-3), 11 pts (Q-K-A or in hand)'}</li>
              <li>{lang === 'fr' ? 'Joker 🃏 : 0 pt en combinaison (20 pts de pénalité si resté en main)' : 'Joker 🃏: 0 pts in a meld (20 pt penalty if left in hand)'}</li>
            </ul>
          </section>

          <section className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1">
            <h3 className="font-black text-indigo-300 uppercase tracking-wide text-[11px] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'Après l’ouverture & Fin de manche' : 'After Opening & Round End'}
            </h3>
            <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
              <li>
                {lang === 'fr'
                  ? 'Posez librement des brelans, carrés ou suites (avec ou sans Joker).'
                  : 'Lay down any sets or runs (with or without Jokers).'}
              </li>
              <li>
                {lang === 'fr'
                  ? 'Touchez une combinaison sur la table avec 1 carte sélectionnée pour coller ou récupérer un Joker.'
                  : 'Tap any table meld with 1 card selected to extend it or reclaim a Joker.'}
              </li>
              <li>
                {lang === 'fr'
                  ? `Rami Sec (tout poser avant ouverture) : pénalités adverses ×2 ! Objectif : score le plus bas à ${targetScore} pts.`
                  : `Rami Sec (empty hand on opening turn): opponent penalties ×2! Lowest score when someone hits ${targetScore} pts wins.`}
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
