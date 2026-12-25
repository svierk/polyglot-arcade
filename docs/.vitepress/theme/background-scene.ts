/**
 * The scene behind the pages: the night sky of an arcade game. Square stars in
 * three depths, pieces of Block Drop sinking through them and a Snake on its
 * way to the next pellet. A piece turns when the pointer touches it. The shapes
 * are pixel art, but everything glides: steps would catch the reader's eye.
 */

/** What SiteBackground.vue tells the scene about the page. */
export interface Stage {
  width: number;
  height: number;
  scroll: number;
  pointer: { x: number; y: number };
  /** The --scene-* tokens of custom.css, as "r, g, b". */
  colors: string[];
  dark: boolean;
}

export interface Scene {
  /** The canvas has a new size or the theme new colors. */
  resize(stage: Stage): void;
  step(seconds: number, stage: Stage): void;
  draw(ctx: CanvasRenderingContext2D, stage: Stage): void;
}

/** Width of the light edges on a block. */
const PIXEL = 2;
const BLOCK = 14;
/** Size, speed and scroll parallax of the stars, from far to near. */
const DEPTHS = [
  { size: 2, speed: 2, parallax: 0.04, alpha: 0.4 },
  { size: 3, speed: 4, parallax: 0.09, alpha: 0.6 },
  { size: 4, speed: 7, parallax: 0.16, alpha: 0.85 }
];
const PIECE_PARALLAX = 0.12;
/** Seconds the Snake takes from one field to the next. */
const SNAKE_TICK = 0.32;
const SNAKE_LENGTH = 12;
/** Seconds a touched piece takes for its quarter turn. */
const TURN_SECONDS = 0.6;

const SHAPES = [
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [3, 0]
  ],
  [
    [0, 0],
    [1, 0],
    [0, 1],
    [1, 1]
  ],
  [
    [0, 0],
    [1, 0],
    [2, 0],
    [1, 1]
  ],
  [
    [0, 0],
    [0, 1],
    [1, 1],
    [2, 1]
  ],
  [
    [2, 0],
    [0, 1],
    [1, 1],
    [2, 1]
  ],
  [
    [1, 0],
    [2, 0],
    [0, 1],
    [1, 1]
  ],
  [
    [0, 0],
    [1, 0],
    [1, 1],
    [2, 1]
  ]
];

interface Star {
  x: number;
  y: number;
  depth: number;
  color: number;
  phase: number;
}

interface Piece {
  x: number;
  y: number;
  speed: number;
  color: number;
  blocks: number[][];
  touched: boolean;
  /** What is left of a quarter turn, from 1 down to 0. */
  turning: number;
}

const pick = (count: number) => Math.floor(Math.random() * count);
const wrap = (value: number, size: number) => ((value % size) + size) % size;

const extent = (blocks: number[][], axis: number) =>
  (Math.max(...blocks.map((block) => block[axis])) + 1) * BLOCK;

function turn(blocks: number[][]) {
  const height = Math.max(...blocks.map(([, y]) => y));
  return blocks.map(([x, y]) => [height - y, x]);
}

export function createScene(): Scene {
  let stars: Star[] = [];
  let pieces: Piece[] = [];
  let snake: number[][] = [];
  let pellet = [0, 0];
  let columns = 0;
  let rows = 0;
  let width = 0;
  let height = 0;
  let time = 0;
  let tick = 0;

  // Pieces and stars leave at the bottom and come back in at the top.
  const pieceY = (piece: Piece, stage: Stage) =>
    wrap(piece.y - stage.scroll * PIECE_PARALLAX, height + BLOCK * 8) -
    BLOCK * 4;

  function crawl() {
    const [x, y] = snake[0];
    const dx = pellet[0] - x;
    const dy = pellet[1] - y;
    // Along one axis first, with a whim now and then: that is what a player does.
    const alongX =
      dx !== 0 && (dy === 0 || (snake[1][1] === y) !== Math.random() < 0.12);
    const next = alongX ? [x + Math.sign(dx), y] : [x, y + Math.sign(dy)];
    snake.unshift(next);
    // One field more than is drawn: the tail glides out of it.
    snake.length = Math.min(snake.length, SNAKE_LENGTH + 1);
    if (next[0] === pellet[0] && next[1] === pellet[1]) pellet = place();
  }

  /** Pellets lie in the outer parts of the page, away from the text. */
  function place() {
    const side =
      Math.random() < 0.3 ? Math.random() * 0.1 : 0.55 + Math.random() * 0.42;
    return [Math.floor(side * columns), 5 + pick(Math.max(1, rows - 7))];
  }

  return {
    resize(stage) {
      if (stage.width === width && stage.height === height) return;
      ({ width, height } = stage);
      columns = Math.floor(width / BLOCK);
      rows = Math.floor(height / BLOCK);
      const area = width * height;
      stars = Array.from(
        { length: Math.min(170, Math.round(area / 8500)) },
        () => ({
          x: Math.random() * width,
          y: Math.random() * height,
          // Most stars are far away.
          depth: Math.floor(Math.random() ** 1.7 * 3),
          color: pick(4),
          phase: Math.random() * 6
        })
      );
      const count = Math.max(3, Math.min(11, Math.round(area / 125_000)));
      // One piece per column of the page, so they do not pile up.
      pieces = Array.from({ length: count }, (_, i) => {
        let blocks = SHAPES[pick(SHAPES.length)];
        for (let turns = pick(4); turns > 0; turns -= 1) blocks = turn(blocks);
        return {
          x: ((i + 0.15 + Math.random() * 0.5) / count) * width,
          y: Math.random() * (height + BLOCK * 8),
          speed: 5 + Math.random() * 5,
          color: pick(3),
          blocks,
          touched: false,
          turning: 0
        };
      });
      pellet = place();
      const [x, y] = place();
      snake = Array.from({ length: SNAKE_LENGTH + 1 }, (_, i) => [x + i, y]);
      pellet = place();
    },

    step(seconds, stage) {
      time += seconds;
      for (const star of stars) star.y += DEPTHS[star.depth].speed * seconds;
      for (const piece of pieces) {
        piece.y += piece.speed * seconds;
        const y = pieceY(piece, stage);
        const touched = piece.blocks.some(
          ([bx, by]) =>
            Math.abs(piece.x + (bx + 0.5) * BLOCK - stage.pointer.x) < BLOCK &&
            Math.abs(y + (by + 0.5) * BLOCK - stage.pointer.y) < BLOCK
        );
        piece.turning = Math.max(0, piece.turning - seconds / TURN_SECONDS);
        if (touched && !piece.touched && !piece.turning) {
          // Turn around the middle of the piece, not around its corner.
          const shift = (extent(piece.blocks, 0) - extent(piece.blocks, 1)) / 2;
          piece.x += shift;
          piece.y -= shift;
          piece.blocks = turn(piece.blocks);
          piece.turning = 1;
        }
        piece.touched = touched;
      }
      tick += seconds;
      if (tick >= SNAKE_TICK) {
        tick -= SNAKE_TICK;
        crawl();
      }
    },

    draw(ctx, stage) {
      const { colors, dark } = stage;
      const scale = dark ? 1 : 0.6;

      for (const star of stars) {
        const { size, parallax, alpha } = DEPTHS[star.depth];
        const twinkle = 0.7 + 0.3 * Math.sin(time * 0.7 + star.phase);
        ctx.fillStyle = `rgba(${colors[star.color]}, ${alpha * twinkle * scale})`;
        const y = wrap(star.y - stage.scroll * parallax, height);
        ctx.fillRect(star.x, y, size, size);
      }

      for (const piece of pieces) {
        const middleX = extent(piece.blocks, 0) / 2;
        const middleY = extent(piece.blocks, 1) / 2;
        ctx.save();
        ctx.translate(piece.x + middleX, pieceY(piece, stage) + middleY);
        // Eases in and out of the quarter turn.
        const left = piece.turning * piece.turning * (3 - 2 * piece.turning);
        ctx.rotate((-left * Math.PI) / 2);
        for (const [bx, by] of piece.blocks)
          block(
            ctx,
            bx * BLOCK - middleX,
            by * BLOCK - middleY,
            colors[piece.color],
            scale
          );
        ctx.restore();
      }

      // Every part of the Snake is on its way to the field of the part ahead.
      const part = tick / SNAKE_TICK;
      for (let i = 0; i < snake.length - 1; i += 1) {
        const [x, y] = snake[i];
        const [fromX, fromY] = snake[i + 1];
        const alpha = (0.6 - (i / SNAKE_LENGTH) * 0.45) * scale;
        ctx.fillStyle = `rgba(${colors[3]}, ${alpha})`;
        ctx.fillRect(
          (fromX + (x - fromX) * part) * BLOCK + 1,
          (fromY + (y - fromY) * part) * BLOCK + 1,
          BLOCK - 2,
          BLOCK - 2
        );
      }
      // The pellet breathes.
      ctx.fillStyle = `rgba(${colors[0]}, ${(0.65 + 0.2 * Math.sin(time * 1.6)) * scale})`;
      ctx.fillRect(
        pellet[0] * BLOCK + 4,
        pellet[1] * BLOCK + 4,
        BLOCK - 8,
        BLOCK - 8
      );
    }
  };
}

/** One block of a piece, with the light from above like the cards. */
function block(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  scale: number
) {
  const size = BLOCK - 1;
  ctx.fillStyle = `rgba(${color}, ${0.2 * scale})`;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = `rgba(${color}, ${0.5 * scale})`;
  ctx.fillRect(x, y, size, PIXEL);
  ctx.fillRect(x, y + PIXEL, PIXEL, size - PIXEL);
}
