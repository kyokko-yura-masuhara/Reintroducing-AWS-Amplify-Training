import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  COLS, ROWS, collides, createGame, drop, emptyBoard, hardDrop, move, rotate, rotatePiece,
} from './tetris.ts';

test('rotate を4回行うと元に戻る', () => {
  const m = [[0, 1, 0], [1, 1, 1], [0, 0, 0]];
  let r = m;
  for (let i = 0; i < 4; i++) r = rotate(r);
  assert.deepEqual(r, m);
});

test('壁と床で衝突する', () => {
  const b = emptyBoard();
  const m = [[1]];
  assert.equal(collides(b, m, -1, 0), true);
  assert.equal(collides(b, m, COLS, 0), true);
  assert.equal(collides(b, m, 0, ROWS), true);
  assert.equal(collides(b, m, 0, ROWS - 1), false);
});

test('左右移動は壁で止まる', () => {
  let s = createGame();
  for (let i = 0; i < 20; i++) s = move(s, -1);
  assert.ok(s.piece.matrix.some((row, r) => row.some((v, c) => v && s.piece.x + c === 0)));
  const x = s.piece.x;
  assert.equal(move(s, -1).piece.x, x);
});

test('ハードドロップでピースが固定され、次のピースが出る', () => {
  const s = hardDrop(createGame());
  assert.ok(s.board.some((row) => row.some((v) => v > 0)));
  assert.equal(s.piece.y, 0);
  assert.ok(s.score > 0);
});

test('揃った行が消えてスコアが入る', () => {
  const s = createGame();
  s.piece = { type: 'I', matrix: [[1, 1, 1, 1]], x: 0, y: ROWS - 2 };
  s.board[ROWS - 1] = [0, 0, 0, 0, 1, 1, 1, 1, 1, 1];
  s.board[ROWS - 2] = Array(COLS).fill(0);
  // 底の行は x=0..3 が空き。I(横4)を最下行に置く
  s.piece.y = ROWS - 1;
  const after = drop(s);
  assert.equal(after.lines, 1);
  assert.equal(after.score, 100);
  assert.ok(after.board[ROWS - 1].every((v) => v === 0));
});

test('出現位置が埋まっていればゲームオーバー', () => {
  const s = createGame();
  // 消去されないよう、各行の端を1マス空けて出現位置だけ埋める
  for (let r = 0; r < 4; r++) s.board[r] = [0, 9, 9, 9, 9, 9, 9, 9, 9, 9];
  s.board[ROWS - 1] = Array(COLS).fill(0);
  s.piece = { type: 'O', matrix: [[1, 1], [1, 1]], x: 4, y: ROWS - 2 };
  assert.equal(drop(s).over, true);
});

test('壁際でも回転できる', () => {
  let s = createGame();
  s.piece = { type: 'I', matrix: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]], x: 6, y: 5 };
  s = rotatePiece(s);
  assert.ok(!collides(s.board, s.piece.matrix, s.piece.x, s.piece.y));
});
