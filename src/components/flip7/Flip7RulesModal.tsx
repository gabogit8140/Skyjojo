import { BookOpen, Shield, Snowflake, Sparkles, X, Zap } from 'lucide-react';
import { useEffect } from 'react';
import { useI18n } from '../../i18n/LanguageContext';

interface Flip7RulesModalProps {
  open: boolean;
  onClose: () => void;
}

export function Flip7RulesModal({ open, onClose }: Flip7RulesModalProps) {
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
      aria-label={lang === 'fr' ? 'Règles de Flip 7' : 'Flip 7 Rules'}
      data-testid="flip7-rules-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg max-h-[85dvh] flex flex-col rounded-3xl bg-slate-900 border border-white/15 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-4 py-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-2">
            <BookOpen className="w-4 h-4 text-amber-400" />
            <h2 className="text-sm font-black text-white">
              {lang === 'fr' ? 'Règles de Flip 7' : 'Flip 7 Rules'}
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
              {lang === 'fr' ? 'Objectif (200 points)' : 'Goal (200 Points)'}
            </h3>
            <p>
              {lang === 'fr'
                ? 'Stop ou encore ! À votre tour, choisissez PIOCHER (HIT) ou GARDER (STAY). Si vous piochez un chiffre que vous avez déjà, vous BRÛLEZ (0 point pour la manche). Le premier à 200 points gagne !'
                : 'Press your luck! On your turn, choose HIT or STAY. Drawing a number you already hold causes a BUST (0 points for the round). First player to reach 200 points wins!'}
            </p>
          </section>

          <section className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1">
            <h3 className="font-black text-amber-300 uppercase tracking-wide text-[11px]">
              {lang === 'fr' ? 'Paquet officiel (94 cartes)' : 'Official Deck (94 Cards)'}
            </h3>
            <ul className="list-disc pl-4 space-y-0.5 text-slate-300">
              <li>
                {lang === 'fr'
                  ? '79 cartes Chiffre : 1×0, 1×1, 2×2, … jusqu’à 12×12 (plus le chiffre est haut, plus il est risqué !)'
                  : '79 Number cards: one 0, one 1, two 2s, … up to twelve 12s (higher numbers are more common & risky!).'}
              </li>
              <li>
                {lang === 'fr'
                  ? '6 cartes Modificateur : +2, +4, +6, +8, +10 et ×2 (×2 double uniquement la somme des chiffres).'
                  : '6 Modifier cards: +2, +4, +6, +8, +10 and ×2 (×2 doubles your number sum only).'}
              </li>
              <li>
                {lang === 'fr'
                  ? 'Bonus FLIP 7 : alignez 7 cartes uniques pour arrêter instantanément la manche et gagner +15 points !'
                  : 'FLIP 7 Bonus: collect 7 unique numbers to instantly end the round and score +15 bonus points!'}
              </li>
            </ul>
          </section>

          <section className="p-3 rounded-2xl bg-slate-950/80 border border-slate-800 space-y-1.5">
            <h3 className="font-black text-indigo-300 uppercase tracking-wide text-[11px]">
              {lang === 'fr' ? 'Cartes Action (9 cartes)' : 'Action Cards (9 Cards)'}
            </h3>
            <div className="flex items-start gap-2">
              <Snowflake className="w-4 h-4 text-cyan-300 shrink-0 mt-0.5" />
              <span>
                <strong>FREEZE (×3)</strong> —{' '}
                {lang === 'fr'
                  ? 'Force un joueur actif à s’arrêter et encaisser ses points actuels.'
                  : 'Forces an active player to stop immediately and bank their current score.'}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Zap className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
              <span>
                <strong>FLIP 3 (×3)</strong> —{' '}
                {lang === 'fr'
                  ? 'Force la cible à piocher 3 cartes consécutives.'
                  : 'Forces the target player to draw 3 cards in a row.'}
              </span>
            </div>
            <div className="flex items-start gap-2">
              <Shield className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
              <span>
                <strong>SECOND CHANCE (×3)</strong> —{' '}
                {lang === 'fr'
                  ? 'Bouclier qui annule le prochain doublon au lieu de brûler.'
                  : 'Shield that absorbs one duplicate number instead of busting.'}
              </span>
            </div>
          </section>

          <section className="p-3 rounded-2xl bg-fuchsia-950/40 border border-fuchsia-500/40 space-y-1.5">
            <h3 className="font-black text-fuchsia-300 uppercase tracking-wide text-[11px] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              {lang === 'fr' ? 'Cartes Magiques (8 cartes bonus)' : 'Magic Cards (8 Bonus Cards)'}
            </h3>
            <ul className="space-y-1 text-slate-200">
              <li>
                <strong>✨ Wild (×2)</strong> —{' '}
                {lang === 'fr'
                  ? 'Compte comme un emplacement unique vers Flip 7, ne brûle jamais (0 pt).'
                  : 'Counts as a unique slot toward Flip 7, never busts (0 pts).'}
              </li>
              <li>
                <strong>🔮 Oracle (×2)</strong> —{' '}
                {lang === 'fr'
                  ? 'Révèle les 2 prochaines cartes du paquet avant votre prochain choix (vous gardez la main).'
                  : 'Reveals the next 2 cards on top of the deck before you decide (keeps your turn).'}
              </li>
              <li>
                <strong>🍀 Lucky +5 (×2)</strong> —{' '}
                {lang === 'fr'
                  ? 'Ajoute +5 points bonus si vous ne brûlez pas cette manche.'
                  : 'Adds +5 bonus points if you do not bust this round.'}
              </li>
              <li>
                <strong>🔄 Swap High (×2)</strong> —{' '}
                {lang === 'fr'
                  ? 'Échange votre plus petite carte avec la plus haute d’un adversaire (sans doublon, sinon +3 pts).'
                  : 'Swaps your lowest number with an opponent’s highest (if no duplicate, else +3 pts).'}
              </li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
}
