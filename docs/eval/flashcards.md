# Eval cases: flashcards

The app makes a deck of study cards from a passage.

- **What runs:** the JSON files in `evals/artifact/cases/flashcards/`. Evals do not read this page, so changes approved here must be copied to the JSON.
- **How to review:** tick `[x]` to approve a case, or write the change you want right below it.

## How cases are scored

- **Code checks:** the requested number of cards, fronts taken from the passage (except CONCEPT cards), and examples present only when requested.
- **The judge scores:** whether every back is correct for its front as used in the passage.
- Cases have no criteria of their own; the rules above apply to all of them.

## Shared passages

### Passage A: honey

> Every spring, the Riverside community garden puts two new beehives behind its greenhouse. Volunteers check the hives once a week and record the weight of each one. In 2025 the hives produced 38 kilograms of honey, almost twice as much as the year before. The coordinator, Maya Lindqvist, believes the increase came from the wildflower strip that volunteers planted along the eastern fence. However, the summer was also unusually warm, so the team cannot be sure which change mattered more. The garden sells most of the honey at its autumn market and uses the money to buy seeds. A few jars are given to the primary school next door, where children learn how bees carry pollen from one plant to another.

### Passage B: ferry

> The island of Sennet has only one ferry, which crosses to the mainland three times a day. Last winter, storms cancelled 41 crossings, and shops ran short of fresh food twice. The island council then asked residents what should change. Most people did not want a bridge, because they feared it would bring too much traffic. Instead, they supported a larger ferry that can sail in stronger winds. The new boat will cost 7 million euros and should arrive in 2028. Until then, the council will keep an emergency store of flour, rice and medicine in the old school hall.

### Passage C: sleep

> Many students stay awake late before an exam, hoping that a few extra hours of study will raise their score. Research on memory suggests that this is often a poor choice. During sleep, the brain replays what it learned during the day and moves it into longer-term storage. A tired student may also read the same page several times without understanding it. Teachers therefore recommend short study sessions spread over several days, followed by a normal night of sleep. This method does not feel as intense as a long night of work, but it usually produces better results.

## Cases

### bees-vocabulary-vi

Default options: words with Vietnamese meanings.

**Passage:** [Passage A: honey](#passage-a-honey), level B1

**Options:** 5 cards; type VOCABULARY; difficulty MEDIUM; back VI_MEANING; without examples

- [ ] Approved

### ferry-definitions

Ten easy words with English definitions.

**Passage:** [Passage B: ferry](#passage-b-ferry), level B1

**Options:** 10 cards; type VOCABULARY; difficulty EASY; back EN_DEFINITION; without examples

- [ ] Approved

### ferry-phrases-vi

Phrases with examples.

**Passage:** [Passage B: ferry](#passage-b-ferry), level B1

**Options:** 5 cards; type PHRASE; difficulty MEDIUM; back VI_MEANING; with examples

- [ ] Approved

### sleep-concepts-en

Concept cards with English answers.

**Passage:** [Passage C: sleep](#passage-c-sleep), level B2

**Options:** 5 cards; type CONCEPT; difficulty MEDIUM; back EN_DEFINITION; without examples

- [ ] Approved

### sleep-hard-words

Harder words with examples.

**Passage:** [Passage C: sleep](#passage-c-sleep), level B2

**Options:** 5 cards; type VOCABULARY; difficulty HARD; back VI_MEANING; with examples

- [ ] Approved
