import { z } from 'zod';
import { Chat } from '../models/Chat.js';
import { Match } from '../models/Match.js';
import { moderateChatMessage } from '../services/aiService.js';
import { sanitizeText } from '../utils/sanitize.js';

const chatSchema = z.object({
  text: z.string().trim().min(1, 'Message cannot be empty.').max(500, 'Message cannot exceed 500 characters.'),
});

export async function getChatMessages(req, res, next) {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 100));
    const messages = await Chat.find({ matchId })
      .sort({ timestamp: -1 })
      .limit(limit)
      .lean();

    // Return chronological order
    messages.reverse();

    return res.status(200).json({
      messages: messages.map((m) => ({
        id: m._id.toString(),
        userId: m.userId.toString(),
        matchId: m.matchId,
        userName: m.userName,
        userRole: m.userRole,
        text: m.text,
        timestamp: m.timestamp instanceof Date ? m.timestamp.toISOString() : new Date(m.timestamp).toISOString(),
      })),
    });
  } catch (err) {
    next(err);
  }
}

export async function postChatMessage(req, res, next) {
  try {
    const matchId = req.params.id;
    const match = await Match.findOne({ matchId }).lean();
    if (!match) {
      return res.status(404).json({ error: `Match "${matchId}" not found.` });
    }

    const parsed = chatSchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid chat message.',
      });
    }

    const cleanText = sanitizeText(parsed.data.text, 500);
    if (!cleanText) {
      return res.status(400).json({ error: 'Message cannot be empty after sanitization.' });
    }

    // AI moderation (mandatory: return HTTP 422 on abusive content)
    const modResult = await moderateChatMessage(cleanText);
    if (!modResult.allowed) {
      return res.status(422).json({
        error: modResult.reason || 'Message rejected for violating community guidelines.',
        moderated: true,
      });
    }

    const chatDoc = await Chat.create({
      userId: req.user._id,
      matchId,
      userName: req.user.name,
      userRole: req.user.role,
      text: cleanText,
      timestamp: new Date(),
    });

    const eventMessage = chatDoc.toEventJSON();

    // Broadcast to connected WebSocket clients in this match room
    const wsServer = req.app.locals.wsServer;
    if (wsServer) {
      wsServer.broadcast(matchId, {
        type: 'chat',
        message: eventMessage,
      });
    }

    return res.status(201).json({
      message: eventMessage,
    });
  } catch (err) {
    next(err);
  }
}
