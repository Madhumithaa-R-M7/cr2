import { z } from 'zod';
import { getMatchWithScoreboard } from '../services/matchDataService.js';
import { answerMatchQuestion, generateInningsSummary } from '../services/aiService.js';
import { sanitizeText } from '../utils/sanitize.js';

const askSchema = z.object({
  question: z
    .string()
    .trim()
    .min(2, 'Please enter a valid question.')
    .max(300, 'Question must be under 300 characters.'),
});

export async function askMatch(req, res, next) {
  try {
    const matchId = req.params.id;
    const parsed = askSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid question.',
      });
    }

    const cleanQuestion = sanitizeText(parsed.data.question, 300);
    if (!cleanQuestion) {
      return res.status(400).json({ error: 'Please enter a valid question.' });
    }

    const data = await getMatchWithScoreboard(matchId);
    if (!data) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const result = await answerMatchQuestion(cleanQuestion, data.scoreboard, data.balls);
    return res.status(200).json({
      answer: result.answer,
      source: result.source,
      factsUsed: result.factsUsed || null,
    });
  } catch (err) {
    next(err);
  }
}

export async function getInningsSummary(req, res, next) {
  try {
    const matchId = req.params.id;
    const innings = Number(req.query.innings) === 2 ? 2 : 1;
    const data = await getMatchWithScoreboard(matchId);
    if (!data) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const summary = await generateInningsSummary(data.scoreboard, innings);
    return res.status(200).json({
      matchId,
      innings,
      ...summary,
    });
  } catch (err) {
    next(err);
  }
}
