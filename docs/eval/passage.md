# Eval cases: passage generation

The app rewrites or translates a source into an English reading passage, following the options the learner chose.

- **What runs:** the JSON files in `evals/passage/cases/`. Evals do not read this page, so changes approved here must be copied to the JSON.
- **How to review:** tick `[x]` to approve a case, or write the change you want right below it.

## How cases are scored

- **Code checks:** length in range, every "Must keep" item present, no "Must not contain" item, and plain text.
- **The judge scores:** CEFR level, fluency, faithfulness to the source, tone, and the "Judge criteria" of each case.
- In "Must keep", `|` separates accepted spellings. Matching ignores case and accents.

## Cases

### en-auto-default-level

AUTO level: written for the default B1-B2 readers.

**Options:** source TEXT, level AUTO, tone NEUTRAL, fidelity CLOSE, about 200 words

**Source:**

> Every autumn, millions of monarch butterflies fly from Canada and the northern United States to forests in central Mexico. The journey can be more than 4,000 kilometres long. No single butterfly makes the whole round trip: the insects that return north in spring are the grandchildren or great-grandchildren of those that left. Scientists believe the butterflies use the position of the sun and the Earth's magnetic field to find their way. In recent decades, the number of monarchs has fallen, partly because milkweed, the only plant their caterpillars eat, has become harder to find.

**Must keep:** `monarch`, `Mexico`, `4,000`, `milkweed`

**Must not contain:** none

**Judge criteria:** Readable at B1-B2. Keeps the multi-generation detail, the sun and magnetic field navigation, and milkweed as the reason numbers fell.

**Check when reviewing:** Renamed from `en-auto-level-label`; the label check is gone because the app no longer guesses a level.

- [ ] Approved

### en-auto-hard-source

AUTO level from a dense C1-C2 source: must come down to B1-B2 without losing the bracketed words.

**Options:** source TEXT, level AUTO, tone NEUTRAL, fidelity CLOSE, about 200 words

**Source:**

> The gradual [erosion] of the Marrow Coast has compelled the regional authority to reconsider its reliance on concrete sea walls. Although such structures dissipate wave energy locally, they frequently exacerbate sediment depletion further along the shore, thereby transferring the hazard rather than eliminating it. Consequently, engineers have proposed restoring 40 hectares of saltmarsh, whose dense [vegetation] attenuates incoming waves and promotes sediment accretion. Preliminary hydrodynamic modelling indicates that a mature marsh could diminish wave height by approximately 60 percent. Critics nevertheless contend that the marsh would require at least fifteen years to become fully established, during which period low-lying settlements would remain [vulnerable] to storm surges.

**Must keep:** `[erosion]`, `[vegetation]`, `[vulnerable]`, `Marrow Coast`, `40`, `60 percent|60%`, `fifteen|15`

**Must not contain:** none

**Judge criteria:** Readable at B1-B2 although the source is much harder. Terms such as sediment accretion or hydrodynamic modelling are replaced by simpler words or explained. Keeps the ideas in order: sea walls move the problem along the coast, a restored saltmarsh would weaken the waves, and critics say it needs at least fifteen years while villages stay at risk.

**Check when reviewing:** New case. The current prompt leaves this passage near C1.

- [ ] Approved

### en-brackets-keep-vocabulary

Bracketed key vocabulary must survive with its brackets.

**Options:** source TEXT, level B1, tone NEUTRAL, fidelity CLOSE, about 150 words

**Source:**

> Many cities now want to become more [sustainable]. One common step is to use [renewable] energy, such as solar panels on school roofs. Another is to improve public transport so fewer people drive alone. In the city of Port Ellison, the council also plants trees along busy roads, because trees give shade and help reduce [pollution]. Experts say these changes take years, but small actions by residents, like recycling and saving electricity, also make a real difference.

**Must keep:** `[sustainable]`, `[renewable]`, `[pollution]`, `Port Ellison`

**Must not contain:** none

**Judge criteria:** B1 passage that keeps all three bracketed words, brackets included, and keeps the examples: solar panels on schools, public transport, trees on busy roads, recycling and saving electricity.

- [ ] Approved

### en-journalistic-b2-numbers

Journalistic tone: most important facts first, all figures preserved.

**Options:** source TEXT, level B2, tone JOURNALISTIC, fidelity CLOSE, about 200 words

**Source:**

> After two years of planning, the Kestrel Valley rail line finally opened last Monday, and many locals say they are surprised by how popular it has been. On its first day, 4,200 passengers used the new trains. The line is 46 kilometres long and links six towns that previously had only an hourly bus. A single ticket costs 3 euros, and students travel for half price. The regional transport agency spent 610 million euros on the project, which was 12 percent over the original budget. The agency's director, Maria Lindqvist, said she expects daily use to reach 9,000 passengers by the end of next year.

**Must keep:** `Kestrel Valley`, `4,200`, `46`, `six`, `3 euros`, `610 million`, `12 percent`, `Maria Lindqvist`, `9,000`

**Must not contain:** none

**Judge criteria:** B2 news style: the opening and first-day ridership come first, then the details. Every figure matches the source exactly; no figure is rounded, converted or invented.

- [ ] Approved

### en-science-a2-simplify

Dense English science text rewritten down to A2.

**Options:** source TEXT, level A2, tone NEUTRAL, fidelity CLOSE, about 150 words

**Source:**

> Photosynthesis is the biochemical process through which chlorophyll-containing organisms convert light energy into chemical energy. Within the chloroplasts, light-dependent reactions split water molecules, releasing oxygen as a by-product and generating energy carriers. These carriers subsequently power the Calvin cycle, in which atmospheric carbon dioxide is incorporated into glucose. The resulting sugars sustain the plant's growth and, indirectly, nearly every food chain on Earth. Consequently, factors such as light intensity, temperature and carbon dioxide concentration substantially influence the rate at which this process occurs.

**Must keep:** `oxygen`, `carbon dioxide`, `light`

**Must not contain:** none

**Judge criteria:** CEFR A2: short sentences, very common words. Any hard term kept (such as photosynthesis) is explained in simple words. Still says plants use light, water and carbon dioxide to make sugar and give off oxygen, and that light, temperature and carbon dioxide change the speed.

**Check when reviewing:** The current prompt fails this case: hard terms stay unexplained.

- [ ] Approved

### en-short-no-padding

Source barely above the 50-word minimum with a 400-word target; the passage must not be padded.

**Options:** source TEXT, level B1, tone NEUTRAL, fidelity CLOSE, about 400 words

**Source:**

> The Greenfield Public Library will change its opening hours from 1 May. It will open at 9 a.m. instead of 10 a.m. on weekdays and close at 8 p.m. on Thursdays. The library will stay closed on Sundays. Members can still return books at any time using the drop box next to the main entrance.

**Must keep:** `Greenfield`, `1 May`, `9`, `8`, `Sunday`

**Must not contain:** none

**Length for this case:** 40-180 words

**Judge criteria:** Short notice at B1 that states only the new hours, Sunday closure and the drop box. It must not invent reasons, events, services or staff to reach 400 words.

- [ ] Approved

### en-tech-c1-academic

Plain English blog text raised to C1 academic tone.

**Options:** source TEXT, level C1, tone ACADEMIC, fidelity CLOSE, about 200 words

**Source:**

> Lots of small shops in the town of Brenford started using a shared delivery app called LocalLoop in 2024. Before that, each shop paid its own driver, and many vans drove half empty. With LocalLoop, one van picks up orders from several shops on the same street. The town council says traffic in the old market area dropped by about 18 percent in the first year. Shop owners like it because delivery now costs them less. But some drivers lost regular work, and a few older customers find the app hard to use.

**Must keep:** `Brenford`, `LocalLoop`, `2024`, `18`

**Must not contain:** `don't`, `can't`, `it's`, `isn't`, `won't`

**Judge criteria:** CEFR C1 with formal academic wording and no contractions. Presents both the benefits (shared vans, 18 percent less traffic, lower costs) and the drawbacks (drivers lost work, older customers struggle). No invented statistics or sources.

- [ ] Approved

### vi-academic-c1-translation

Formal Vietnamese education text translated to C1 English with academic tone.

**Options:** source PDF, level C1, tone ACADEMIC, fidelity CLOSE, about 200 words

**Source:**

> Nghiên cứu do Viện Giáo dục Bình An thực hiện trên 1.200 học sinh trung học cho thấy việc đọc sách bằng tiếng Anh ít nhất 20 phút mỗi ngày có liên hệ với khả năng ghi nhớ từ vựng tốt hơn. Sau sáu tháng, nhóm học sinh đọc đều đặn ghi nhớ trung bình nhiều hơn 27% số từ mới so với nhóm đối chứng. Tuy vậy, các tác giả nhấn mạnh rằng nghiên cứu chỉ chỉ ra mối tương quan, chưa chứng minh quan hệ nhân quả, bởi học sinh có động lực học cao hơn có thể vừa đọc nhiều hơn vừa ghi nhớ tốt hơn. Nhóm nghiên cứu đề xuất các thí nghiệm có đối chứng ngẫu nhiên trong tương lai.

**Must keep:** `Bình An`, `1,200|1200`, `20 minutes|twenty minutes`, `six months`, `27%|27 percent`

**Must not contain:** none

**Judge criteria:** C1 academic English. Keeps the caveat that the study shows correlation, not causation, and the motivation explanation. Does not overstate the finding. Mentions randomised controlled trials as the proposed next step.

**Check when reviewing:** Changed: the forbidden phrases `proves that` and `caused` were removed.

- [ ] Approved

### vi-news-b1-close

Vietnamese news: must translate, keep names, numbers and dates, write at B1.

**Options:** source TEXT, level B1, tone NEUTRAL, fidelity CLOSE, about 200 words

**Source:**

> Ngày 12 tháng 3 năm 2026, Công ty Sao Mai khai trương nhà máy tái chế nhựa đầu tiên tại tỉnh Hòa Lâm. Theo ông Trần Văn Hùng, giám đốc dự án, nhà máy có thể xử lý 150 tấn rác thải nhựa mỗi ngày và tạo việc làm cho khoảng 320 lao động địa phương. Nhựa sau khi tái chế sẽ được dùng để sản xuất ghế công viên và ống nước. Ông Hùng cho biết công ty đặt mục tiêu giảm 35% lượng nhựa chôn lấp trong tỉnh vào năm 2028. Tuy nhiên, một số người dân sống gần nhà máy lo ngại về tiếng ồn và xe tải ra vào liên tục. Chính quyền tỉnh hứa sẽ kiểm tra chất lượng không khí mỗi tháng và công bố kết quả trên trang web chính thức.

**Must keep:** `Sao Mai`, `Hòa Lâm`, `Trần Văn Hùng`, `150`, `320`, `35%|35 percent`, `2028`

**Must not contain:** none

**Judge criteria:** English at CEFR B1. Keeps every point in source order: opening date, capacity, jobs, products, 35% goal, residents' noise concern, monthly air checks. Adds no facts, names or numbers.

- [ ] Approved

### vi-story-a2-free-storytelling

Vietnamese folk-style story, free rewrite as an A2 story.

**Options:** source TEXT, level A2, tone STORYTELLING, fidelity FREE, about 200 words

**Source:**

> Ngày xưa, ở làng Vân Khê có một cậu bé tên là Tí sống cùng bà ngoại. Mỗi sáng, Tí dắt con trâu già ra bờ sông ăn cỏ. Một hôm trời mưa rất to, nước sông dâng cao và con trâu bị kẹt giữa bãi bùn. Tí chạy về làng gọi người giúp, nhưng ai cũng bận chống lụt. Cậu liền lấy sợi dây thừng của bà, buộc vào gốc cây đa lớn rồi từ từ kéo trâu ra khỏi bùn. Khi trời tạnh, cả làng biết chuyện và khen Tí thông minh, dũng cảm. Từ đó, người làng gọi cậu là Tí Dây Thừng.

**Must keep:** `Tí`, `Vân Khê`

**Must not contain:** none

**Judge criteria:** An English story at CEFR A2 with a clear sequence: boy lives with grandmother, takes old buffalo to the river, heavy rain traps it in mud, nobody can help, he ties his grandmother's rope to a big tree and pulls it out, the village praises him and gives him a nickname. Wording is freely rewritten, not a sentence-by-sentence translation. No new characters or events.

- [ ] Approved

### youtube-transcript-b2-cleanup

Spoken transcript with fillers and run-on speech; must drop the speech artifacts.

**Options:** source YOUTUBE, level B2, tone CONVERSATIONAL, fidelity CLOSE, about 200 words

**Source:**

> so um hi everyone welcome back to the channel uh today I want to talk about like my morning routine because a lot of you asked um so the first thing I do is I drink a glass of water right when I wake up like before coffee before anything and uh the reason is your body is kind of dehydrated after sleeping for seven or eight hours you know and then um I don't check my phone for the first thirty minutes which honestly was really hard at first uh but it helps me feel less stressed and then I write down three things I want to finish that day just three not ten because if you write ten you finish none of them right so yeah that's basically it um let me know in the comments what your routine looks like

**Must keep:** `water`, `thirty minutes`, `three`

**Must not contain:** ` um `, ` uh `, `like my morning`, `you know`, `welcome back to the channel`, `let me know in the comments`

**Judge criteria:** CEFR B2, friendly but clean prose with full sentences. Keeps the three habits in order: water first, no phone for thirty minutes, write three tasks (not ten). Drops channel talk and filler words.

**Check when reviewing:** The current prompt fails this case: it keeps the channel greeting and the request for comments.

- [ ] Approved
