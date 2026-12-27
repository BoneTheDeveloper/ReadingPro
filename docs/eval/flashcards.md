# Eval cases: flashcards

The app makes a deck of study cards from a passage.

- **What runs:** the JSON files in `evals/suites/flashcards/cases/`. Evals do not read this page, so a change here must also be made in the JSON.

## How cases are scored

- **Code checks:** the requested number of cards, fronts taken from the passage (except CONCEPT cards), an example on every word card, and examples copied from the passage.
- **Haiku** checks card by card whether the back is correct for its front as used in the passage.
- **Claude Code** checks that a front is a word or a fixed expression, not a piece cut from a sentence.
- Cases have no criteria of their own; the rules above apply to all of them.

## Shared passages

Evals read these from `evals/fixtures/passages/`.

### Passage A: honey

> Every spring, the Riverside community garden puts two new beehives behind its greenhouse. Volunteers check the hives once a week and record the weight of each one. In 2025 the hives produced 38 kilograms of honey, almost twice as much as the year before. The coordinator, Maya Lindqvist, believes the increase came from the wildflower strip that volunteers planted along the eastern fence. However, the summer was also unusually warm, so the team cannot be sure which change mattered more. The garden sells most of the honey at its autumn market and uses the money to buy seeds. A few jars are given to the primary school next door, where children learn how bees carry pollen from one plant to another.

### Passage B: ferry

> The island of Sennet has only one ferry, which crosses to the mainland three times a day. Last winter, storms cancelled 41 crossings, and shops ran short of fresh food twice. The island council then asked residents what should change. Most people did not want a bridge, because they feared it would bring too much traffic. Instead, they supported a larger ferry that can sail in stronger winds. The new boat will cost 7 million euros and should arrive in 2028. Until then, the council will keep an emergency store of flour, rice and medicine in the old school hall.

### Passage C: sleep

> Many students stay awake late before an exam, hoping that a few extra hours of study will raise their score. Research on memory suggests that this is often a poor choice. During sleep, the brain replays what it learned during the day and moves it into longer-term storage. A tired student may also read the same page several times without understanding it. Teachers therefore recommend short study sessions spread over several days, followed by a normal night of sleep. This method does not feel as intense as a long night of work, but it usually produces better results.

### Passage D: canal

> The Alder Canal was dug by hand between 1794 and 1801 to carry coal from the hills above Tarnwick to the harbour at Selby Point. For almost sixty years it was the busiest route in the region. Horses walked along the bank, each pulling a boat that could hold as much coal as thirty carts. Villages grew up beside the locks, and families lived on the boats all year round.
>
> The railway ended this trade. When a line opened in 1859, coal that had taken two days to reach the harbour arrived in three hours. The canal company cut its prices, but it could not match the speed of the trains. By 1890 only a few farm boats still used the water, and in 1926 the company closed the canal for good. Weeds spread across the surface, several locks collapsed, and one stretch near Tarnwick was filled in to make a road.
>
> For decades most people in the area saw the canal as a problem. It smelled in summer, and parents warned their children to keep away from it. In 1974 the council planned to fill in the rest and build houses on the land. A schoolteacher named Edith Marlow objected. She had found otters and rare water plants along the quietest section, and she invited local people to walk there with her on Sunday mornings. At first only a handful came. Within two years the walks were attracting more than a hundred people, and the council quietly dropped its plan.
>
> The volunteers who met on those walks later formed the Alder Canal Trust. They began by clearing rubbish: in the first winter they pulled out 212 bicycles, a piano and the remains of a small van. Repairing the locks was much harder. None of the original drawings had survived, so members had to study the ruins and copy the methods of the first builders. A retired engineer calculated that the work would take fifty years at the speed they were going. The trust then changed its approach. Instead of doing everything themselves, members trained unemployed young people in stonework and carpentry, and the government paid part of the cost because of the training. Fourteen locks were rebuilt in nine years.
>
> Boats returned in 2003, although only to the lower half of the canal. Today about 40,000 visitors a year walk, cycle or travel by boat there, and cafes have opened in buildings that had stood empty since the war. Not everyone is pleased with the result. House prices in the lockside villages have almost doubled, and some families whose grandparents worked on the boats can no longer afford to live there. Fishermen complain that the boats disturb the water, while the boat owners say that fishing lines damage their engines.
>
> The biggest argument concerns the upper half. Reopening it would mean digging out the filled section and building a bridge for the road, at a cost of around 18 million pounds. Supporters believe the full route would bring visitors to Tarnwick, which has lost most of its shops. Opponents point out that the otters now live almost entirely in the quiet upper section, the same one that Edith Marlow fought to protect. The trust is divided on the question. Its members have asked a university to study the wildlife for two years before anyone decides, and the council has agreed to wait for the report.

## Cases

### bees-words-vi

Default options: words with Vietnamese meanings.

**Passage:** [Passage A: honey](#passage-a-honey)

**Options:** 5 cards; type VOCABULARY; back VI_MEANING

### canal-words-20

The largest deck the app offers, from a long passage.

**Passage:** [Passage D: canal](#passage-d-canal)

**Options:** 20 cards; type VOCABULARY; back VI_MEANING

### ferry-ideas-vi

Idea cards with Vietnamese answers.

**Passage:** [Passage B: ferry](#passage-b-ferry)

**Options:** 5 cards; type CONCEPT; back VI_MEANING

### ferry-words-en

Ten words with English definitions.

**Passage:** [Passage B: ferry](#passage-b-ferry)

**Options:** 10 cards; type VOCABULARY; back EN_DEFINITION

### sleep-ideas-en

Idea cards with English answers.

**Passage:** [Passage C: sleep](#passage-c-sleep)

**Options:** 5 cards; type CONCEPT; back EN_DEFINITION

### sleep-words-vi

Ten words with Vietnamese meanings.

**Passage:** [Passage C: sleep](#passage-c-sleep)

**Options:** 10 cards; type VOCABULARY; back VI_MEANING
