# CAT paper JSON import

Use **CAT Practice -> Edit CAT Bank -> Import JSON** as a CAT bank admin. Choose a
UTF-8 `.json` file. The editor validates every row before writing anything and
shows paths such as `questions[2].options` for errors. A valid import is sent to
one database transaction; if any row fails there, the entire paper is rolled
back. Importing the same file twice creates two papers.

The `version` is currently `1`. `paper.title` is required. `source` is `custom`
or `PYQ`; optional `year` is 1990-2100, `slot` is 1-3, and
`section_time_seconds` defaults to 2400. Each question needs a unique positive
`order_in_section` within its section. `correct_option` is **zero-based** (0-3).
Use an existing topic name from the CAT taxonomy for the matching section.
Markdown and `$...$`/`$$...$$` KaTeX work in passage, question, and solution
fields. Image and video URLs, if present, must use HTTPS. The editor can upload
images to the `cat-images` Supabase Storage bucket instead.

`stimuli[].ref` is a file-local label. Set a question's `stimulus_ref` to the
same label; the importer creates the database IDs and links them. `RC_PASSAGE`
and `VA_PASSAGE` belong to VARC; `DILR_SET` belongs to DILR. Questions may omit
`stimulus_ref` for standalone VA or QA. MCQs need four nonempty options and a
`correct_option`. TITAs need a string `correct_tita` and may provide
`tita_alternatives`; they must not contain MCQ options.

This complete example has an RC passage, a DILR set, a QA MCQ, and a QA TITA:

```json
{
  "version": 1,
  "paper": {
    "title": "Original CAT practice mini-paper",
    "source": "custom",
    "section_time_seconds": 2400
  },
  "stimuli": [
    {
      "ref": "reading-1",
      "section": "VARC",
      "kind": "RC_PASSAGE",
      "title": "Urban gardens",
      "body_md": "A community garden shares a small harvest among neighbors.\n\nVolunteers record the yield each week."
    },
    {
      "ref": "logic-1",
      "section": "DILR",
      "kind": "DILR_SET",
      "title": "Workshop seats",
      "body_md": "Four participants, A, B, C, and D, sit in a row. A is immediately left of B. C is not at either end."
    }
  ],
  "questions": [
    {
      "section": "VARC",
      "order_in_section": 1,
      "stimulus_ref": "reading-1",
      "qtype": "MCQ",
      "stem_md": "What do the volunteers track?",
      "options": ["Weekly yield", "Rainfall only", "Ticket sales", "Traffic"],
      "correct_option": 0,
      "solution_md": "They record the yield each week."
    },
    {
      "section": "DILR",
      "order_in_section": 1,
      "stimulus_ref": "logic-1",
      "qtype": "MCQ",
      "stem_md": "Which participant is immediately right of A?",
      "options": ["B", "C", "D", "Cannot be determined"],
      "correct_option": 0,
      "solution_md": "The set states that A is immediately left of B."
    },
    {
      "section": "QA",
      "order_in_section": 1,
      "qtype": "MCQ",
      "stem_md": "What is 12 + 8?",
      "options": ["18", "19", "20", "21"],
      "correct_option": 2,
      "solution_md": "12 + 8 = 20."
    },
    {
      "section": "QA",
      "order_in_section": 2,
      "qtype": "TITA",
      "stem_md": "What is half of 18?",
      "correct_tita": "9",
      "tita_alternatives": ["9.0"],
      "solution_md": "18 / 2 = 9."
    }
  ]
}
```

For a repeatable, clearly labeled dummy paper with five original VARC, five
DILR (one set), and five QA questions, run `npm run db:seed-cat-sample` with
`SUPABASE_SECRET_KEY` configured only in your local/server environment. Its
source JSON is [`supabase/sample-cat-paper.json`](../supabase/sample-cat-paper.json).
Do not use the secret key in a `VITE_` variable or Netlify's browser bundle.
