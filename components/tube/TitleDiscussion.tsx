import { useEffect, useRef, useState } from 'react';
import { MessageCircle, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
import { useAuth } from '../../lib/AuthContext';
import { supabase } from '../../lib/supabase';
import { getDisplayName } from '../../lib/displayName';

type Vote = -1 | 1;
interface CommentRow {
  id: string;
  author_id: string;
  body: string;
  created_at: string;
  profiles: { username: string; avatar_url?: string } | null;
}
interface Totals {
  comment_id: string;
  likes: number;
  dislikes: number;
  my_vote: Vote | null;
}
const pageSize = 25;
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

export function TitleDiscussion({ id, type }: { id: number; type: 'movie' | 'tv' }) {
  const { user, profile } = useAuth();
  const [version, refresh] = useState(0);
  const [comments, setComments] = useState<CommentRow[]>([]);
  const [totals, setTotals] = useState<Record<string, Totals>>({});
  const [limit, setLimit] = useState(pageSize);
  const [hasMore, setHasMore] = useState(false);
  const [draft, setDraft] = useState('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [deletePrompt, setDeletePrompt] = useState<string>();
  const inFlight = useRef(false);
  const canPost = Boolean(user && !user.is_anonymous && !profile?.is_guest_hidden);

  useEffect(() => {
    if (!user) { setComments([]); setLoading(false); return; }
    let active = true;
    setLoading(true);
    setError('');
    async function load() {
      const { data, error } = await supabase.from('title_comments')
        .select('id,author_id,body,created_at,profiles(username,avatar_url)')
        .eq('tmdb_id', id).eq('media_type', type).order('created_at', { ascending: false })
        .order('id', { ascending: false }).limit(limit + 1);
      if (error) throw error;
      const visible = (data as unknown as CommentRow[]).slice(0, limit);
      const keys = visible.map(item => item.id);
      const pages = await Promise.all(Array.from({ length: Math.ceil(keys.length / 50) }, (_, index) =>
        supabase.rpc('get_title_comment_totals', { comment_ids: keys.slice(index * 50, (index + 1) * 50) })));
      if (pages.some(page => page.error)) throw new Error('Could not load reactions.');
      if (!active) return;
      setComments(visible);
      setHasMore(data.length > limit);
      setTotals(Object.fromEntries(pages.flatMap(page => (page.data || []) as Totals[]).map(row => [row.comment_id, row])));
    }
    void load().catch(() => { if (active) setError('Discussion is temporarily unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.id, id, type, limit, version]);

  async function mutate(action: () => PromiseLike<{ error: unknown }>, message: string, onSuccess?: () => void) {
    if (inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      const { error } = await action();
      if (error) throw error;
      onSuccess?.();
      refresh(value => value + 1);
    } catch {
      setError(message);
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  function vote(comment: CommentRow, value: Vote) {
    if (!user || !canPost) return;
    const votes = supabase.from('title_comment_votes');
    void mutate(() => totals[comment.id]?.my_vote === value
      ? votes.delete().eq('comment_id', comment.id).eq('voter_id', user.id)
      : votes.upsert({ comment_id: comment.id, voter_id: user.id, vote: value }, { onConflict: 'comment_id,voter_id' }),
      'Could not save your reaction.');
  }

  return <section className="title-discussion">
    <h2><MessageCircle size={19} /> Discussion</h2>
    {canPost && <form onSubmit={event => {
      event.preventDefault();
      if (!draft.trim()) return;
      void mutate(() => supabase.from('title_comments').insert({ tmdb_id: id, media_type: type, body: draft.trim() }),
        'Could not post your comment.', () => setDraft(''));
    }}>
      <textarea aria-label="Write a comment" placeholder="Share your thoughts" rows={2} value={draft}
        maxLength={2000} onChange={event => setDraft(event.target.value)} />
      <button className="tube-action primary" disabled={busy || !draft.trim()}>Post comment</button>
    </form>}
    {error && <p role="alert">{error} <button className="tube-action" onClick={() => refresh(value => value + 1)}>Retry</button></p>}
    {loading && comments.length === 0 && <p role="status">Loading comments…</p>}
    {!loading && !error && comments.length === 0 && <p>No comments yet.</p>}
    {comments.map(comment => {
      const name = getDisplayName(comment.profiles?.username || 'Member');
      const tallies = totals[comment.id];
      return <article key={comment.id}>
        <span className="discussion-avatar">{comment.profiles?.avatar_url ? <img src={comment.profiles.avatar_url} alt="" /> : name[0]}</span>
        <div>
          <header><strong>{name}</strong><time dateTime={comment.created_at}>{dateFormat.format(new Date(comment.created_at))}</time></header>
          <p>{comment.body}</p>
          <div className="discussion-actions">
            <button aria-label={`Like comment, ${tallies?.likes ?? 0} likes`} aria-pressed={tallies?.my_vote === 1}
              disabled={!canPost || busy || loading} onClick={() => vote(comment, 1)}><ThumbsUp size={16} /> {tallies?.likes ?? 0}</button>
            <button aria-label={`Dislike comment, ${tallies?.dislikes ?? 0} dislikes`} aria-pressed={tallies?.my_vote === -1}
              disabled={!canPost || busy || loading} onClick={() => vote(comment, -1)}><ThumbsDown size={16} /> {tallies?.dislikes ?? 0}</button>
            {comment.author_id === user?.id && (deletePrompt === comment.id
              ? <><button disabled={busy} onClick={() => void mutate(() => supabase.from('title_comments').delete().eq('id', comment.id),
                'Could not delete your comment.', () => setDeletePrompt(undefined))}>Delete comment</button>
                <button onClick={() => setDeletePrompt(undefined)}>Cancel</button></>
              : <button aria-label="Delete your comment" onClick={() => setDeletePrompt(comment.id)}><Trash2 size={16} /></button>)}
          </div>
        </div>
      </article>;
    })}
    {hasMore && <button className="tube-action" disabled={loading} onClick={() => setLimit(value => value + pageSize)}>More comments</button>}
  </section>;
}
