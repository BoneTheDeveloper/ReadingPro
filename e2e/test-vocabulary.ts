// Sample vocabulary for manual checks of the vocabulary features: decks, every
// card state, words due today, lapsed and fading words for the AI quiz, a
// cloze word and a suspended one. Only `pnpm db:seed-test-accounts` adds it;
// browser tests start from empty word lists. Relative `.ts` imports only.
import type pg from "pg";

type Status = "NEW" | "LEARNING" | "REVIEW" | "RELEARNING";

type Word = {
  term: string;
  translation: string;
  pos: string;
  sentence?: string;
  sentenceVi?: string;
  /** Card state; NEW when absent. */
  status?: Status;
  /** Days since the last review (REVIEW / RELEARNING / LEARNING). */
  reviewedDaysAgo?: number;
  /** Days until due; negative is overdue, 0 is due today. */
  dueInDays?: number;
  stability?: number;
  lapses?: number;
  suspended?: boolean;
  noteType?: "basic" | "basic_typing" | "cloze";
};

const DECKS: Record<string, Word[]> = {
  "Mặc định": [
    { term: "reluctant", translation: "miễn cưỡng", pos: "ADJECTIVE" },
    { term: "harbour", translation: "bến cảng", pos: "NOUN", sentence: "The boats stayed in the harbour all day.", sentenceVi: "Những con thuyền ở trong bến cảng cả ngày." },
    { term: "look after", translation: "chăm sóc", pos: "PHRASE", sentence: "She looks after her little brother.", sentenceVi: "Cô ấy chăm sóc em trai.", noteType: "cloze" },
    { term: "calm", translation: "yên tĩnh", pos: "ADJECTIVE" },
    { term: "eager", translation: "háo hức", pos: "ADJECTIVE", status: "LEARNING", reviewedDaysAgo: 0, dueInDays: 0, stability: 0.5 },
    { term: "obvious", translation: "rõ ràng", pos: "ADJECTIVE", status: "REVIEW", reviewedDaysAgo: 4, dueInDays: 0, stability: 4 },
    { term: "achieve", translation: "đạt được", pos: "VERB", status: "REVIEW", reviewedDaysAgo: 10, dueInDays: 5, stability: 15 },
    { term: "suspend", translation: "tạm ngưng", pos: "VERB", status: "REVIEW", reviewedDaysAgo: 6, dueInDays: 3, stability: 9, suspended: true },
  ],
  "Travel": [
    { term: "itinerary", translation: "lịch trình", pos: "NOUN" },
    { term: "luggage", translation: "hành lý", pos: "NOUN" },
    { term: "departure", translation: "sự khởi hành", pos: "NOUN", noteType: "basic_typing" },
    { term: "souvenir", translation: "quà lưu niệm", pos: "NOUN", status: "LEARNING", reviewedDaysAgo: 0, dueInDays: 0, stability: 0.4 },
    { term: "destination", translation: "điểm đến", pos: "NOUN", status: "REVIEW", reviewedDaysAgo: 2, dueInDays: 6, stability: 8, sentence: "Paris was our final destination.", sentenceVi: "Paris là điểm đến cuối cùng của chúng tôi." },
    { term: "passport", translation: "hộ chiếu", pos: "NOUN", status: "REVIEW", reviewedDaysAgo: 3, dueInDays: 0, stability: 3 },
    { term: "delay", translation: "sự trì hoãn", pos: "NOUN", status: "REVIEW", reviewedDaysAgo: 30, dueInDays: -5, stability: 4 },
    { term: "abroad", translation: "ở nước ngoài", pos: "ADVERB", status: "REVIEW", reviewedDaysAgo: 25, dueInDays: -2, stability: 6 },
    { term: "check in", translation: "làm thủ tục", pos: "PHRASE", status: "RELEARNING", reviewedDaysAgo: 1, dueInDays: 0, stability: 1, lapses: 2 },
    { term: "accommodation", translation: "chỗ ở", pos: "NOUN", status: "RELEARNING", reviewedDaysAgo: 2, dueInDays: 0, stability: 1.2, lapses: 3 },
  ],
  "Work": [
    { term: "deadline", translation: "hạn chót", pos: "NOUN" },
    { term: "colleague", translation: "đồng nghiệp", pos: "NOUN" },
    { term: "negotiate", translation: "đàm phán", pos: "VERB", status: "LEARNING", reviewedDaysAgo: 0, dueInDays: 0, stability: 0.6 },
    { term: "promote", translation: "thăng chức", pos: "VERB", status: "REVIEW", reviewedDaysAgo: 1, dueInDays: 4, stability: 5, sentence: "She was promoted to manager last year.", sentenceVi: "Cô ấy được thăng chức quản lý năm ngoái." },
    { term: "resign", translation: "từ chức", pos: "VERB", status: "REVIEW", reviewedDaysAgo: 5, dueInDays: 0, stability: 5, lapses: 2 },
    { term: "schedule", translation: "lịch làm việc", pos: "NOUN", status: "REVIEW", reviewedDaysAgo: 6, dueInDays: 10, stability: 20 },
    { term: "efficient", translation: "hiệu quả", pos: "ADJECTIVE", status: "REVIEW", reviewedDaysAgo: 40, dueInDays: -10, stability: 5, lapses: 1 },
    { term: "postpone", translation: "hoãn lại", pos: "VERB", status: "REVIEW", reviewedDaysAgo: 3, dueInDays: 7, stability: 10, lapses: 2 },
    { term: "responsible", translation: "chịu trách nhiệm", pos: "ADJECTIVE", status: "REVIEW", reviewedDaysAgo: 15, dueInDays: 1, stability: 16 },
    { term: "overtime", translation: "làm thêm giờ", pos: "NOUN", status: "RELEARNING", reviewedDaysAgo: 0, dueInDays: 0, stability: 0.8, lapses: 4 },
  ],
};

const DAY = "interval '1 day'";

/** Adds the sample decks, words and cards for one freshly created user. */
export async function seedTestVocabulary(client: pg.Client, userId: string): Promise<void> {
  for (const [deckName, words] of Object.entries(DECKS)) {
    const { rows } = await client.query<{ id: string }>(
      `INSERT INTO "VocabularySet" ("userId", "name", "isDefault") VALUES ($1, $2, $3) RETURNING "id"`,
      [userId, deckName, deckName === "Mặc định"],
    );
    const setId = rows[0]!.id;

    for (const [index, word] of words.entries()) {
      const status = word.status ?? "NEW";
      const item = await client.query<{ id: string }>(
        `INSERT INTO "VocabularyItem" ("userId", "term", "translation", "sourceLanguage", "targetLanguage",
           "partofSpeech", "contextSentence", "contextTranslation", "vocabularySetId", "noteType", "createdAt")
         VALUES ($1, $2, $3, 'en', 'vi', $4, $5, $6, $7, $8, now() - $9 * interval '1 minute')
         RETURNING "id"`,
        [userId, word.term, word.translation, word.pos, word.sentence ?? null, word.sentenceVi ?? null, setId,
          word.noteType ?? "basic", words.length - index],
      );
      const studied = status !== "NEW";
      await client.query(
        `INSERT INTO "VocabularyCard" ("userId", "itemId", "ordinal", "status", "dueAt", "stability", "difficulty",
           "scheduledDays", "learningSteps", "reps", "lapses", "lastReviewAt", "suspended")
         VALUES ($1, $2, 0, $3, now() + $4 * ${DAY}, $5, $6, $7, 0, $8, $9,
           CASE WHEN $10::int IS NULL THEN NULL ELSE now() - $10 * ${DAY} END, $11)`,
        [
          userId,
          item.rows[0]!.id,
          status,
          word.dueInDays ?? 0,
          word.stability ?? 0,
          studied ? 5 : 0,
          studied ? Math.max(0, Math.round((word.reviewedDaysAgo ?? 0) + (word.dueInDays ?? 0))) : 0,
          studied ? 3 + (word.lapses ?? 0) : 0,
          word.lapses ?? 0,
          studied ? (word.reviewedDaysAgo ?? 0) : null,
          word.suspended ?? false,
        ],
      );
    }
  }
}
