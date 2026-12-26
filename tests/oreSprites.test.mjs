import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { inflateSync } from "node:zlib";

import { RESOURCE_ORES, SPECIMENS } from "../lib/mining.js";
import { ORE_SPRITE_COLS, ORE_SPRITE_IDS, ORE_SPRITE_ROWS, oreSpritePosition } from "../lib/oreSprites.js";

const CELL = 28;

/** 8bit RGBA の PNG を画素に戻す */
function readPng(path) {
  const buf = readFileSync(path);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  assert.deepEqual([buf[24], buf[25], buf[28]], [8, 6, 0], "8bit RGBA・インターレースなし");
  const idat = [];
  for (let at = 8; at < buf.length; ) {
    const length = buf.readUInt32BE(at);
    if (buf.toString("latin1", at + 4, at + 8) === "IDAT") idat.push(buf.subarray(at + 8, at + 8 + length));
    at += length + 12;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = width * 4;
  const out = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i += 1) {
      const left = i >= 4 ? out[y * stride + i - 4] : 0;
      const up = y > 0 ? out[(y - 1) * stride + i] : 0;
      const corner = y > 0 && i >= 4 ? out[(y - 1) * stride + i - 4] : 0;
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      const add = [0, left, up, (left + up) >> 1, paeth][filter];
      out[y * stride + i] = (raw[y * (stride + 1) + 1 + i] + add) & 255;
    }
  }
  return { width, height, alpha: (x, y) => out[y * stride + x * 4 + 3] };
}

test("ドット絵：すべての鉱石・宝石に1つずつ絵の場所がある", () => {
  const ids = [...RESOURCE_ORES, ...SPECIMENS].map((x) => x.id);
  assert.deepEqual([...ORE_SPRITE_IDS].sort(), [...ids].sort());
  assert.equal(new Set(ids.map(oreSpritePosition)).size, ids.length);
  assert.equal(oreSpritePosition("bogus"), null);
});

test("ドット絵：色違いではなく、影の形が1つずつ違う。隣へはみ出さない", () => {
  const png = readPng(new URL("../public/sprites/ores.png", import.meta.url));
  assert.deepEqual([png.width, png.height], [ORE_SPRITE_COLS * CELL, ORE_SPRITE_ROWS * CELL]);
  const shapes = ORE_SPRITE_IDS.map((id, i) => {
    const [ox, oy] = [(i % ORE_SPRITE_COLS) * CELL, Math.floor(i / ORE_SPRITE_COLS) * CELL];
    let shape = "";
    for (let y = 0; y < CELL; y += 1) {
      for (let x = 0; x < CELL; x += 1) {
        const on = png.alpha(ox + x, oy + y) > 0;
        if (x === 0 || y === 0 || x === CELL - 1 || y === CELL - 1) assert.equal(on, false, `${id} が端に触れている`);
        shape += on ? "1" : "0";
      }
    }
    assert.ok(shape.split("1").length > 150, `${id} の絵が空`);
    return shape;
  });
  assert.equal(new Set(shapes).size, shapes.length);
});
