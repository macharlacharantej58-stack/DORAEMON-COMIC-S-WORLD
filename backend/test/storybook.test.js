import assert from "node:assert/strict";
import test from "node:test";
import { buildStoryBookPages, detectStoryChapters, hasPdfHeader, splitTextIntoPages } from "../services/storybook.js";

test("validates a PDF header without accepting unrelated files", () => {
  assert.equal(hasPdfHeader(Buffer.from("%PDF-1.7\nbody")), true);
  assert.equal(hasPdfHeader(Buffer.from("not a PDF")), false);
  assert.equal(hasPdfHeader("%PDF-1.7"), false);
});

test("splits text without losing or changing source characters", () => {
  const source = "First paragraph.\n\nSecond paragraph has enough text to split.\nFinal line.";
  assert.equal(splitTextIntoPages(source, 18).join(""), source);
});

test("includes introductory pages before the first detected chapter", () => {
  const chapters = detectStoryChapters([
    "Title page",
    "A short introduction",
    "Chapter 1: Arrival\nThe story begins.",
    "Chapter 2\nThe next event.",
  ]);
  assert.deepEqual(chapters.map(({ title, firstSourcePage, lastSourcePage }) => ({ title, firstSourcePage, lastSourcePage })), [
    { title: "Introduction", firstSourcePage: 1, lastSourcePage: 2 },
    { title: "Chapter 1: Arrival", firstSourcePage: 3, lastSourcePage: 3 },
    { title: "Chapter 2", firstSourcePage: 4, lastSourcePage: 4 },
  ]);
});

test("keeps all source pages in sequence after adding reader front matter", () => {
  const sourcePages = ["Preface text", "Chapter 1\nSource story text"];
  const result = buildStoryBookPages({
    title: "A story",
    author: "Reader",
    sourcePages,
    chapters: [{ number: 1, title: "Chapter 1", firstSourcePage: 2, lastSourcePage: 2 }],
    characters: [{
      name: "Mira",
      description: "A traveler",
      personality: "",
      role: "Main character",
      dialogues: ["Let's go."],
    }],
  });
  assert.deepEqual(result.pages.filter((page) => page.pageType === "story").map((page) => page.content), sourcePages);
  assert.equal(result.pages.find((page) => page.pageType === "character").content.includes("Let's go."), true);
  assert.equal(result.chapters[0].firstReaderPage, 5);
});

test("splits oversized source pages while preserving source page numbers", () => {
  const firstSourcePage = "A".repeat(12050);
  const result = buildStoryBookPages({
    title: "Long story",
    author: "",
    sourcePages: [firstSourcePage, "Chapter 1\nFinal page."],
    chapters: [{ number: 1, title: "Chapter 1", firstSourcePage: 2, lastSourcePage: 2 }],
    characters: [],
  });
  const storyPages = result.pages.filter((page) => page.pageType === "story");

  assert.equal(storyPages.map((page) => page.content).join(""), `${firstSourcePage}Chapter 1\nFinal page.`);
  assert.equal(storyPages.every((page) => page.content.length <= 5000), true);
  assert.deepEqual(storyPages.map((page) => page.sourcePageNumber), [1, 1, 1, 2]);
  assert.equal(result.chapters[0].firstReaderPage, 6);
});
