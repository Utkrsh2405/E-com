import assert from "node:assert/strict";
import { test } from "node:test";
import { responsive } from "./responsive";

const base = "https://res.cloudinary.com/demo/image/upload/";

test("cloudinary images get resized, modern-format variants", () => {
  const r = responsive(`${base}shop/mug.jpg`, "50vw");
  assert.equal(r.src, `${base}f_auto,q_auto,c_limit,w_1280/shop/mug.jpg`);
  assert.ok(r.srcSet?.includes(`${base}f_auto,q_auto,c_limit,w_320/shop/mug.jpg 320w`));
  assert.equal(r.sizes, "50vw");
});

test("versioned cloudinary URLs are still transformed", () => {
  assert.ok(responsive(`${base}v1700000000/mug.png`).srcSet);
});

test("other hosts, local uploads, svg, gif and pre-transformed URLs are untouched", () => {
  for (const url of [
    "/uploads/mug.jpg",
    "https://cdn.example.com/mug.jpg",
    "https://res.cloudinary.com.evil.test/demo/image/upload/mug.jpg",
    `${base}logo.svg`,
    `${base}anim.gif`,
    `${base}w_200,c_fill/mug.jpg`,
    `${base}mug.jpg?x=1`,
    "",
  ])
    assert.deepEqual(responsive(url), { src: url });
});
