import pdf from "pdf-parse";

const chapterHeading = /^\s*((?:chapter|part|episode|section)\s+[\w.-]+(?:\s*[:.-]\s*.*)?|(?:prologue|epilogue|introduction|foreword|preface)(?:\s*[:.-]\s*.*)?)\s*$/i;

export function hasPdfHeader(buffer) {
  return Buffer.isBuffer(buffer) && buffer.subarray(0, 1024).includes(Buffer.from("%PDF-"));
}

export async function extractPdfPages(buffer) {
  const pages = [];
  const parsed = await pdf(buffer, {
    pagerender: async (pageData) => {
      const { items } = await pageData.getTextContent({ normalizeWhitespace: false, disableCombineTextItems: false });
      let lastY;
      let text = "";
      for (const item of items) {
        if (typeof item.str !== "string") continue;
        const y = item.transform?.[5];
        if (lastY !== undefined && y !== lastY) text += "\n";
        text += item.str;
        lastY = y;
      }
      pages.push(text);
      return text;
    },
  });
  return { pages, info: parsed.info, pageCount: parsed.numpages };
}

export function splitTextIntoPages(text, maximumCharacters = 5000) {
  const remaining = String(text || "");
  if (!remaining) return [];
  const pages = [];
  let start = 0;
  while (start < remaining.length) {
    let end = Math.min(start + maximumCharacters, remaining.length);
    if (end < remaining.length) {
      const paragraphBreak = remaining.lastIndexOf("\n\n", end);
      const lineBreak = remaining.lastIndexOf("\n", end);
      const breakAt = paragraphBreak > start + maximumCharacters * 0.5
        ? paragraphBreak + 2
        : lineBreak > start + maximumCharacters * 0.5
          ? lineBreak + 1
          : end;
      end = breakAt;
    }
    pages.push(remaining.slice(start, end));
    start = end;
  }
  return pages;
}

export function detectStoryChapters(sourcePages) {
  const headings = [];
  sourcePages.forEach((text, pageIndex) => {
    for (const line of String(text || "").split(/\r?\n/)) {
      const match = line.match(chapterHeading);
      if (match) headings.push({ title: match[1].trim(), sourcePage: pageIndex + 1 });
    }
  });

  if (!headings.length) {
    return [{ number: 1, title: "Complete Story", firstSourcePage: 1, lastSourcePage: Math.max(sourcePages.length, 1) }];
  }

  const uniqueHeadings = headings.filter((heading, index) => (
    index === 0 || heading.title.toLowerCase() !== headings[index - 1].title.toLowerCase()
  ));
  if (uniqueHeadings[0].sourcePage > 1) {
    uniqueHeadings.unshift({ title: "Introduction", sourcePage: 1 });
  }
  return uniqueHeadings.slice(0, 100).map((heading, index, list) => ({
    number: index + 1,
    title: heading.title,
    firstSourcePage: heading.sourcePage,
    lastSourcePage: list[index + 1] ? list[index + 1].sourcePage - 1 : sourcePages.length,
  }));
}

export function buildStoryBookPages({ title, author, sourcePages, chapters, characters }) {
  const safeCharacters = characters.slice(0, 50);
  const storyStartPage = 3 + safeCharacters.length;
  const storyPageChunks = sourcePages.map((content) => {
    const chunks = splitTextIntoPages(content, 5000);
    return chunks.length ? chunks : [""];
  });
  const readerPageOffsets = [];
  storyPageChunks.forEach((chunks, index) => {
    readerPageOffsets[index] = index === 0 ? 0 : readerPageOffsets[index - 1] + storyPageChunks[index - 1].length;
  });
  const chaptersWithReaderPages = chapters.map((chapter) => ({
    ...chapter,
    firstReaderPage: storyStartPage + (readerPageOffsets[chapter.firstSourcePage - 1] || 0),
    lastReaderPage: storyStartPage
      + (readerPageOffsets[chapter.lastSourcePage - 1] || 0)
      + (storyPageChunks[chapter.lastSourcePage - 1]?.length || 1)
      - 1,
  }));

  const storyPages = [];
  storyPageChunks.forEach((chunks, index) => {
    const sourcePageNumber = index + 1;
    const chapter = chaptersWithReaderPages.find((item) => sourcePageNumber >= item.firstSourcePage && sourcePageNumber <= item.lastSourcePage);
    chunks.forEach((content, chunkIndex) => {
      storyPages.push({
        pageNumber: storyStartPage + storyPages.length,
        pageType: "story",
        title: chapter?.firstSourcePage === sourcePageNumber && chunkIndex === 0 ? chapter.title : "",
        content,
        chapterNumber: chapter?.number || 1,
        sourcePageNumber,
      });
    });
  });

  const pages = [
    { pageNumber: 1, pageType: "cover", title, content: [title, author].filter(Boolean).join("\n\n") },
    {
      pageNumber: 2,
      pageType: "contents",
      title: "Contents",
      content: chaptersWithReaderPages.map((chapter) => `${chapter.number}. ${chapter.title} · ${chapter.firstReaderPage}`).join("\n"),
    },
    ...safeCharacters.map((character, index) => ({
      pageNumber: index + 3,
      pageType: "character",
      title: character.name,
      content: [
        character.description,
        character.personality ? `Personality: ${character.personality}` : "",
        character.role ? `Role: ${character.role}` : "",
        character.dialogues.length ? `Notable dialogue:\n${character.dialogues.map((line) => `“${line}”`).join("\n")}` : "",
      ].filter(Boolean).join("\n\n"),
    })),
    ...storyPages,
  ];

  return { pages, chapters: chaptersWithReaderPages };
}
