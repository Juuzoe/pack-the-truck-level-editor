import { context, media, reddit, redis } from '@devvit/web/server';
import { isCommentPhoto, type CommentResponse } from '../../shared/api';
import { commentRichtext } from '../core/comment';
import { fail, gameApi } from '../core/game-api';
import { devvitStore } from '../devvit-store';

/** Comments are limited to one every this many seconds per player. */
const COMMENT_COOLDOWN_S = 60;
const MAX_COMMENT = 1000;

async function currentUser(): Promise<string | null> {
  try {
    return (await reddit.getCurrentUsername()) ?? null;
  } catch {
    return null;
  }
}

/** In the Reddit post every player is their Reddit account. */
export const api = gameApi({
  store: devvitStore,
  viewer: () => currentUser(),
  saver: async () => {
    const name = await currentUser();
    return name ? { ok: true, name } : { ok: false, status: 401, body: fail('Log in to Reddit to save your score.') };
  },
  owner: () => currentUser(),
  community:() => context.subredditName ?? 'this subreddit',
});

api.post('/comment', async (c) => {
  const username = await currentUser();
  if (!username) return c.json(fail('Log in to Reddit to comment.'), 401);
  const body: unknown = await c.req.json().catch(() => null);
  const raw = typeof body === 'object' && body !== null && 'text' in body ? body.text : null;
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return c.json(fail('Write something to post.'), 400);
  if (text.length > MAX_COMMENT) return c.json(fail(`Comments can be up to ${MAX_COMMENT} characters.`), 400);
  const postId = context.postId;
  if (!postId) return c.json(fail('Comments work in the Reddit post.'), 400);
  const sent = typeof body === 'object' && body !== null && 'photo' in body ? body.photo : undefined;
  if (sent !== undefined && !isCommentPhoto(sent)) return c.json(fail('The photo of your truck could not be read.'), 400);
  const cooldown = `comment:cooldown:${username}`;
  try {
    if (await redis.get(cooldown)) return c.json(fail('You just commented. Try again in a minute.'), 429);
    // The photo goes up to Reddit first. If that fails, the comment still goes out without it.
    let mediaUrl: string | null = null;
    if (sent !== undefined) {
      try {
        mediaUrl = (await media.upload({ url: sent, type: 'image' })).mediaUrl;
      } catch (error) {
        console.error(`Photo upload failed for ${username}:`, error);
      }
    }
    if (mediaUrl) await reddit.submitComment({ id: postId, richtext: commentRichtext(text, mediaUrl), runAs: 'USER' });
    else await reddit.submitComment({ id: postId, text, runAs: 'USER' });
    await redis.set(cooldown, '1', { expiration: new Date(Date.now() + COMMENT_COOLDOWN_S * 1000) });
    return c.json<CommentResponse>({ type: 'comment', ...(sent !== undefined ? { photo: !!mediaUrl } : {}) });
  } catch (error) {
    console.error(`Comment failed for ${username}:`, error);
    return c.json(fail('Your comment could not be posted right now.'), 503);
  }
});
