# CAT conversion log

Scoring uses the PDF answer keys. Any key conflicts noted below are advisory;
the JSON answers retain the PDF keys.

## PYQ 2017-S1 (CAT 2017 Slot 1) — validation: PASS

Source: `CAT 2017 Slot 1.pdf` (62 pp; the `(1)` copy is byte-identical). Output: `PYQ 2017-S1.json`. `section_time_seconds` = 3600.

**Counts (MCQ / TITA):** VARC 27 / 7 (34) · DILR 24 / 8 (32) · QA 23 / 11 (34). Total 100.
The PDF labels the third section "Quant"; it is `QA` in the JSON. VARC Q28–34 (para-jumble and odd-sentence) are TITA in this paper.

**Validation:** my script (`validate_paper.py`: counts, 4 options, `correct_option` 0–3, TITA keys, topic whitelist and section, stimulus refs, duplicate orders, figures vs placeholders) passes. The repo's own `validateCatImport` also returns 0 errors (read-only dry check; nothing was imported, DB untouched).

**Answer key:** taken from the PDF's key (zero-based `correct_option`). I solved every question myself: QA and the DILR sets in code, the LR sets by brute force (51–54 team simulation including which employee can move, 55–58 grid reach counts, 63–66 route equilibria; 43–46 and 47–50 by constraint reasoning (my brute-force run for 47–50 didn't finish, so that set was done by hand)), VARC by reading.

### KEY CONFLICT
- KEY CONFLICT VARC Q15: key = B, mine = D. "Once stumbled over themselves to court" literally says developers were eager to get anchor outlets (D). B ("no longer pursue") is an inference from "once" and the closures. The key was kept (low-confidence disagreement; please judge).
- KEY CONFLICT DILR Q61 (order 27): key = 40, mine = 36. If trips may use connecting flights, the 10 allowed city pairs contain a triangle (A, B, C), and a spanning tree of 9 pairs × 4 flights = 36 is enough. The key counts all 10 allowed pairs (10 × 4 = 40), which also makes Q62's answer (reduction 4) work. Key kept; the question is ambiguous.

### Figures saved
- `figures/PYQ 2017-S1/DILR-Q13-16.png` → DILR Q13–16 (paper Q47–50), bar chart of score frequencies for S, F, C. Cropped from the PDF's embedded image (580×327 px original, enlarged 3×, margins trimmed). I viewed it, and it shows the whole chart. The printed bar values are also transcribed as a table in the stimulus.
- The other tables in this paper (order table 35–38, kids table 39–42, score-category table 47–50, platform heights 55–58) were recreated as Markdown tables, checked against the page images.

### [UNREADABLE] items
- None.

### Scan fixes made
- VARC set 7-12: `e- books` → `e-books` (line-break hyphen gap)
- VARC set 7-12: `world- changing` → `world-changing` (line-break hyphen gap)
- VARC set 7-12: `in. history` → `in history` (stray full stop)
- VARC set 13-18: `n' t` → `n't` (stray space after apostrophe)
- VARC set 13-18: `car- heavy` → `car-heavy` (line-break hyphen gap)
- VARC set 13-18: `combination. of` → `combination of` (stray full stop)
- VARC set 19-21: `better- adapted` → `better-adapted` (line-break hyphen gap)
- DILR set 35-38: `however,the order` → `however, the order` (missing space)
- DILR set 35-38: `upto to 3` → `up to 3` ('upto to' typo)
- DILR set 39-42: `primary education or not.. The` → `primary education or not. The` (double full stop)
- DILR set 47-50: `three, parameters` → `three parameters` (stray comma)
- DILR set 47-50: `highest score ln exactly` → `highest score in exactly` (OCR 'ln' for 'in')
- DILR set 47-50: `(S),freedom` → `(S), freedom` (missing space)
- DILR set 47-50: `Xanda,Yanga` → `Xanda, Yanga` (missing space)
- DILR set 51-54: `T1 T2, T3` → `T1, T2, T3` (missing comma)
- DILR set 51-54: `T 3 has` → `T3 has` (stray space)
- DILR set 55-58: `site 5m ~ 5m` → `size 5m × 5m` (OCR 'site' for 'size' and '~' for '×')
- DILR set 55-58: `individuals (s) between` → `individual(s) between` (OCR 'individuals (s)' for 'individual(s)')
- DILR set 55-58: `A and B are In the same` → `A and B are in the same` (stray capital)
- Q25: `r' s` → `r's` (stray space after apostrophe)
- Q26: `r' s` → `r's` (stray space after apostrophe)
- Q27: `r' s` → `r's` (stray space after apostrophe)
- Q27: `human- related` → `human-related` (line-break hyphen gap)
- Q28: `Decide on. the` → `Decide on the` (stray full stop)
- Q28: `labelled 1, 2, 3, 4, 5)` → `labelled (1, 2, 3, 4, 5)` (missing opening bracket)
- Q30: `Decide on. the` → `Decide on the` (stray full stop)
- Q30: `rnid-1300s` → `mid-1300s` (OCR 'rn' for 'm')
- Q31: `e' s` → `e's` (stray space after apostrophe)
- Q32: `l. People` → `1. People` (OCR 'l.' for '1.')
- Q33: `y' ve` → `y've` (stray space after apostrophe)
- Q33: `e' ve` → `e've` (stray space after apostrophe)
- Q42: `on.e region` → `one region` (stray full stop inside word)
- Q62: `Gl` → `G1` (OCR 'l' for '1')
- Q66: `per car by j. minute` → `per car by 1 minute` (OCR 'j.' for '1' (identical sentence in Q65 reads '1 minute'; key 32 reproduces with 1))
- DILR Q61/62 and Q25–34 stems: list items and paragraph breaks re-inserted (text only).
- All maths (surds, logs, indices, fractions, subscripts, absolute values) was lost in the text layer, so Q73, 79, 81–83, 87–94, 96, 99, 100 were retyped as KaTeX from the rendered page images (QA Q81 and Q96 `I x I` read as `|x|`).
- Q26 and Q27: options were jumbled by the extractor (option letters printed after the text); re-assembled and checked against the passage layout.
- Table header "Toatal Score" (47–50 category table image) transcribed as "Total Score".

### Oddities left as printed
- "Megellan" (for Magellan) in RC 1 and Q4, left as printed.
- Q13 option B reads "Is the advantages of malls outweigh their disadvantages." The page image confirms "Is".
- DILR 35–38 order table: row 2 reads "2 portions of fries. 1 order of ice cream" (full stop where a comma was probably meant).
- DILR 39–42 table is for kids whose mothers dropped out (it totals 18,000 of 30,000), so it will not match the 150/250/200-village totals. This is as printed.
- Q66: the PDF reads "by j. minute". I changed it to "1 minute" (see fixes). Please confirm by eye if you can.
- Q55 set, condition (iii) read "individuals (s)", fixed to "individual(s)".

### Topic breakdown
- VARC: RC 24, Para-jumble 4, Para summary 3, Odd sentence out 3
- DILR: Routes-Networks 8, Scheduling 4, Tables-Charts 4, Venn 4, Distribution-Matching 4, Quant-based LR 4, Arrangements 4
- QA: Ratio-Proportion 3, Profit-Loss-Discount 3, Linear-Quadratic Equations 3, Mensuration 3, Logs-Surds-Indices 3, P&C 3, Maxima-Minima 2, Time-Speed-Distance 2, Percentages 2, Geometry 2, Functions-Graphs 2, Progressions 2, Time-Work 1, Averages 1, Coordinate Geometry 1, Inequalities-Modulus 1

### Other notes on this run
- `CAT JSONs/PYQ 2017-S2.json` already existed when I started, so it was skipped as instructed. Its one figure is now `imported/figures/PYQ 2017-S2/DILR-Q13-16.png` (renamed earlier, probably at import), which matches the importer pattern and the `dilr-4` placeholder. No naming problem remains.
- All 21 `CAT <year> Slot <n> (1).pdf` files are byte-identical copies of the plain files, so only the plain names are used.

## PYQ 2018-S1 (CAT 2018 Slot 1) — validation: PASS

Output: `PYQ 2018-S1.json`, `section_time_seconds` = 3600. Counts (MCQ / TITA): VARC 27 / 7 · DILR 24 / 8 · QA 22 / 12.
Figures: `DILR-Q17-20.png`.

Answer key: from the PDF (zero-based). All 34 QA and all 8 DILR sets re-solved in code or by hand; every key matched. VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths (Q67, 68, 73, 74, 77, 78, 82, 83, 87, 90–92, 94, 95, 97, 99, 100) was lost in the text layer and retyped as KaTeX from rendered page images; each was re-solved from the retyped text and matched the key.
- DILR 51–54 pie chart saved as `DILR-Q17-20.png` (embedded image, enlarged 3×); printed values also transcribed. The mark table for DILR 63–66 is an image in the PDF and was transcribed to Markdown.
- Oddities left as printed: Q2 sentence 1 reads "1.The eventual…" (no space); Q94 option A is "3/6" (printed as is); "the in GA" in the 63–66 set was fixed to "in GA" (see below). VARC Q4 (odd one out = 2) follows the PDF key; the five sentences can be read as a coherent paragraph in more than one way.

Scan fixes (automatic, text only):
- VARC set 10-14: `y- i` → `y-i` (line-break hyphen gap)
- VARC set 10-14: `g- s` → `g-s` (line-break hyphen gap)
- VARC set 15-19: `e- e` → `e-e` (line-break hyphen gap)
- DILR set 63-66: `the in GA` → `in GA` (duplicated word 'the in')
- Q8: `n- e` → `n-e` (line-break hyphen gap)
- Q9 option A: `t- t` → `t-t` (line-break hyphen gap)
- Q75: `e- f` → `e-f` (line-break hyphen gap)

Topic breakdown — VARC: RC 24, Para-jumble 4, Para summary 3, Odd sentence out 3. DILR: Quant-based LR 8, Tables-Charts 8, Distribution-Matching 4, Other 4, Arrangements 4, Venn 4. QA: Logs-Surds-Indices 4, Geometry 4, Time-Work 3, Time-Speed-Distance 3, Number System 3, Profit-Loss-Discount 2, Progressions 2, Mensuration 2, Set Theory 2, Averages 2, Functions-Graphs 1, SI-CI 1, P&C 1, Ratio-Proportion 1, Mixtures-Alligation 1, Linear-Quadratic Equations 1, Percentages 1.

## PYQ 2018-S2 (CAT 2018 Slot 2) — validation: PASS

Output: `PYQ 2018-S2.json`, `section_time_seconds` = 3600. Counts (MCQ / TITA): VARC 27 / 7 · DILR 24 / 8 · QA 19 / 15.
Figures: `DILR-Q21-24.png`.

Answer key: from the PDF (zero-based). All QA and DILR keys re-solved (code/brute force for the sets) and matched; VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths in Q68, 70, 71, 74, 77, 78, 80, 87, 89, 90, 92–95, 100 was lost in the text layer; retyped as KaTeX from page images and re-solved from the retyped text (all matched the key).
- Figure `DILR-Q21-24.png` is the 23-box chart for DILR 55–58 (embedded image, enlarged 3×). Box sizes and positions cannot be transcribed as numbers, so the image carries that information. The other tables (accreditation scheme, college grades, category scores, arrival log, smartphone table) are Markdown.
- DILR 47–50 key only works if "both K and L" includes the all-three students (checked by solving).
- Oddities left as printed: Q79 uses "7 x 11 + 11 x 15"; Q94 option C is 16/5.

Scan fixes (automatic, text only):
- Q9 option C: `s- a` → `s-a` (line-break hyphen gap)
- Q31: `p- t` → `p-t` (line-break hyphen gap)

Topic breakdown — VARC: RC 24, Para-jumble 4, Para summary 3, Odd sentence out 3. DILR: Tables-Charts 12, Quant-based LR 4, Distribution-Matching 4, Venn 4, Other 4, Arrangements 4. QA: Mixtures-Alligation 4, Time-Work 3, Time-Speed-Distance 3, Number System 3, Geometry 3, Logs-Surds-Indices 3, Inequalities-Modulus 2, Progressions 2, Mensuration 2, Functions-Graphs 1, Ratio-Proportion 1, Set Theory 1, P&C 1, Maxima-Minima 1, Averages 1, Coordinate Geometry 1, Linear-Quadratic Equations 1, SI-CI 1.

## PYQ 2019-S1 (CAT 2019 Slot 1) — validation: PASS

Output: `PYQ 2019-S1.json`, `section_time_seconds` = 3600. Counts (MCQ / TITA): VARC 27 / 7 · DILR 24 / 8 · QA 23 / 11.
Figures: `DILR-Q13-16.png`, `DILR-Q17-20.png`, `DILR-Q21-24.png`.

Answer key: from the PDF (zero-based). All 34 QA questions and all DILR sets re-solved (code or brute force for the sets); every key matched. VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths in Q68, 70, 72, 73, 75, 76, 84, 85, 92, 95, 96, 98, 99 (and several option lists) was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key.
- Q30's passage starts with "A distinguishing feature…" and the extractor read it as option A; stem and options were rebuilt by hand.
- Figures: `DILR-Q13-16.png` (vendor radar chart, scores read from the chart except the three printed ones), `DILR-Q17-20.png` (stacked bar chart of cases, with the rank table in Markdown) and `DILR-Q21-24.png` (street map). The score table for 39–42 and the cryptarithm in 43–46 are Markdown.
- VARC Q34 (odd one out = 1) and Q9 (least depth = A) follow the PDF key; both readings are arguable, since sentences 1–5 of Q34 can form one paragraph.

Scan fixes (automatic, text only):
- VARC set 5-9: `th ere’s` → `there’s` (stray space)
- VARC set 15-19: `i- s` → `i-s` (line-break hyphen gap)
- VARC set 15-19: `h- c` → `h-c` (line-break hyphen gap)
- Q32: `compl etely` → `completely` (stray space)

Topic breakdown — VARC: RC 24, Para-jumble 4, Odd sentence out 3, Para summary 3. DILR: Arrangements 8, Tables-Charts 8, Games-Tournaments 4, Other 4, Routes-Networks 4, Quant-based LR 4. QA: Time-Speed-Distance 4, Progressions 3, Geometry 3, Logs-Surds-Indices 3, Percentages 3, Functions-Graphs 3, Inequalities-Modulus 2, SI-CI 2, Time-Work 2, Coordinate Geometry 2, Linear-Quadratic Equations 1, Set Theory 1, Profit-Loss-Discount 1, Mixtures-Alligation 1, Averages 1, P&C 1, Mensuration 1.

## PYQ 2019-S2 (CAT 2019 Slot 2) — validation: PASS

Output: `PYQ 2019-S2.json`, `section_time_seconds` = 3600. Counts (MCQ / TITA): VARC 27 / 7 · DILR 24 / 8 · QA 23 / 11.
Figures: `DILR-Q13-16.png`, `DILR-Q25-28.png`, `DILR-Q5-8.png`.

Answer key: from the PDF (zero-based). All 34 QA questions re-solved and every DILR set solved by brute force or by hand; every key matched. VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths in Q69, 70, 72–75, 78, 79, 83, 84, 89, 93, 97 (and several option lists) was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key.
- Figures: `DILR-Q5-8.png` (rainfall scatter, with a transcription table; deviations are read from the axis), `DILR-Q13-16.png` (the 3×3 pouch diagram; the min/max table is in Markdown) and `DILR-Q25-28.png` (revenue and cost radar charts, stacked). The radar values are not printed; I read the percentages from the charts (2016: Electronics revenue 50% and Produce cost 40% are given) and the key confirms them.
- VARC Q25–27 and Q28–30 share one direction line each; I copied that line into each question's stem instead of making a stimulus.
- DILR 35–38 and 51–54 are simulations; I wrote small programs to check them.

Scan fixes (automatic, text only):
- Q34: `out.Choose` → `out. Choose` (missing space)
- Q89: `whatis` → `what is` (missing space)

Topic breakdown — VARC: RC 24, Para-jumble 4, Para summary 3, Odd sentence out 3. DILR: Tables-Charts 8, Games-Tournaments 4, Arrangements 4, Quant-based LR 4, Scheduling 4, Distribution-Matching 4, Venn 4. QA: Number System 4, Geometry 4, Time-Speed-Distance 3, Progressions 3, Percentages 3, Linear-Quadratic Equations 2, Mensuration 2, Logs-Surds-Indices 2, Profit-Loss-Discount 2, Ratio-Proportion 2, Averages 1, SI-CI 1, Inequalities-Modulus 1, Mixtures-Alligation 1, Maxima-Minima 1, Functions-Graphs 1, Time-Work 1.

## PYQ 2020-S1 (CAT 2020 Slot 1) — validation: PASS

Output: `PYQ 2020-S1.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 21 / 5 · DILR 18 / 6 · QA 18 / 8.
Figures: none.

Answer key: from the PDF (zero-based). All 26 QA questions re-solved by hand/code, DILR sets by brute force (27–32 missing exams, 33–36 musicians, 37–40 ratings, 41–44 Venn, 45–50 contracts); every key matched. VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths in Q51, 54–60, 64, 66, 67, 69, 70, 72, 75 (and several option lists) was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key.
- No figures in this paper. The marks table (27–32) and the ratings/payment table (37–40) are Markdown.
- Typo in the PDF ("disticnt" in Q55) corrected.
- This paper has 76 questions (26/24/26), so the paper-title and time are for the 2020 pattern (2400 seconds per section).

Scan fixes (automatic, text only):
- VARC set 1-5: `t- c` → `t-c` (line-break hyphen gap)
- VARC set 15-18: `t- g` → `t-g` (line-break hyphen gap)
- DILR set 45-50: `i- y` → `i-y` (line-break hyphen gap)
- Q6: `e- e` → `e-e` (line-break hyphen gap)
- Q23: `l- l` → `l-l` (line-break hyphen gap)
- Q55: `disticnt` → `distinct` (typo 'disticnt')

Topic breakdown — VARC: RC 18, Para summary 3, Para-jumble 3, Odd sentence out 2. DILR: Venn 8, Distribution-Matching 6, Scheduling 6, Quant-based LR 4. QA: Logs-Surds-Indices 4, Time-Speed-Distance 4, Mensuration 3, Number System 2, Functions-Graphs 2, Mixtures-Alligation 2, Linear-Quadratic Equations 2, P&C 1, Coordinate Geometry 1, Maxima-Minima 1, Profit-Loss-Discount 1, Averages 1, Percentages 1, SI-CI 1.

## PYQ 2020-S2 (CAT 2020 Slot 2) — validation: PASS

Output: `PYQ 2020-S2.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 21 / 5 · DILR 18 / 6 · QA 18 / 8.
Figures: none.

Answer key: from the PDF (zero-based). All 26 QA questions re-solved; DILR 27–30 and 31–36 by algebra, 37–40 by exhaustive search (3,127 valid grids), 41–46 by brute force, 47–50 by simulating the parking rule; every key matched. VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths in Q51, 53, 60, 63, 67–70, 72, 74–76 (and several option lists) was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key.
- No figures in this paper. The sales table (27–30) and the votes table (31–36) are images in the PDF and were transcribed to Markdown.
- Typo "valus" in Q76 corrected.
- Q62's key (4) is the nearest option to the exact difference 4.2.

Scan fixes (automatic, text only):
- VARC set 14-18: `e- p` → `e-p` (line-break hyphen gap)
- DILR set 31-36: `in this election .` → `in this election.` (stray space before full stop)
- Q76: `valus` → `value` (typo 'valus')

Topic breakdown — VARC: RC 18, Para summary 3, Para-jumble 3, Odd sentence out 2. DILR: Quant-based LR 6, Scheduling 6, Tables-Charts 4, Arrangements 4, Other 4. QA: Time-Speed-Distance 4, Geometry 3, Number System 3, P&C 2, Logs-Surds-Indices 2, Maxima-Minima 2, Time-Work 1, Linear-Quadratic Equations 1, SI-CI 1, Mensuration 1, Ratio-Proportion 1, Averages 1, Profit-Loss-Discount 1, Progressions 1, Percentages 1, Inequalities-Modulus 1.

## PYQ 2020-S3 (CAT 2020 Slot 3) — validation: PASS

Output: `PYQ 2020-S3.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 21 / 5 · DILR 18 / 6 · QA 18 / 8.
Figures: none.

Answer key: from the PDF (zero-based). All 26 QA questions re-solved; DILR 27–30 and 31–34 by reasoning, 35–40 by solving the plot allocation, 41–46 by brute force (6 valid score sequences), 47–50 by solving the four-set Venn; every key matched. VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths in Q34, 53, 55, 56, 59, 62, 65, 67, 68, 70, 72–76 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key.
- No figures in this paper. The vial table (27–30), the orders table (31–34) and the plot grid (35–40) are Markdown. In the orders table the PDF's typos "Cumilative" were corrected.
- DILR Q30 (key {4,5,6,7,8}) rests on a mixing assumption (a mixed sample sends the disease to the union of both patients' vials); this is how the key reads it.

Scan fixes (automatic, text only):
- VARC set 1-5: `h- a` → `h-a` (line-break hyphen gap)
- VARC set 1-5: `e- a` → `e-a` (line-break hyphen gap)
- Q3 option B: `e- a` → `e-a` (line-break hyphen gap)

Topic breakdown — VARC: RC 18, Para-jumble 3, Para summary 3, Odd sentence out 2. DILR: Arrangements 6, Games-Tournaments 6, Other 4, Tables-Charts 4, Venn 4. QA: Number System 5, Logs-Surds-Indices 3, Time-Speed-Distance 3, Linear-Quadratic Equations 2, Coordinate Geometry 2, Geometry 2, Mixtures-Alligation 1, Averages 1, Time-Work 1, Progressions 1, P&C 1, Percentages 1, SI-CI 1, Profit-Loss-Discount 1, Functions-Graphs 1.

## PYQ 2021-S1 (CAT 2021 Slot 1) — validation: PASS

Output: `PYQ 2021-S1.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 19 / 5 · DILR 15 / 5 · QA 14 / 8.
Figures: `DILR-Q17-20.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved; DILR 25–30 (journal issues), 31–34 (revenue matching), 35–40 (relationship table) by brute force; 41–44 from values read off the bar chart; every key matched. VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths in Q46, 47, 49, 54, 56, 58–60, 62, 66 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key.
- Figure `DILR-Q17-20.png` (bar chart of 2019 and 2020 sales by subcategory) is the embedded image enlarged 2×. The sales values are not printed, so the solutions use values read from the chart (all four keys agree with them). The text said "the above diagram" and the figure is placed after that sentence, so I changed it to "the diagram below".
- Tables: raw-material and revenue tables (31–34) and the relationship table (35–40) are Markdown.
- The PDF spells "Ezil" in fact 2 of the 35–40 set; I corrected it to "Ezhil" (the name everywhere else).

Scan fixes (automatic, text only):
- DILR set 41-44: `in the above diagram` → `in the diagram below` (figure placed after the sentence)
- Q23: `g- m` → `g-m` (line-break hyphen gap)

Topic breakdown — VARC: RC 16, Para summary 3, Para-jumble 3, Odd sentence out 2. DILR: Arrangements 6, Distribution-Matching 6, Quant-based LR 4, Tables-Charts 4. QA: Geometry 2, Time-Work 2, Averages 2, Inequalities-Modulus 2, Functions-Graphs 2, Time-Speed-Distance 1, Mensuration 1, Linear-Quadratic Equations 1, P&C 1, Profit-Loss-Discount 1, Ratio-Proportion 1, Number System 1, SI-CI 1, Logs-Surds-Indices 1, Mixtures-Alligation 1, Percentages 1, Progressions 1.

## PYQ 2021-S2 (CAT 2021 Slot 2) — validation: PASS

Output: `PYQ 2021-S2.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 19 / 5 · DILR 15 / 5 · QA 14 / 8.
Figures: `DILR-Q1-4.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved; DILR 25–28 read off the Gantt chart, 29–34 by brute force over allocations, 35–38 by brute force over brackets (64 consistent brackets, all agreeing on the asked facts), 39–44 by brute force over ratings; every key matched. VARC read by hand.
- KEY CONFLICT: none.
- [UNREADABLE]: none.
- Maths in Q45, 46, 51, 53, 54, 56–58, 63 (and several option lists) was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key. Q58's options were blank in the extraction and were typed from the page image.
- Figure `DILR-Q1-4.png` is the Gantt-style chart of orders (embedded image enlarged 2.5×). Bar ends are not printed as numbers; I read them from the chart and the four keys (6, 11, order of averages, 20%) confirm the reading. The object-values table (29–34) is Markdown. The set text said "the diagram above"; the figure is placed after the first sentence so I changed it to "below".

Scan fixes (automatic, text only):
- VARC set 1-4: `s- t` → `s-t` (line-break hyphen gap)
- DILR set 25-28: `in the diagram above` → `in the diagram below` (figure is placed after the first sentence)
- DILR set 35-38: `i- f` → `i-f` (line-break hyphen gap)

Topic breakdown — VARC: RC 16, Para summary 3, Para-jumble 3, Odd sentence out 2. DILR: Distribution-Matching 6, Quant-based LR 6, Tables-Charts 4, Games-Tournaments 4. QA: Percentages 3, Geometry 3, Number System 2, Progressions 2, Linear-Quadratic Equations 2, Time-Work 2, P&C 1, Time-Speed-Distance 1, Mixtures-Alligation 1, Logs-Surds-Indices 1, Functions-Graphs 1, Inequalities-Modulus 1, Averages 1, Profit-Loss-Discount 1.

## PYQ 2021-S3 (CAT 2021 Slot 3) — validation: PASS

Output: `PYQ 2021-S3.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 19 / 5 · DILR 15 / 5 · QA 14 / 8.
Figures: `DILR-Q5-8.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved; DILR 25–28 by reasoning, 29–32 from the Gantt chart, 33–38 by following the PDF's logic and my own check of medal scores, 39–44 by brute force over reviewer decisions; every key matched except the one below. VARC read by hand.
- KEY CONFLICT VARC Q14: key = B, mine = C. The passage says a large, inefficient grandfather clock "isn't more precise than an atomic clock", so option C ("no difference in accuracy") is the statement it does not make; B ("the heat produced is the price paid for increased accuracy") matches the researchers' finding. The PDF's own explanation notes the confusion between B and C and says the official key is B. Key kept.
- [UNREADABLE]: none.
- Maths in Q48, 49, 59, 61, 63, 65, 66 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key.
- Figure `DILR-Q5-8.png` is the project/employee Gantt chart (embedded image enlarged 2×), with the bars transcribed in a table. The throw tables for the javelin set (33–38) are Markdown. The set said "the figure above"; the figure now follows the first paragraph, so it reads "below".

Scan fixes (automatic, text only):
- DILR set 29-32: `The figure above shows` → `The figure below shows` (figure is placed after the first paragraph)
- Q17: `e- c` → `e-c` (line-break hyphen gap)

Topic breakdown — VARC: RC 16, Para-jumble 3, Para summary 3, Odd sentence out 2. DILR: Games-Tournaments 6, Distribution-Matching 6, Other 4, Tables-Charts 4. QA: Linear-Quadratic Equations 2, Time-Work 2, Percentages 2, Logs-Surds-Indices 2, Geometry 2, Inequalities-Modulus 1, Progressions 1, Averages 1, Profit-Loss-Discount 1, Maxima-Minima 1, Mensuration 1, Number System 1, Time-Speed-Distance 1, Mixtures-Alligation 1, SI-CI 1, Functions-Graphs 1, P&C 1.

## PYQ 2022-S1 (CAT 2022 Slot 1) — validation: PASS

Output: `PYQ 2022-S1.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 21 / 3 · DILR 14 / 6 · QA 14 / 8.
Figures: `DILR-Q16-20.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved from the retyped text and matched the key. DILR 25–29, 30–34 and 35–39 solved by exhaustive search or algebra, 40–44 by timing the metro schedule by hand; every key matched. VARC read by hand; no key disagreements.
- No KEY CONFLICT lines. Judgement notes (key kept): VARC Q8 (key D) — option A is equally unsupported by the passage; DILR Q29 (key B) holds only if a single match does not count as "consecutive matches".
- [UNREADABLE]: none.
- Maths in Q47, 48, 50, 52, 53, 55, 57, 60 and 66 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key. Q32's fraction options and Q57's options were blank in the text layer and typed from the images.
- Set 25–29: the extractor placed the "following facts" line before the intro paragraph; moved it back to just above the numbered facts. Set 40–44 said "Given above"; the map now follows the paragraph, so it reads "Given below".
- Figure `DILR-Q16-20.png` is the metro map (embedded image enlarged 1.5×); a placeholder in the set carries the station counts read from the map.

Scan fixes (automatic, text only):
- none

Topic breakdown — VARC: RC 16, Para summary 3, Para-jumble 3, Sentence placement / Fill-in 2. DILR: Arrangements 5, Venn 5, Quant-based LR 5, Routes-Networks 5. QA: Number System 3, Ratio-Proportion 2, Averages 2, Inequalities-Modulus 2, Mensuration 2, Profit-Loss-Discount 2, Functions-Graphs 2, Progressions 1, Time-Speed-Distance 1, P&C 1, Mixtures-Alligation 1, Set Theory 1, Coordinate Geometry 1, SI-CI 1.

## PYQ 2022-S2 (CAT 2022 Slot 2) — validation: PASS

Output: `PYQ 2022-S2.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 21 / 3 · DILR 14 / 6 · QA 14 / 8.
Figures: `DILR-Q11-15.png`, `DILR-Q6-10.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved from the retyped text and matched the key. DILR sets solved by algebra or exhaustive search; every key matched. VARC read by hand; no key disagreements.
- No KEY CONFLICT lines. Judgement notes (key kept): DILR Q30 — under the tie rule as written ("closest to the current location") no demand combination ends the route at Ahmednagar; the key 35 (route C, B, D, A) only works if a tie is broken by nearness to the warehouse. All other widget questions match under either reading. VARC Q22 (key B) is arguable against D.
- [UNREADABLE]: none.
- Maths in Q46, 47, 49, 50, 51, 53, 57, 62 and 63 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key. Q57 keeps the PDF's "articles" (for "particles").
- Figures: `DILR-Q6-10.png` is the widget network (embedded image enlarged 2×); `DILR-Q11-15.png` stacks the two scatter plots for the company set. Values for the plots (revenue, costs, employee strength, hires) are not printed, so they are my readings from the grid, included as tables in the set; the keys for Q35–39 agree with them.

Scan fixes (automatic, text only):
- none

Topic breakdown — VARC: RC 16, Para-jumble 3, Para summary 3, Sentence placement / Fill-in 2. DILR: Quant-based LR 5, Routes-Networks 5, Tables-Charts 5, Distribution-Matching 5. QA: Geometry 3, Maxima-Minima 3, Averages 2, Linear-Quadratic Equations 2, Functions-Graphs 2, Progressions 2, SI-CI 1, Time-Speed-Distance 1, Percentages 1, P&C 1, Number System 1, Time-Work 1, Mixtures-Alligation 1, Logs-Surds-Indices 1.

## PYQ 2022-S3 (CAT 2022 Slot 3) — validation: PASS

Output: `PYQ 2022-S3.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 21 / 3 · DILR 14 / 6 · QA 14 / 8.
Figures: `DILR-Q1-5.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved from the retyped text and matched the key. DILR sets solved by exhaustive search or arithmetic; every key matched. VARC read by hand; no key disagreements.
- No KEY CONFLICT lines. Judgement notes (key kept): VARC Q13 — key A (data processed by digital templates) versus C (templates forced tunnel vision), the passage says they "probably helped to induce" tunnel vision; DILR Q29 (key 30) — the question's "died between the ages of 50 and 60" is read as the drop between the 2000 (age 40–50) and 2010 (age 50–60) bars for that cohort (175 → 145 gives 30), which is the only reading that reproduces the key.
- [UNREADABLE]: none.
- Maths in Q45, 46, 47, 50, 59, 60 and 62 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key.
- Figure `DILR-Q1-5.png` is the four age-profile charts (embedded image enlarged 2×); all bar values are printed on the chart and are transcribed as tables in the set. The betting table (Set 40–44) was an embedded image of a table, so it is Markdown, not a PNG.

Scan fixes (automatic, text only):
- none

Topic breakdown — VARC: RC 16, Para summary 3, Para-jumble 3, Sentence placement / Fill-in 2. DILR: Tables-Charts 5, Arrangements 5, Distribution-Matching 5, Scheduling 5. QA: Number System 3, Geometry 3, Maxima-Minima 2, Linear-Quadratic Equations 2, Time-Work 2, Time-Speed-Distance 2, Logs-Surds-Indices 1, Mixtures-Alligation 1, SI-CI 1, P&C 1, Progressions 1, Averages 1, Functions-Graphs 1, Mensuration 1.

## PYQ 2023-S1 (CAT 2023 Slot 1) — validation: PASS

Output: `PYQ 2023-S1.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 20 / 4 · DILR 12 / 8 · QA 14 / 8.
Figures: `DILR-Q6-10.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved from the retyped text and matched the key. DILR sets solved by exhaustive search (visa set by reasoning); VARC read by hand.
- KEY CONFLICT DILR Q31: key = C, mine = B and C. In the only consistent layout B1 and D2 are both definitely occupied, so options B (D2) and C (B1) are both correct; the PDF's own explanation says "The correct options are both B and C". Key kept (C).
- Judgement notes (key kept): VARC Q19 (odd sentence, key 2) — sentence 2 also fits after sentence 5.
- [UNREADABLE]: none.
- Maths in Q45–51, 53, 56, 59, 61, 63 and 64 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key (Q56 needs the marks to be real numbers, with only the total an integer).
- Fixes: a stray space in sentence number "2 ." (VARC Q21) was corrected and the sentence put on its own line.
- Figure `DILR-Q6-10.png` is the house layout (embedded image enlarged 2×), with a layout line in the set. The rating summary table (Set 35–39) was an embedded image of a table, so it is Markdown, not a PNG.

Scan fixes (automatic, text only):
- Q21: ` 2 . It might` → `

2. It might` (stray space in sentence number)

Topic breakdown — VARC: RC 16, Sentence placement / Fill-in 2, Odd sentence out 2, Para-jumble 2, Para summary 2. DILR: Quant-based LR 5, Arrangements 5, Tables-Charts 5, Distribution-Matching 5. QA: Number System 2, Logs-Surds-Indices 2, Inequalities-Modulus 2, Linear-Quadratic Equations 2, Time-Speed-Distance 2, Progressions 2, Mixtures-Alligation 1, Profit-Loss-Discount 1, Averages 1, Percentages 1, SI-CI 1, Time-Work 1, Coordinate Geometry 1, Geometry 1, Mensuration 1, P&C 1.

## PYQ 2023-S2 (CAT 2023 Slot 2) — validation: PASS

Output: `PYQ 2023-S2.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 20 / 4 · DILR 12 / 8 · QA 14 / 8.
Figures: none.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved from the retyped text and matched the key. DILR sets solved by exhaustive search (rides set by reasoning); every key matched. VARC read by hand; no key disagreements.
- No KEY CONFLICT lines. Judgement notes (key kept): VARC Q14 (key A) — option B (late nineteenth-century business aristocracy) is as arguable as A for "not evidence of today's decline"; VARC Q15 and Q20 are arguable between close options.
- [UNREADABLE]: none.
- Maths in Q45, 46, 48, 50, 51, 61 and 63–66 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key. Q46 options and Q61 options were blank in the text layer and typed from the images.
- Figures: none saved. The four tables (coin boxes, firms, 2-day averages, ranks) were embedded images of tables, so they are Markdown in the sets.

Scan fixes (automatic, text only):
- none

Topic breakdown — VARC: RC 16, Sentence placement / Fill-in 2, Odd sentence out 2, Para-jumble 2, Para summary 2. DILR: Quant-based LR 15, Scheduling 5. QA: Number System 4, Logs-Surds-Indices 2, Linear-Quadratic Equations 2, Profit-Loss-Discount 2, Ratio-Proportion 2, Progressions 2, Inequalities-Modulus 1, Time-Work 1, SI-CI 1, Time-Speed-Distance 1, Maxima-Minima 1, Mixtures-Alligation 1, Mensuration 1, Coordinate Geometry 1.

## PYQ 2023-S3 (CAT 2023 Slot 3) — validation: PASS

Output: `PYQ 2023-S3.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 20 / 4 · DILR 12 / 8 · QA 14 / 8.
Figures: `DILR-Q6-10.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved from the retyped text and matched the key. DILR sets solved by exhaustive search; every key matched. VARC read by hand; no key disagreements.
- No KEY CONFLICT lines. Judgement notes (key kept): DILR Q32 — in one of the three consistent patterns Team 2 is also on the D–E street at 10:15 (in the opposite direction to Team 3); the key (Team 3) holds in every pattern. QA Q50 prints with a gap ("first two natural numbers, / each having 15 factors") — kept as printed; the key 468 (144 + 324) corresponds to the two smallest numbers with 15 factors.
- [UNREADABLE]: none.
- Maths in Q45–49, 51, 57, 61, 62, 64–66 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key. Q48's logs are to bases 3 and 5 as printed (each over a base-matching log 4, so each equals a base-4 log).
- Figure `DILR-Q6-10.png` is the street map of stations A–F (embedded image enlarged 2×), with the edge list in the set. The registrations table (Set 35–39) was an embedded image of a table, so it is Markdown, not a PNG.

Scan fixes (automatic, text only):
- none

Topic breakdown — VARC: RC 16, Sentence placement / Fill-in 2, Odd sentence out 2, Para-jumble 2, Para summary 2. DILR: Quant-based LR 10, Routes-Networks 5, Tables-Charts 5. QA: Logs-Surds-Indices 3, Number System 3, Linear-Quadratic Equations 2, Time-Work 2, Geometry 2, Progressions 2, Profit-Loss-Discount 1, Percentages 1, Mixtures-Alligation 1, Averages 1, Time-Speed-Distance 1, P&C 1, Mensuration 1, Functions-Graphs 1.

## PYQ 2024-S1 (CAT 2024 Slot 1) — validation: PASS

Output: `PYQ 2024-S1.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 22 / 2 · DILR 12 / 10 · QA 14 / 8.
Figures: `DILR-Q1-4.png`, `DILR-Q19-22.png`, `DILR-Q5-8.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved from the retyped text and matched the key. DILR sets solved by search or algebra; every key matched. VARC read by hand; no key disagreements.
- No KEY CONFLICT lines. Judgement notes (key kept): VARC Q14 (key B) and Q20 (odd one out, key 1) rest on fine wording; the candlestick prices in Set 25–28 are my readings from gridlines (the PDF prints no values), and the keys agree with them.
- [UNREADABLE]: none.
- Structure: this paper has 24 VARC, 22 DILR (sets of 4, 4, 5, 5 and 4) and 22 QA questions, 68 in all (not 66).
- Maths in Q47–50, 52–54, 58, 59, 67 and 68 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key. Q48, Q53 and Q58 options and Q68's options were blank or split across a page in the text layer and typed from the images.
- Figures: `DILR-Q1-4.png` (candlestick chart, enlarged 2×), `DILR-Q5-8.png` (stars bar chart, printed values) and `DILR-Q19-22.png` (countries bar chart, printed values), each with a transcription table in the set.

Scan fixes (automatic, text only):
- none

Topic breakdown — VARC: RC 16, Para summary 3, Sentence placement / Fill-in 3, Odd sentence out 2. DILR: Quant-based LR 9, Scheduling 5, Tables-Charts 4, Distribution-Matching 4. QA: Logs-Surds-Indices 3, P&C 2, Linear-Quadratic Equations 2, Number System 2, Ratio-Proportion 2, Progressions 1, Time-Work 1, Percentages 1, Geometry 1, Coordinate Geometry 1, Profit-Loss-Discount 1, Mixtures-Alligation 1, Time-Speed-Distance 1, Averages 1, SI-CI 1, Mensuration 1.

## PYQ 2024-S2 (CAT 2024 Slot 2) — validation: PASS

Output: `PYQ 2024-S2.json`, `section_time_seconds` = 2400. Counts (MCQ / TITA): VARC 22 / 2 · DILR 12 / 10 · QA 14 / 8.
Figures: `DILR-Q1-5.png`, `DILR-Q10-13.png`, `DILR-Q14-17.png`, `DILR-Q6-9.png`.

Answer key: from the PDF (zero-based). All 22 QA questions re-solved from the retyped text and matched the key. DILR sets solved by exhaustive search; every key matched. VARC read by hand.
- KEY CONFLICT VARC Q23: key = A, mine = C. The question asks which statement, if false, would be inconsistent with the passage's concerns. A ("climate change has had negligible effects") is consistent with the passage when false, whereas C (carnivores lose their instinctive fear when consistently exposed to human food) would contradict the passage if false. The PDF's own explanation states "This is an official CAT 2024 Question, and the marked answer is according to the official answer key. We disagree with this answer." Key kept.
- Judgement notes (key kept): VARC Q10 (key A) and Q12 (odd one out, key 4) are explained in the PDF but arguable; the DILR bubble plots (Set 38–41) print no values, so ES, PAT and the relative circle areas are my readings from the images (the keys agree with them, though Q39 is close).
- [UNREADABLE]: none.
- Structure: this paper has 24 VARC (6 standalone items plus four RC sets), 22 DILR (sets of 5, 4, 4, 4 and 5) and 22 QA questions, 68 in all. Note the order: VARC Q1–6 are standalone, then RC sets 7–10, 13–16, 17–20, 21–24 with standalone items 11, 12.
- Q1 was split by the extractor (the paragraph's first word "A" was read as option A); the full paragraph is restored from the page text.
- Maths in Q50–52, 54, 58, 61–64, 66 and 68 was lost in the text layer and retyped as KaTeX from page images; each was re-solved from the retyped text and matched the key. Q54, Q58 and Q68 options were typed from the images (Q68's options are split across a page break).
- Figures: `DILR-Q1-5.png` (staircase grid), `DILR-Q6-9.png` (walkways and lakes), `DILR-Q10-13.png` (ratings bar chart, printed values), `DILR-Q14-17.png` (two bubble plots), each enlarged 2×; the plots have transcription tables in the set.

Scan fixes (automatic, text only):
- none

Topic breakdown — VARC: RC 16, Sentence placement / Fill-in 3, Para summary 3, Odd sentence out 2. DILR: Tables-Charts 8, Arrangements 5, Distribution-Matching 5, Routes-Networks 4. QA: P&C 2, Logs-Surds-Indices 2, Linear-Quadratic Equations 2, Geometry 2, Inequalities-Modulus 2, Number System 2, Profit-Loss-Discount 1, Mensuration 1, Functions-Graphs 1, Ratio-Proportion 1, Averages 1, Time-Work 1, SI-CI 1, Time-Speed-Distance 1, Mixtures-Alligation 1, Progressions 1.
