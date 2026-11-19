# UX/UI redesign brief (for Antigravity agent)

Role-play: you are a Thai adult learning English (and other languages) with this app, riphsa.
Open the app at http://localhost:3000 (dev server already running) and use it as that learner:
home vault (`/`), review (`/review?lang=en`), daily article (`/article?lang=en`), on desktop and a 375px mobile width.

Then design a new UX/UI that is clear and easy for a learner. Answer:
1. What should the learner see first when opening the app, and why?
2. Navigation structure (mobile and desktop).
3. Review/flashcard flow: setup, card, grading.
4. Vault (sentence/vocab list): card design, filters.
5. Copy and error messages (Thai UI).
6. Priority order: what to build first.

Known pain points already found (verify, add your own):
- Home opens straight into a 206-card grid; no "what to do today". Review button shows no due count while /review says "10 due today".
- Mobile: ~6 rows of controls before the first card; header icons (translate, article) have no labels.
- Review setup has too many choices (4 scopes, 2 modes, listen toggle, 4 levels); default is "all 401" instead of "due today"; counts don't update with scope.
- On a card, "Next" is the primary button before reveal (lets you skip grading); grade buttons don't show next interval.
- Vault cards have 5 icons each but no memory status (new / learning / known).
- Article error shows raw "HTTP 400".

Constraints:
- DO NOT edit any existing file. Write your answer ONLY to a new file: `docs/ux-redesign-antigravity.md` (in Thai, with ASCII wireframes for mobile).
- Read `ARCHITECTURE_RULES.md` and `components/RiPhSaApp.tsx`, `components/ReviewSession.tsx` for context.
- When finished, add a last line exactly: `<!-- DONE -->`
