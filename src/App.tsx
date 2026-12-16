import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import { gameConfig } from './game/config';

const App: React.FC = () => {
  const gameRef = useRef<Phaser.Game | null>(null);
  const [ready, setReady] = useState(false);
  const [bootError, setBootError] = useState<string | null>(null);

  useEffect(() => {
    const onReady = (): void => {
      setReady(true);
      setBootError(null);
    };
    const onBootError = (event: Event): void => {
      const detail = (event as CustomEvent<unknown>).detail;
      const message = Array.isArray(detail) ? detail.join('; ') : String(detail ?? 'Unknown boot error');
      setBootError(message);
    };
    window.addEventListener('dead-dinner:ready', onReady);
    window.addEventListener('dead-dinner:boot-error', onBootError);

    if (!gameRef.current) {
      const game = new Phaser.Game(gameConfig);
      gameRef.current = game;
      if (import.meta.env.VITE_E2E === '1') {
        void import('./game/testBridge').then(({ installTestBridge }) => {
          if (gameRef.current === game) {
            installTestBridge(game);
          }
        });
      }
    }

    return () => {
      window.removeEventListener('dead-dinner:ready', onReady);
      window.removeEventListener('dead-dinner:boot-error', onBootError);
      gameRef.current?.destroy(true);
      gameRef.current = null;
    };
  }, []);

  return (
    <>
      <div id="game-container" />
      <div id="boot-overlay" className="boot-overlay" hidden={ready}>
        <h1 className="boot-title">DEAD DINNER</h1>
        <p className="boot-sub">Zombie Diner · Midnight Shift</p>
        {bootError ? (
          <p className="boot-error" role="alert">
            Could not load the diner: {bootError}
          </p>
        ) : (
          <>
            <div className="boot-spinner" aria-hidden="true" />
            <p className="boot-sub">Warming up the grill…</p>
          </>
        )}
      </div>
    </>
  );
};

export default App;
