import { useEffect, useReducer, useState } from 'react';
import {
  COLS, ROWS, PIECE_TYPES, cellValue, createGame, drop, ghostY, hardDrop, move, rotatePiece,
  tickInterval, type GameState, type PieceType,
} from './tetris';

type Action =
  | { type: 'tick' }
  | { type: 'left' }
  | { type: 'right' }
  | { type: 'rotate' }
  | { type: 'soft' }
  | { type: 'hard' }
  | { type: 'restart' };

function reducer(state: GameState, action: Action): GameState {
  switch (action.type) {
    case 'tick': return drop(state);
    case 'left': return move(state, -1);
    case 'right': return move(state, 1);
    case 'rotate': return rotatePiece(state);
    case 'soft': return drop(state, true);
    case 'hard': return hardDrop(state);
    case 'restart': return createGame();
  }
}

const COLORS = ['', '#a0e7ff', '#fff3a0', '#e0b0ff', '#b8f2b0', '#ffb3b3', '#b3c6ff', '#ffd1a3'];

function render(state: GameState) {
  const cells = state.board.map((row) => [...row]);
  const { piece } = state;
  const gy = state.over ? piece.y : ghostY(state);
  const ghost = new Set<string>();
  piece.matrix.forEach((row, r) =>
    row.forEach((v, c) => {
      if (v && gy + r >= 0) ghost.add(`${gy + r},${piece.x + c}`);
    }),
  );
  piece.matrix.forEach((row, r) =>
    row.forEach((v, c) => {
      const y = piece.y + r;
      if (v && y >= 0 && y < ROWS) cells[y][piece.x + c] = cellValue(piece.type);
    }),
  );
  return { cells, ghost };
}

function NextPreview({ type }: { type: PieceType }) {
  const shape: Record<PieceType, number[][]> = {
    I: [[1, 1, 1, 1]], O: [[1, 1], [1, 1]], T: [[0, 1, 0], [1, 1, 1]],
    S: [[0, 1, 1], [1, 1, 0]], Z: [[1, 1, 0], [0, 1, 1]],
    J: [[1, 0, 0], [1, 1, 1]], L: [[0, 0, 1], [1, 1, 1]],
  };
  const color = COLORS[PIECE_TYPES.indexOf(type) + 1];
  return (
    <div className="next">
      {shape[type].map((row, r) => (
        <div key={r} className="next-row">
          {row.map((v, c) => (
            <span key={c} className="cell" style={{ background: v ? color : 'transparent' }} />
          ))}
        </div>
      ))}
    </div>
  );
}

export default function App() {
  const [state, dispatch] = useReducer(reducer, undefined, createGame);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || state.over) return;
    const id = setInterval(() => dispatch({ type: 'tick' }), tickInterval(state.level));
    return () => clearInterval(id);
  }, [paused, state.over, state.level]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const map: Record<string, Action['type']> = {
        ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'rotate', x: 'rotate',
        ArrowDown: 'soft', ' ': 'hard',
      };
      if (e.key === 'p' || e.key === 'P') return setPaused((p) => !p);
      const type = map[e.key];
      if (!type) return;
      e.preventDefault();
      if (!paused) dispatch({ type } as Action);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [paused]);

  const restart = () => {
    setPaused(false);
    dispatch({ type: 'restart' });
  };

  const { cells, ghost } = render(state);

  return (
    <main className="app">
      <h1>Tetris <small>on Amplify Hosting</small></h1>
      <div className="layout">
        <div
          className="board"
          style={{ gridTemplateColumns: `repeat(${COLS}, 1fr)` }}
          role="img"
          aria-label="テトリスの盤面"
        >
          {cells.flatMap((row, r) =>
            row.map((v, c) => (
              <span
                key={`${r}-${c}`}
                className={`cell${!v && ghost.has(`${r},${c}`) ? ' ghost' : ''}`}
                style={{ background: v ? COLORS[v] ?? '#777' : undefined }}
              />
            )),
          )}
          {(state.over || paused) && (
            <div className="overlay">{state.over ? 'GAME OVER' : 'PAUSE'}</div>
          )}
        </div>

        <aside>
          <div className="panel">
            <p>スコア: <b>{state.score}</b></p>
            <p>ライン: <b>{state.lines}</b></p>
            <p>レベル: <b>{state.level}</b></p>
            <p>NEXT</p>
            <NextPreview type={state.next} />
            <button onClick={restart}>{state.over ? 'もう一度' : 'リスタート'}</button>
            <button onClick={() => setPaused((p) => !p)} disabled={state.over}>
              {paused ? '再開' : '一時停止'}
            </button>
          </div>
          <div className="panel keys">
            <p>← → 移動 / ↑ または X 回転</p>
            <p>↓ ソフトドロップ / Space ハードドロップ</p>
            <p>P 一時停止</p>
          </div>
        </aside>
      </div>
    </main>
  );
}
