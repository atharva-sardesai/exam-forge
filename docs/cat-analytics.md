# CAT analytics and review

Run `npm run db:migrate -- 004_cat_analytics_review.sql` after the earlier CAT
migrations. The new review fields are stored on each user's private
`cat_responses` rows. The existing `key_lesson` field on `cat_attempts` stores
the results-page note. Neither review nor lesson editing changes original
answers, section marks, or total marks.

After finishing a CAT attempt, open **Review skipped questions** from its
results page. Each initially unattempted question can be reviewed once. The
stopwatch starts when **Start stopwatch** is clicked, survives refresh and
background tabs, and keeps running even when another review question is open.
An answer counts as **Skipped but solvable** only when it is correct and
submitted in **under** 2:00; exactly 2:00 does not qualify. The results page
shows the count and hypothetical marks left on the table (+3 each). The Mock
Log reports the QA subset of that count. This is a learning metric, not a
retroactive score adjustment.

**CAT Analytics** is accessible from the CAT paper library or a results page.
It includes all completed CAT attempts in the topic dashboard. For each topic:

- Accuracy = correct / attempted; it is N/A if nothing was attempted.
- Attempt rate = attempted / questions presented.
- Average time = total recorded question time / questions presented.
- Weakness rank = missed-answer share times average time, highest first.
- The trend shows accuracy for completed attempts with at least one answer in
  that topic.

Mock history and the CSV include **Full Mocks only**, in chronological order.
Their marks are raw CAT marks, not scaled scores or percentiles. The CSV header
is exactly:

```text
Mock #,Date,Source,VARC,DILR,QA,Total,QA attempts,QA skipped but solvable,Key lesson,Accuracy %
```

`Source` is the paper title, `Mock #` is the order of completed Full Mocks,
`Date` is the local completion date in `YYYY-MM-DD`, and `Accuracy %` is correct /
attempted across the mock. Save **Key lesson** on the results page before
exporting. The CSV quotes commas and quotes, and protects spreadsheet imports
from formula-like text in free-text fields.
