"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties } from "react";
import Image from "next/image";
import { withBasePath } from "@/lib/basePath";
import "./mhews.css";
import { flagUrl, hashtag, timeAgo } from "@/lib/mhews/countryStatus";
import type { CountryPost, CountryPostsResponse } from "@/lib/mhews/countryStatus";
import { formatMoney, repeatedPostIds, supportIn, supportTotals } from "@/lib/mhews/money";
import type { SupportTotal } from "@/lib/mhews/money";

type Props = {
  iso: string;
  name: string;
  /** Kind of post the tracker that opened the card maps; the card opens on that tab */
  classification: CountryPost["classification"];
  onClose: () => void;
};

function FacebookIcon() {
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" aria-hidden="true" focusable="false">
      <path
        fill="currentColor"
        d="M24 12.07C24 5.4 18.63 0 12 0S0 5.4 0 12.07C0 18.1 4.39 23.1 10.13 24v-8.44H7.08v-3.49h3.05V9.41c0-3.02 1.79-4.69 4.53-4.69 1.31 0 2.68.24 2.68.24v2.97h-1.51c-1.49 0-1.96.93-1.96 1.89v2.25h3.33l-.53 3.49h-2.8V24C19.61 23.1 24 18.1 24 12.07z"
      />
    </svg>
  );
}

/** Exact UTC time, e.g. 2026-12-20 21:59Z */
const exactTime = (publishedAt: string) => `${publishedAt.slice(0, 16).replace("T", " ")}Z`;

function ViewPostLink({ url }: { url: string }) {
  return (
    <a
      className="post-action post-action-link"
      href={url}
      target="_blank"
      rel="noopener noreferrer"
    >
      <FacebookIcon />
      View post
    </a>
  );
}

function CloseIcon() {
  return (
    <svg viewBox="0 0 20 20" width="20" height="20" aria-hidden="true">
      <path d="M5 5l10 10M15 5L5 15" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
    </svg>
  );
}

/** Country flag: the original 256px file, not a resized copy, so it stays sharp */
function Flag({ src }: { src: string }) {
  return (
    <Image className="posts-card-flag" src={src} alt="" width={256} height={128} unoptimized />
  );
}

type PostProps = { post: CountryPost; now: number };

/**
 * The amounts of support a post mentions: the ones the summary's Support column adds up.
 * `repeated` marks a post whose announcement an earlier post already gave, which the summary
 * does not add again.
 */
function PostSupport({ post, repeated }: { post: CountryPost; repeated: boolean }) {
  const amounts = useMemo(() => supportIn(post.text), [post.text]);
  // Money is support for impacts; warnings (hazard posts) show none, here or in the summary
  if (post.classification !== "impact" || amounts.length === 0) return null;
  return (
    <p className="post-support">
      <span className="post-support-label">Response</span>
      {amounts.map(({ currency, amount }) => (
        <span key={`${currency} ${amount}`} className="post-support-amount">
          {formatMoney(currency, amount)}
        </span>
      ))}
      {repeated && (
        <span className="post-support-note">Repeated post: counted once in the summary</span>
      )}
    </p>
  );
}

/** Status words as pills, each coloured by its level (see .status-* in globals.css) */
function StatusPills({ status }: { status: string[] }) {
  return (
    <ul className="status-list">
      {status.map((word) => (
        <li key={word} className={`status-pill status-${word.toLowerCase().replace(/\W+/g, "-")}`}>
          {word}
        </li>
      ))}
    </ul>
  );
}

/** Popup with everything about one post: full text and every keyword. */
function PostModal({
  post,
  now,
  flag,
  repeated,
  onClose,
}: PostProps & { flag: string | null; repeated: boolean; onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  // showModal() puts the dialog above the whole page and traps focus; Escape closes it
  useEffect(() => {
    dialogRef.current?.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      className="post-modal"
      aria-label={`Post by ${post.author}`}
      onClose={onClose}
      // A click on the dialog element itself is a click on the backdrop around the content
      onClick={(event) => {
        if (event.target === dialogRef.current) dialogRef.current.close();
      }}
    >
      <header className="post-modal-header">
        {flag && <Flag src={flag} />}
        <div className="posts-card-title">
          <p className="post-author">{post.author}</p>
          <p className="post-meta">
            <span className="post-kind">{post.classification}</span> ·{" "}
            {timeAgo(post.publishedAt, now)} ·{" "}
            <time dateTime={post.publishedAt}>{exactTime(post.publishedAt)}</time>
          </p>
        </div>
        <button type="button" onClick={() => dialogRef.current?.close()} aria-label="Close">
          <CloseIcon />
        </button>
      </header>
      <div className="post-modal-body">
        {post.status.length > 0 && (
          <div className="post-modal-status">
            <span>Status</span>
            <StatusPills status={post.status} />
          </div>
        )}
        {post.tags.length > 0 && (
          <ul className="post-pills">
            {post.tags.map((tag) => (
              <li key={tag.label} className="post-pill">
                {hashtag(tag.label)}
              </li>
            ))}
          </ul>
        )}
        <PostSupport post={post} repeated={repeated} />
        <p className="post-modal-text">{post.text}</p>
      </div>
      <footer className="post-actions post-modal-footer">
        <button
          type="button"
          className="post-action post-action-more"
          onClick={() => dialogRef.current?.close()}
        >
          Less information
        </button>
        {post.url && <ViewPostLink url={post.url} />}
      </footer>
    </dialog>
  );
}

function PostRow({
  post,
  now,
  repeated,
  onOpen,
}: PostProps & { repeated: boolean; onOpen: () => void }) {
  return (
    <tr>
      <td className="col-datetime">
        <time dateTime={post.publishedAt}>
          <span className="datetime-ago">{timeAgo(post.publishedAt, now)}</span>
          <span className="datetime-exact">{exactTime(post.publishedAt)}</span>
        </time>
      </td>
      <td className="col-post">
        <p className="post-author">{post.author}</p>
        <p className="post-meta post-kind">{post.classification}</p>
        <PostSupport post={post} repeated={repeated} />
        <p className="post-text">{post.text}</p>
        <div className="post-actions">
          <button
            type="button"
            className="post-action post-action-more"
            aria-haspopup="dialog"
            onClick={onOpen}
          >
            More information
          </button>
          {post.url && <ViewPostLink url={post.url} />}
        </div>
      </td>
      <td className="col-status">
        {post.status.length === 0 ? (
          <span className="status-none">–</span>
        ) : (
          <StatusPills status={post.status} />
        )}
      </td>
      <td className="col-keywords">
        <ul className="post-pills">
          {post.tags.map((tag) => (
            <li key={tag.label} className="post-pill" title={hashtag(tag.label)}>
              {hashtag(tag.label)}
            </li>
          ))}
        </ul>
      </td>
    </tr>
  );
}

/** A summary of the opening tracker's kind of post, then the posts themselves */
type Tab = "summary" | "posts";

const TABS: { value: Tab; label: string }[] = [
  { value: "summary", label: "Summary" },
  { value: "posts", label: "Posts" },
];

/** What each kind of post is called on the card: hazard posts are the warning tracker's */
const KIND_NAMES: Record<CountryPost["classification"], string> = {
  hazard: "warning",
  impact: "impact",
};

const TIME_RANGES = [
  { hours: 0, label: "Any time" },
  { hours: 24, label: "Last 24 hours" },
  { hours: 48, label: "Last 48 hours" },
  { hours: 72, label: "Last 72 hours" },
  { hours: 24 * 7, label: "Last 7 days" },
  { hours: 24 * 30, label: "Last 30 days" },
];

function BackIcon() {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" focusable="false">
      <path
        d="M13 8H3.5M7.5 4L3.5 8l4 4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const DAY_MS = 86_400_000;
const dayOf = (publishedAt: string) => Math.floor(Date.parse(publishedAt) / DAY_MS);
const dayLabel = (day: number) => new Date(day * DAY_MS).toISOString().slice(0, 10);

type Period = [from: number, to: number];

/**
 * High-level view of the hazard posts or of the impact posts: posts per category in the chosen
 * period, most recently used first. The period slider spans all the country's posts, so it
 * reads the same on both tabs.
 */
function Summary({
  posts,
  classification,
  now,
  period,
  onPeriodChange,
  onCategory,
}: {
  posts: CountryPost[];
  /** Only posts of this kind are counted */
  classification: CountryPost["classification"];
  now: number;
  period: Period | null;
  onPeriodChange: (period: Period | null) => void;
  /** Called with a category's name when it is clicked */
  onCategory: (category: string) => void;
}) {
  // Money is support for impacts; the warning summary has no Support column
  const withSupport = classification === "impact";
  // The warning summary always covers every warning post: it has no period to pick. The card
  // remounts per tracker, so no period chosen on the impact summary carries over to it.
  const withPeriod = classification === "impact";
  // Posts arrive newest first, so the ends of the list are the ends of the slider (whole UTC days)
  const minDay = dayOf(posts[posts.length - 1].publishedAt);
  const maxDay = dayOf(posts[0].publishedAt);
  const [from, to] = period ?? [minDay, maxDay];
  const span = maxDay - minDay;

  const { rows, postCount } = useMemo(() => {
    const counts = new Map<
      string,
      { count: number; latest: string; posts: CountryPost[]; support: SupportTotal[] }
    >();
    const inPeriod: CountryPost[] = [];
    for (const post of posts) {
      if (post.classification !== classification) continue;
      const day = dayOf(post.publishedAt);
      if (day < from || day > to) continue;
      inPeriod.push(post);
      for (const category of post.hazardImpactCategories) {
        // Newest first, so the post that creates a row is that category's latest
        const row = counts.get(category) ?? {
          count: 0,
          latest: post.publishedAt,
          posts: [],
          support: [],
        };
        row.count += 1;
        row.posts.push(post);
        counts.set(category, row);
      }
    }
    // Money mentioned in each category's posts
    for (const row of counts.values()) row.support = supportTotals(row.posts);
    // Most recently used first; ties go to the more used category
    const rows = [...counts].sort(
      (a, b) =>
        Date.parse(b[1].latest) - Date.parse(a[1].latest) ||
        b[1].count - a[1].count ||
        a[0].localeCompare(b[0]),
    );
    return { rows, postCount: inPeriod.length };
  }, [posts, classification, from, to]);
  const highest = Math.max(0, ...rows.map(([, row]) => row.count));

  const fraction = (day: number) => (span ? (day - minDay) / span : 0);

  return (
    <>
      {withPeriod && (
        <div className="summary-period">
          <p className="summary-period-text">
            <span>Period</span>
            <strong>
              {dayLabel(from)} to {dayLabel(to)}
            </strong>
            <span className="summary-period-count">
              {postCount} {postCount === 1 ? "post" : "posts"}
            </span>
          </p>
          {span > 0 && (
            <>
              <div
                className="period-slider"
                style={{ "--from": fraction(from), "--to": fraction(to) } as CSSProperties}
              >
                <input
                  type="range"
                  aria-label="Period start"
                  min={minDay}
                  max={maxDay}
                  value={from}
                  onChange={(event) => onPeriodChange([Math.min(Number(event.target.value), to), to])}
                />
                <input
                  type="range"
                  aria-label="Period end"
                  min={minDay}
                  max={maxDay}
                  value={to}
                  onChange={(event) =>
                    onPeriodChange([from, Math.max(Number(event.target.value), from)])
                  }
                />
              </div>
              <p className="period-ends">
                <span>{dayLabel(minDay)}</span>
                {period && (
                  <button type="button" className="filter-clear" onClick={() => onPeriodChange(null)}>
                    Whole period
                  </button>
                )}
                <span>{dayLabel(maxDay)}</span>
              </p>
            </>
          )}
        </div>
      )}
      {rows.length === 0 ? (
        <p className="posts-card-note">
          No {KIND_NAMES[classification]} posts{withPeriod && " in this period"}.
        </p>
      ) : (
        <div className="posts-scroll">
          <table className="posts-table summary-table">
            <thead>
              <tr>
                <th scope="col" className="col-rank">
                  #
                </th>
                <th scope="col">Category</th>
                <th scope="col" className="col-updated">
                  Updated
                </th>
                {withSupport && (
                  <th scope="col" className="col-support">
                    Response
                  </th>
                )}
                <th scope="col" className="col-count">
                  Posts
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(([label, { count, latest, support: money }], index) => (
                <tr key={label}>
                  <td className="col-rank">{index + 1}</td>
                  <td>
                    <button
                      type="button"
                      className="summary-keyword"
                      title={`Show posts: ${label}`}
                      onClick={() => onCategory(label)}
                    >
                      {label}
                    </button>
                  </td>
                  <td className="col-updated" title={exactTime(latest)}>
                    {timeAgo(latest, now)}
                  </td>
                  {withSupport && (
                    <td className="col-support">
                      {money.length === 0 ? (
                        <span className="support-none">–</span>
                      ) : (
                        money.map(({ currency, total }) => (
                          <span key={currency} className="support-amount">
                            {formatMoney(currency, total)}
                          </span>
                        ))
                      )}
                    </td>
                  )}
                  <td className="col-count">
                    <span
                      className="summary-bar"
                      style={{ "--share": count / highest } as CSSProperties}
                    >
                      <span>{count}</span>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}

/** Card listing one country's posts, newest first. Mount with key={iso} so it reloads per country. */
export default function CountryPosts({ iso, name, classification, onClose }: Props) {
  const [posts, setPosts] = useState<CountryPost[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const flag = flagUrl(iso);
  const [openPost, setOpenPost] = useState<CountryPost | null>(null);

  const [tab, setTab] = useState<Tab>("summary");
  // The summary tab that opened the posts list; while that filter is on, offer a way back to it
  const [fromSummary, setFromSummary] = useState(false);
  const [period, setPeriod] = useState<Period | null>(null);

  const [rangeHours, setRangeHours] = useState(0);
  const [keyword, setKeyword] = useState("");
  const [status, setStatus] = useState("");
  // Hazard or impact category picked in the summary table
  const [category, setCategory] = useState("");
  const filtersActive =
    rangeHours > 0 || keyword !== "" || status !== "" || category !== "";

  function clearFilters() {
    setRangeHours(0);
    setKeyword("");
    setStatus("");
    setCategory("");
    setFromSummary(false);
  }

  // Keywords used in this country's posts, most used first
  const keywordOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts ?? []) {
      for (const tag of post.tags) counts.set(tag.label, (counts.get(tag.label) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [posts]);

  // Status words used in this country's posts, most used first
  const statusOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const post of posts ?? []) {
      for (const word of post.status) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
    return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [posts]);

  // Posts that repeat an earlier announcement; their money is not added to the summary again
  const repeats = useMemo(() => repeatedPostIds(posts ?? []), [posts]);

  const visiblePosts = useMemo(() => {
    return (posts ?? []).filter(
      (post) =>
        (!rangeHours || now - Date.parse(post.publishedAt) < rangeHours * 3_600_000) &&
        (!keyword || post.tags.some((tag) => tag.label === keyword)) &&
        (!status || post.status.includes(status)) &&
        (!category || post.hazardImpactCategories.includes(category)),
    );
  }, [posts, rangeHours, keyword, status, category, now]);

  useEffect(() => {
    const controller = new AbortController();
    fetch(withBasePath(`/api/mhews/posts?country=${encodeURIComponent(iso)}`), { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        return response.json() as Promise<CountryPostsResponse>;
      })
      // The card is for one tracker: only its kind of post, in the header, summary and list alike
      .then((data) => setPosts(data.posts.filter((post) => post.classification === classification)))
      .catch((error) => {
        if (controller.signal.aborted) return;
        console.error(`Failed to load posts for ${iso}`, error);
        setFailed(true);
      });
    return () => controller.abort();
  }, [iso, classification]);

  // Keep the times current while the card stays open
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  return (
    <aside className="posts-card" aria-label={`Posts for ${name}`}>
      <header className="posts-card-header">
        {flag && <Flag src={flag} />}
        <div className="posts-card-title">
          <h2>{name}</h2>
          {posts && (
            <p>
              {posts.length} {KIND_NAMES[classification]} {posts.length === 1 ? "post" : "posts"}
              {posts[0] && <> · latest {timeAgo(posts[0].publishedAt, now)}</>}
            </p>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label="Close">
          <CloseIcon />
        </button>
      </header>
      {failed ? (
        <p className="posts-card-note" role="alert">
          Could not load posts
        </p>
      ) : !posts ? (
        <p className="posts-card-note">Loading…</p>
      ) : posts.length === 0 ? (
        <p className="posts-card-note">No {KIND_NAMES[classification]} posts for this country yet</p>
      ) : (
        <>
          <div className="card-tabs">
            <div className="card-tab-list" role="tablist">
              {TABS.map(({ value, label }) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={tab === value}
                  className={tab === value ? "card-tab active" : "card-tab"}
                  onClick={() => setTab(value)}
                >
                  {label}
                </button>
              ))}
            </div>
            {tab === "posts" && fromSummary && filtersActive && (
              <button
                type="button"
                className="posts-back-button"
                onClick={() => {
                  clearFilters();
                  setTab("summary");
                }}
              >
                <BackIcon />
                Back
              </button>
            )}
          </div>
          {tab === "summary" ? (
            <Summary
              posts={posts}
              classification={classification}
              now={now}
              period={period}
              onPeriodChange={setPeriod}
              onCategory={(name) => {
                // Open the posts list showing that category only
                clearFilters();
                setCategory(name);
                setFromSummary(true);
                setTab("posts");
              }}
            />
          ) : (
            <>
              <div className="posts-filters" role="group" aria-label="Filter posts">
                <select
                  className="filter-select"
                  aria-label="Status"
                  value={status}
                  onChange={(event) => setStatus(event.target.value)}
                >
                  <option value="">All statuses</option>
                  {statusOptions.map(([word, count]) => (
                    <option key={word} value={word}>
                      {word} ({count})
                    </option>
                  ))}
                </select>
                <select
                  className="filter-select"
                  aria-label="Keyword"
                  value={keyword}
                  onChange={(event) => setKeyword(event.target.value)}
                >
                  <option value="">All keywords</option>
                  {keywordOptions.map(([label, count]) => (
                    <option key={label} value={label}>
                      {hashtag(label)} ({count})
                    </option>
                  ))}
                </select>
                <select
                  className="filter-select"
                  aria-label="Time range"
                  value={rangeHours}
                  onChange={(event) => setRangeHours(Number(event.target.value))}
                >
                  {TIME_RANGES.map(({ hours, label }) => (
                    <option key={hours} value={hours}>
                      {label}
                    </option>
                  ))}
                </select>
                {filtersActive && (
                  <p className="filter-count" aria-live="polite">
                    Showing {visiblePosts.length} of {posts.length} posts
                    {category && (
                      <span>
                        in <strong>{category}</strong>
                      </span>
                    )}
                    <button type="button" className="filter-clear" onClick={clearFilters}>
                      Clear filters
                    </button>
                  </p>
                )}
              </div>
              {visiblePosts.length === 0 ? (
                <p className="posts-card-note">No posts match these filters.</p>
              ) : (
                <div className="posts-scroll">
                  <table className="posts-table">
                    <thead>
                      <tr>
                        <th scope="col" className="col-datetime">
                          Datetime
                        </th>
                        <th scope="col" className="col-post">
                          Post
                        </th>
                        <th scope="col" className="col-status">
                          Status
                        </th>
                        <th scope="col" className="col-keywords">
                          Keywords
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {visiblePosts.map((post) => (
                        <PostRow
                          key={post.id}
                          post={post}
                          now={now}
                          repeated={repeats.has(post.id)}
                          onOpen={() => setOpenPost(post)}
                        />
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </>
      )}
      {openPost && (
        <PostModal
          key={openPost.id}
          post={openPost}
          now={now}
          flag={flag}
          repeated={repeats.has(openPost.id)}
          onClose={() => setOpenPost(null)}
        />
      )}
    </aside>
  );
}
