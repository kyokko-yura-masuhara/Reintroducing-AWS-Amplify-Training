export const COLS = 10;
export const ROWS = 20;

export type PieceType = 'I' | 'O' | 'T' | 'S' | 'Z' | 'J' | 'L';
export type Matrix = number[][];
export type Board = number[][];

export const PIECE_TYPES: PieceType[] = ['I', 'O', 'T', 'S', 'Z', 'J', 'L'];

const SHAPES: Record<PieceType, Matrix> = {
  I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
  O: [[1, 1], [1, 1]],
  T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
  S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
  Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
  J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
  L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]],
};

export interface Piece {
  type: PieceType;
  matrix: Matrix;
  x: number;
  y: number;
}

export interface GameState {
  board: Board;
  piece: Piece;
  next: PieceType;
  bag: PieceType[];
  score: number;
  lines: number;
  level: number;
  over: boolean;
}

/** 盤面のセル値(1〜7)に対応するピース種別 */
export const cellValue = (type: PieceType) => PIECE_TYPES.indexOf(type) + 1;

export const emptyBoard = (): Board =>
  Array.from({ length: ROWS }, () => Array<number>(COLS).fill(0));

export function rotate(matrix: Matrix): Matrix {
  const n = matrix.length;
  return matrix.map((_, r) => matrix.map((_, c) => matrix[n - 1 - c][r]));
}

export function collides(board: Board, matrix: Matrix, x: number, y: number): boolean {
  for (let r = 0; r < matrix.length; r++) {
    for (let c = 0; c < matrix[r].length; c++) {
      if (!matrix[r][c]) continue;
      const bx = x + c;
      const by = y + r;
      if (bx < 0 || bx >= COLS || by >= ROWS) return true;
      if (by >= 0 && board[by][bx]) return true;
    }
  }
  return false;
}

function shuffled(): PieceType[] {
  const bag = [...PIECE_TYPES];
  for (let i = bag.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [bag[i], bag[j]] = [bag[j], bag[i]];
  }
  return bag;
}

function draw(bag: PieceType[]): [PieceType, PieceType[]] {
  const pool = bag.length > 0 ? bag : shuffled();
  return [pool[0], pool.slice(1)];
}

function spawn(type: PieceType): Piece {
  const matrix = SHAPES[type].map((row) => [...row]);
  return { type, matrix, x: Math.floor((COLS - matrix.length) / 2), y: 0 };
}

export function createGame(): GameState {
  const [first, bag1] = draw([]);
  const [next, bag2] = draw(bag1);
  return {
    board: emptyBoard(),
    piece: spawn(first),
    next,
    bag: bag2,
    score: 0,
    lines: 0,
    level: 1,
    over: false,
  };
}

const LINE_POINTS = [0, 100, 300, 500, 800];

/** 現在のピースを固定し、ライン消去と次のピースの出現までを行う */
function lock(state: GameState): GameState {
  const board = state.board.map((row) => [...row]);
  const { piece } = state;
  piece.matrix.forEach((row, r) =>
    row.forEach((v, c) => {
      const by = piece.y + r;
      if (v && by >= 0) board[by][piece.x + c] = cellValue(piece.type);
    }),
  );

  const kept = board.filter((row) => row.some((v) => v === 0));
  const cleared = ROWS - kept.length;
  while (kept.length < ROWS) kept.unshift(Array<number>(COLS).fill(0));

  const lines = state.lines + cleared;
  const level = Math.floor(lines / 10) + 1;
  const score = state.score + LINE_POINTS[cleared] * state.level;

  const [nextType, bag] = draw(state.bag);
  const spawned = spawn(state.next);
  return {
    ...state,
    board: kept,
    piece: spawned,
    next: nextType,
    bag,
    score,
    lines,
    level,
    over: collides(kept, spawned.matrix, spawned.x, spawned.y),
  };
}

export function move(state: GameState, dx: number): GameState {
  if (state.over) return state;
  const { piece, board } = state;
  if (collides(board, piece.matrix, piece.x + dx, piece.y)) return state;
  return { ...state, piece: { ...piece, x: piece.x + dx } };
}

export function rotatePiece(state: GameState): GameState {
  if (state.over) return state;
  const { piece, board } = state;
  const matrix = rotate(piece.matrix);
  // 壁や床に当たったときに少しずらして回転させる(簡易ウォールキック)
  for (const dx of [0, -1, 1, -2, 2]) {
    if (!collides(board, matrix, piece.x + dx, piece.y)) {
      return { ...state, piece: { ...piece, matrix, x: piece.x + dx } };
    }
  }
  return state;
}

/** 1マス落とす。着地していれば固定する。soft=true のときは落下1マスごとに1点 */
export function drop(state: GameState, soft = false): GameState {
  if (state.over) return state;
  const { piece, board } = state;
  if (!collides(board, piece.matrix, piece.x, piece.y + 1)) {
    return {
      ...state,
      piece: { ...piece, y: piece.y + 1 },
      score: state.score + (soft ? 1 : 0),
    };
  }
  return lock(state);
}

export function hardDrop(state: GameState): GameState {
  if (state.over) return state;
  let s = state;
  let cells = 0;
  while (!collides(s.board, s.piece.matrix, s.piece.x, s.piece.y + 1)) {
    s = { ...s, piece: { ...s.piece, y: s.piece.y + 1 } };
    cells++;
  }
  return lock({ ...s, score: s.score + cells * 2 });
}

export function ghostY(state: GameState): number {
  let y = state.piece.y;
  while (!collides(state.board, state.piece.matrix, state.piece.x, y + 1)) y++;
  return y;
}

export const tickInterval = (level: number) => Math.max(100, 800 - (level - 1) * 70);
