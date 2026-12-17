import type { HudSnapshot } from './hudTypes';

export function boardUpHint(touch: boolean): string {
  return touch ? 'Board up now! Tap BOARD UP' : 'Board up now! Tap BOARD UP or press B';
}

export function gameOverHint(touch: boolean): string {
  return touch ? 'Tap RETRY to play again' : 'Tap RETRY or press Enter';
}

export function formatStatusCopy(snap: HudSnapshot, touch: boolean): string {
  if (snap.gameOver || snap.paused) return '';
  if (snap.waveActive) {
    return `Wave ${snap.wave} · ${snap.remaining} left`;
  }
  if (snap.betweenWaves) {
    if (snap.boardUpReason === 'already_boarded') return 'This entry is already boarded';
    if (snap.nearestSpawn >= 0) {
      if (snap.canBoardUp) return boardUpHint(touch);
      if (snap.boardUpReason === 'not_enough_credits') {
        return `Board up costs ${snap.boardUpCost} credits — you have ${snap.credits}`;
      }
    }
    const seconds = Math.max(0, Math.ceil(snap.betweenTimer / 1000));
    return `Next wave in ${seconds}s`;
  }
  return '';
}
