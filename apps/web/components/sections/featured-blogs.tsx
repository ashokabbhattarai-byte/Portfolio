import { BlogCounts } from '@/components/analytics/blog-engagement';
import { getBlogs } from '@/lib/content';
import { TransitionLink } from '@/components/motion/transition-link';
import styles from './featured-writing.module.css';

function formatDate(value?: string | null) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : date.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      });
}

export async function FeaturedBlogs() {
  const blogs = await getBlogs();
  const flagged = blogs.filter((post) => post.featured);
  const list = (flagged.length ? flagged : blogs).slice(0, 3);
  const topics = new Set(blogs.flatMap((post) => post.tags)).size;
  const latest = formatDate(
    blogs
      .map((post) => post.publishedAt)
      .filter(Boolean)
      .sort()
      .at(-1),
  );

  return (
    <section
      id="writing"
      className={`featured section-shell ${styles.writing}`}
      aria-labelledby="writing-title"
    >
      <p className="section-label">03 / Latest blogs</p>
      <div className="section-heading">
        <h2 id="writing-title">Blogs</h2>
        <span className="utility">
          Notes on engineering, applied AI & quality
        </span>
      </div>
      <div className={styles.layout}>
        <div className={styles.feature}>
          <p className={styles.statement}>
            Lessons from the work.
            <br />
            <span>Written to be useful.</span>
          </p>
          <p className={styles.description}>
            Architecture decisions, applied AI and the quality work behind a
            dependable release, written up after shipping.
          </p>
          <dl className={styles.facts}>
            <div>
              <dt>Articles</dt>
              <dd>{blogs.length}</dd>
            </div>
            <div>
              <dt>Topics</dt>
              <dd>{topics}</dd>
            </div>
            {latest ? (
              <div>
                <dt>Latest</dt>
                <dd>{latest}</dd>
              </div>
            ) : null}
          </dl>
          <TransitionLink href="/blog" className={styles.all}>
            All blogs <span aria-hidden="true">↗</span>
          </TransitionLink>
        </div>

        <ol className={styles.articles}>
          {list.length ? (
            list.map((post, index) => (
              <li
                key={post.id}
                className={styles.article}
                data-writing-entry
                data-blog={post.slug}
              >
                <TransitionLink
                  href={`/blog/${post.slug}`}
                  className={styles.articleLink}
                >
                  <div className={styles.meta}>
                    <span>
                      {String(index + 1).padStart(2, '0')}
                      {post.tags.length ? (
                        <> · {post.tags.slice(0, 2).join(', ')}</>
                      ) : null}
                    </span>
                    <span>{formatDate(post.publishedAt)}</span>
                  </div>
                  <h3>{post.title}</h3>
                  <p>{post.excerpt}</p>
                </TransitionLink>
                <BlogCounts path={`/blog/${post.slug}`} />
              </li>
            ))
          ) : (
            <li className={styles.empty}>
              The first notes are taking shape. Architecture decisions,
              practical AI, and the details behind a careful release.
            </li>
          )}
        </ol>
      </div>
    </section>
  );
}
