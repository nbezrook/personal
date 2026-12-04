# Top 2,000 Russian Words

Available at `/words/top2000/`, linked from the Daily Words header.

A learn-and-test trainer for the 1,999 entries of the compiled "Top 2,000 Russian
Words" list (frequency order, with part of speech and English meanings).
Static page: no build, backend, account or API key.

- **Learn** – 63 sets of 32 words (the list's recommended daily amount). Tap rows
  to reveal meanings, or run Flashcards (Space flips, `1` = Again, `2` = Got it).
- **Test** – unlimited sessions (or 10/25/50 questions). Choose the words (all, a range
  of sets, weak words, words already met), the direction (Russian → English,
  English → Russian, mixed) and the format (multiple choice, or typing with an
  on-screen Cyrillic keyboard). Keys `1`–`4` choose, Enter continues.
- **Progress** – totals, a map of all 63 sets, and the words giving you most trouble.

## How learning is scheduled

Every word sits in a Leitner box 0–5: a correct answer moves it up one box, a miss
sends it back to 0. Words are drawn at random with weight 8, 5, 3, 2, 1.2, 0.6 for boxes
0–5 (never-seen words weigh 2), and never repeat within the last ten questions.
Level 0–1 = learning, 2–3 = familiar, 4–5 (four correct in a row) = mastered.

## Answer checking

- Typed Russian ignores case, `ё`/`е` and stress marks, and accepts every listed
  form (`в / во`) and any entry with the same part of speech and a shared meaning
  (so `а` and `но` are both fine for "but").
- Typed English ignores case, a leading "to / the / a", punctuation and
  parentheses, accepts any listed meaning, and forgives a single typo in words of
  six or more letters (marked "watch the spelling").
- Multiple-choice distractors never share a meaning with the answer.

Progress is saved in this browser (`daily-words-top2000-v1`), separate from the
other Daily Words progress. Export / Restore / Reset are in the footer.

## Data

`data.js` is a transcription of the supplied PDF (1,999 entries; the PDF's second
half restarts its numbering at 1 and ends at 999, so ranks here are list order).
Its broken apostrophes (`another&#39 - s`) were repaired. The list's compiler asked
that it be shared freely. Meanings are as given there and are not otherwise verified.

## Files

`index.html`, `top2000.css`, `app.js` (UI and storage), `engine.js` (pure logic),
`data.js` (word list), `engine.test.mjs`.

Checks, from this directory: `node --test engine.test.mjs`
(data integrity, every word in every question mode, unambiguous distractors,
scheduling and selection).
