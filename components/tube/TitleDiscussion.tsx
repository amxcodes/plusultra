import { useEffect, useRef, useState } from 'react';
import { ArrowDownWideNarrow, ThumbsDown, ThumbsUp, Trash2 } from 'lucide-react';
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
  const [expanded, setExpanded] = useState(false);
  const [oldest, setOldest] = useState(false);
  const [count, setCount] = useState<number>();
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
      const { data, error, count } = await supabase.from('title_comments')
        .select('id,author_id,body,created_at,profiles(username,avatar_url)', { count: 'exact' })
        .eq('tmdb_id', id).eq('media_type', type).order('created_at', { ascending: oldest })
        .order('id', { ascending: oldest }).limit(limit + 1);
      if (error) throw error;
      const visible = (data as unknown as CommentRow[]).slice(0, limit);
      const keys = visible.map(item => item.id);
      const pages = await Promise.all(Array.from({ length: Math.ceil(keys.length / 50) }, (_, index) =>
        supabase.rpc('get_title_comment_totals', { comment_ids: keys.slice(index * 50, (index + 1) * 50) })));
      if (pages.some(page => page.error)) throw new Error('Could not load reactions.');
      if (!active) return;
      setComments(visible);
      setCount(count);
      setHasMore(data.length > limit);
      setTotals(Object.fromEntries(pages.flatMap(page => (page.data || []) as Totals[]).map(row => [row.comment_id, row])));
    }
    void load().catch(() => { if (active) setError('Discussion is temporarily unavailable.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.id, id, type, limit, version, oldest]);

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
    <div className="tube-heading">
      <h2>{count != null && count.toLocaleString()} {count === 1 ? 'comment' : 'comments'}</h2>
      <label><ArrowDownWideNarrow size={17} />
        <select aria-label="Sort comments" value={oldest ? 'old' : 'new'} onChange={event => {
          setOldest(event.target.value === 'old');
          setLimit(pageSize);
        }}><option value="new">Newest first</option><option value="old">Oldest first</option></select>
      </label>
    </div>
    {canPost && <form onSubmit={event => {
      event.preventDefault();
      if (!draft.trim()) return;
      void mutate(() => supabase.from('title_comments').insert({ tmdb_id: id, media_type: type, body: draft.trim() }),
        'Could not post your comment.', () => { setDraft(''); setExpanded(false); setOldest(false); });
    }}>
      <span className="discussion-avatar">{profile?.avatar_url ? <img src={profile.avatar_url} alt="" /> : getDisplayName(profile?.username)[0]}</span>
      <div>
        <textarea aria-label="Write a comment" placeholder="Add a comment…" rows={expanded ? 2 : 1} value={draft}
          onFocus={() => setExpanded(true)} maxLength={2000} disabled={busy}
          onChange={event => setDraft(event.target.value)} />
        {expanded && <div className="discussion-compose">
          <small>{draft.length} / 2,000</small>
          <button className="tube-action" type="button" disabled={busy} onClick={() => { setExpanded(false); setDraft(''); }}>Cancel</button>
          <button className="tube-action primary" disabled={busy || !draft.trim()}>Comment</button>
        </div>}
      </div>
    </form>}
    {error && <p role="alert">{error} <button className="tube-action" onClick={() => refresh(value => value + 1)}>Retry</button></p>}
    {loading && comments.length === 0 && <div className="watch-loading save-loading" role="status" aria-label="Loading comments"><i /><i /></div>}
    {!loading && !error && comments.length === 0 && <p className="text-zinc-400">No comments yet.</p>}
    {comments.map(comment => {
      const name = getDisplayName(comment.profiles?.username || 'Member');
      const tallies = totals[comment.id];
      return <article key={comment.id}>
        <span className="discussion-avatar">{comment.profiles?.avatar_url ? <img src={comment.profiles.avatar_url} alt="" /> : name[0]}</span>
        <div>
          <header><strong>{name}</strong>{comment.author_id === user?.id && <small>You</small>}<time dateTime={comment.created_at}>{dateFormat.format(new Date(comment.created_at))}</time></header>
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
